import { computed, ref } from "vue";
import { defineStore } from "pinia";
import {
	CIVILIAN_BY_ID,
	CIVILIAN_DECK,
	ENEMY_DECK,
	ENEMY_BY_ID,
	MAQUIS,
	MAQUIS_BY_ID,
	MISSIONS,
	MISSION_BY_ID,
	SPY_IDS,
	civilianImage,
	enemyImage,
	isSpyId,
	maquisImage,
	missionImage,
	spyImage,
	type ActionPhase,
	type MaquisAction,
	type Persona,
} from "@/resist/data/cards";
import { useResistCampaign, useResistRecord, type ResistRecord } from "@/resist/data/record";
import {
	ELITE_IDS,
	AGENT_IDS,
	SCENARIO_BY_ID,
	type ScenarioId,
} from "@/resist/data/scenarios";
import { makeStatefulRng, shuffleWith, type StatefulRng } from "./rng";
import type {
	BonusKind,
	DraftState,
	EnemyInst,
	GameMode,
	GameResult,
	LoseReason,
	LogEntry,
	LogTone,
	MissionInst,
	Outcome,
	PickState,
	PlayedCard,
	PromptReq,
	ResistFrameState,
	ResistReplay,
	ResistReplayFrame,
	ResistState,
	ScenarioStats,
	Stage,
	Step,
	TargetView,
	TopLookCard,
	TopLookMode,
	TopLookReq,
} from "./types";

/** 标准流程一局使用的任务总数：初始 4 张 + 任务牌库 6 张 */
const DEFAULT_TOTAL_MISSIONS = 10;
/** 基础恢复阶段抽牌数 */
const RECOVERY_DRAW = 5;

/** 自动存档键与版本 */
const SAVE_KEY = "resist:save";
const SAVE_VERSION = 1;
/** 回放最多保留的帧数（超出后丢弃最早的中间帧，保留开局帧） */
const MAX_REPLAY_FRAMES = 400;
/** 写入对局记录前对回放做抽稀的阈值 */
const MAX_RECORD_FRAMES = 180;

/** 剧本 2 的 3 张指定任务 */
const S2_DESIGNATED = ["ms15", "ms11", "ms08"];
/** 剧本 8 的弗朗奇总部 */
const S8_HQ = "ms08";

export interface ActionAvailability {
	action?: MaquisAction;
	phaseOk: boolean;
	ok: boolean;
	reason: string;
}

export const useResistGame = defineStore("resistGame", () => {
	const recordStore = useResistRecord();
	const campaign = useResistCampaign();

	let rng: StatefulRng = makeStatefulRng(Date.now() >>> 0);
	let rngSeed = 0;
	let uidSeq = 0;
	const nextUid = (prefix: string) => `${prefix}${++uidSeq}`;

	/* ---------------------------------------------------------- 状态 */

	const stage = ref<Stage>("setup");
	const mode = ref<GameMode>("standard");
	const scenarioId = ref<ScenarioId | null>(null);
	const draft = ref<DraftState | null>(null);
	const pick = ref<PickState | null>(null);
	const scenarioStats = ref<ScenarioStats>({
		purgedEnemies: [],
		enemyReshuffles: 0,
		recruitToHidden: 0,
	});
	const totalMissions = ref(DEFAULT_TOTAL_MISSIONS);

	const round = ref(1);
	const step = ref<Step>("plan");

	const hiddenDeck = ref<string[]>([]);
	const hiddenDiscard = ref<string[]>([]);
	const recruitDeck = ref<string[]>([]);
	/** 现身弃牌堆（流放） */
	const exile = ref<string[]>([]);
	const hand = ref<string[]>([]);
	const playArea = ref<PlayedCard[]>([]);
	const spyReserve = ref<string[]>([]);

	/** 当前可用任务（含已选中、尚未在后果阶段移除的任务） */
	const missions = ref<MissionInst[]>([]);
	const solvedMissions = ref<string[]>([]);
	const failedMissions = ref<string[]>([]);
	const missionDeck = ref<string[]>([]);

	const enemyDeck = ref<string[]>([]);
	const enemyDiscard = ref<string[]>([]);
	const civilianDeck = ref<string[]>([]);
	const graveyard = ref<string[]>([]);

	const selectedUid = ref<string | null>(null);
	/** 庇拉尔：本轮忽略任务牌上的效果 */
	const ignoreMissionCard = ref(false);
	/** 曼努埃拉（现身攻击）：本轮任务防御值减半（向上取整） */
	const missionDefHalved = ref(false);
	/** 本轮攻击阶段已有多少张游击队牌「现身」打出 */
	const attackRevealedUsed = ref(0);
	/** 已解决任务带来的恢复阶段抽牌修正（可正可负） */
	const recoveryDrawMod = ref(0);

	const attackRemaining = ref(0);
	const result = ref<GameResult | null>(null);
	const log = ref<LogEntry[]>([]);

	const pendingPrompt = ref<PromptReq | null>(null);
	const pendingTopLook = ref<TopLookReq | null>(null);

	let promptSeq = 0;
	let promptResolver: ((key: string) => void) | null = null;
	let topLookSeq = 0;
	let topLookResolver:
		| ((value: { marked: string[]; order: string[] }) => void)
		| null = null;
	let resolvingTargets = false;

	/* ---------------------------------------------------------- 存档 / 回放状态 */

	const replayFrames = ref<ResistReplayFrame[]>([]);
	const replayIndex = ref(0);
	const replayMode = ref(false);
	let replayLog: LogEntry[] = [];
	let frameSig = "";
	let lastRecord: ResistRecord | null = null;

	function readSaveMeta(): { savedAt: number } | null {
		try {
			if (typeof localStorage === "undefined") return null;
			const raw = localStorage.getItem(SAVE_KEY);
			if (!raw) return null;
			const data = JSON.parse(raw);
			if (data?.version !== SAVE_VERSION || !data.state) return null;
			return { savedAt: Number(data.savedAt) || Date.now() };
		} catch {
			return null;
		}
	}
	const saveMeta = ref<{ savedAt: number } | null>(readSaveMeta());

	/* ---------------------------------------------------------- 基础小工具 */

	function pushLog(text: string, tone: LogTone = "info") {
		log.value.push({ text, tone });
		if (log.value.length > 260) log.value.splice(0, log.value.length - 260);
	}

	function isOver(): boolean {
		return step.value === "over";
	}

	function rand(): number {
		return rng.next();
	}

	function shuffle<T>(list: readonly T[]): T[] {
		return shuffleWith(list, rand);
	}

	function nameOf(cardId: string): string {
		if (isSpyId(cardId)) return "间谍";
		const m = MAQUIS_BY_ID[cardId];
		if (m) return m.name;
		const e = ENEMY_BY_ID[cardId];
		if (e) return e.name;
		const ms = MISSION_BY_ID[cardId];
		if (ms) return ms.name;
		const c = CIVILIAN_BY_ID[cardId];
		if (c) return `${c.value} 平民`;
		return cardId;
	}

	function cardImageOf(cardId: string): string {
		if (isSpyId(cardId)) return spyImage(cardId);
		if (MAQUIS_BY_ID[cardId]) return maquisImage(cardId);
		if (ENEMY_BY_ID[cardId]) return enemyImage(cardId);
		if (MISSION_BY_ID[cardId]) return missionImage(cardId);
		if (CIVILIAN_BY_ID[cardId]) return civilianImage(cardId);
		return "/resist/index.webp";
	}

	const isBusy = computed(
		() => !!pendingPrompt.value || !!pendingTopLook.value,
	);

	/* ---------------------------------------------------------- 派生值 */

	const selectedMission = computed<MissionInst | undefined>(() =>
		missions.value.find((m) => m.uid === selectedUid.value),
	);

	const selectedMissionCard = computed(() => {
		const m = selectedMission.value;
		return m ? (MISSION_BY_ID[m.cardId] ?? null) : null;
	});

	const civiliansLost = computed(() =>
		graveyard.value.reduce(
			(sum, id) => sum + (CIVILIAN_BY_ID[id]?.value ?? 0),
			0,
		),
	);

	const victoryPoints = computed(() =>
		solvedMissions.value.reduce(
			(sum, id) => sum + (MISSION_BY_ID[id]?.vp ?? 0),
			0,
		),
	);

	const handMaquis = computed(() =>
		hand.value.filter((id) => !isSpyId(id)),
	);

	const handSpies = computed(() => hand.value.filter((id) => isSpyId(id)));

	const canFinishAttack = computed(
		() => step.value === "attack" && handMaquis.value.length === 0,
	);

	const recoveryDrawTotal = computed(() => Math.max(0, RECOVERY_DRAW + recoveryDrawMod.value));

	/** 各身份对应的游击队员打出的攻击值（含康苏埃洛等即时加成） */
	const attackStrength = computed(() => {
		let sum = 0;
		for (const p of playArea.value) {
			const def = MAQUIS_BY_ID[p.cardId];
			if (!def) continue;
			sum += p.persona === "hidden" ? def.hidden.attack : def.revealed.attack;
			sum += p.bonus;
			if (p.bonusKind === "per-revealed") {
				sum += playArea.value.filter((x) => x.persona === "revealed").length;
			} else if (p.bonusKind === "per-graveyard") {
				sum += graveyard.value.length;
			} else if (p.bonusKind === "per-other") {
				sum += Math.max(0, playArea.value.length - 1);
			}
		}
		return Math.max(0, sum);
	});

	const targetsView = computed<TargetView[]>(() => {
		const m = selectedMission.value;
		if (!m) return [];
		const list: TargetView[] = [];
		if (!m.defeated) {
			const mc = MISSION_BY_ID[m.cardId];
			let block = "";
			if (m.enemies.some((e) => ENEMY_BY_ID[e.typeId]?.trait === "sentry")) {
				block = "必须先解决此任务的所有哨兵";
			} else if (
				m.enemies.some((e) => ENEMY_BY_ID[e.typeId]?.trait === "veteran")
			) {
				block = "必须先解决此任务的所有老兵";
			}
			list.push({
				kind: "mission",
				uid: m.uid,
				name: mc?.name ?? "任务",
				defense: missionDefense(m),
				eligible: !block,
				block,
				image: mc ? missionImage(mc.id) : undefined,
				sub: "任务",
			});
		}
		for (const e of m.enemies) {
			const ec = ENEMY_BY_ID[e.typeId];
			if (!ec) continue;
			list.push({
				kind: "enemy",
				uid: e.uid,
				name: ec.name,
				defense: enemyDefense(e, m),
				eligible: true,
				image: enemyImage(ec.id),
				sub: ec.effect === "defend" ? "防御" : ec.effect === "defeat" ? "解决" : "存活",
			});
		}
		return list;
	});

	const canAffordAnyTarget = computed(() =>
		targetsView.value.some(
			(t) => t.eligible && t.defense <= attackRemaining.value,
		),
	);

	/* ---------------------------------------------------------- 剧本派生 */

	const scenarioDef = computed(() =>
		scenarioId.value ? (SCENARIO_BY_ID[scenarioId.value] ?? null) : null,
	);

	function purgedCount(predicate: (typeId: string, defense: number, trait: string) => boolean): number {
		let n = 0;
		for (const id of scenarioStats.value.purgedEnemies) {
			const ec = ENEMY_BY_ID[id];
			if (ec && predicate(id, ec.defense, ec.trait)) n += 1;
		}
		return n;
	}

	const scenarioProgress = computed(() => {
		const sid = scenarioId.value;
		if (!sid) return "";
		const solved = solvedMissions.value;
		const purged = scenarioStats.value.purgedEnemies;
		switch (sid) {
			case "s1":
				return `完成任务 ${Math.min(solved.length, 5)}/5`;
			case "s2": {
				const dg = S2_DESIGNATED.filter((id) => solved.includes(id)).length;
				const el = ELITE_IDS.filter((id) => purged.includes(id)).length;
				return `指定任务 ${dg}/3 · 精锐移出 ${el}/4`;
			}
			case "s3": {
				const sum = solved.reduce(
					(acc, id) => acc + (MISSION_BY_ID[id]?.defense ?? 0),
					0,
				);
				return `已完成任务防御值 ${sum}/35`;
			}
			case "s4":
				return `敌人牌库洗混 ${Math.min(scenarioStats.value.enemyReshuffles, 2)}/2`;
			case "s5": {
				const n = purgedCount((_id, d) => d === 3 || d === 4);
				return `解决并移出高防敌人 ${Math.min(n, 5)}/5`;
			}
			case "s6":
				return `完成任务 ${Math.min(solved.length, 5)}/5 · 招募转化 ${Math.min(scenarioStats.value.recruitToHidden, 3)}/3`;
			case "s7": {
				const ag = AGENT_IDS.filter((id) => purged.includes(id)).length;
				const spies =
					hiddenDeck.value.filter((id) => isSpyId(id)).length +
					hiddenDiscard.value.filter((id) => isSpyId(id)).length +
					hand.value.filter((id) => isSpyId(id)).length;
				return `特工头目移出 ${ag}/4 · 剩余间谍 ${spies}`;
			}
			case "s8": {
				const n = purgedCount(
					(_id, _d, t) =>
						t === "soldier" || t === "sentry" || t === "veteran",
				);
				return `${solved.includes(S8_HQ) ? "总部已攻破" : "总部未攻破"} · 移出常规军 ${Math.min(n, 10)}/10`;
			}
			case "h1":
				return `完成任务 ${Math.min(solved.length, 6)}/6`;
			case "h2":
			case "h3":
				return `完成任务 ${Math.min(solved.length, 5)}/5`;
			default:
				return "";
		}
	});

	function isHistorical(): boolean {
		return (
			!!scenarioId.value &&
			SCENARIO_BY_ID[scenarioId.value]?.kind === "historical"
		);
	}

	/* ---------------------------------------------------------- 弹窗闸门 */

	function ask(req: Omit<PromptReq, "id">): Promise<string> {
		return new Promise((resolve) => {
			promptResolver = resolve;
			pendingPrompt.value = { ...req, id: ++promptSeq };
		});
	}

	function answerPrompt(key: string) {
		if (replayMode.value) return;
		const req = pendingPrompt.value;
		if (!req) return;
		const opt = req.options.find((o) => o.key === key);
		if (!opt || opt.disabled) return;
		pendingPrompt.value = null;
		const resolve = promptResolver;
		promptResolver = null;
		resolve?.(key);
	}

	async function chooseOption(req: Omit<PromptReq, "id">): Promise<string> {
		if (req.options.length === 1) return req.options[0]!.key;
		return ask(req);
	}

	function openTopLook(
		req: Omit<TopLookReq, "id">,
	): Promise<{ marked: string[]; order: string[] }> {
		return new Promise((resolve) => {
			topLookResolver = resolve;
			pendingTopLook.value = { ...req, id: ++topLookSeq };
		});
	}

	function submitTopLook(marked: string[], order: string[]) {
		if (replayMode.value) return;
		const req = pendingTopLook.value;
		if (!req) return;
		const keys = new Set(req.cards.map((c) => c.key));
		const validOrder = order.filter((k) => keys.has(k));
		if (validOrder.length !== req.cards.length) return;
		const validMarked = marked.filter((k) => keys.has(k));
		if (req.mode === "pick-one-hidden" && validMarked.length !== 1)
			return;
		pendingTopLook.value = null;
		const resolve = topLookResolver;
		topLookResolver = null;
		resolve?.({ marked: validMarked, order: validOrder });
	}

	/* ---------------------------------------------------------- 牌库抽取 */

	function takeHidden(): string | null {
		if (!hiddenDeck.value.length) {
			if (!hiddenDiscard.value.length) return null;
			hiddenDeck.value = shuffle(hiddenDiscard.value);
			hiddenDiscard.value = [];
			pushLog("隐匿牌库抽空：洗混隐匿弃牌堆组成新牌库", "info");
		}
		return hiddenDeck.value.shift() ?? null;
	}

	function drawHiddenToHand(count: number): number {
		let drawn = 0;
		let spies = 0;
		for (let i = 0; i < count; i++) {
			const id = takeHidden();
			if (id == null) break;
			hand.value.push(id);
			drawn += 1;
			if (isSpyId(id)) spies += 1;
		}
		if (drawn > 0) {
			pushLog(
				`从隐匿牌库抽 ${drawn} 张牌${spies ? `（其中间谍 ${spies} 张）` : ""}`,
				spies === drawn ? "bad" : "info",
			);
		} else {
			pushLog("隐匿牌库与弃牌堆均为空，无法抽牌", "warn");
		}
		return drawn;
	}

	function takeHiddenRaw(count: number): string[] {
		const out: string[] = [];
		for (let i = 0; i < count; i++) {
			const id = takeHidden();
			if (id == null) break;
			out.push(id);
		}
		return out;
	}

	function takeRecruitRaw(count: number): string[] {
		const out: string[] = [];
		for (let i = 0; i < count; i++) {
			const id = recruitDeck.value.shift();
			if (!id) break;
			out.push(id);
		}
		return out;
	}

	function drawEnemy(): string | null {
		if (!enemyDeck.value.length) {
			if (!enemyDiscard.value.length) return null;
			enemyDeck.value = shuffle(enemyDiscard.value);
			enemyDiscard.value = [];
			scenarioStats.value.enemyReshuffles += 1;
			pushLog(
				`敌人牌库抽空：洗混敌人弃牌堆组成新牌库（第 ${scenarioStats.value.enemyReshuffles} 次洗混）`,
				"info",
			);
		}
		return enemyDeck.value.shift() ?? null;
	}

	function takeEnemyRaw(count: number): string[] {
		const out: string[] = [];
		for (let i = 0; i < count; i++) {
			const id = drawEnemy();
			if (id == null) break;
			out.push(id);
		}
		return out;
	}

	function newEnemyInst(typeId: string, faceUp = false): EnemyInst {
		return { uid: nextUid("e"), typeId, faceUp };
	}

	function placeGarrison(mission: MissionInst, count: number) {
		for (let i = 0; i < count; i++) {
			const t = drawEnemy();
			if (!t) {
				pushLog("敌人牌库与弃牌堆均已空，无法放置更多驻军", "warn");
				break;
			}
			mission.enemies.push(newEnemyInst(t, false));
		}
	}

	function drawCivilians(count: number) {
		for (let i = 0; i < count; i++) {
			if (!civilianDeck.value.length) {
				pushLog("平民牌库已空，无法继续抽平民牌", "info");
				break;
			}
			const id = civilianDeck.value.shift()!;
			const card = CIVILIAN_BY_ID[id];
			if (!card) continue;
			if (card.value === 0) {
				civilianDeck.value = shuffle([...civilianDeck.value, id]);
				pushLog("抽到【0 平民】：立即洗回平民牌库（不补抽）", "info");
				continue;
			}
			graveyard.value.push(id);
			pushLog(
				`平民伤亡：抽到【${card.value} 平民】放入墓地（累计 ${civiliansLost.value} / 5）`,
				civiliansLost.value >= 5 ? "bad" : "warn",
			);
			// 剧本 2「平民零容忍」：损失 1 名平民立即失败
			if (scenarioId.value === "s2" && civiliansLost.value >= 1) break;
		}
		if (
			scenarioId.value === "s2" &&
			civiliansLost.value >= 1 &&
			step.value !== "over"
		) {
			lose("civilians");
		}
	}

	/** 剧本规则：统计从招募牌库加入隐匿牌库 / 隐匿弃牌堆 / 手牌的游击队员数（剧本 6） */
	function countRecruitToHidden(count = 1) {
		if (!scenarioId.value) return;
		scenarioStats.value.recruitToHidden += count;
		pushLog(
			`剧本统计：已从招募牌库转化 ${scenarioStats.value.recruitToHidden} 张游击队员`,
			"info",
		);
	}

	/** 剧本规则：被「解决」的敌人是否应移出游戏（而非进入敌人弃牌堆） */
	function shouldPurgeEnemy(typeId: string): boolean {
		const ec = ENEMY_BY_ID[typeId];
		if (!ec) return false;
		switch (scenarioId.value) {
			case "s2":
				return ec.trait === "elite";
			case "s5":
				return ec.defense === 3 || ec.defense === 4;
			case "s7":
				return ec.trait === "agent";
			case "s8":
				return (
					ec.trait === "soldier" ||
					ec.trait === "sentry" ||
					ec.trait === "veteran"
				);
			default:
				return false;
		}
	}

	function addNewSpy(destination: string = "隐匿弃牌堆"): boolean {
		const spy = spyReserve.value.pop();
		if (!spy) {
			pushLog("备用间谍牌已用尽，无法再加入新间谍", "info");
			return false;
		}
		hiddenDiscard.value.push(spy);
		pushLog(`新增间谍：1 张间谍牌加入${destination}`, "bad");
		return true;
	}

	function removeOneFromHand(cardId: string): boolean {
		const i = hand.value.indexOf(cardId);
		if (i < 0) return false;
		hand.value.splice(i, 1);
		return true;
	}

	/* ---------------------------------------------------------- 防御值计算 */

	function enemyDefenseRaw(e: EnemyInst, m: MissionInst): number {
		const ec = ENEMY_BY_ID[e.typeId];
		if (!ec) return 0;
		let d = ec.defense;
		const sel = selectedMission.value;
		const isSelected = !!sel && sel.uid === m.uid;
		if (isSelected) {
			const mc = MISSION_BY_ID[m.cardId];
			if (
				!m.defeated &&
				mc?.trait === "mayorHouse" &&
				!ignoreMissionCard.value
			) {
				d += 1;
			}
			if (ec.trait !== "engineer") {
				const engineers = m.enemies.filter(
					(x) =>
						x.uid !== e.uid &&
						ENEMY_BY_ID[x.typeId]?.trait === "engineer",
				).length;
				d += engineers;
			}
		}
		return d;
	}

	/** 当前有效防御值（含工兵、市长住宅、贝尼尼奥等修正） */
	function enemyDefense(e: EnemyInst, m: MissionInst): number {
		return Math.max(0, enemyDefenseRaw(e, m) - (e.benigno ? 1 : 0));
	}

	function missionDefense(m: MissionInst): number {
		const mc = MISSION_BY_ID[m.cardId];
		if (!mc) return 0;
		if (sel_uid_is(m) && missionDefHalved.value) {
			// 即使任务牌效果被庇拉尔忽略，曼努埃拉的行动仍作用于任务防御值
			return Math.ceil(mc.defense / 2);
		}
		return mc.defense;
	}

	function sel_uid_is(m: MissionInst): boolean {
		return selectedUid.value === m.uid;
	}

	/* ---------------------------------------------------------- 行动可用性 */

	function currentActionPhase(): ActionPhase | null {
		if (step.value === "plan") return "plan";
		if (step.value === "attack") return "attack";
		return null;
	}

	function otherAvailableMissions(): MissionInst[] {
		const sel = selectedMission.value;
		return missions.value.filter((m) => !sel || m.uid !== sel.uid);
	}

	function copyCandidates(): PlayedCard[] {
		const ph = currentActionPhase();
		if (!ph) return [];
		return playArea.value.filter((p) => {
			if (p.persona !== "hidden") return false;
			if (p.cardId === "m24") return false;
			const act = MAQUIS_BY_ID[p.cardId]?.hidden.action;
			if (!act || act.kind === "copy-hidden-action") return false;
			const av = actionAvailability(p.cardId, "hidden");
			return av.ok;
		});
	}

	function actionAvailability(
		cardId: string,
		persona: Persona,
	): ActionAvailability {
		const side = MAQUIS_BY_ID[cardId]?.[persona];
		const action = side?.action;
		if (!action) {
			return { phaseOk: false, ok: false, reason: "该身份没有行动" };
		}
		const ph = currentActionPhase();
		const phaseOk = !!ph && action.phase.includes(ph);
		if (!phaseOk) {
			const label = action.phase
				.map((p) => (p === "plan" ? "筹划" : "攻击"))
				.join("/");
			return {
				action,
				phaseOk: false,
				ok: false,
				reason: `「${label}」行动只能在对应阶段发动`,
			};
		}
		let reason = "";
		const sel = selectedMission.value;
		switch (action.kind) {
			case "remove-spy-hand":
			case "discard-spy-draw":
				if (!hand.value.some((id) => isSpyId(id))) {
					reason = "手牌中没有间谍牌";
				}
				break;
			case "move-enemy":
				if (!sel || !sel.enemies.length) {
					reason = "当前任务没有敌人";
				} else if (!otherAvailableMissions().length) {
					reason = "没有其他任务可移动";
				}
				break;
			case "reveal-any-mission":
			case "flip-some-discard":
				if (
					!missions.value.some((m) =>
						m.enemies.some((e) => !e.faceUp),
					)
				) {
					reason = "没有背面朝上的敌人";
				}
				break;
			case "discard-enemy-1":
			case "discard-enemy-gain-def":
				if (!sel || !sel.enemies.length) reason = "当前任务没有敌人";
				break;
			case "discard-enemy-2":
				if (!sel || sel.enemies.length < 2) {
					reason = "当前任务的敌人不足 2 张";
				}
				break;
			case "discard-all-elite":
				if (
					!sel ||
					!sel.enemies.some(
						(e) => ENEMY_BY_ID[e.typeId]?.trait === "elite",
					)
				) {
					reason = "当前任务没有精锐部队";
				}
				break;
			case "look-recruit-pick-hidden":
			case "look-recruit-bottom":
			case "recruit-draw-hand":
				if (!recruitDeck.value.length) reason = "招募牌库已空";
				break;
			case "exile-to-hidden-top":
			case "exile-to-hand":
				if (!exile.value.length) reason = "现身弃牌堆没有牌";
				break;
			case "look-enemy-top":
				if (!enemyDeck.value.length && !enemyDiscard.value.length) {
					reason = "敌人牌库与弃牌堆均为空";
				}
				break;
			case "copy-hidden-action":
				if (!copyCandidates().length) {
					reason = "场上没有可复制的隐匿行动";
				}
				break;
			default:
				break;
		}
		return { action, phaseOk: true, ok: !reason, reason };
	}

	/** 攻击阶段「现身」限制（任务牌防御效果；庇拉尔可忽略） */
	function personaPlayBlock(persona: Persona): string {
		if (persona !== "revealed" || step.value !== "attack") return "";
		const m = selectedMission.value;
		if (!m || ignoreMissionCard.value) return "";
		const mc = MISSION_BY_ID[m.cardId];
		if (!mc) return "";
		if (mc.trait === "stealSupplies") {
			return "【窃取车站补给】效果：本轮攻击阶段不能现身";
		}
		if (mc.trait === "trainStation" && attackRevealedUsed.value >= 1) {
			return "【摧毁车站】效果：本轮攻击阶段仅 1 张游击队牌可现身";
		}
		return "";
	}

	/* ---------------------------------------------------------- 顶牌查看列表辅助 */

	function lookCards(
		ids: string[],
		kind: "hidden" | "recruit" | "enemy",
	): TopLookCard[] {
		return ids.map((id, i) => {
			if (kind === "enemy") {
				const e = ENEMY_BY_ID[id];
				return {
					key: `e:${i}:${id}`,
					id,
					image: enemyImage(id),
					label: e?.name ?? id,
					sub: `防御 ${e?.defense ?? 0}`,
				};
			}
			if (isSpyId(id)) {
				return {
					key: `h:${i}:${id}`,
					id,
					image: spyImage(id),
					label: "间谍",
					sub: "无法打出",
				};
			}
			const m = MAQUIS_BY_ID[id];
			return {
				key: `m:${i}:${id}`,
				id,
				image: maquisImage(id),
				label: m?.name ?? id,
				sub: kind === "hidden" ? "隐匿牌" : "招募牌",
			};
		});
	}

	function mapLookResult(
		cards: TopLookCard[],
		res: { marked: string[]; order: string[] },
	) {
		const byKey = new Map(cards.map((c) => [c.key, c.id]));
		const marked = new Set(res.marked);
		const markedIds: string[] = [];
		const keptIds: string[] = [];
		for (const key of res.order) {
			const id = byKey.get(key);
			if (!id) continue;
			if (marked.has(key)) markedIds.push(id);
			else keptIds.push(id);
		}
		return { markedIds, keptIds };
	}

	/* ---------------------------------------------------------- 游击队员行动 */

	async function executeAction(uid: string, action: MaquisAction) {
		const inst = playArea.value.find((p) => p.uid === uid);
		if (!inst) return;
		switch (action.kind) {
			case "draw-hidden":
				drawHiddenToHand(1);
				break;
			case "draw-hidden-2":
				drawHiddenToHand(2);
				break;
			case "remove-spy-hand":
				removeSpyFromHand();
				break;
			case "discard-spy-draw":
				discardSpyThenDraw();
				break;
			case "move-enemy":
				await actionMoveEnemy();
				break;
			case "reveal-any-mission":
				await actionRevealAnyMission();
				break;
			case "flip-some-discard":
				await actionFlipSomeDiscard();
				break;
			case "discard-enemy-1":
				await actionDiscardEnemy(1);
				break;
			case "discard-enemy-2":
				await actionDiscardEnemy(2);
				break;
			case "discard-enemy-gain-def":
				await actionConsueloDiscard(inst);
				break;
			case "discard-all-elite":
				actionDiscardAllElite();
				break;
			case "ignore-mission":
				ignoreMissionCard.value = true;
				pushLog("庇拉尔：本轮所选任务牌上的效果将被忽略", "good");
				break;
			case "halve-mission-defense":
				missionDefHalved.value = true;
				pushLog("曼努埃拉：此任务牌的防御值减半（向上取整）", "good");
				break;
			case "bonus-per-revealed":
				inst.bonusKind = "per-revealed";
				pushLog("攻击加成：在场的每张现身游击队牌 +1 攻击值", "good");
				break;
			case "bonus-per-graveyard":
				inst.bonusKind = "per-graveyard";
				pushLog("攻击加成：墓地中的每张平民牌 +1 攻击值", "good");
				break;
			case "bonus-per-other":
				inst.bonusKind = "per-other";
				pushLog("攻击加成：在场的每张其他游击队牌 +1 攻击值", "good");
				break;
			case "look-recruit-pick-hidden":
				await actionLookRecruitPickHidden();
				break;
			case "look-recruit-bottom":
				await actionLookRecruitBottom();
				break;
			case "recruit-draw-hand":
				actionRecruitDrawHand();
				break;
			case "look-hidden-discard":
				await actionLookHiddenDiscard();
				break;
			case "exile-to-hidden-top":
				await actionExileCard(true);
				break;
			case "exile-to-hand":
				await actionExileCard(false);
				break;
			case "look-enemy-top":
				await actionLookEnemyTop();
				break;
			case "benigno-defense":
				actionBenigno();
				break;
			case "copy-hidden-action":
				await actionCopyHidden(inst);
				break;
			default:
				break;
		}
	}

	function removeSpyFromHand() {
		const idx = hand.value.findIndex((id) => isSpyId(id));
		if (idx < 0) return;
		const [spy] = hand.value.splice(idx, 1);
		pushLog("将手牌中的 1 张间谍牌移出游戏", "good");
		if (spy) void spy;
	}

	function discardSpyThenDraw() {
		const idx = hand.value.findIndex((id) => isSpyId(id));
		if (idx < 0) return;
		const [spy] = hand.value.splice(idx, 1);
		if (spy) hiddenDiscard.value.push(spy);
		pushLog("弃掉手牌中的 1 张间谍牌至隐匿弃牌堆", "info");
		drawHiddenToHand(1);
	}

	async function actionMoveEnemy() {
		const m = selectedMission.value;
		if (!m || !m.enemies.length) return;
		const others = otherAvailableMissions();
		if (!others.length) return;
		const enemyKey = await chooseOption({
			eyebrow: "阿德拉 · 攻击行动",
			title: "选择要移动的敌人",
			hint: "将该敌人从此任务移到另一个任务。",
			options: m.enemies.map((e) => {
				const ec = ENEMY_BY_ID[e.typeId];
				return {
					key: e.uid,
					label: ec?.name ?? "敌人",
					detail: `防御 ${enemyDefense(e, m)}`,
					image: enemyImage(e.typeId),
				};
			}),
		});
		const enemyIdx = m.enemies.findIndex((e) => e.uid === enemyKey);
		if (enemyIdx < 0) return;
		const targetKey = await chooseOption({
			eyebrow: "阿德拉 · 攻击行动",
			title: "选择目标任务",
			hint: "敌人将被移到该任务（保持正面朝上）。",
			options: others.map((o) => {
				const mc = MISSION_BY_ID[o.cardId];
				return {
					key: o.uid,
					label: mc?.name ?? "任务",
					detail: `已有敌人 ${o.enemies.length}`,
					image: missionImage(o.cardId),
				};
			}),
		});
		const target = missions.value.find((x) => x.uid === targetKey);
		if (!target) return;
		const [enemy] = m.enemies.splice(enemyIdx, 1);
		if (!enemy) return;
		target.enemies.push(enemy);
		pushLog(
			`阿德拉：将【${ENEMY_BY_ID[enemy.typeId]?.name ?? "敌人"}】移到【${MISSION_BY_ID[target.cardId]?.name ?? "任务"}】`,
			"good",
		);
	}

	async function actionRevealAnyMission() {
		const cands = missions.value.filter((m) =>
			m.enemies.some((e) => !e.faceUp),
		);
		if (!cands.length) return;
		const key = await chooseOption({
			eyebrow: "筹划行动",
			title: "选择一个任务：翻开其中全部敌人",
			options: cands.map((m) => {
				const faceDown = m.enemies.filter((e) => !e.faceUp).length;
				return {
					key: m.uid,
					label: MISSION_BY_ID[m.cardId]?.name ?? "任务",
					detail: `暗置敌人 ${faceDown} 张`,
					image: missionImage(m.cardId),
				};
			}),
		});
		const m = missions.value.find((x) => x.uid === key);
		if (!m) return;
		let n = 0;
		for (const e of m.enemies) {
			if (!e.faceUp) {
				e.faceUp = true;
				n += 1;
			}
		}
		pushLog(
			`翻开【${MISSION_BY_ID[m.cardId]?.name ?? "任务"}】的 ${n} 张敌人牌`,
			"info",
		);
	}

	async function actionFlipSomeDiscard() {
		const cands = missions.value.filter((m) =>
			m.enemies.some((e) => !e.faceUp),
		);
		if (!cands.length) return;
		const mKey = await chooseOption({
			eyebrow: "筹划行动",
			title: "选择任务",
			hint: "从该任务中翻开 1 或 2 张背面朝上的敌人，然后弃掉其中 1 张。",
			options: cands.map((m) => ({
				key: m.uid,
				label: MISSION_BY_ID[m.cardId]?.name ?? "任务",
				detail: `暗置敌人 ${m.enemies.filter((e) => !e.faceUp).length} 张`,
				image: missionImage(m.cardId),
			})),
		});
		const m = missions.value.find((x) => x.uid === mKey);
		if (!m) return;
		const flipped: EnemyInst[] = [];
		const flipBackOptions = () =>
			m.enemies
				.filter((e) => !e.faceUp)
				.map((e, i) => ({
					key: e.uid,
					label: `暗置敌人 #${i + 1}`,
					detail: "背面朝上",
					image: "/resist/backs/back-enemy.webp",
				}));
		const firstOpts = flipBackOptions();
		if (!firstOpts.length) return;
		const firstKey = await chooseOption({
			title: "选择第 1 张要翻开的敌人",
			options: firstOpts,
		});
		const first = m.enemies.find((e) => e.uid === firstKey);
		if (!first) return;
		first.faceUp = true;
		flipped.push(first);
		if (m.enemies.some((e) => !e.faceUp)) {
			const second = await ask({
				eyebrow: "翻牌",
				title: "是否再翻开第 2 张？",
				hint: "最多翻开 2 张，随后从翻开的敌人中弃掉 1 张。",
				options: [
					{ key: "second", label: "再翻开 1 张", detail: "翻开第 2 张暗置敌人" },
					{ key: "stop", label: "只翻这 1 张", detail: "然后弃掉翻开的敌人" },
				],
			});
			if (second === "second") {
				const opts2 = flipBackOptions();
				if (opts2.length) {
					const k2 = await chooseOption({
						title: "选择第 2 张要翻开的敌人",
						options: opts2,
					});
					const e2 = m.enemies.find((e) => e.uid === k2);
					if (e2) {
						e2.faceUp = true;
						flipped.push(e2);
					}
				}
			}
		}
		let discardUid = flipped[0]!.uid;
		if (flipped.length > 1) {
			discardUid = await chooseOption({
				eyebrow: "翻牌结果",
				title: "选择弃掉的敌人",
				hint: "被弃掉的敌人不触发「解决」效果。",
				options: flipped.map((e) => {
					const ec = ENEMY_BY_ID[e.typeId];
					return {
						key: e.uid,
						label: ec?.name ?? "敌人",
						detail: `防御 ${enemyDefense(e, m)}`,
						image: enemyImage(e.typeId),
					};
				}),
			});
		}
		const idx = m.enemies.findIndex((e) => e.uid === discardUid);
		if (idx >= 0) {
			const [removed] = m.enemies.splice(idx, 1);
			if (removed) {
				enemyDiscard.value.push(removed.typeId);
				pushLog(
					`弃掉敌人【${ENEMY_BY_ID[removed.typeId]?.name ?? "敌人"}】（不触发解决效果）`,
					"good",
				);
			}
		}
	}

	async function actionDiscardEnemy(count: number) {
		const m = selectedMission.value;
		if (!m) return;
		for (let i = 0; i < count; i++) {
			if (!m.enemies.length) break;
			const key = await chooseOption({
				eyebrow: "攻击行动",
				title: `选择要弃掉的敌人（${i + 1}/${count}）`,
				hint: "被弃掉的敌人不触发「解决」效果。",
				options: m.enemies.map((e) => {
					const ec = ENEMY_BY_ID[e.typeId];
					return {
						key: e.uid,
						label: ec?.name ?? "敌人",
						detail: `防御 ${enemyDefense(e, m)}`,
						image: enemyImage(e.typeId),
					};
				}),
			});
			const idx = m.enemies.findIndex((e) => e.uid === key);
			if (idx < 0) continue;
			const [removed] = m.enemies.splice(idx, 1);
			if (removed) {
				enemyDiscard.value.push(removed.typeId);
				pushLog(
					`弃掉敌人【${ENEMY_BY_ID[removed.typeId]?.name ?? "敌人"}】（不触发解决效果）`,
					"good",
				);
			}
		}
	}

	async function actionConsueloDiscard(inst: PlayedCard) {
		const m = selectedMission.value;
		if (!m || !m.enemies.length) return;
		const key = await chooseOption({
			eyebrow: "康苏埃洛 · 攻击行动",
			title: "选择要弃掉的敌人",
			hint: "获得等同于其当前防御值的攻击值。",
			options: m.enemies.map((e) => {
				const ec = ENEMY_BY_ID[e.typeId];
				return {
					key: e.uid,
					label: ec?.name ?? "敌人",
					detail: `防御 ${enemyDefense(e, m)} → 攻击 +${enemyDefense(e, m)}`,
					image: enemyImage(e.typeId),
				};
			}),
		});
		const idx = m.enemies.findIndex((e) => e.uid === key);
		if (idx < 0) return;
		const enemy = m.enemies[idx]!;
		const def = enemyDefense(enemy, m);
		m.enemies.splice(idx, 1);
		enemyDiscard.value.push(enemy.typeId);
		inst.bonus += def;
		pushLog(
			`康苏埃洛：弃掉【${ENEMY_BY_ID[enemy.typeId]?.name ?? "敌人"}】，获得 +${def} 攻击值`,
			"good",
		);
	}

	function actionDiscardAllElite() {
		const m = selectedMission.value;
		if (!m) return;
		const removed = m.enemies.filter(
			(e) => ENEMY_BY_ID[e.typeId]?.trait === "elite",
		);
		if (!removed.length) {
			pushLog("此任务没有精锐部队牌", "info");
			return;
		}
		const uids = new Set(removed.map((e) => e.uid));
		m.enemies = m.enemies.filter((e) => !uids.has(e.uid));
		for (const e of removed) enemyDiscard.value.push(e.typeId);
		pushLog(
			`弃掉此任务中的 ${removed.length} 张精锐部队牌（不触发解决效果）`,
			"good",
		);
	}

	async function actionLookRecruitPickHidden() {
		const ids = takeRecruitRaw(3);
		if (!ids.length) {
			pushLog("招募牌库已空", "info");
			return;
		}
		const cards = lookCards(ids, "recruit");
		const res = await openTopLook({
			title: "安东尼奥：查看招募牌库顶",
			hint: "标记 1 张置于隐匿牌库顶；其余按当前顺序放回招募牌库顶（可用箭头调整）。",
			mode: "pick-one-hidden",
			cards,
		});
		const { markedIds, keptIds } = mapLookResult(cards, res);
		const chosen = markedIds[0];
		if (!chosen) return;
		hiddenDeck.value = [chosen, ...hiddenDeck.value];
		recruitDeck.value = [...keptIds, ...recruitDeck.value];
		countRecruitToHidden(1);
		pushLog(
			`安东尼奥：将招募牌库顶的【${nameOf(chosen)}】置于隐匿牌库顶`,
			"good",
		);
	}

	async function actionLookRecruitBottom() {
		const ids = takeRecruitRaw(3);
		if (!ids.length) {
			pushLog("招募牌库已空", "info");
			return;
		}
		const cards = lookCards(ids, "recruit");
		const res = await openTopLook({
			title: "蕾蒙娜：查看招募牌库顶",
			hint: "标记要放到招募牌库底的牌；其余按当前顺序放回牌库顶。",
			mode: "send-bottom",
			cards,
		});
		const { markedIds, keptIds } = mapLookResult(cards, res);
		recruitDeck.value = [
			...keptIds,
			...recruitDeck.value,
			...markedIds,
		];
		pushLog(
			`蕾蒙娜：${markedIds.length ? `将 ${markedIds.length} 张牌放到招募牌库底` : "将全部牌放回招募牌库顶"}`,
			"info",
		);
	}

	function actionRecruitDrawHand() {
		const id = recruitDeck.value.shift();
		if (!id) {
			pushLog("招募牌库已空，无法抽牌", "warn");
			return;
		}
		hand.value.push(id);
		countRecruitToHidden(1);
		pushLog(
			`蕾蒙娜：从招募牌库抽到【${nameOf(id)}】加入手牌（本轮必须打出）`,
			"good",
		);
	}

	async function actionLookHiddenDiscard() {
		const ids = takeHiddenRaw(3);
		if (!ids.length) {
			pushLog("隐匿牌库与弃牌堆均为空，无牌可看", "info");
			return;
		}
		const cards = lookCards(ids, "hidden");
		const res = await openTopLook({
			title: "查看隐匿牌库顶",
			hint: "标记要弃掉的牌；其余按当前顺序放回隐匿牌库顶（可用箭头调整顺序）。",
			mode: "discard-return",
			cards,
		});
		const { markedIds, keptIds } = mapLookResult(cards, res);
		for (const id of markedIds) hiddenDiscard.value.push(id);
		hiddenDeck.value = [...keptIds, ...hiddenDeck.value];
		pushLog(
			`查看隐匿牌库顶：弃掉 ${markedIds.length} 张，放回 ${keptIds.length} 张`,
			"info",
		);
	}

	async function actionLookEnemyTop() {
		const ids = takeEnemyRaw(3);
		if (!ids.length) {
			pushLog("敌人牌库与弃牌堆均为空，无牌可看", "info");
			return;
		}
		const cards = lookCards(ids, "enemy");
		const res = await openTopLook({
			title: "罗伯托：查看敌人牌库顶",
			hint: "标记要弃掉的敌人牌；其余按当前顺序放回敌人牌库顶（先抽到排在前）。",
			mode: "discard-return-enemy",
			cards,
		});
		const { markedIds, keptIds } = mapLookResult(cards, res);
		for (const id of markedIds) enemyDiscard.value.push(id);
		enemyDeck.value = [...keptIds, ...enemyDeck.value];
		pushLog(
			`查看敌人牌库顶：弃掉 ${markedIds.length} 张，放回 ${keptIds.length} 张`,
			"info",
		);
	}

	async function actionExileCard(toHiddenTop: boolean) {
		if (!exile.value.length) return;
		const cards: TopLookCard[] = exile.value.map((id, i) => ({
			key: `x:${i}:${id}`,
			id,
			image: maquisImage(id),
			label: nameOf(id),
			sub: "现身弃牌堆",
		}));
		let key: string;
		if (cards.length === 1) {
			key = cards[0]!.key;
		} else {
			key = await chooseOption({
				eyebrow: toHiddenTop ? "现身弃牌堆" : "现身弃牌堆",
				title: toHiddenTop ? "选择置于隐匿牌库顶的牌" : "选择加入手牌的牌",
				hint: toHiddenTop
					? "该牌将回到隐匿牌库顶。"
					: "该牌加入手牌后，本轮必须打出。",
				options: cards.map((c) => ({
					key: c.key,
					label: c.label,
					image: c.image,
				})),
			});
		}
		const idx = exile.value.findIndex((_, i) => `x:${i}:${exile.value[i]}` === key);
		if (idx < 0) return;
		const [cardId] = exile.value.splice(idx, 1);
		if (!cardId) return;
		if (toHiddenTop) {
			hiddenDeck.value = [cardId, ...hiddenDeck.value];
			pushLog(`从现身弃牌堆取回【${nameOf(cardId)}】置于隐匿牌库顶`, "good");
		} else {
			hand.value.push(cardId);
			pushLog(
				`从现身弃牌堆取回【${nameOf(cardId)}】加入手牌（本轮必须打出）`,
				"good",
			);
		}
	}

	function actionBenigno() {
		let count = 0;
		for (const m of missions.value) {
			for (const e of m.enemies) {
				if (e.benigno) continue;
				if (enemyDefenseRaw(e, m) >= 2) {
					e.benigno = true;
					count += 1;
				}
			}
		}
		pushLog(
			`贝尼尼奥：使 ${count} 个防御值为 2 或更高的敌人 −1 防御值`,
			"good",
		);
	}

	async function actionCopyHidden(inst: PlayedCard) {
		const candidates = copyCandidates();
		if (!candidates.length) return;
		const key = await chooseOption({
			eyebrow: "埃米利奥 · 复制隐匿行动",
			title: "选择要复制的隐匿行动",
			hint: "只能复制在场、隐匿身份、且行动阶段包含当前阶段的游击队牌。",
			options: candidates.map((c) => {
				const def = MAQUIS_BY_ID[c.cardId];
				return {
					key: c.uid,
					label: def?.name ?? c.cardId,
					detail: def?.hidden.action?.label ?? "",
					image: maquisImage(c.cardId),
				};
			}),
		});
		const source = candidates.find((c) => c.uid === key);
		if (!source) return;
		const act = MAQUIS_BY_ID[source.cardId]?.hidden.action;
		if (!act) return;
		pushLog(
			`埃米利奥：复制【${MAQUIS_BY_ID[source.cardId]?.name ?? "游击队员"}】的隐匿行动`,
			"good",
		);
		await executeAction(inst.uid, act);
	}

	/* ---------------------------------------------------------- 出牌 / 任务流程 */

	async function playCard(
		cardId: string,
		persona: Persona,
		useAction: boolean,
	): Promise<boolean> {
		if (replayMode.value) return false;
		if (stage.value !== "play") return false;
		if (step.value !== "plan" && step.value !== "attack") return false;
		if (isBusy.value) return false;
		if (!hand.value.includes(cardId) || isSpyId(cardId)) return false;
		const def = MAQUIS_BY_ID[cardId];
		if (!def) return false;
		const block = personaPlayBlock(persona);
		if (block) {
			pushLog(block, "warn");
			return false;
		}
		if (useAction) {
			const av = actionAvailability(cardId, persona);
			if (!av.ok) {
				pushLog(av.reason, "warn");
				return false;
			}
		}
		removeOneFromHand(cardId);
		const inst: PlayedCard = {
			uid: nextUid("p"),
			cardId,
			persona,
			actionDone: false,
			bonusKind: null,
			bonus: 0,
		};
		playArea.value.push(inst);
		if (persona === "revealed" && step.value === "attack") {
			attackRevealedUsed.value += 1;
		}
		const personaLabel = persona === "hidden" ? "隐匿" : "现身";
		const action = def[persona].action;
		pushLog(
			`${personaLabel}打出【${def.name}】${useAction && action ? "（发动行动）" : ""}`,
			persona === "revealed" ? "warn" : "info",
		);
		if (useAction && action) {
			await executeAction(inst.uid, action);
			const live = playArea.value.find((p) => p.uid === inst.uid);
			if (live) live.actionDone = true;
		}
		recordFrame(
			`打出【${def.name}】${persona === "revealed" ? "（现身）" : "（隐匿）"}${useAction && action ? "并发动行动" : ""}`,
		);
		return true;
	}

	/** 直接确认袭击指定任务（界面非模态预览弹窗确认后调用） */
	async function confirmMission(uid: string): Promise<boolean> {
		if (replayMode.value) return false;
		if (stage.value !== "play" || step.value !== "plan") return false;
		if (isBusy.value) return false;
		const m = missions.value.find((x) => x.uid === uid);
		if (!m) return false;
		const mc = MISSION_BY_ID[m.cardId];
		if (!mc) return false;
		selectedUid.value = m.uid;
		let flipped = 0;
		for (const e of m.enemies) {
			if (!e.faceUp) {
				e.faceUp = true;
				flipped += 1;
			}
		}
		pushLog(
			`选择任务【${mc.name}】（防御 ${mc.defense}）${flipped ? `，翻开 ${flipped} 张敌人` : ""}`,
			"info",
		);
		step.value = "attack";
		attackRevealedUsed.value = 0;
		missionDefHalved.value = false;
		await runDefendEffects(m);
		recordFrame(`袭击任务【${mc.name}】`);
		return true;
	}

	async function chooseMission(uid: string) {
		if (replayMode.value) return;
		if (stage.value !== "play" || step.value !== "plan") return;
		if (isBusy.value) return;
		const m = missions.value.find((x) => x.uid === uid);
		if (!m) return;
		const mc = MISSION_BY_ID[m.cardId];
		if (!mc) return;
		const yes = await ask({
			eyebrow: "计划阶段 · 选择任务",
			title: `袭击【${mc.name}】？`,
			hint: `防御 ${mc.defense} · 胜利点 ${mc.vp} · 驻军 ${mc.garrison}。${mc.effect === "defend" ? "防御" : "解决"}效果：${mc.text}`,
			options: [
				{
					key: "yes",
					label: "确认袭击",
					detail: "翻开此任务的敌人并进入攻击阶段",
					image: missionImage(mc.id),
				},
				{
					key: "no",
					label: "再想想",
					detail: "留在计划阶段继续出牌",
				},
			],
		});
		if (yes !== "yes") return;
		await confirmMission(uid);
	}

	async function runDefendEffects(m: MissionInst) {
		const mc = MISSION_BY_ID[m.cardId];
		if (!mc || mc.effect !== "defend") return;
		if (ignoreMissionCard.value) {
			pushLog(`庇拉尔：忽略任务牌【${mc.name}】的防御效果`, "good");
			return;
		}
		switch (mc.trait) {
			case "trainStation":
				pushLog(
					"【摧毁车站】防御效果：本轮攻击阶段只有 1 张游击队牌可以现身",
					"bad",
				);
				break;
			case "stealSupplies":
				pushLog(
					"【窃取车站补给】防御效果：本轮攻击阶段游击队牌不能现身",
					"bad",
				);
				break;
			case "mayorHouse":
				pushLog(
					"【攻击市长的住宅】防御效果：此任务中的所有敌人 +1 防御值",
					"bad",
				);
				break;
			case "destroyBunker": {
				const cands = hand.value.filter((id) => !isSpyId(id));
				if (!cands.length) {
					pushLog("【摧毁碉堡】防御效果：手牌中没有可弃的游击队牌", "info");
					break;
				}
				const pick =
					cands.length === 1
						? cands[0]!
						: await chooseOption({
								eyebrow: "防御效果",
								title: "【摧毁碉堡】：弃掉 1 张手牌中的游击队牌",
								hint: "被弃掉的游击队牌进入隐匿弃牌堆（不能选间谍牌）。",
								options: cands.map((id) => ({
									key: id,
									label: MAQUIS_BY_ID[id]?.name ?? id,
									detail: "弃至隐匿弃牌堆",
									image: maquisImage(id),
								})),
							});
				removeOneFromHand(pick);
				hiddenDiscard.value.push(pick);
				pushLog(
					`【摧毁碉堡】防御：弃掉手牌中的【${nameOf(pick)}】`,
					"bad",
				);
				break;
			}
			case "crossroads": {
				if (!playArea.value.length) {
					pushLog("【防守十字路口】防御效果：场上没有游击队牌", "info");
					break;
				}
				const n = playArea.value.length;
				for (const p of playArea.value) hiddenDiscard.value.push(p.cardId);
				playArea.value = [];
				attackRevealedUsed.value = 0;
				pushLog(
					`【防守十字路口】防御：立刻弃掉在场全部 ${n} 张游击队牌`,
					"bad",
				);
				break;
			}
			default:
				break;
		}
	}

	function startTargetResolution() {
		if (replayMode.value) return;
		if (step.value !== "attack") return;
		if (isBusy.value) return;
		if (handMaquis.value.length) {
			pushLog("必须先打出手中全部游击队牌（间谍牌除外）", "warn");
			return;
		}
		attackRemaining.value = attackStrength.value;
		step.value = "targets";
		pushLog(
			`目标结算：本轮攻击强度 ${attackRemaining.value}`,
			"info",
		);
		recordFrame(`开始目标结算（攻击强度 ${attackRemaining.value}）`);
		checkAutoFinishTargets();
	}

	function checkAutoFinishTargets() {
		if (step.value !== "targets") return;
		if (canAffordAnyTarget.value) return;
		void finishTargets();
	}

	async function defeatTarget(kind: "mission" | "enemy", uid: string) {
		if (replayMode.value) return;
		if (step.value !== "targets" || resolvingTargets) return;
		const m = selectedMission.value;
		if (!m) return;
		const target = targetsView.value.find(
			(t) => t.kind === kind && t.uid === uid,
		);
		if (!target || !target.eligible) return;
		if (target.defense > attackRemaining.value) return;
		resolvingTargets = true;
		try {
			attackRemaining.value -= target.defense;
			if (kind === "enemy") {
				const idx = m.enemies.findIndex((e) => e.uid === uid);
				if (idx < 0) return;
				const [enemy] = m.enemies.splice(idx, 1);
				if (!enemy) return;
				const ec = ENEMY_BY_ID[enemy.typeId];
				if (shouldPurgeEnemy(enemy.typeId)) {
					scenarioStats.value.purgedEnemies.push(enemy.typeId);
					pushLog(
						`解决敌人【${ec?.name ?? "敌人"}】（防御 ${target.defense}），剩余攻击 ${attackRemaining.value}；剧本规则：将其移出游戏`,
						"good",
					);
				} else {
					enemyDiscard.value.push(enemy.typeId);
					pushLog(
						`解决敌人【${ec?.name ?? "敌人"}】（防御 ${target.defense}），剩余攻击 ${attackRemaining.value}`,
						"good",
					);
				}
				if (ec?.trait === "jailer") {
					const rec = takeRecruitRaw(1)[0];
					if (rec) {
						hiddenDiscard.value.push(rec);
						countRecruitToHidden(1);
						pushLog(
							`狱卒（解决效果）：从招募牌库抽到【${nameOf(rec)}】放入隐匿弃牌堆`,
							"good",
						);
					} else {
						pushLog("狱卒（解决效果）：招募牌库已空，无法抽牌", "info");
					}
				}
			} else {
				m.defeated = true;
				const mc = MISSION_BY_ID[m.cardId];
				pushLog(
					`解决任务【${mc?.name ?? "任务"}】（防御 ${target.defense}），剩余攻击 ${attackRemaining.value}`,
					"good",
				);
				if (!ignoreMissionCard.value) {
					await runMissionDefeat(m);
				} else if (mc?.effect === "defeat") {
					pushLog(`庇拉尔：忽略任务牌【${mc.name}】的解决效果`, "good");
				}
			}
			checkAutoFinishTargets();
			if (!isOver()) {
				recordFrame(
					kind === "enemy"
						? `解决敌人【${target.name}】`
						: `解决任务【${target.name}】`,
				);
			}
		} finally {
			resolvingTargets = false;
		}
	}

	async function runMissionDefeat(m: MissionInst) {
		const mc = MISSION_BY_ID[m.cardId];
		if (!mc) return;
		switch (mc.trait) {
			case "barracks": {
				const others = missions.value.filter((x) => x.uid !== m.uid);
				let placed = 0;
				for (const o of others) {
					const t = drawEnemy();
					if (!t) break;
					o.enemies.push(newEnemyInst(t, false));
					placed += 1;
				}
				pushLog(
					`摧毁兵营：为 ${placed} 个其他任务各添加 1 张暗置敌人`,
					"bad",
				);
				break;
			}
			case "ambush":
				recoveryDrawMod.value += 1;
				pushLog(
					`山谷伏击：恢复阶段多抽 1 张牌（当前恢复抽牌 ${recoveryDrawTotal.value} 张）`,
					"good",
				);
				break;
			case "crossBorder":
				recoveryDrawMod.value -= 1;
				pushLog(
					`跨过边境：恢复阶段少抽 1 张牌（当前恢复抽牌 ${recoveryDrawTotal.value} 张）`,
					"bad",
				);
				break;
			case "holdFarmhouse": {
				const hidden = playArea.value.filter(
					(p) => p.persona === "hidden",
				);
				if (!hidden.length) {
					pushLog("坚守农舍：场上没有隐匿游击队牌", "info");
					break;
				}
				const pick = hidden[Math.floor(rand() * hidden.length)]!;
				const idx = playArea.value.findIndex((p) => p.uid === pick.uid);
				if (idx >= 0) playArea.value.splice(idx, 1);
				pushLog(
					`坚守农舍：洗混在场隐匿游击队牌，将【${nameOf(pick.cardId)}】移出游戏`,
					"bad",
				);
				break;
			}
			case "retakeFarmhouse": {
				if (!exile.value.length) {
					pushLog("夺回农舍：现身弃牌堆没有牌", "info");
					break;
				}
				const key = await chooseOption({
					eyebrow: "夺回农舍 · 解决效果",
					title: "从现身弃牌堆选择 1 张牌",
					hint: "该牌将放入隐匿弃牌堆。",
					options: exile.value.map((id, i) => ({
						key: `x:${i}:${id}`,
						label: nameOf(id),
						image: maquisImage(id),
					})),
				});
				const idx = exile.value.findIndex(
					(_, i) => `x:${i}:${exile.value[i]}` === key,
				);
				if (idx >= 0) {
					const [cardId] = exile.value.splice(idx, 1);
					if (cardId) {
						hiddenDiscard.value.push(cardId);
						pushLog(
							`夺回农舍：将【${nameOf(cardId)}】从现身弃牌堆放入隐匿弃牌堆`,
							"good",
						);
					}
				}
				break;
			}
			case "jailbreak": {
				const rec = takeRecruitRaw(1)[0];
				if (rec) {
					hiddenDiscard.value.push(rec);
					countRecruitToHidden(1);
					pushLog(
						`冲破囚牢：从招募牌库抽到【${nameOf(rec)}】放入隐匿弃牌堆`,
						"good",
					);
				} else {
					pushLog("冲破囚牢：招募牌库已空，无法抽牌", "info");
				}
				break;
			}
			case "hqCivilians": {
				const n = m.enemies.length;
				pushLog(
					`【${mc.name}】解决效果：${n} 张敌人未被解决 → 抽 ${n} 张平民牌`,
					"bad",
				);
				drawCivilians(n);
				break;
			}
			case "policeStation": {
				const cards = takeHiddenRaw(3);
				if (!cards.length) {
					pushLog("攻击警察局：隐匿牌库无牌可看", "info");
					break;
				}
				const spies = cards.filter((id) => isSpyId(id));
				const others = cards.filter((id) => !isSpyId(id));
				for (const id of others) hiddenDiscard.value.push(id);
				hiddenDeck.value = [...spies, ...hiddenDeck.value];
				pushLog(
					`攻击警察局：查看牌库顶 ${cards.length} 张，将 ${spies.length} 张间谍放回牌库顶，弃掉其余 ${others.length} 张`,
					"good",
				);
				break;
			}
			case "scoutPass": {
				const cands = missions.value.filter(
					(x) =>
						x.uid !== m.uid &&
						x.enemies.some((e) => !e.faceUp),
				);
				if (!cands.length) {
					pushLog("侦查山口：没有可翻开的暗置敌人", "info");
					break;
				}
				const key = await chooseOption({
					eyebrow: "侦查山口 · 解决效果",
					title: "选择一个任务：翻开其中全部敌人",
					options: cands.map((x) => ({
						key: x.uid,
						label: MISSION_BY_ID[x.cardId]?.name ?? "任务",
						detail: `暗置敌人 ${x.enemies.filter((e) => !e.faceUp).length} 张`,
						image: missionImage(x.cardId),
					})),
				});
				const target = missions.value.find((x) => x.uid === key);
				if (target) {
					let n = 0;
					for (const e of target.enemies) {
						if (!e.faceUp) {
							e.faceUp = true;
							n += 1;
						}
					}
					pushLog(
						`侦查山口：翻开【${MISSION_BY_ID[target.cardId]?.name ?? "任务"}】的 ${n} 张敌人`,
						"info",
					);
				}
				break;
			}
			case "retreatCave":
				addNewSpy("隐匿弃牌堆");
				break;
			case "interceptCommander": {
				const spiesInHand = hand.value.filter((id) => isSpyId(id));
				if (!spiesInHand.length) {
					pushLog("拦截指挥官：手牌中没有间谍牌可移出游戏", "info");
					break;
				}
				const spyId = spiesInHand[0]!;
				removeOneFromHand(spyId);
				pushLog("拦截指挥官：将手牌中的 1 张间谍牌移出游戏", "good");
				break;
			}
			case "railroadBridge": {
				const others = missions.value.filter(
					(x) => x.uid !== m.uid && x.enemies.length > 0,
				);
				if (!others.length) {
					pushLog("摧毁铁路桥：其他任务没有敌人可弃", "info");
					break;
				}
				const mKey = await chooseOption({
					eyebrow: "摧毁铁路桥 · 解决效果",
					title: "选择另一个任务",
					hint: "从该任务中弃掉 1 张敌人牌（不触发解决效果）。",
					options: others.map((x) => ({
						key: x.uid,
						label: MISSION_BY_ID[x.cardId]?.name ?? "任务",
						detail: `敌人 ${x.enemies.length} 张`,
						image: missionImage(x.cardId),
					})),
				});
				const target = missions.value.find((x) => x.uid === mKey);
				if (!target) break;
				const eKey = await chooseOption({
					eyebrow: "摧毁铁路桥 · 解决效果",
					title: "选择要弃掉的敌人",
					options: target.enemies.map((e) => {
						const ec = ENEMY_BY_ID[e.typeId];
						return {
							key: e.uid,
							label: ec?.name ?? "敌人",
							detail: e.faceUp ? `防御 ${ec?.defense ?? 0}` : "暗置",
							image: e.faceUp
								? enemyImage(e.typeId)
								: "/resist/backs/back-enemy.webp",
						};
					}),
				});
				const idx = target.enemies.findIndex((e) => e.uid === eKey);
				if (idx >= 0) {
					const [removed] = target.enemies.splice(idx, 1);
					if (removed) {
						enemyDiscard.value.push(removed.typeId);
						pushLog(
							`摧毁铁路桥：从【${MISSION_BY_ID[target.cardId]?.name ?? "任务"}】弃掉敌人【${nameOf(removed.typeId)}】`,
							"good",
						);
					}
				}
				break;
			}
			case "supplyConvoy": {
				const others = missions.value.filter(
					(x) => x.uid !== m.uid && x.enemies.length > 0,
				);
				if (!others.length) {
					pushLog("摧毁补给车队：其他任务没有敌人可弃", "info");
					break;
				}
				for (const target of others) {
					if (!target.enemies.length) continue;
					const eKey = await chooseOption({
						eyebrow: "摧毁补给车队 · 解决效果",
						title: `从【${MISSION_BY_ID[target.cardId]?.name ?? "任务"}】弃掉 1 张敌人`,
						options: target.enemies.map((e) => {
							const ec = ENEMY_BY_ID[e.typeId];
							return {
								key: e.uid,
								label: ec?.name ?? "敌人",
								detail: e.faceUp
									? `防御 ${ec?.defense ?? 0}`
									: "暗置",
								image: e.faceUp
									? enemyImage(e.typeId)
									: "/resist/backs/back-enemy.webp",
							};
						}),
					});
					const idx = target.enemies.findIndex((e) => e.uid === eKey);
					if (idx >= 0) {
						const [removed] = target.enemies.splice(idx, 1);
						if (removed) {
							enemyDiscard.value.push(removed.typeId);
							pushLog(
								`摧毁补给车队：从【${MISSION_BY_ID[target.cardId]?.name ?? "任务"}】弃掉敌人【${nameOf(removed.typeId)}】`,
								"good",
							);
						}
					}
				}
				break;
			}
			default:
				break;
		}
	}

	async function runEnemySurvive(e: EnemyInst, m: MissionInst) {
		const ec = ENEMY_BY_ID[e.typeId];
		if (!ec || ec.effect !== "survive") return;
		switch (ec.trait) {
			case "radio": {
				const others = missions.value.filter(
					(x) => x.uid !== m.uid && !x.defeated,
				);
				let placed = 0;
				for (const o of others) {
					const t = drawEnemy();
					if (!t) break;
					o.enemies.push(newEnemyInst(t, false));
					placed += 1;
				}
				pushLog(
					`发报员（存活效果）：在 ${placed} 个其他任务各放置 1 张暗置敌人`,
					placed ? "bad" : "info",
				);
				break;
			}
			case "elite":
				pushLog("精锐部队（存活效果）：从平民牌库抽 1 张牌放入墓地", "bad");
				drawCivilians(1);
				break;
			case "soldier": {
				const hidden = playArea.value.filter(
					(p) => p.persona === "hidden",
				);
				if (!hidden.length) {
					pushLog("士兵（存活效果）：场上没有隐匿游击队牌", "info");
					break;
				}
				const pick = hidden[Math.floor(rand() * hidden.length)]!;
				const idx = playArea.value.findIndex((p) => p.uid === pick.uid);
				if (idx >= 0) playArea.value.splice(idx, 1);
				pushLog(
					`士兵（存活效果）：将隐匿游击队【${nameOf(pick.cardId)}】移出游戏`,
					"bad",
				);
				break;
			}
			case "agent":
				addNewSpy("隐匿弃牌堆");
				break;
			default:
				break;
		}
	}

	async function finishTargets() {
		if (replayMode.value) return;
		if (step.value !== "targets") return;
		step.value = "aftermath";
		const m = selectedMission.value;
		if (!m) {
			selectedUid.value = null;
			step.value = "plan";
			return;
		}
		const mc = MISSION_BY_ID[m.cardId];
		if (m.enemies.length) {
			pushLog(
				`未被解决的敌人 ${m.enemies.length} 张：依次结算存活效果`,
				"bad",
			);
			for (const e of [...m.enemies]) {
				if (isOver()) break;
				await runEnemySurvive(e, m);
			}
		}
		if (isOver()) return;
		for (const e of m.enemies) enemyDiscard.value.push(e.typeId);
		m.enemies = [];

		// 后果阶段 A：检查平民伤亡
		if (civiliansLost.value >= 5) {
			lose("civilians");
			return;
		}
		if (scenarioId.value === "s2" && civiliansLost.value >= 1) {
			lose("civilians");
			return;
		}

		// 后果阶段 B：任务结果
		if (m.defeated) {
			missions.value = missions.value.filter((x) => x.uid !== m.uid);
			solvedMissions.value.push(m.cardId);
			pushLog(
				`任务【${mc?.name ?? "任务"}】成功！胜利点 +${mc?.vp ?? 0}（已解决 ${solvedMissions.value.length} 个任务，累计 ${victoryPoints.value} 点）`,
				"good",
			);
			if (missionDeck.value.length) {
				const nextId = missionDeck.value.shift()!;
				const nm: MissionInst = {
					uid: nextUid("ms"),
					cardId: nextId,
					enemies: [],
				};
				const nmc = MISSION_BY_ID[nextId];
				if (nmc) placeGarrison(nm, nmc.garrison);
				missions.value.push(nm);
				pushLog(
					`补入新任务：【${nmc?.name ?? "任务"}】（驻军 ${nmc?.garrison ?? 0}）`,
					"info",
				);
			} else {
				pushLog("任务牌库已空，不再补充新任务", "info");
			}
		} else {
			missions.value = missions.value.filter((x) => x.uid !== m.uid);
			failedMissions.value.push(m.cardId);
			pushLog(
				`任务【${mc?.name ?? "任务"}】未能完成（累计失败 ${failedMissions.value.length} / 2）`,
				"bad",
			);
			// 剧本专属失败条件：指定任务失败 / 历史剧本任意失败
			if (
				scenarioId.value === "s2" &&
				S2_DESIGNATED.includes(m.cardId)
			) {
				lose(
					"designated",
					`抵抗失败：指定任务【${mc?.name ?? "任务"}】未能完成`,
				);
				return;
			}
			if (scenarioId.value === "s8" && m.cardId === S8_HQ) {
				lose(
					"designated",
					`抵抗失败：任务【${mc?.name ?? "任务"}】未能完成`,
				);
				return;
			}
			if (isHistorical()) {
				lose(
					"missions",
					`抵抗失败：任务【${mc?.name ?? "任务"}】未能完成（任意任务失败即告失败）`,
				);
				return;
			}
			if (failedMissions.value.length >= 2) {
				lose("missions");
				return;
			}
		}
		selectedUid.value = null;

		if (!scenarioId.value) {
			if (solvedMissions.value.length >= totalMissions.value) {
				finishGame("epic");
				return;
			}
			if (!missions.value.length) {
				pushLog("已无可用任务，必须结束抵抗", "info");
				finishGame();
				return;
			}
		} else {
			const win = checkScenarioWin();
			if (win) {
				finishScenarioWin(win.note);
				return;
			}
			if (!missions.value.length) {
				pushLog("任务耗尽：所有任务均已处理，未达成剧本胜利条件", "bad");
				lose("exhausted");
				return;
			}
		}

		recordFrame(
			`后果阶段：任务【${mc?.name ?? "任务"}】${m.defeated ? "完成" : "未完成"}`,
		);
		await promptAftermathChoice();
	}

	/** 后果阶段抉择：继续抵抗或收手结算（读取存档后如停留在后果阶段也会重新询问） */
	async function promptAftermathChoice() {
		if (step.value === "over" || replayMode.value) return;
		const scenarioTip = scenarioId.value
			? "剧本模式：收手时若未达成剧本胜利条件将判为失败。"
			: "";
		const choice = await ask({
			eyebrow: "后果阶段 · 抉择",
			title: "继续抵抗，还是就此收手？",
			hint: `已解决 ${solvedMissions.value.length} 个任务 · ${victoryPoints.value} 胜利点 · 任务失败 ${failedMissions.value.length}/2 · 平民伤亡 ${civiliansLost.value}/5。继续将进入恢复阶段并迎接下一轮；收手则按当前局面结算。${scenarioTip}`,
			options: [
				{
					key: "continue",
					label: "继续抵抗",
					detail: `清理场上卡牌并抽 ${recoveryDrawTotal.value} 张新手牌，进入下一轮`,
				},
				{
					key: "end",
					label: "结束抵抗并结算",
					detail: scenarioId.value
						? "若已达成剧本胜利条件则胜利，否则判为失败"
						: `以当前 ${victoryPoints.value} 胜利点结算`,
				},
			],
		});
		if (choice === "end") {
			finishGame();
			return;
		}
		runRecovery();
	}

	function runRecovery() {
		if (step.value === "over") return;
		const revealedPlayed = playArea.value.filter(
			(p) => p.persona === "revealed",
		);
		const hiddenPlayed = playArea.value.filter(
			(p) => p.persona === "hidden",
		);
		for (const p of revealedPlayed) exile.value.push(p.cardId);
		for (const p of hiddenPlayed) hiddenDiscard.value.push(p.cardId);
		playArea.value = [];

		const spies = hand.value.filter((id) => isSpyId(id));
		for (const id of spies) hiddenDiscard.value.push(id);
		hand.value = [];

		pushLog(
			`恢复阶段：${revealedPlayed.length} 张现身游击队进入现身弃牌堆（流放），${hiddenPlayed.length} 张隐匿游击队与 ${spies.length} 张手牌间谍进入隐匿弃牌堆`,
			"info",
		);

		selectedUid.value = null;
		ignoreMissionCard.value = false;
		missionDefHalved.value = false;
		attackRevealedUsed.value = 0;
		attackRemaining.value = 0;

		drawHiddenToHand(recoveryDrawTotal.value);
		if (hand.value.length > 0 && hand.value.every((id) => isSpyId(id))) {
			lose("spies");
			return;
		}
		round.value += 1;
		step.value = "plan";
		pushLog(`—— 第 ${round.value} 回合 · 计划阶段 ——`, "info");
		recordFrame(`恢复阶段结束 · 进入第 ${round.value} 回合`);
	}

	/* ---------------------------------------------------------- 胜负结算 */

	/** 剧本胜利条件判定（在每轮任务结果结算后调用） */
	function checkScenarioWin(): { note: string } | null {
		const sid = scenarioId.value;
		if (!sid) return null;
		const solved = solvedMissions.value;
		const purged = scenarioStats.value.purgedEnemies;
		switch (sid) {
			case "s1":
				return solved.length >= 5
					? {
							note: `已完成 ${solved.length} 个任务（胜利条件：完成 5 个任务）`,
						}
					: null;
			case "s2": {
				const designatedDone = S2_DESIGNATED.every((id) =>
					solved.includes(id),
				);
				const elitesDone = ELITE_IDS.every((id) => purged.includes(id));
				return designatedDone && elitesDone
					? {
							note: "3 张指定任务全部完成，4 支精锐部队均已解决并移出游戏",
						}
					: null;
			}
			case "s3": {
				const sum = solved.reduce(
					(acc, id) => acc + (MISSION_BY_ID[id]?.defense ?? 0),
					0,
				);
				return sum >= 35
					? { note: `已完成任务的防御值总和达到 ${sum}（需 35）` }
					: null;
			}
			case "s4":
				return scenarioStats.value.enemyReshuffles >= 2
					? {
							note: `敌人牌库已洗混 ${scenarioStats.value.enemyReshuffles} 次（需 2 次）`,
						}
					: null;
			case "s5": {
				const n = purgedCount((_id, d) => d === 3 || d === 4);
				return n >= 5
					? {
							note: `已击败并移出 ${n} 张防御 3 或 4 的敌人（需 5 张）`,
						}
					: null;
			}
			case "s6":
				return solved.length >= 5 &&
					scenarioStats.value.recruitToHidden >= 3
					? {
							note: `已完成 ${solved.length} 个任务，并从招募牌库转化 ${scenarioStats.value.recruitToHidden} 张游击队员`,
						}
					: null;
			case "s7": {
				const agentsDone = AGENT_IDS.every((id) => purged.includes(id));
				const noSpies =
					!hiddenDeck.value.some((id) => isSpyId(id)) &&
					!hiddenDiscard.value.some((id) => isSpyId(id)) &&
					!hand.value.some((id) => isSpyId(id));
				return agentsDone && noSpies
					? {
							note: "4 名特工头目均已解决并移出游戏，隐匿牌库 / 弃牌堆与手牌中已无间谍牌",
						}
					: null;
			}
			case "s8": {
				const hqDone = solved.includes(S8_HQ);
				const n = purgedCount(
					(_id, _d, t) =>
						t === "soldier" || t === "sentry" || t === "veteran",
				);
				return hqDone && n >= 10
					? {
							note: `已攻破弗朗奇总部，并移出 ${n} 张士兵 / 哨兵 / 老兵（需 10 张）`,
						}
					: null;
			}
			case "h1":
				return solved.length >= 6
					? { note: "已完成全部 6 个任务" }
					: null;
			case "h2":
			case "h3":
				return solved.length >= 5
					? { note: "已完成全部 5 个任务" }
					: null;
			default:
				return null;
		}
	}

	function finishScenarioWin(note: string) {
		if (step.value === "over") return;
		const sid = scenarioId.value;
		if (!sid) return;
		step.value = "over";
		selectedUid.value = null;
		const def = SCENARIO_BY_ID[sid];
		const res: GameResult = {
			outcome: "scenario-win",
			label: `${def.kind === "historical" ? "历史剧本通关" : "剧本胜利"}：${def.title}`,
			vp: victoryPoints.value,
			solved: solvedMissions.value.length,
			rounds: round.value,
			totalMissions: totalMissions.value,
			scenarioId: sid,
			win: true,
			note,
		};
		result.value = res;
		if (def.kind === "historical") {
			campaign.markCleared(sid);
			if (sid === "h3") {
				pushLog("历史战役：三段历史剧本全部通关，战役胜利！", "good");
			}
		}
		pushLog(`达成${def.code}胜利条件：${note}`, "good");
		finalizeGame(res);
	}

	function addRecord(res: GameResult): ResistRecord {
		return recordStore.add({
			id: `r-${Date.now()}-${Math.floor(Math.random() * 9999)}`,
			time: Date.now(),
			outcome: res.outcome,
			label: res.label,
			vp: res.vp,
			solved: res.solved,
			failed: failedMissions.value.length,
			civilians: civiliansLost.value,
			rounds: res.rounds,
			mode: mode.value,
			scenarioId: res.scenarioId ?? scenarioId.value,
			win: res.outcome !== "defeat",
			totalMissions: res.totalMissions,
			note: res.note,
		});
	}

	/** 结算收尾：写入最终帧与对局记录，清掉进行中的存档 */
	function finalizeGame(res: GameResult) {
		pushFrame(`结算：${res.label}`);
		const rec = addRecord(res);
		lastRecord = rec;
		clearSave();
	}

	function finishGame(forceOutcome?: "epic") {
		if (step.value === "over") return;
		if (replayMode.value) return;
		// 剧本模式：按剧本胜利条件结算；主动收手但未达成条件判为失败
		if (scenarioId.value) {
			const win = checkScenarioWin();
			if (win) {
				finishScenarioWin(win.note);
				return;
			}
			step.value = "over";
			selectedUid.value = null;
			const def = SCENARIO_BY_ID[scenarioId.value];
			const res: GameResult = {
				outcome: "defeat",
				label: `抵抗失败：未达成${def.code}胜利条件`,
				vp: victoryPoints.value,
				solved: solvedMissions.value.length,
				rounds: round.value,
				totalMissions: totalMissions.value,
				reason: "scenario",
				scenarioId: scenarioId.value,
				win: false,
				note: `胜利条件：${def.win}`,
			};
			result.value = res;
			pushLog(res.label, "bad");
			finalizeGame(res);
			return;
		}
		step.value = "over";
		selectedUid.value = null;
		const vp = victoryPoints.value;
		const solved = solvedMissions.value.length;
		let outcome: Outcome;
		let label: string;
		if (forceOutcome === "epic" || solved >= totalMissions.value) {
			outcome = "epic";
			label = "史诗胜利";
		} else if (vp >= 22) {
			outcome = "major";
			label = "重大胜利";
		} else if (vp >= 19) {
			outcome = "victory";
			label = "胜利";
		} else if (vp >= 15) {
			outcome = "minor";
			label = "小胜";
		} else {
			outcome = "draw";
			label = "平局";
		}
		const res: GameResult = {
			outcome,
			label,
			vp,
			solved,
			rounds: round.value,
			totalMissions: totalMissions.value,
		};
		result.value = res;
		pushLog(
			`抵抗结束：${label}（已解决 ${solved} 个任务，${vp} 胜利点）`,
			outcome === "draw" ? "info" : "good",
		);
		finalizeGame(res);
	}

	function lose(reason: LoseReason, labelOverride?: string) {
		if (step.value === "over") return;
		if (replayMode.value) return;
		step.value = "over";
		selectedUid.value = null;
		const base: Record<LoseReason, string> = {
			civilians:
				scenarioId.value === "s2"
					? "抵抗失败：损失平民（平民零容忍）"
					: "抵抗失败：平民伤亡达到 5",
			missions:
				failedMissions.value.length >= 2
					? "抵抗失败：累计失败 2 个任务"
					: "抵抗失败：任意任务失败即告失败",
			spies: "抵抗失败：抽到的手牌全是间谍",
			designated: "抵抗失败：指定任务未能完成",
			exhausted: "抵抗失败：任务耗尽，未达成剧本胜利条件",
			scenario: "抵抗失败：未达成剧本胜利条件",
		};
		const label = labelOverride ?? base[reason];
		const res: GameResult = {
			outcome: "defeat",
			label,
			vp: victoryPoints.value,
			solved: solvedMissions.value.length,
			rounds: round.value,
			totalMissions: totalMissions.value,
			reason,
			...(scenarioId.value
				? { scenarioId: scenarioId.value, win: false }
				: {}),
		};
		result.value = res;
		pushLog(label, "bad");
		finalizeGame(res);
	}

	/* ---------------------------------------------------------- 快照 / 存档 / 回放 */

	/** 捕获当前完整状态（含日志），用于存档 / 回放 */
	function snapshotData(): ResistState {
		return {
			stage: stage.value,
			mode: mode.value,
			scenarioId: scenarioId.value,
			draft: draft.value
				? {
						pairs: draft.value.pairs.map((p) => [...p]),
						index: draft.value.index,
						hidden: [...draft.value.hidden],
						recruit: [...draft.value.recruit],
					}
				: null,
			pick: pick.value
				? {
						phase: pick.value.phase,
						pool: [...pick.value.pool],
						hidden: [...pick.value.hidden],
						recruit: [...pick.value.recruit],
					}
				: null,
			round: round.value,
			step: step.value,
			hiddenDeck: [...hiddenDeck.value],
			hiddenDiscard: [...hiddenDiscard.value],
			recruitDeck: [...recruitDeck.value],
			exile: [...exile.value],
			hand: [...hand.value],
			playArea: playArea.value.map((p) => ({ ...p })),
			spyReserve: [...spyReserve.value],
			missions: missions.value.map((m) => ({
				uid: m.uid,
				cardId: m.cardId,
				...(m.defeated ? { defeated: true } : {}),
				enemies: m.enemies.map((e) => ({ ...e })),
			})),
			solvedMissions: [...solvedMissions.value],
			failedMissions: [...failedMissions.value],
			missionDeck: [...missionDeck.value],
			enemyDeck: [...enemyDeck.value],
			enemyDiscard: [...enemyDiscard.value],
			civilianDeck: [...civilianDeck.value],
			graveyard: [...graveyard.value],
			selectedUid: selectedUid.value,
			ignoreMissionCard: ignoreMissionCard.value,
			missionDefHalved: missionDefHalved.value,
			attackRevealedUsed: attackRevealedUsed.value,
			recoveryDrawMod: recoveryDrawMod.value,
			attackRemaining: attackRemaining.value,
			result: result.value ? { ...result.value } : null,
			totalMissions: totalMissions.value,
			scenarioStats: {
				purgedEnemies: [...scenarioStats.value.purgedEnemies],
				enemyReshuffles: scenarioStats.value.enemyReshuffles,
				recruitToHidden: scenarioStats.value.recruitToHidden,
			},
			rngSeed,
			rngState: rng.getState(),
			uidSeq,
			log: log.value.map((e) => ({ ...e })),
		};
	}

	/** 捕获回放帧状态（去掉逐帧重复的日志） */
	function captureFrameState(): ResistFrameState {
		const { log: _log, ...rest } = snapshotData();
		return rest;
	}

	/** 把一份状态应用到当前 store（深拷贝，避免后续修改污染快照） */
	function applyState(state: ResistState, logEntries?: LogEntry[]) {
		const s = JSON.parse(JSON.stringify(state)) as ResistState;
		stage.value = s.stage;
		mode.value = s.mode ?? "standard";
		scenarioId.value = s.scenarioId ?? null;
		draft.value = s.draft ?? null;
		pick.value = s.pick ?? null;
		round.value = s.round ?? 1;
		step.value = s.step ?? "plan";
		hiddenDeck.value = s.hiddenDeck ?? [];
		hiddenDiscard.value = s.hiddenDiscard ?? [];
		recruitDeck.value = s.recruitDeck ?? [];
		exile.value = s.exile ?? [];
		hand.value = s.hand ?? [];
		playArea.value = s.playArea ?? [];
		spyReserve.value = s.spyReserve ?? [];
		missions.value = s.missions ?? [];
		solvedMissions.value = s.solvedMissions ?? [];
		failedMissions.value = s.failedMissions ?? [];
		missionDeck.value = s.missionDeck ?? [];
		enemyDeck.value = s.enemyDeck ?? [];
		enemyDiscard.value = s.enemyDiscard ?? [];
		civilianDeck.value = s.civilianDeck ?? [];
		graveyard.value = s.graveyard ?? [];
		selectedUid.value = s.selectedUid ?? null;
		ignoreMissionCard.value = !!s.ignoreMissionCard;
		missionDefHalved.value = !!s.missionDefHalved;
		attackRevealedUsed.value = s.attackRevealedUsed ?? 0;
		recoveryDrawMod.value = s.recoveryDrawMod ?? 0;
		attackRemaining.value = s.attackRemaining ?? 0;
		result.value = s.result ?? null;
		totalMissions.value = s.totalMissions ?? DEFAULT_TOTAL_MISSIONS;
		scenarioStats.value = s.scenarioStats
			? {
					purgedEnemies: [...s.scenarioStats.purgedEnemies],
					enemyReshuffles: s.scenarioStats.enemyReshuffles,
					recruitToHidden: s.scenarioStats.recruitToHidden,
				}
			: { purgedEnemies: [], enemyReshuffles: 0, recruitToHidden: 0 };
		rngSeed = s.rngSeed ?? 0;
		rng = makeStatefulRng(rngSeed);
		rng.setState(s.rngState ?? rngSeed);
		uidSeq = s.uidSeq ?? 0;
		const logs = logEntries ?? s.log ?? [];
		log.value = logs.map((e) => ({ ...e }));
		pendingPrompt.value = null;
		promptResolver = null;
		pendingTopLook.value = null;
		topLookResolver = null;
		resolvingTargets = false;
	}

	/** 写入一帧回放（不做存档） */
	function pushFrame(label: string) {
		if (replayMode.value) return;
		if (stage.value === "setup") return;
		const state = captureFrameState();
		const sig = JSON.stringify(state);
		if (sig === frameSig) return;
		frameSig = sig;
		replayFrames.value.push({ label, state, logLen: log.value.length });
		if (replayFrames.value.length > MAX_REPLAY_FRAMES) {
			replayFrames.value.splice(
				1,
				replayFrames.value.length - MAX_REPLAY_FRAMES,
			);
		}
	}

	/** 记录一帧回放并自动存档 */
	function recordFrame(label: string) {
		if (replayMode.value) return;
		pushFrame(label);
		save();
	}

	/** 自动存档：把当前局面写入本地，退出后可在开局页继续 */
	function save() {
		if (replayMode.value) return;
		if (stage.value === "setup") return;
		if (result.value !== null) return;
		try {
			if (typeof localStorage === "undefined") return;
			const savedAt = Date.now();
			localStorage.setItem(
				SAVE_KEY,
				JSON.stringify({
					version: SAVE_VERSION,
					savedAt,
					state: snapshotData(),
				}),
			);
			saveMeta.value = { savedAt };
		} catch {
			/* 忽略存储配额等异常 */
		}
	}

	function hasSave(): boolean {
		return saveMeta.value !== null;
	}

	function clearSave() {
		try {
			if (typeof localStorage !== "undefined") {
				localStorage.removeItem(SAVE_KEY);
			}
		} catch {
			/* 忽略 */
		}
		saveMeta.value = null;
	}

	/** 读取存档继续对局 */
	function load(): boolean {
		try {
			if (typeof localStorage === "undefined") return false;
			const raw = localStorage.getItem(SAVE_KEY);
			if (!raw) return false;
			const data = JSON.parse(raw);
			if (data?.version !== SAVE_VERSION || !data.state) return false;
			const state = data.state as ResistState;
			if (state.stage === "setup") return false;
			replayMode.value = false;
			replayFrames.value = [];
			replayIndex.value = 0;
			replayLog = [];
			lastRecord = null;
			frameSig = "";
			applyState(state);
			pushLog("读取存档，继续上次的对局", "info");
			replayFrames.value = [
				{
					label: "读取存档",
					state: captureFrameState(),
					logLen: log.value.length,
				},
			];
			frameSig = JSON.stringify(replayFrames.value[0]!.state);
			saveMeta.value = { savedAt: Number(data.savedAt) || Date.now() };
			// 存档若停在后果阶段抉择：重新弹出「继续抵抗 / 收手」
			if (
				stage.value === "play" &&
				step.value === "aftermath" &&
				result.value === null
			) {
				void promptAftermathChoice();
			}
			return true;
		} catch {
			return false;
		}
	}

	/** 导出本局回放（每步完整状态快照 + 最终日志） */
	function exportReplay(): ResistReplay | null {
		if (!replayFrames.value.length) return null;
		return {
			version: 1,
			savedAt: Date.now(),
			scenarioId: scenarioId.value,
			log: log.value.map((e) => ({ ...e })),
			frames: replayFrames.value.map((f) => ({
				label: f.label,
				logLen: f.logLen,
				state: JSON.parse(JSON.stringify(f.state)) as ResistFrameState,
			})),
		};
	}

	/** 写入对局记录前抽稀过长的回放，控制本地存储体积 */
	function compactReplay(replay: ResistReplay): ResistReplay {
		const frames = replay.frames;
		if (frames.length <= MAX_RECORD_FRAMES) return replay;
		const out: ResistReplayFrame[] = [];
		const step = frames.length / MAX_RECORD_FRAMES;
		for (let i = 0; i < MAX_RECORD_FRAMES; i++) {
			out.push(frames[Math.floor(i * step)]!);
		}
		const last = frames[frames.length - 1]!;
		if (out[out.length - 1] !== last) out.push(last);
		replay.frames = out;
		return replay;
	}

	/** 结算弹窗：把本局回放写入刚产生的对局记录 */
	function saveReplayToLastRecord(): boolean {
		const target = lastRecord;
		if (!target) return false;
		if (target.replay) return true;
		const replay = exportReplay();
		if (!replay || replay.frames.length === 0) return false;
		target.replay = compactReplay(replay);
		return true;
	}

	/** 进入回放：直接读取记录中保存的快照帧 */
	function startReplay(replay: ResistReplay): boolean {
		if (
			!replay ||
			replay.version !== 1 ||
			!Array.isArray(replay.frames) ||
			replay.frames.length === 0
		) {
			return false;
		}
		replayMode.value = true;
		replayLog = Array.isArray(replay.log)
			? replay.log.map((e) => ({ ...e }))
			: [];
		replayFrames.value = replay.frames.map((f) => ({
			label: f.label,
			logLen: f.logLen ?? 0,
			state: JSON.parse(JSON.stringify(f.state)) as ResistFrameState,
		}));
		replayIndex.value = 0;
		frameSig = "";
		showReplayFrame(0);
		return true;
	}

	function showReplayFrame(index: number) {
		const frames = replayFrames.value;
		if (!frames.length) return;
		const i = Math.max(0, Math.min(index, frames.length - 1));
		replayIndex.value = i;
		const f = frames[i]!;
		const state: ResistState = {
			...(JSON.parse(JSON.stringify(f.state)) as ResistFrameState),
			log: [],
		};
		const logSlice = replayLog.slice(
			0,
			Math.min(f.logLen, replayLog.length),
		);
		applyState(state, logSlice);
	}

	function stepReplay(delta: number) {
		showReplayFrame(replayIndex.value + delta);
	}

	function exitReplay() {
		replayMode.value = false;
		replayFrames.value = [];
		replayIndex.value = 0;
		replayLog = [];
		resetAll();
	}

	/* ---------------------------------------------------------- 开局 / 设置 */

	function newSeed(): number {
		return (
			(Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>>
			0
		);
	}

	function initRng(seed: number) {
		rngSeed = seed >>> 0;
		rng = makeStatefulRng(rngSeed);
	}

	function modeText(m: GameMode): string {
		return m === "draft"
			? "征召选秀"
			: m === "selfpick"
				? "自选组牌 10+10"
				: "标准分配";
	}

	function resetAll() {
		stage.value = "setup";
		mode.value = "standard";
		scenarioId.value = null;
		draft.value = null;
		pick.value = null;
		scenarioStats.value = {
			purgedEnemies: [],
			enemyReshuffles: 0,
			recruitToHidden: 0,
		};
		totalMissions.value = DEFAULT_TOTAL_MISSIONS;
		round.value = 1;
		step.value = "plan";
		hiddenDeck.value = [];
		hiddenDiscard.value = [];
		recruitDeck.value = [];
		exile.value = [];
		hand.value = [];
		playArea.value = [];
		spyReserve.value = [];
		missions.value = [];
		solvedMissions.value = [];
		failedMissions.value = [];
		missionDeck.value = [];
		enemyDeck.value = [];
		enemyDiscard.value = [];
		civilianDeck.value = [];
		graveyard.value = [];
		selectedUid.value = null;
		ignoreMissionCard.value = false;
		missionDefHalved.value = false;
		attackRevealedUsed.value = 0;
		recoveryDrawMod.value = 0;
		attackRemaining.value = 0;
		result.value = null;
		log.value = [];
		pendingPrompt.value = null;
		promptResolver = null;
		pendingTopLook.value = null;
		topLookResolver = null;
		resolvingTargets = false;
		replayFrames.value = [];
		replayIndex.value = 0;
		replayMode.value = false;
		replayLog = [];
		frameSig = "";
		lastRecord = null;
	}

	/** 开始新对局的公共重置（清空局面并换新随机种子） */
	function beginNewGame() {
		resetAll();
		initRng(newSeed());
		uidSeq = 0;
	}

	function startGame(gameMode: "standard" | "draft") {
		beginNewGame();
		mode.value = gameMode;
		scenarioId.value = null;
		totalMissions.value = DEFAULT_TOTAL_MISSIONS;
		const deck = shuffle(MAQUIS.map((m) => m.id));
		if (gameMode === "draft") {
			const pairs: string[][] = [];
			for (let i = 0; i < deck.length; i += 2) {
				pairs.push([deck[i]!, deck[i + 1]!]);
			}
			draft.value = { pairs, index: 0, hidden: [], recruit: [] };
			stage.value = "draft";
			save();
			return;
		}
		completeSetup(deck.slice(0, 12), deck.slice(12));
	}

	/**
	 * 以指定剧本开局。
	 * @param id 剧本 id（s1–s8 / h1–h3）
	 * @param gameMode 组牌方式；剧本 5 固定为自选 10+10（selfpick）
	 */
	function startScenario(
		id: ScenarioId,
		gameMode: GameMode = "standard",
	): boolean {
		const def = SCENARIO_BY_ID[id];
		if (!def) return false;
		if (def.requires && !campaign.isCleared(def.requires)) {
			return false;
		}
		beginNewGame();
		scenarioId.value = id;
		const useMode: GameMode =
			def.startMode === "selfpick" || gameMode === "selfpick"
				? "selfpick"
				: gameMode;
		mode.value = useMode;
		if (useMode === "selfpick") {
			pick.value = {
				phase: "hidden",
				pool: shuffle(MAQUIS.map((m) => m.id)),
				hidden: [],
				recruit: [],
			};
			stage.value = "pick";
			pushLog(
				`【${def.code} · ${def.title}】自选组牌：从 24 名游击队员中先选 10 名进入隐匿牌库，再选 10 名进入招募牌库（余 4 名不用）`,
				"info",
			);
			save();
			return true;
		}
		const deck = shuffle(MAQUIS.map((m) => m.id));
		if (useMode === "draft") {
			const pairs: string[][] = [];
			for (let i = 0; i < deck.length; i += 2) {
				pairs.push([deck[i]!, deck[i + 1]!]);
			}
			draft.value = { pairs, index: 0, hidden: [], recruit: [] };
			stage.value = "draft";
			save();
			return true;
		}
		completeSetup(deck.slice(0, 12), deck.slice(12));
		return true;
	}

	function pickDraft(cardId: string) {
		if (replayMode.value) return;
		const d = draft.value;
		if (!d || stage.value !== "draft") return;
		const pair = d.pairs[d.index];
		if (!pair) return;
		const [a, b] = pair;
		if (cardId !== a && cardId !== b) return;
		const chosen = cardId;
		const other = chosen === a ? b! : a!;
		d.hidden.push(chosen);
		d.recruit.push(other);
		d.index += 1;
		if (d.index >= d.pairs.length) {
			const hidden = [...d.hidden];
			const recruit = [...d.recruit];
			draft.value = null;
			completeSetup(hidden, recruit);
			return;
		}
		save();
	}

	/** 自选组牌（剧本 5）：依次选择 10 名隐匿 + 10 名招募 */
	function pickMaquis(cardId: string) {
		if (replayMode.value) return;
		const p = pick.value;
		if (!p || stage.value !== "pick") return;
		const idx = p.pool.indexOf(cardId);
		if (idx < 0) return;
		p.pool.splice(idx, 1);
		if (p.phase === "hidden") {
			p.hidden.push(cardId);
			if (p.hidden.length >= 10) p.phase = "recruit";
		} else {
			p.recruit.push(cardId);
			if (p.recruit.length >= 10) {
				const hidden = [...p.hidden];
				const recruit = [...p.recruit];
				pick.value = null;
				completeSetup(hidden, recruit);
				return;
			}
		}
		pushLog(
			`自选组牌：隐匿 ${p.hidden.length}/10 · 招募 ${p.recruit.length}/10`,
			"info",
		);
		save();
	}

	function eraIds(era: 1 | 2 | 3): string[] {
		return MISSIONS.filter((m) => m.era === era).map((m) => m.id);
	}

	function withoutIds(list: string[], ids: string[]): string[] {
		return list.filter((id) => !ids.includes(id));
	}

	/** 按剧本规则生成初始可用任务与任务牌库（牌库顺序：下标 0 最先抽到） */
	function buildMissionLayout(
		sid: ScenarioId | null,
	): { initial: string[]; deck: string[] } {
		if (!sid) {
			const e1 = eraIds(1);
			const e2 = eraIds(2);
			const e3 = eraIds(3);
			return {
				initial: shuffle(e1).slice(0, 4),
				deck: [
					...shuffle(e2).slice(0, 3),
					...shuffle(e3).slice(0, 3),
				],
			};
		}
		const e1 = eraIds(1);
		const e2 = eraIds(2);
		const e3 = eraIds(3);
		switch (sid) {
			case "s1": {
				// 6 张指定任务：3 张时代三洗混暗置 2 张为牌库，剩余 1 张 + 2 时代一 + ms11 为初始
				const era3Pick = shuffle(["ms09", "ms12", "ms08"]);
				return {
					initial: shuffle([
						"ms02",
						"ms15",
						"ms11",
						era3Pick[2]!,
					]),
					deck: era3Pick.slice(0, 2),
				};
			}
			case "s2": {
				// 指定 ms15(一) / ms11(二) / ms08(三)；其余 17 张移除 4/3/3，再指定加回
				const keep1 = shuffle(withoutIds(e1, ["ms15"])).slice(4);
				const keep2 = shuffle(withoutIds(e2, ["ms11"])).slice(3);
				const keep3 = shuffle(withoutIds(e3, ["ms08"])).slice(3);
				const base = ["ms15", ...keep1];
				const era2Set = ["ms11", ...keep2];
				const era3Set = ["ms08", ...keep3];
				return {
					initial: shuffle(base),
					deck: [...shuffle(era2Set), ...shuffle(era3Set)],
				};
			}
			case "s3":
			case "s4":
			case "s5":
				return buildMissionLayout(null);
			case "s6":
				return {
					initial: shuffle(["ms18", "ms19", "ms04", "ms07"]),
					deck: shuffle(["ms06", "ms03"]),
				};
			case "s7": {
				// 指定 ms17(一) / ms16(二) / ms12(三)；时代二 + 时代三混洗成 6 张牌库
				const keep1 = shuffle(withoutIds(e1, ["ms17"])).slice(4);
				const keep2 = shuffle(withoutIds(e2, ["ms16"])).slice(3);
				const keep3 = shuffle(withoutIds(e3, ["ms12"])).slice(3);
				return {
					initial: shuffle(["ms17", ...keep1]),
					deck: shuffle([
						"ms16",
						"ms12",
						...keep2,
						...keep3,
					]),
				};
			}
			case "s8": {
				// 8 张：4 张时代一初始；其余 5 张时代二取 2 + ms11 洗混，叠在 ms08 之上为牌库
				const pool2 = withoutIds(e2, ["ms11"]);
				const take2 = shuffle(pool2).slice(0, 2);
				return {
					initial: shuffle(["ms13", "ms02", "ms01", "ms15"]),
					deck: [...shuffle([...take2, "ms11"]), "ms08"],
				};
			}
			case "h1": {
				const six = shuffle(e1).slice(0, 6);
				return { initial: six.slice(0, 4), deck: six.slice(4) };
			}
			case "h2": {
				const five = shuffle(e2).slice(0, 5);
				return { initial: five.slice(0, 4), deck: five.slice(4) };
			}
			case "h3": {
				const five = shuffle(e3).slice(0, 5);
				return { initial: five.slice(0, 4), deck: five.slice(4) };
			}
			default:
				return buildMissionLayout(null);
		}
	}

	function completeSetup(hiddenMaquis: string[], recruitMaquis: string[]) {
		uidSeq = 0;
		round.value = 1;
		step.value = "plan";
		log.value = [];
		result.value = null;
		graveyard.value = [];
		solvedMissions.value = [];
		failedMissions.value = [];
		exile.value = [];
		hiddenDiscard.value = [];
		playArea.value = [];
		recoveryDrawMod.value = 0;
		ignoreMissionCard.value = false;
		missionDefHalved.value = false;
		attackRevealedUsed.value = 0;
		attackRemaining.value = 0;
		selectedUid.value = null;
		pendingPrompt.value = null;
		promptResolver = null;
		pendingTopLook.value = null;
		topLookResolver = null;
		scenarioStats.value = {
			purgedEnemies: [],
			enemyReshuffles: 0,
			recruitToHidden: 0,
		};
		replayFrames.value = [];
		replayIndex.value = 0;
		replayMode.value = false;
		replayLog = [];
		frameSig = "";

		const spyDraw = shuffle([...SPY_IDS]).slice(0, 3);
		spyReserve.value = SPY_IDS.filter((s) => !spyDraw.includes(s));
		hiddenDeck.value = shuffle([...hiddenMaquis, ...spyDraw]);
		recruitDeck.value = shuffle([...recruitMaquis]);

		enemyDeck.value = shuffle([...ENEMY_DECK]);
		enemyDiscard.value = [];
		civilianDeck.value = shuffle([...CIVILIAN_DECK]);

		const layout = buildMissionLayout(scenarioId.value);
		missionDeck.value = layout.deck;
		totalMissions.value = layout.initial.length + layout.deck.length;
		missions.value = layout.initial.map((cardId) => {
			const inst: MissionInst = {
				uid: nextUid("ms"),
				cardId,
				enemies: [],
			};
			const mc = MISSION_BY_ID[cardId];
			if (mc) placeGarrison(inst, mc.garrison);
			return inst;
		});

		selectedUid.value = null;
		hand.value = [];
		stage.value = "play";
		const def = scenarioId.value
			? SCENARIO_BY_ID[scenarioId.value]
			: null;
		if (def) {
			pushLog(
				`开局：${def.code}【${def.title}】 · ${modeText(mode.value)}`,
				"info",
			);
			pushLog(`胜利条件：${def.win}`, "info");
		} else {
			pushLog(
				`开局：${mode.value === "draft" ? "征召选秀" : "标准分配"} · 24 名游击队员分为隐匿牌库 12 张与招募牌库 12 张`,
				"info",
			);
		}
		pushLog(
			`3 张间谍已洗入隐匿牌库，其余 3 张备用；初始可用任务 ${layout.initial.length} 张、任务牌库 ${layout.deck.length} 张（本局共 ${totalMissions.value} 个任务）、敌人牌库 32 张、平民牌库 8 张`,
			"info",
		);
		drawHiddenToHand(5);
		pushLog(`—— 第 1 回合 · 计划阶段 ——`, "info");
		recordFrame("开局");
	}

	function chooseEndEarly() {
		// 仅在后果阶段由弹窗提供；供测试 / 外部调用
		if (step.value === "aftermath") finishGame();
	}

	return {
		// 状态
		stage,
		mode,
		scenarioId,
		draft,
		pick,
		scenarioStats,
		totalMissions,
		round,
		step,
		hiddenDeck,
		hiddenDiscard,
		recruitDeck,
		exile,
		hand,
		playArea,
		spyReserve,
		missions,
		solvedMissions,
		failedMissions,
		missionDeck,
		enemyDeck,
		enemyDiscard,
		civilianDeck,
		graveyard,
		selectedUid,
		ignoreMissionCard,
		missionDefHalved,
		attackRevealedUsed,
		recoveryDrawMod,
		attackRemaining,
		result,
		log,
		pendingPrompt,
		pendingTopLook,
		replayFrames,
		replayIndex,
		replayMode,
		saveMeta,
		// 派生
		isBusy,
		selectedMission,
		selectedMissionCard,
		civiliansLost,
		victoryPoints,
		handMaquis,
		handSpies,
		canFinishAttack,
		recoveryDrawTotal,
		attackStrength,
		targetsView,
		canAffordAnyTarget,
		scenarioDef,
		scenarioProgress,
		// 函数
		cardImageOf,
		answerPrompt,
		submitTopLook,
		actionAvailability,
		personaPlayBlock,
		enemyDefense,
		missionDefense,
		playCard,
		chooseMission,
		confirmMission,
		startTargetResolution,
		defeatTarget,
		resetAll,
		startGame,
		startScenario,
		pickDraft,
		pickMaquis,
		chooseEndEarly,
		// 存档 / 回放
		save,
		load,
		hasSave,
		clearSave,
		exportReplay,
		saveReplayToLastRecord,
		startReplay,
		showReplayFrame,
		stepReplay,
		exitReplay,
	};
});
