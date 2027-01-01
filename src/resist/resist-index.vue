<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import BackHome from "@/components/BackHome.vue";
import GameExitDialog from "@/components/GameExitDialog.vue";
import ReplayBar from "@/components/ReplayBar.vue";
import ResistCard from "./component/ResistCard.vue";
import ResistLog from "./component/ResistLog.vue";
import ResistHoverPreview from "./component/ResistHoverPreview.vue";
import ResistModal from "./component/ResistModal.vue";
import ResistZoom from "./component/ResistZoom.vue";
import ResistZoomBadge from "./component/ResistZoomBadge.vue";
import {
	clearHoverPreview,
	closeZoom,
	hoverCardEnter,
	hoverCardLeave,
	openZoom,
	zoomSrc,
} from "./component/zoom";
import {
	ENEMY_BY_ID,
	MAQUIS_BY_ID,
	MISSION_BY_ID,
	enemyImage,
	isSpyId,
	maquisImage,
	missionImage,
	spyImage,
	type MaquisCard,
	type Persona,
} from "./data/cards";
import type { ActionAvailability } from "./game/store";
import { useResistGame } from "./game/store";
import { useResistCampaign } from "./data/record";
import {
	HISTORICAL_SCENARIOS,
	SCENARIO_BY_ID,
	STANDALONE_SCENARIOS,
	type ScenarioDef,
	type ScenarioId,
} from "./data/scenarios";
import type {
	EnemyInst,
	GameMode,
	MissionInst,
	Outcome,
	PlayedCard,
	Step,
	TopLookCard,
} from "./game/types";

const emit = defineEmits<{ exit: [] }>();

const game = useResistGame();
const campaign = useResistCampaign();

/** 各素材宽高比（用于悬浮预览与放大尺寸计算） */
const ASPECT = {
	maquis: 960 / 631,
	spy: 520 / 342,
	mission: 640 / 421,
	enemy: 340 / 478,
} as const;

const BACK = {
	hidden: "/resist/backs/back-hidden.webp",
	recruit: "/resist/backs/back-recruit.webp",
	enemy: "/resist/backs/back-enemy.webp",
	mission: "/resist/backs/back-mission.webp",
	civilian: "/resist/backs/back-civilian.webp",
} as const;

/* ---------------------------------------------------------- 通用派生 */

const modeLabel = computed(() => {
	const base =
		game.mode === "draft"
			? "征召选秀"
			: game.mode === "selfpick"
				? "自选组牌"
				: "标准模式";
	return game.scenarioDef ? `${game.scenarioDef.code} · ${base}` : base;
});

const canPlayNow = computed(
	() =>
		!game.replayMode &&
		game.stage === "play" &&
		(game.step === "plan" || game.step === "attack") &&
		!game.result,
);

const phaseHint = computed(() => {
	switch (game.step) {
		case "plan":
			return {
				title: "筹划阶段",
				text: "打出手牌中的游击队员并选择是否发动行动；准备好后点击一个任务发动袭击。",
			};
		case "attack":
			return {
				title: "攻击阶段",
				text: game.handMaquis.length
					? `防御效果已生效。打出剩余 ${game.handMaquis.length} 张手牌游击队，再开始目标结算。`
					: "手牌中的游击队已全部打出，点击「开始目标结算」。",
			};
		case "targets":
			return {
				title: "目标结算",
				text: "用本轮攻击强度逐个支付目标的当前防御值。",
			};
		case "aftermath":
			return {
				title: "后果阶段",
				text: "结算未解决敌人的存活效果与任务结果，并决定继续或收手。",
			};
		default:
			return { title: "抵抗结束", text: "本局已结算。" };
	}
});

const revealedPlayedCount = computed(
	() => game.playArea.filter((p) => p.persona === "revealed").length,
);

/* ---------------------------------------------------------- 卡牌小工具 */

function missionCardOf(m: MissionInst) {
	return MISSION_BY_ID[m.cardId];
}
function enemyCardOf(e: EnemyInst) {
	return ENEMY_BY_ID[e.typeId];
}
function enemyDefOf(e: EnemyInst, m: MissionInst): number {
	return game.enemyDefense(e, m);
}
function maquisOf(id: string): MaquisCard | undefined {
	return MAQUIS_BY_ID[id];
}
function enemyTitle(e: EnemyInst): string {
	if (!e.faceUp) return "暗置的敌人牌（选择该任务或效果翻开）";
	const ec = enemyCardOf(e);
	return ec ? `${ec.name}：${ec.text}` : "敌人";
}

const selectedMissionName = computed(
	() => game.selectedMissionCard?.name ?? "任务",
);

/* ---------------------------------------------------------- 任务选择（非模态预览） */

const missionPreviewUid = ref<string | null>(null);

const previewMission = computed<MissionInst | null>(() => {
	const uid = missionPreviewUid.value;
	if (!uid) return null;
	return game.missions.find((m) => m.uid === uid) ?? null;
});
const previewMissionCard = computed(() => {
	const m = previewMission.value;
	return m ? (missionCardOf(m) ?? null) : null;
});

function onPickMission(uid: string) {
	if (game.step !== "plan" || game.isBusy || game.stage !== "play") return;
	if (missionPreviewUid.value === uid) {
		closeMissionPreview();
		return;
	}
	missionPreviewUid.value = uid;
}

function closeMissionPreview() {
	missionPreviewUid.value = null;
}

async function confirmPreviewMission() {
	const m = previewMission.value;
	if (!m) return;
	const uid = m.uid;
	missionPreviewUid.value = null;
	await game.confirmMission(uid);
}

watch(
	() => [game.stage, game.step] as const,
	() => {
		missionPreviewUid.value = null;
	},
);

/* ---------------------------------------------------------- 上场与手牌 */

const playedList = computed(() => {
	return game.playArea.map((p: PlayedCard) => {
		const def = MAQUIS_BY_ID[p.cardId];
		const side = def?.[p.persona];
		let extra = p.bonus;
		if (p.bonusKind === "per-revealed") {
			extra += game.playArea.filter(
				(x) => x.persona === "revealed",
			).length;
		} else if (p.bonusKind === "per-graveyard") {
			extra += game.graveyard.length;
		} else if (p.bonusKind === "per-other") {
			extra += Math.max(0, game.playArea.length - 1);
		}
		const base = side?.attack ?? 0;
		return {
			uid: p.uid,
			persona: p.persona,
			name: def?.name ?? p.cardId,
			image: maquisImage(p.cardId),
			personaLabel: p.persona === "hidden" ? "隐匿" : "现身",
			base,
			bonus: extra,
			total: Math.max(0, base + extra),
			hasAction: !!side?.action,
			actionDone: p.actionDone,
			actionLabel: side?.action?.label ?? "",
		};
	});
});

function playedTitle(item: (typeof playedList.value)[number]): string {
	const bonus = item.bonus
		? `（基础 ${item.base} + 加成 ${item.bonus}）`
		: "";
	const action = item.hasAction
		? ` · ${item.actionDone ? "已发动行动" : "未发动行动"}：${item.actionLabel}`
		: "";
	return `${item.name} · ${item.personaLabel} · 攻击 ${item.total}${bonus}${action}`;
}

const handMaquis = computed(() => game.handMaquis);
const handSpies = computed(() => game.handSpies);

function onStartTargets() {
	game.startTargetResolution();
}

/* ---------------------------------------------------------- 打出弹窗 */

const playDialog = ref<{ cardId: string } | null>(null);
const playHover = ref<Persona | null>(null);

const playTargetDef = computed(() => {
	const d = playDialog.value;
	if (!d) return null;
	return MAQUIS_BY_ID[d.cardId] ?? null;
});

const playImage = computed(() =>
	playDialog.value ? maquisImage(playDialog.value.cardId) : "",
);

interface PersonaOption {
	persona: Persona;
	label: string;
	attack: number;
	actionLabel: string;
	phaseText: string;
	hasAction: boolean;
	blockReason: string;
	actionReason: string;
	canPlain: boolean;
	canAction: boolean;
	columnClass: string;
	titleClass: string;
}

function buildOption(def: MaquisCard, persona: Persona): PersonaOption {
	const side = def[persona];
	const action = side.action;
	const block = game.personaPlayBlock(persona);
	const av: ActionAvailability | null = action
		? game.actionAvailability(def.id, persona)
		: null;
	const actionReason =
		action && av && (!av.phaseOk || !av.ok) ? av.reason : "";
	const phaseText = action
		? action.phase.map((p) => (p === "plan" ? "筹划" : "攻击")).join(" / ")
		: "";
	const hidden = persona === "hidden";
	return {
		persona,
		label: hidden ? "隐匿" : "现身",
		attack: side.attack,
		actionLabel: action?.label ?? "",
		phaseText,
		hasAction: !!action,
		blockReason: block,
		actionReason,
		canPlain: !block,
		canAction: !block && !!av?.ok,
		columnClass: hidden
			? "border-sky-300/25 bg-sky-300/[0.05]"
			: "border-[#f1a66a]/30 bg-[#f1a66a]/[0.06]",
		titleClass: hidden ? "text-sky-200" : "text-[#ffd9b8]",
	};
}

const playOptions = computed<PersonaOption[]>(() => {
	const def = playTargetDef.value;
	if (!def) return [];
	return (["hidden", "revealed"] as Persona[]).map((p) =>
		buildOption(def, p),
	);
});

function openPlayDialog(cardId: string) {
	if (!canPlayNow.value) return;
	playHover.value = null;
	playDialog.value = { cardId };
}

function closePlayDialog() {
	playDialog.value = null;
	playHover.value = null;
}

async function doPlay(persona: Persona, useAction: boolean) {
	const d = playDialog.value;
	if (!d) return;
	closePlayDialog();
	await game.playCard(d.cardId, persona, useAction);
}

watch(
	() => [game.hand.length, game.stage] as const,
	() => {
		const d = playDialog.value;
		if (d && !game.hand.includes(d.cardId)) closePlayDialog();
	},
);

/* ---------------------------------------------------------- 目标结算 */

function onDefeat(kind: "mission" | "enemy", uid: string) {
	void game.defeatTarget(kind, uid);
}

/* ---------------------------------------------------------- 选秀 */

const draftInfo = computed(() => {
	const d = game.draft;
	if (!d) return null;
	const pair = d.pairs[d.index] ?? [];
	return {
		index: d.index,
		total: d.pairs.length,
		pair: pair
			.map((id) => MAQUIS_BY_ID[id])
			.filter((x): x is MaquisCard => !!x),
		hiddenCount: d.hidden.length,
		recruitCount: d.recruit.length,
	};
});

/* ---------------------------------------------------------- 自选组牌（剧本 5） */

const pickInfo = computed(() => {
	const p = game.pick;
	if (!p) return null;
	return {
		phase: p.phase,
		pool: p.pool
			.map((id) => MAQUIS_BY_ID[id])
			.filter((x): x is MaquisCard => !!x),
		hiddenCount: p.hidden.length,
		recruitCount: p.recruit.length,
	};
});

function onPickMaquis(cardId: string) {
	game.pickMaquis(cardId);
}

/* ---------------------------------------------------------- 剧本选择 */

const selectedScenarioId = ref<ScenarioId | null>(null);
const selectedScenario = computed<ScenarioDef | null>(() =>
	selectedScenarioId.value
		? (SCENARIO_BY_ID[selectedScenarioId.value] ?? null)
		: null,
);

function scenarioLocked(def: ScenarioDef): boolean {
	return !campaign.canPlay(def.id);
}

function scenarioRequiresTitle(def: ScenarioDef): string {
	if (!def.requires) return "";
	return SCENARIO_BY_ID[def.requires]?.title ?? def.requires;
}

function selectScenario(id: ScenarioId) {
	selectedScenarioId.value = selectedScenarioId.value === id ? null : id;
}

const campaignClearedCount = computed(() => campaign.cleared.length);

function pad2(value: number) {
	return String(value).padStart(2, "0");
}

function formatSavedAt(ts: number) {
	const d = new Date(ts);
	return `${d.getMonth() + 1}-${d.getDate()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

const savedAtLabel = computed(() =>
	game.saveMeta ? formatSavedAt(game.saveMeta.savedAt) : "",
);

function startResist(mode: "standard" | "draft") {
	closePlayDialog();
	closeMissionPreview();
	clearHoverPreview();
	closeZoom();
	game.startGame(mode);
}

function startScenarioMode(id: ScenarioId, mode: GameMode) {
	closePlayDialog();
	closeMissionPreview();
	clearHoverPreview();
	closeZoom();
	game.startScenario(id, mode);
}

function resumeSavedGame() {
	closePlayDialog();
	closeMissionPreview();
	clearHoverPreview();
	closeZoom();
	if (!game.load()) game.clearSave();
}

function onPickDraft(cardId: string) {
	game.pickDraft(cardId);
}

/* ---------------------------------------------------------- 提示弹窗 */

const promptReq = computed(() => game.pendingPrompt);
const promptHasImages = computed(
	() => !!promptReq.value?.options.some((o) => !!o.image),
);
const promptOptionCount = computed(() => promptReq.value?.options.length ?? 0);
const promptMaxWidth = computed(() => {
	if (!promptHasImages.value) return "480px";
	if (promptOptionCount.value <= 2) return "620px";
	if (promptOptionCount.value <= 4) return "720px";
	return "800px";
});
const promptGridClass = computed(() => {
	if (!promptHasImages.value) return "grid-cols-1";
	if (promptOptionCount.value <= 2) return "grid-cols-2 items-start";
	return "grid-cols-2 items-start sm:grid-cols-3 md:grid-cols-4";
});

function answerPrompt(key: string) {
	game.answerPrompt(key);
}

/* ---------------------------------------------------------- 查看牌库顶 */

const lookReq = computed(() => game.pendingTopLook);
const lookOrder = ref<string[]>([]);
const lookMarked = ref<string[]>([]);

watch(
	() => lookReq.value?.id,
	(id) => {
		if (id == null) return;
		lookOrder.value = lookReq.value?.cards.map((c) => c.key) ?? [];
		lookMarked.value = [];
	},
	{ immediate: true },
);

const lookCards = computed<TopLookCard[]>(() => {
	const req = lookReq.value;
	if (!req) return [];
	const map = new Map(req.cards.map((c) => [c.key, c]));
	const ordered = lookOrder.value
		.map((k) => map.get(k))
		.filter((c): c is TopLookCard => !!c);
	if (ordered.length !== req.cards.length) return req.cards;
	return ordered;
});

const lookMode = computed(() => lookReq.value?.mode ?? "pick-one-hidden");
const lookIsPick = computed(() => lookMode.value === "pick-one-hidden");
const lookCanSubmit = computed(() =>
	lookIsPick.value ? lookMarked.value.length === 1 : true,
);

const lookMarkHint = computed(() => {
	switch (lookMode.value) {
		case "pick-one-hidden":
			return "点击 1 张牌，将它置于隐匿牌库顶；其余按当前顺序放回招募牌库顶。";
		case "send-bottom":
			return "点击标记要放到招募牌库底的牌（可不选）；其余按当前顺序放回招募牌库顶。";
		case "discard-return-enemy":
			return "点击标记要弃掉的敌人牌（可不选）；其余按当前顺序放回敌人牌库顶。";
		default:
			return "点击标记要弃掉的牌（可不选）；其余按当前顺序放回隐匿牌库顶。";
	}
});

const lookConfirmLabel = computed(() => {
	switch (lookMode.value) {
		case "pick-one-hidden":
			return "置于隐匿牌库顶";
		case "send-bottom":
			return "确认放回招募牌库";
		default:
			return "弃掉标记的牌并放回其余";
	}
});

function lookCardState(key: string): { text: string; cls: string } {
	const marked = lookMarked.value.includes(key);
	if (lookIsPick.value) {
		return marked
			? {
					text: "置于隐顶",
					cls: "border-[#f1a66a]/60 bg-[#f1a66a]/20 text-[#ffe3c8]",
				}
			: {
					text: "未选中",
					cls: "border-white/10 bg-white/[0.03] text-white/35",
				};
	}
	const toBottom = lookMode.value === "send-bottom";
	if (marked) {
		return {
			text: toBottom ? "沉底" : "弃掉",
			cls: toBottom
				? "border-sky-300/50 bg-sky-300/15 text-sky-100"
				: "border-rose-300/50 bg-rose-400/15 text-rose-100",
		};
	}
	return {
		text: "放回牌库顶",
		cls: "border-white/10 bg-white/[0.03] text-white/40",
	};
}

function lookToggle(key: string) {
	if (lookIsPick.value) {
		lookMarked.value = lookMarked.value.includes(key) ? [] : [key];
		return;
	}
	lookMarked.value = lookMarked.value.includes(key)
		? lookMarked.value.filter((k) => k !== key)
		: [...lookMarked.value, key];
}

function lookMove(key: string, dir: -1 | 1) {
	const list = [...lookOrder.value];
	const i = list.indexOf(key);
	const j = i + dir;
	if (i < 0 || j < 0 || j >= list.length) return;
	const tmp = list[i]!;
	list[i] = list[j]!;
	list[j] = tmp;
	lookOrder.value = list;
}

function lookSubmit() {
	if (!lookCanSubmit.value || !lookReq.value) return;
	game.submitTopLook([...lookMarked.value], [...lookOrder.value]);
}

/* ---------------------------------------------------------- 结算 / 退出 */

const OUTCOME_META: Record<
	Outcome,
	{ badge: string; cls: string; detail: string }
> = {
	epic: {
		badge: "史诗胜利",
		cls: "border-amber-300/50 bg-amber-300/15 text-amber-100",
		detail: "全部 10 个任务已完成，抵抗之火没有熄灭。",
	},
	major: {
		badge: "重大胜利",
		cls: "border-emerald-300/50 bg-emerald-400/15 text-emerald-100",
		detail: "主动结束抵抗，胜利点达到 22 分以上。",
	},
	victory: {
		badge: "胜利",
		cls: "border-emerald-300/40 bg-emerald-400/10 text-emerald-100/90",
		detail: "主动结束抵抗，胜利点 19–21 分。",
	},
	minor: {
		badge: "小胜",
		cls: "border-sky-300/35 bg-sky-400/10 text-sky-100/85",
		detail: "主动结束抵抗，胜利点 15–18 分。",
	},
	draw: {
		badge: "平局",
		cls: "border-white/20 bg-white/5 text-white/70",
		detail: "主动结束抵抗，胜利点 1–14 分。",
	},
	"scenario-win": {
		badge: "达成剧本胜利",
		cls: "border-amber-300/50 bg-amber-300/15 text-amber-100",
		detail: "已达成剧本胜利条件，抵抗成功！",
	},
	defeat: {
		badge: "抵抗失败",
		cls: "border-rose-400/45 bg-rose-500/15 text-rose-100",
		detail: "触发了失败条件，本局不计分。",
	},
};

const result = computed(() => game.result);
const resultMeta = computed(() =>
	result.value ? OUTCOME_META[result.value.outcome] : null,
);
const resultTitle = computed(() => {
	const r = result.value;
	if (!r) return "";
	return r.outcome === "defeat" ? "抵抗失败" : r.label;
});
const resultHint = computed(() => {
	const r = result.value;
	if (!r) return "";
	if (r.outcome === "scenario-win") {
		return r.note ?? "已达成剧本胜利条件！";
	}
	if (r.outcome === "defeat") {
		return r.note ? `${r.label}（${r.note}）` : r.label;
	}
	if (game.scenarioDef) {
		return `${modeLabel.value}：按当前局面结算。`;
	}
	return r.outcome === "epic"
		? "全部 10 个任务已完成，史诗胜利！"
		: "主动结束抵抗，按当前胜利点结算。";
});
const resultStats = computed(() => {
	const r = result.value;
	if (!r) return [];
	const list = [
		{ label: "已解决任务", value: `${r.solved} / ${r.totalMissions}` },
		{ label: "任务失败", value: `${game.failedMissions.length} / 2` },
		{ label: "平民伤亡", value: `${game.civiliansLost} / 5` },
		{ label: "经过回合", value: `${r.rounds} 轮` },
		{ label: "牌库模式", value: modeLabel.value },
	];
	if (game.scenarioDef) {
		list.push({ label: "剧本进度", value: game.scenarioProgress || "—" });
	}
	return list;
});

const replaySaved = ref(false);
watch(
	() => game.result,
	() => {
		replaySaved.value = false;
	},
);

function saveReplay() {
	if (game.saveReplayToLastRecord()) replaySaved.value = true;
}

const exitShow = ref(false);
const logShow = ref(false);
/** 移动端底部抽屉：board 场上 / hand 手牌 */
const mobileDrawer = ref<"board" | "hand" | null>(null);

function backToSetup() {
	exitShow.value = false;
	closePlayDialog();
	closeMissionPreview();
	clearHoverPreview();
	closeZoom();
	game.resetAll();
}

function leaveHome() {
	exitShow.value = false;
	closePlayDialog();
	closeMissionPreview();
	clearHoverPreview();
	closeZoom();
	game.resetAll();
	emit("exit");
}

function restartSame() {
	closePlayDialog();
	closeMissionPreview();
	clearHoverPreview();
	closeZoom();
	const sid = game.scenarioId;
	const m = game.mode;
	if (sid) {
		game.startScenario(sid, m);
		return;
	}
	game.startGame(m === "draft" ? "draft" : "standard");
}

/* ---------------------------------------------------------- 回放 */

const replayCollapsed = ref(false);
const replayTotal = computed(() => Math.max(0, game.replayFrames.length - 1));
const replayLabel = computed(() => {
	const next = game.replayFrames[game.replayIndex + 1];
	return next ? `下一步：${next.label}` : "本局结束";
});

function replayStep(delta: number) {
	clearHoverPreview();
	game.showReplayFrame(game.replayIndex + delta);
}

function replayGoto(index: number) {
	clearHoverPreview();
	game.showReplayFrame(index);
}

function closeReplay() {
	replayCollapsed.value = false;
	exitShow.value = false;
	closePlayDialog();
	closeMissionPreview();
	clearHoverPreview();
	closeZoom();
	game.exitReplay();
	// 退出回放后回到游戏主页（记录列表）
	emit("exit");
}

watch(
	() =>
		[
			game.stage,
			game.step,
			game.isBusy,
			game.result,
			game.replayIndex,
			game.replayMode,
		] as const,
	() => {
		clearHoverPreview();
	},
);

function onKeydown(e: KeyboardEvent) {
	if (e.key !== "Escape") return;
	if (zoomSrc.value) {
		closeZoom();
		return;
	}
	if (missionPreviewUid.value) {
		closeMissionPreview();
		return;
	}
	if (playDialog.value) closePlayDialog();
}

onMounted(() => window.addEventListener("keydown", onKeydown));
onBeforeUnmount(() => window.removeEventListener("keydown", onKeydown));
</script>

<template>
	<div
		class="relative min-h-dvh"
		:class="
			game.stage === 'play'
				? 'flex h-dvh max-h-dvh flex-col overflow-hidden'
				: ''
		">
		<div
			class="pointer-events-none absolute inset-0 overflow-hidden"
			aria-hidden="true">
			<div
				class="absolute -top-44 left-1/2 h-[440px] w-[820px] -translate-x-1/2 rounded-full bg-[#e0705a]/10 blur-[130px]" />
		</div>

		<!-- 开局设置 -->
		<div
			v-if="game.stage === 'setup'"
			class="relative mx-auto flex min-h-dvh w-full max-w-5xl flex-col justify-center px-4 py-6 sm:px-6 sm:py-8">
			<div
				class="rounded-3xl border border-white/10 bg-white/[0.03] p-5 sm:p-7">
				<h1
					class="mt-1.5 text-[calc(28px*var(--ui-fs))] leading-9 font-semibold text-white">
					抵抗！
				</h1>
				<p
					class="mt-2 text-[calc(15px*var(--ui-fs))] leading-6 text-white/50">
					1939
					年，佛朗哥的阴影笼罩西班牙。你带领一群马基斯游击队员退入山区，在越来越危险的敌后完成一项又一项任务——解决任务换取胜利点，但平民伤亡、任务失败与间谍渗透随时可能让抵抗崩溃。见好就收，还是再赌一轮？
				</p>

				<div
					v-if="game.hasSave()"
					class="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-300/25 bg-emerald-400/[0.06] px-4 py-3">
					<div class="min-w-0">
						<p
							class="text-[calc(14.5px*var(--ui-fs))] font-semibold text-emerald-100/90">
							发现自动存档
						</p>
						<p
							class="mt-0.5 text-[calc(13px*var(--ui-small-fs))] text-white/45">
							上次对局保存于
							{{ savedAtLabel }}，可继续未完成的战斗。
						</p>
					</div>
					<button
						type="button"
						class="cursor-pointer rounded-xl bg-emerald-300/90 px-4 py-2 text-[calc(14px*var(--ui-fs))] font-semibold text-[#0b1a12] transition-transform duration-200 hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
						@click="resumeSavedGame">
						继续上次对局
					</button>
				</div>

				<div class="mt-5 grid gap-3 sm:grid-cols-2">
					<div
						class="flex flex-col rounded-2xl border border-[#f1a66a]/30 bg-[#f1a66a]/[0.06] p-4">
						<div class="flex items-center justify-between gap-2">
							<h2
								class="text-[calc(15px*var(--ui-fs))] font-semibold text-white">
								标准模式
							</h2>
							<span
								class="rounded-full bg-[#f1a66a]/20 px-2 py-0.5 text-[calc(12px*var(--ui-small-fs))] text-[#ffd9b8]">
								推荐
							</span>
						</div>
						<p
							class="mt-1.5 flex-1 text-[calc(14px*var(--ui-fs))] leading-5 text-white/50">
							24 名游击队员洗混后平分为两副：12 张组成隐匿牌库，12
							张组成招募牌库。直接开始，适合熟悉流程或想马上进入对局。
						</p>
						<ul
							class="resist-mode-detail mt-3 space-y-1 text-[calc(13px*var(--ui-small-fs))] leading-5 text-white/40">
							<li>· 隐匿牌库 12 张（混入 3 张间谍）</li>
							<li>· 招募牌库 12 张</li>
							<li>· 初始可用任务 4 张 · 任务牌库 6 张</li>
						</ul>
						<button
							type="button"
							class="mt-4 cursor-pointer rounded-xl bg-[#f1a66a] px-4 py-2.5 text-[calc(15px*var(--ui-fs))] font-semibold text-[#1c0f09] transition-transform duration-200 hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
							@click="startResist('standard')">
							以标准模式开始
						</button>
					</div>

					<div
						class="flex flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-4">
						<div class="flex items-center justify-between gap-2">
							<h2
								class="text-[calc(15px*var(--ui-fs))] font-semibold text-white">
								征召选秀
							</h2>
							<span
								class="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[calc(12px*var(--ui-small-fs))] text-white/55">
								进阶
							</span>
						</div>
						<p
							class="mt-1.5 flex-1 text-[calc(14px*var(--ui-fs))] leading-5 text-white/50">
							24 名游击队员随机分成 12
							对，每对二选一：选中的进入隐匿牌库，另一张进入招募牌库。你可以按自己的战术偏好塑造两副牌库。
						</p>
						<ul
							class="resist-mode-detail mt-3 space-y-1 text-[calc(13px*var(--ui-small-fs))] leading-5 text-white/40">
							<li>· 12 轮二选一，直到两边各 12 张</li>
							<li>· 适合针对任务与行动搭配做取舍</li>
							<li>· 其余开局、流程与结算同标准模式</li>
						</ul>
						<button
							type="button"
							class="mt-4 cursor-pointer rounded-xl border border-white/15 bg-white/[0.06] px-4 py-2.5 text-[calc(15px*var(--ui-fs))] font-semibold text-white/85 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#f1a66a]/50 hover:text-white focus-visible:ring-2 focus-visible:ring-[#ffd9b8]/70 focus-visible:outline-none"
							@click="startResist('draft')">
							以征召选秀开始
						</button>
					</div>
				</div>

				<!-- 剧本与历史战役 -->
				<div
					class="mt-6 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
					<div
						class="flex flex-wrap items-start justify-between gap-2">
						<div>
							<h2
								class="text-[calc(15px*var(--ui-fs))] font-semibold text-white">
								剧本与历史战役
							</h2>
							<p
								class="mt-0.5 text-[calc(13.5px*var(--ui-small-fs))] leading-5 text-white/45">
								8 个独立剧本各有特殊设置与胜负条件；3
								段历史剧本须按顺序连续通关组成历史战役。
							</p>
						</div>
						<button
							v-if="campaignClearedCount > 0"
							type="button"
							class="cursor-pointer rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[calc(12.5px*var(--ui-small-fs))] text-white/40 transition-colors hover:border-rose-400/40 hover:text-rose-200 focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
							@click="campaign.resetCampaign()">
							重置战役进度（已通关 {{ campaignClearedCount }}/3）
						</button>
					</div>

					<p
						class="mt-3 text-[calc(12px*var(--ui-small-fs))] tracking-[0.16em] text-[#f1a66a]/70">
						独立剧本
					</p>
					<div
						class="resist-scenario-grid mt-1.5 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
						<button
							v-for="def in STANDALONE_SCENARIOS"
							:key="def.id"
							type="button"
							class="flex cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors focus-visible:ring-2 focus-visible:ring-[#ffd9b8]/70 focus-visible:outline-none"
							:class="
								selectedScenarioId === def.id
									? 'border-[#f1a66a]/70 bg-[#f1a66a]/15'
									: 'border-white/10 bg-white/[0.025] hover:border-[#f1a66a]/45 hover:bg-[#f1a66a]/[0.07]'
							"
							@click="selectScenario(def.id)">
							<span
								class="shrink-0 rounded-md border border-[#f1a66a]/35 bg-[#f1a66a]/10 px-1.5 py-0.5 text-[calc(11.5px*var(--ui-small-fs))] text-[#ffd9b8]">
								{{ def.code.replace("剧本 ", "") }}
							</span>
							<span class="min-w-0 flex-1">
								<span
									class="block truncate text-[calc(14px*var(--ui-fs))] font-medium text-white/90">
									{{ def.title }}
								</span>
								<span
									class="resist-scenario-sub block truncate text-[calc(12px*var(--ui-small-fs))] text-white/40">
									{{ def.tagline }}
								</span>
							</span>
							<span
								class="resist-scenario-tag shrink-0 rounded-full border border-white/10 bg-white/5 px-1.5 py-0.5 text-[calc(11px*var(--ui-small-fs))] text-white/45">
								{{ def.tag }}
							</span>
						</button>
					</div>

					<p
						class="mt-4 text-[calc(12px*var(--ui-small-fs))] tracking-[0.16em] text-[#f1a66a]/70">
						历史战役
					</p>
					<div
						class="resist-campaign-grid mt-1.5 grid gap-1.5 sm:grid-cols-3">
						<button
							v-for="def in HISTORICAL_SCENARIOS"
							:key="def.id"
							type="button"
							:disabled="scenarioLocked(def)"
							class="flex cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors focus-visible:ring-2 focus-visible:ring-[#ffd9b8]/70 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45"
							:class="
								selectedScenarioId === def.id
									? 'border-[#f1a66a]/70 bg-[#f1a66a]/15'
									: 'border-white/10 bg-white/[0.025] hover:border-[#f1a66a]/45 hover:bg-[#f1a66a]/[0.07]'
							"
							@click="selectScenario(def.id)">
							<span
								class="shrink-0 rounded-md border px-1.5 py-0.5 text-[calc(11.5px*var(--ui-small-fs))]"
								:class="
									campaign.isCleared(def.id)
										? 'border-emerald-300/45 bg-emerald-400/10 text-emerald-100'
										: 'border-[#f1a66a]/35 bg-[#f1a66a]/10 text-[#ffd9b8]'
								">
								{{
									campaign.isCleared(def.id)
										? "已通关"
										: def.tag
								}}
							</span>
							<span class="min-w-0 flex-1">
								<span
									class="block truncate text-[calc(14px*var(--ui-fs))] font-medium text-white/90">
									{{ def.title }}
								</span>
								<span
									class="resist-scenario-sub block truncate text-[calc(12px*var(--ui-small-fs))] text-white/40">
									{{
										scenarioLocked(def)
											? `需先通关：${scenarioRequiresTitle(def)}`
											: def.tagline
									}}
								</span>
							</span>
						</button>
					</div>

					<!-- 选中剧本详情 -->
					<div
						v-if="selectedScenario"
						class="mt-3 rounded-2xl border border-[#f1a66a]/25 bg-[#f1a66a]/[0.04] p-3.5">
						<div
							class="flex flex-wrap items-start justify-between gap-2">
							<div class="min-w-0">
								<p
									class="text-[calc(12px*var(--ui-small-fs))] tracking-[0.18em] text-[#f1a66a]/75">
									{{ selectedScenario.code }} ·
									{{ selectedScenario.tag }}
								</p>
								<h3
									class="mt-0.5 text-[calc(16px*var(--ui-fs))] font-semibold text-white">
									{{ selectedScenario.title }}
									<span
										class="ml-1.5 text-[calc(13px*var(--ui-small-fs))] font-normal text-white/35">
										{{ selectedScenario.titleFr }}
									</span>
								</h3>
							</div>
							<button
								type="button"
								class="cursor-pointer rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/45 transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
								@click="selectedScenarioId = null">
								收起
							</button>
						</div>
						<p
							class="mt-1.5 text-[calc(13.5px*var(--ui-small-fs))] leading-5 text-white/55">
							{{ selectedScenario.story }}
						</p>
						<div class="mt-2.5 grid gap-2 sm:grid-cols-2">
							<div
								v-if="selectedScenario.special.length"
								class="rounded-xl border border-white/10 bg-white/[0.025] p-2.5 sm:col-span-2">
								<p
									class="text-[calc(12.5px*var(--ui-small-fs))] font-semibold tracking-[0.12em] text-amber-200/80">
									特殊规则
								</p>
								<ul
									class="mt-1 space-y-1 text-[calc(13px*var(--ui-small-fs))] leading-4.5 text-white/55">
									<li
										v-for="(
											line, i
										) in selectedScenario.special"
										:key="i">
										· {{ line }}
									</li>
								</ul>
							</div>
							<div
								class="rounded-xl border border-white/10 bg-white/[0.025] p-2.5">
								<p
									class="text-[calc(12.5px*var(--ui-small-fs))] font-semibold tracking-[0.12em] text-white/60">
									开局设置
								</p>
								<ul
									class="mt-1 space-y-1 text-[calc(13px*var(--ui-small-fs))] leading-4.5 text-white/50">
									<li
										v-for="(
											line, i
										) in selectedScenario.setup"
										:key="i">
										· {{ line }}
									</li>
								</ul>
							</div>
							<div class="flex flex-col gap-2">
								<div
									class="rounded-xl border border-emerald-300/20 bg-emerald-400/[0.04] p-2.5">
									<p
										class="text-[calc(12.5px*var(--ui-small-fs))] font-semibold tracking-[0.12em] text-emerald-200/80">
										胜利条件
									</p>
									<p
										class="mt-1 text-[calc(13px*var(--ui-small-fs))] leading-4.5 text-white/60">
										{{ selectedScenario.win }}
									</p>
								</div>
								<div
									class="rounded-xl border border-rose-300/20 bg-rose-400/[0.04] p-2.5">
									<p
										class="text-[calc(12.5px*var(--ui-small-fs))] font-semibold tracking-[0.12em] text-rose-200/80">
										失败条件
									</p>
									<ul
										class="mt-1 space-y-1 text-[calc(13px*var(--ui-small-fs))] leading-4.5 text-white/55">
										<li
											v-for="(
												line, i
											) in selectedScenario.lose"
											:key="i">
											· {{ line }}
										</li>
									</ul>
								</div>
							</div>
						</div>
						<div class="mt-3 flex flex-wrap items-center gap-2">
							<template
								v-if="
									selectedScenario.startMode === 'selfpick'
								">
								<button
									type="button"
									class="cursor-pointer rounded-xl bg-[#f1a66a] px-4 py-2 text-[calc(14px*var(--ui-fs))] font-semibold text-[#1c0f09] transition-transform duration-200 hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
									@click="
										startScenarioMode(
											selectedScenario.id,
											'selfpick',
										)
									">
									自选 10+10 组牌并开始
								</button>
							</template>
							<template v-else>
								<button
									type="button"
									class="cursor-pointer rounded-xl bg-[#f1a66a] px-4 py-2 text-[calc(14px*var(--ui-fs))] font-semibold text-[#1c0f09] transition-transform duration-200 hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
									@click="
										startScenarioMode(
											selectedScenario.id,
											'standard',
										)
									">
									标准分配开局
								</button>
								<button
									type="button"
									class="cursor-pointer rounded-xl border border-white/15 bg-white/[0.06] px-4 py-2 text-[calc(14px*var(--ui-fs))] font-semibold text-white/85 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#f1a66a]/50 hover:text-white focus-visible:ring-2 focus-visible:ring-[#ffd9b8]/70 focus-visible:outline-none"
									@click="
										startScenarioMode(
											selectedScenario.id,
											'draft',
										)
									">
									征召选秀开局
								</button>
							</template>
							<span
								v-if="
									selectedScenario.requires &&
									!campaign.isCleared(
										selectedScenario.requires,
									)
								"
								class="text-[calc(13px*var(--ui-small-fs))] text-rose-200/80">
								需先通关「{{
									scenarioRequiresTitle(selectedScenario)
								}}」才能挑战此历史剧本。
							</span>
							<span
								v-else-if="
									selectedScenario.kind === 'historical' &&
									campaign.isCleared(selectedScenario.id)
								"
								class="text-[calc(13px*var(--ui-small-fs))] text-emerald-200/75">
								已通关，可再次挑战。
							</span>
						</div>
					</div>
				</div>
			</div>
		</div>

		<!-- 征召选秀 -->
		<div
			v-else-if="game.stage === 'draft' && draftInfo"
			class="relative mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-4 py-5 sm:px-6">
			<header class="flex flex-wrap items-end justify-between gap-2">
				<div>
					<p
						class="text-[calc(12.5px*var(--ui-small-fs))] tracking-[0.2em] text-[#f1a66a]/75">
						征召选秀 · 分配游击队员
					</p>
					<h1
						class="mt-0.5 text-[calc(22px*var(--ui-fs))] font-semibold text-white">
						第 {{ draftInfo.index + 1 }} / {{ draftInfo.total }} 对
					</h1>
				</div>
				<p
					class="max-w-md text-[calc(13.5px*var(--ui-small-fs))] leading-5 text-white/45">
					每次翻出 2 名游击队员：你选 1
					名进入隐匿牌库，另一名进入招募牌库。选完 12 对后自动开局。
				</p>
			</header>
			<div class="mt-3 flex gap-1" aria-hidden="true">
				<span
					v-for="i in draftInfo.total"
					:key="i"
					class="h-1.5 flex-1 rounded-full transition-colors"
					:class="
						i <= draftInfo.index ? 'bg-[#f1a66a]' : 'bg-white/10'
					" />
			</div>

			<div class="mt-4 grid gap-4 sm:grid-cols-2">
				<button
					v-for="card in draftInfo.pair"
					:key="card.id"
					type="button"
					class="group flex cursor-pointer flex-col rounded-3xl border border-white/10 bg-white/[0.03] p-3 text-left transition-all duration-200 hover:-translate-y-1 hover:border-[#f1a66a]/50 hover:bg-[#f1a66a]/[0.06] focus-visible:ring-2 focus-visible:ring-[#ffd9b8]/70 focus-visible:outline-none"
					@mouseenter="
						hoverCardEnter(
							$event,
							maquisImage(card.id),
							card.name,
							ASPECT.maquis,
						)
					"
					@mouseleave="hoverCardLeave"
					@click="onPickDraft(card.id)">
					<div class="relative">
						<img
							:src="maquisImage(card.id)"
							:alt="card.name"
							draggable="false"
							class="block w-full rounded-2xl border border-white/10 object-cover shadow-[0_16px_36px_-18px_rgba(0,0,0,0.95)]" />
						<ResistZoomBadge
							@zoom="openZoom(maquisImage(card.id), card.name)" />
					</div>
					<span
						class="mt-3 block rounded-2xl border border-[#f1a66a]/45 bg-[#f1a66a]/12 px-3 py-2.5 text-center text-[calc(15px*var(--ui-fs))] font-semibold text-[#ffe3c8] transition-colors group-hover:bg-[#f1a66a]/22">
						选择 {{ card.name }} 进入隐匿牌库
					</span>
				</button>
			</div>
			<p
				class="mt-2 text-center text-[calc(13px*var(--ui-small-fs))] text-white/35">
				未选中的另一名游击队员将进入招募牌库。
			</p>

			<footer
				class="mt-4 flex flex-wrap items-center justify-center gap-x-6 gap-y-1 text-[calc(14px*var(--ui-fs))] text-white/50">
				<span>
					隐匿牌库
					<span class="font-semibold text-[#ffd9b8] tabular-nums">
						{{ draftInfo.hiddenCount }}
					</span>
					张
				</span>
				<span>
					招募牌库
					<span class="font-semibold text-white/85 tabular-nums">
						{{ draftInfo.recruitCount }}
					</span>
					张
				</span>
			</footer>
			<button
				type="button"
				class="mt-3 cursor-pointer self-center rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-[calc(13.5px*var(--ui-small-fs))] text-white/50 transition-colors hover:border-white/25 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
				@click="backToSetup">
				重新选择模式
			</button>
		</div>

		<!-- 自选组牌（剧本 5） -->
		<div
			v-else-if="game.stage === 'pick' && pickInfo"
			class="relative mx-auto flex min-h-dvh w-full max-w-6xl flex-col px-4 py-5 sm:px-6">
			<header class="flex flex-wrap items-end justify-between gap-2">
				<div>
					<p
						class="text-[calc(12.5px*var(--ui-small-fs))] tracking-[0.2em] text-[#f1a66a]/75">
						{{ game.scenarioDef?.code }} · 自选组牌
					</p>
					<h1
						class="mt-0.5 text-[calc(22px*var(--ui-fs))] font-semibold text-white">
						{{
							pickInfo.phase === "hidden"
								? `选择 ${pickInfo.hiddenCount + 1} / 10 名进入隐匿牌库`
								: `选择 ${pickInfo.recruitCount + 1} / 10 名进入招募牌库`
						}}
					</h1>
				</div>
				<p
					class="max-w-md text-[calc(13.5px*var(--ui-small-fs))] leading-5 text-white/45">
					{{
						pickInfo.phase === "hidden"
							? "先从 24 名游击队员中选出 10 名组成隐匿牌库（混入 3 张间谍）；选完后从剩余者中再选 10 名组成招募牌库，余 4 名不用。"
							: "继续从剩余游击队员中选出 10 名组成招募牌库；未被选中的 4 名本局不用。"
					}}
				</p>
			</header>
			<div class="mt-3 flex gap-3" aria-hidden="true">
				<div class="flex-1">
					<div class="h-1.5 overflow-hidden rounded-full bg-white/10">
						<div
							class="h-full rounded-full bg-[#f1a66a] transition-all"
							:style="{
								width: `${pickInfo.hiddenCount * 10}%`,
							}" />
					</div>
					<p
						class="mt-1 text-[calc(12.5px*var(--ui-small-fs))] text-white/45">
						隐匿牌库
						<span class="font-semibold text-[#ffd9b8] tabular-nums">
							{{ pickInfo.hiddenCount }}/10
						</span>
					</p>
				</div>
				<div class="flex-1">
					<div class="h-1.5 overflow-hidden rounded-full bg-white/10">
						<div
							class="h-full rounded-full bg-sky-300/80 transition-all"
							:style="{
								width: `${pickInfo.recruitCount * 10}%`,
							}" />
					</div>
					<p
						class="mt-1 text-[calc(12.5px*var(--ui-small-fs))] text-white/45">
						招募牌库
						<span class="font-semibold text-sky-100 tabular-nums">
							{{ pickInfo.recruitCount }}/10
						</span>
					</p>
				</div>
			</div>
			<div
				class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8">
				<button
					v-for="card in pickInfo.pool"
					:key="card.id"
					type="button"
					class="group relative flex cursor-pointer flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-2 text-left transition-all duration-200 hover:-translate-y-1 hover:border-[#f1a66a]/50 hover:bg-[#f1a66a]/[0.06] focus-visible:ring-2 focus-visible:ring-[#ffd9b8]/70 focus-visible:outline-none"
					@mouseenter="
						hoverCardEnter(
							$event,
							maquisImage(card.id),
							card.name,
							ASPECT.maquis,
						)
					"
					@mouseleave="hoverCardLeave"
					@click="onPickMaquis(card.id)">
					<div class="relative">
						<img
							:src="maquisImage(card.id)"
							:alt="card.name"
							draggable="false"
							class="block w-full rounded-xl border border-white/10 object-cover shadow-[0_10px_24px_-14px_rgba(0,0,0,0.95)]" />
						<ResistZoomBadge
							compact
							@zoom="openZoom(maquisImage(card.id), card.name)" />
					</div>
					<span
						class="mt-2 block truncate text-center text-[calc(13.5px*var(--ui-small-fs))] font-medium text-white/85 group-hover:text-[#ffe3c8]">
						{{ card.name }}
					</span>
				</button>
			</div>
			<button
				type="button"
				class="mt-4 cursor-pointer self-center rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-[calc(13.5px*var(--ui-small-fs))] text-white/50 transition-colors hover:border-white/25 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
				@click="backToSetup">
				重新选择模式
			</button>
		</div>

		<!-- 对局桌面 -->
		<div
			v-else
			class="resist-board relative mx-auto w-full max-w-[1360px] px-3 pb-10 sm:px-4 lg:flex lg:h-full lg:min-h-0 lg:flex-1 lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto lg:px-5 lg:pb-3"
			:class="
				game.replayMode ? 'replay-lock replay-scroll select-none' : ''
			">
			<header
				class="sticky top-0 z-30 -mx-3 mb-3 border-b border-white/10 bg-[#0a0807]/88 px-3 py-2 backdrop-blur-md sm:-mx-4 sm:px-4">
				<div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
					<div class="flex items-center gap-2">
						<BackHome />
						<span
							class="hidden text-[calc(12px*var(--ui-small-fs))] tracking-[0.18em] text-[#f1a66a]/75 sm:inline">
							{{ modeLabel }}
						</span>
						<span
							class="rounded-lg border border-white/15 bg-white/5 px-2 py-0.5 text-[calc(14.5px*var(--ui-fs))] font-semibold text-white">
							第 {{ game.round }} 回合
						</span>
						<span
							v-if="game.scenarioDef"
							class="rounded-lg border border-[#f1a66a]/30 bg-[#f1a66a]/10 px-2 py-0.5 text-[calc(13px*var(--ui-small-fs))] text-[#ffe3c8]"
							:title="`${game.scenarioDef.code}【${game.scenarioDef.title}】胜利条件：${game.scenarioDef.win}`">
							{{ game.scenarioProgress }}
						</span>
						<span
							v-if="game.replayMode"
							class="rounded-lg border border-emerald-300/40 bg-emerald-400/10 px-2 py-0.5 text-[calc(13px*var(--ui-small-fs))] text-emerald-100">
							回放中
						</span>
					</div>

					<span
						class="shrink-0 rounded-full border border-[#f1a66a]/70 bg-[#f1a66a]/20 px-2.5 py-0.5 text-[calc(13px*var(--ui-small-fs))] leading-4 font-semibold text-[#ffe3c8]">
						{{ phaseHint.title }}
					</span>

					<dl
						class="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-[calc(13px*var(--ui-small-fs))]">
						<div class="flex items-baseline gap-1">
							<dt class="text-white/40">胜利点</dt>
							<dd
								class="font-semibold text-[#ffd9b8] tabular-nums">
								{{ game.victoryPoints }}
							</dd>
						</div>
						<div class="flex items-baseline gap-1">
							<dt class="text-white/40">已解决</dt>
							<dd class="font-semibold text-white tabular-nums">
								{{ game.solvedMissions.length }}/{{
									game.totalMissions
								}}
							</dd>
						</div>
						<div class="flex items-baseline gap-1">
							<dt class="text-white/40">任务失败</dt>
							<dd
								class="font-semibold tabular-nums"
								:class="
									game.failedMissions.length
										? 'text-rose-300'
										: 'text-white'
								">
								{{ game.failedMissions.length }}/2
							</dd>
						</div>
						<div class="flex items-baseline gap-1">
							<dt class="text-white/40">平民伤亡</dt>
							<dd
								class="font-semibold tabular-nums"
								:class="
									game.civiliansLost >= 3
										? 'text-rose-300'
										: 'text-white'
								">
								{{ game.civiliansLost }}/5
							</dd>
						</div>
					</dl>

					<div class="flex items-center gap-1.5">
						<button
							type="button"
							class="cursor-pointer rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[calc(13.5px*var(--ui-small-fs))] text-white/60 transition-colors hover:border-white/25 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
							@click="logShow = true">
							日志
						</button>
						<button
							type="button"
							class="cursor-pointer rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[calc(13.5px*var(--ui-small-fs))] text-white/60 transition-colors hover:border-rose-400/40 hover:text-rose-200 focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
							@click="exitShow = true">
							退出
						</button>
					</div>
				</div>
			</header>

			<!-- 阶段提示 -->
			<div
				class="phase-hint mb-3 flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 text-[calc(13.5px*var(--ui-small-fs))] leading-5 text-white/45">
				<span>{{ phaseHint.text }}</span>
				<span
					v-if="game.ignoreMissionCard"
					class="rounded-md border border-emerald-300/30 bg-emerald-400/10 px-1.5 py-0.5 text-[calc(12.5px*var(--ui-small-fs))] text-emerald-100/85">
					庇拉尔：忽略任务牌效果
				</span>
				<span
					v-if="game.missionDefHalved && game.selectedUid"
					class="rounded-md border border-sky-300/30 bg-sky-400/10 px-1.5 py-0.5 text-[calc(12.5px*var(--ui-small-fs))] text-sky-100/85">
					曼努埃拉：任务防御减半
				</span>
				<span
					v-if="game.step === 'attack'"
					class="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/55 tabular-nums">
					已现身 {{ game.attackRevealedUsed }} 张
				</span>
				<span
					v-if="game.step === 'plan' && game.recoveryDrawMod !== 0"
					class="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/55">
					下次恢复抽 {{ game.recoveryDrawTotal }} 张
				</span>
			</div>

			<div class="resist-main">
				<!-- 选择任务（未选定）：大图任务网格 -->
				<section
					v-if="!game.selectedMission"
					class="shrink-0"
					aria-label="可用任务">
					<div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
						<button
							v-for="m in game.missions"
							:key="m.uid"
							type="button"
							class="group relative block cursor-pointer rounded-2xl text-left transition-transform duration-200 hover:-translate-y-1 focus-visible:ring-2 focus-visible:ring-[#ffd9b8]/80 focus-visible:outline-none disabled:cursor-default disabled:opacity-50 disabled:hover:translate-y-0"
							:disabled="game.step !== 'plan' || game.isBusy"
							:aria-label="`查看任务 ${missionCardOf(m)?.name ?? ''}`"
							@mouseenter="
								hoverCardEnter(
									$event,
									missionImage(m.cardId),
									missionCardOf(m)?.name ?? '任务',
									ASPECT.mission,
								)
							"
							@mouseleave="hoverCardLeave"
							@click="onPickMission(m.uid)">
							<img
								:src="missionImage(m.cardId)"
								:alt="missionCardOf(m)?.name ?? '任务'"
								draggable="false"
								class="block w-full rounded-2xl border border-white/10 object-cover shadow-[0_18px_38px_-20px_rgba(0,0,0,0.95)] transition-shadow duration-200 group-hover:shadow-[0_24px_46px_-18px_rgba(241,166,106,0.45)]" />
							<ResistZoomBadge
								@zoom="
									openZoom(
										missionImage(m.cardId),
										missionCardOf(m)?.name ?? '任务',
									)
								" />
						</button>
					</div>
					<p
						v-if="!game.missions.length"
						class="rounded-2xl border border-dashed border-white/10 px-4 py-6 text-center text-[calc(13.5px*var(--ui-small-fs))] text-white/30">
						当前没有可用任务。
					</p>
					<p
						v-else
						class="mt-1.5 text-center text-[calc(13px*var(--ui-small-fs))] text-white/30">
						点击任务卡预览并确认袭击
					</p>
				</section>

				<!-- 已选定任务：隐藏其他任务，放大面对的敌人 -->
				<section v-else class="shrink-0" aria-label="当前任务与敌人">
					<div
						class="flex flex-col items-start gap-4 md:flex-row md:gap-6">
						<div
							class="board-mission card-mission relative w-full shrink-0"
							@mouseenter="
								hoverCardEnter(
									$event,
									missionImage(game.selectedMission.cardId),
									missionCardOf(game.selectedMission)?.name ??
										'任务',
									ASPECT.mission,
								)
							"
							@mouseleave="hoverCardLeave">
							<img
								:src="missionImage(game.selectedMission.cardId)"
								:alt="
									missionCardOf(game.selectedMission)?.name ??
									'任务'
								"
								draggable="false"
								class="block w-full rounded-2xl border border-[#f1a66a]/40 object-cover shadow-[0_18px_38px_-18px_rgba(0,0,0,0.95)]" />
							<span
								v-if="
									game.missionDefense(
										game.selectedMission,
									) !==
									(missionCardOf(game.selectedMission)
										?.defense ?? 0)
								"
								class="absolute top-1.5 left-1.5 rounded-full border border-rose-300/55 bg-rose-950/90 px-2 py-0.5 text-[calc(13.5px*var(--ui-small-fs))] leading-4 font-semibold text-rose-100 tabular-nums backdrop-blur-sm">
								防御
								{{ game.missionDefense(game.selectedMission) }}
							</span>
							<ResistZoomBadge
								@zoom="
									openZoom(
										missionImage(
											game.selectedMission.cardId,
										),
										missionCardOf(game.selectedMission)
											?.name ?? '任务',
									)
								" />
						</div>

						<div class="min-w-0 flex-1">
							<div class="flex items-baseline gap-2">
								<h2
									class="text-[calc(15px*var(--ui-fs))] font-semibold text-white/85">
									面对的敌人
								</h2>
								<span
									class="text-[calc(13px*var(--ui-small-fs))] text-white/35">
									{{ game.selectedMission.enemies.length }} 张
								</span>
							</div>
							<div
								v-if="game.selectedMission.enemies.length"
								class="enemy-row mt-3 flex flex-wrap items-start gap-3">
								<div
									v-for="e in game.selectedMission.enemies"
									:key="e.uid"
									class="board-enemy card-enemy relative shrink-0"
									:title="enemyTitle(e)"
									@mouseenter="
										e.faceUp &&
										hoverCardEnter(
											$event,
											enemyImage(e.typeId),
											enemyCardOf(e)?.name ?? '敌人',
											ASPECT.enemy,
										)
									"
									@mouseleave="hoverCardLeave">
									<img
										:src="
											e.faceUp
												? enemyImage(e.typeId)
												: BACK.enemy
										"
										:alt="
											e.faceUp
												? (enemyCardOf(e)?.name ??
													'敌人')
												: '暗置的敌人'
										"
										draggable="false"
										class="block w-full rounded-xl border border-white/10 object-cover shadow-[0_12px_28px_-16px_rgba(0,0,0,0.95)]"
										:class="e.faceUp ? '' : 'opacity-85'" />
									<span
										v-if="e.faceUp"
										class="absolute top-1.5 left-1.5 rounded-full border px-2 py-0.5 text-[calc(14px*var(--ui-fs))] leading-4 font-semibold tabular-nums backdrop-blur-sm"
										:class="
											e.benigno
												? 'border-emerald-300/55 bg-emerald-950/90 text-emerald-100'
												: 'border-rose-300/55 bg-rose-950/90 text-rose-100'
										">
										{{
											enemyDefOf(e, game.selectedMission)
										}}
									</span>
									<ResistZoomBadge
										v-if="e.faceUp"
										@zoom="
											openZoom(
												enemyImage(e.typeId),
												enemyCardOf(e)?.name ?? '敌人',
											)
										" />
								</div>
							</div>
							<p
								v-else
								class="mt-3 text-[calc(13.5px*var(--ui-small-fs))] text-white/30">
								此任务没有敌人。
							</p>
						</div>
					</div>
				</section>
			</div>

			<!-- 场上 -->
			<div
				class="resist-drawer"
				:class="{ 'is-open': mobileDrawer === 'board' }">
				<button
					type="button"
					class="resist-drawer-close replay-allow"
					@click="mobileDrawer = null">
					收起 ✕
				</button>
				<section
					class="mt-5 shrink-0 rounded-2xl border border-white/10 bg-white/[0.025] p-3 sm:p-4 lg:mt-3 lg:p-3">
					<div
						class="flex flex-wrap items-center justify-between gap-2">
						<div
							class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
							<h2
								class="text-[calc(15px*var(--ui-fs))] font-semibold text-white/85">
								场上
							</h2>
							<span
								class="text-[calc(13px*var(--ui-small-fs))] text-white/35">
								隐匿
								{{
									game.playArea.length - revealedPlayedCount
								}}
								/ 现身 {{ revealedPlayedCount }}
							</span>
						</div>
						<div
							class="flex items-center gap-2 rounded-xl border border-[#f1a66a]/30 bg-[#f1a66a]/[0.08] px-3 py-1.5">
							<span
								class="text-[calc(12.5px*var(--ui-small-fs))] tracking-wider text-white/50">
								本轮攻击强度
							</span>
							<span
								class="text-[calc(22px*var(--ui-fs))] leading-none font-semibold text-[#ffd9b8] tabular-nums">
								{{ game.attackStrength }}
							</span>
						</div>
					</div>

					<div
						v-if="playedList.length"
						class="card-row mt-3 flex flex-wrap gap-3 lg:flex-nowrap lg:overflow-x-auto lg:pb-1">
						<div
							v-for="p in playedList"
							:key="p.uid"
							class="played-card board-played card-hand shrink-0"
							:class="
								p.persona === 'hidden'
									? 'is-hidden'
									: 'is-revealed'
							"
							:title="playedTitle(p)"
							@mouseenter="
								hoverCardEnter(
									$event,
									p.image,
									p.name,
									ASPECT.maquis,
								)
							"
							@mouseleave="hoverCardLeave">
							<img
								:src="p.image"
								:alt="`${p.name} · ${p.personaLabel}`"
								draggable="false"
								class="block w-full" />
							<span class="played-half left" aria-hidden="true" />
							<span
								class="played-half right"
								aria-hidden="true" />
							<span
								class="absolute top-1.5 left-1.5 rounded-full border px-2 py-0.5 text-[calc(14.5px*var(--ui-fs))] leading-4 font-semibold tabular-nums backdrop-blur-sm"
								:class="
									p.persona === 'revealed'
										? 'border-orange-300/70 bg-[#3a1608]/90 text-[#ffd9b8]'
										: 'border-sky-300/70 bg-[#0b1a2e]/90 text-sky-100'
								">
								{{ p.total }}
							</span>
							<ResistZoomBadge
								@zoom="openZoom(p.image, p.name)" />
						</div>
					</div>
					<p
						v-else
						class="mt-2 text-[calc(13.5px*var(--ui-small-fs))] text-white/30">
						还没有游击队员在场。从下方手牌打出一张开始筹划。
					</p>

					<div
						v-if="game.step === 'attack'"
						class="attack-start-row mt-3 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
						<button
							type="button"
							class="rounded-xl px-4 py-2 text-[calc(14.5px*var(--ui-fs))] font-semibold transition-all duration-200 focus-visible:ring-2 focus-visible:ring-white/55 focus-visible:outline-none"
							:class="
								game.canFinishAttack
									? 'cursor-pointer bg-[#f1a66a] text-[#1c0f09] hover:-translate-y-0.5'
									: 'cursor-not-allowed border border-white/10 bg-white/[0.03] text-white/30'
							"
							:disabled="!game.canFinishAttack"
							@click="onStartTargets">
							开始目标结算（攻击强度 {{ game.attackStrength }}）
						</button>
						<span
							class="text-[calc(13px*var(--ui-small-fs))] leading-4 text-white/40">
							{{
								game.canFinishAttack
									? "用攻击强度逐个解决任务与敌人。"
									: `还需打出 ${game.handMaquis.length} 张手牌中的游击队牌。`
							}}
						</span>
					</div>
				</section>
			</div>

			<!-- 手牌 -->
			<div
				class="resist-drawer"
				:class="{ 'is-open': mobileDrawer === 'hand' }">
				<button
					type="button"
					class="resist-drawer-close replay-allow"
					@click="mobileDrawer = null">
					收起 ✕
				</button>
				<section
					class="mt-3 shrink-0 rounded-2xl border border-white/10 bg-white/[0.025] p-3 sm:p-4 lg:p-3">
					<div
						class="flex flex-wrap items-baseline justify-between gap-2">
						<div
							class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
							<h2
								class="text-[calc(15px*var(--ui-fs))] font-semibold text-white/85">
								手牌
							</h2>
						</div>
						<p
							v-if="canPlayNow"
							class="text-[calc(13px*var(--ui-small-fs))] text-white/35">
							点击游击队员选择身份与行动
						</p>
					</div>

					<div
						class="resist-hand-row card-row mt-3 flex flex-wrap items-start gap-3 lg:flex-nowrap lg:overflow-x-auto lg:pb-1">
						<template v-for="id in game.hand" :key="id">
							<div
								v-if="isSpyId(id)"
								class="hand-spy card-hand relative shrink-0 overflow-hidden rounded-xl border border-white/10 shadow-[0_10px_24px_-14px_rgba(0,0,0,0.95)]"
								@mouseenter="
									hoverCardEnter(
										$event,
										spyImage(id),
										'间谍',
										ASPECT.spy,
									)
								"
								@mouseleave="hoverCardLeave">
								<img
									:src="spyImage(id)"
									alt="间谍"
									draggable="false"
									class="block w-full" />
								<ResistZoomBadge
									@zoom="openZoom(spyImage(id), '间谍')" />
							</div>
							<button
								v-else
								type="button"
								class="hand-card card-hand group relative shrink-0 cursor-pointer rounded-xl border border-white/10 text-left transition-all duration-200 hover:-translate-y-1 hover:border-[#f1a66a]/60 hover:shadow-[0_18px_36px_-16px_rgba(241,166,106,0.45)] focus-visible:ring-2 focus-visible:ring-[#ffd9b8]/80 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
								:disabled="!canPlayNow"
								:aria-label="`打出手牌 ${maquisOf(id)?.name ?? id}`"
								@mouseenter="
									hoverCardEnter(
										$event,
										maquisImage(id),
										maquisOf(id)?.name ?? id,
										ASPECT.maquis,
									)
								"
								@mouseleave="hoverCardLeave"
								@click="openPlayDialog(id)">
								<img
									:src="maquisImage(id)"
									:alt="maquisOf(id)?.name ?? id"
									draggable="false"
									class="block w-full rounded-xl" />
								<ResistZoomBadge
									@zoom="
										openZoom(
											maquisImage(id),
											maquisOf(id)?.name ?? id,
										)
									" />
							</button>
						</template>
						<p
							v-if="!game.hand.length"
							class="py-3 text-[calc(13.5px*var(--ui-small-fs))] text-white/30">
							手牌为空。
						</p>
					</div>
				</section>
			</div>

			<!-- 移动端底部工具栏：主操作区常驻，场上/手牌抽屉展开 -->
			<div class="resist-mobile-bar shrink-0">
				<button
					type="button"
					class="replay-allow flex-1 rounded-xl border border-white/12 bg-white/5 px-2 py-2 text-[calc(14px*var(--ui-fs))] text-white/70"
					:class="{ 'is-active': mobileDrawer === 'board' }"
					@click="
						mobileDrawer = mobileDrawer === 'board' ? null : 'board'
					">
					🃏 场上
				</button>
				<button
					type="button"
					class="replay-allow flex-1 rounded-xl border border-white/12 bg-white/5 px-2 py-2 text-[calc(14px*var(--ui-fs))] text-white/70"
					:class="{ 'is-active': mobileDrawer === 'hand' }"
					@click="
						mobileDrawer = mobileDrawer === 'hand' ? null : 'hand'
					">
					✋ 手牌 {{ game.hand.length }}
				</button>
				<button
					type="button"
					class="replay-allow flex-1 rounded-xl border border-white/12 bg-white/5 px-2 py-2 text-[calc(14px*var(--ui-fs))] text-white/70"
					@click="logShow = true">
					📜 日志
				</button>
			</div>
			<div
				v-if="mobileDrawer"
				class="resist-mobile-mask replay-allow"
				@click="mobileDrawer = null" />
		</div>

		<!-- 任务预览（非模态，点四周取消） -->
		<Teleport to="body">
			<Transition name="mission-pop">
				<div
					v-if="
						previewMissionCard &&
						previewMission &&
						game.stage === 'play'
					"
					class="fixed inset-0 z-[60] flex items-center justify-center p-4"
					role="dialog"
					aria-modal="false"
					:aria-label="`任务预览：${previewMissionCard.name}`"
					@click.self="closeMissionPreview">
					<div
						class="mission-pop-panel flex flex-col items-center gap-3"
						@click.stop>
						<img
							:src="missionImage(previewMission.cardId)"
							:alt="previewMissionCard.name"
							draggable="false"
							class="mission-preview-img block rounded-2xl border border-[#f1a66a]/35 shadow-[0_34px_80px_-24px_rgba(0,0,0,0.98)]" />
						<div class="flex items-center gap-2">
							<button
								type="button"
								class="cursor-pointer rounded-xl bg-[#f1a66a] px-5 py-2.5 text-[calc(15px*var(--ui-fs))] font-semibold text-[#1c0f09] transition-transform duration-200 hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
								@click="confirmPreviewMission">
								进行此任务
							</button>
							<button
								type="button"
								class="cursor-pointer rounded-xl border border-white/15 bg-black/45 px-4 py-2.5 text-[calc(14px*var(--ui-fs))] text-white/65 transition-colors hover:border-white/30 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
								@click="closeMissionPreview">
								取消
							</button>
						</div>
					</div>
				</div>
			</Transition>
		</Teleport>

		<!-- 目标结算 -->
		<ResistModal
			:show="
				game.step === 'targets' &&
				!game.isBusy &&
				!game.result &&
				!game.replayMode
			"
			:closable="false"
			eyebrow="攻击阶段 · 分配攻击值"
			:title="`目标结算 · 剩余攻击 ${game.attackRemaining}`"
			:hint="`所选任务【${selectedMissionName}】：逐个支付目标的当前防御值将其解决；攻击值不能保留，只要还有付得起的目标就要继续结算。`"
			max-width="960px">
			<div
				class="flex flex-wrap items-center gap-3 rounded-2xl border border-[#f1a66a]/30 bg-[#f1a66a]/[0.08] px-4 py-3">
				<div class="flex items-baseline gap-2">
					<span
						class="text-[calc(12.5px*var(--ui-small-fs))] tracking-[0.16em] text-white/50">
						剩余攻击值
					</span>
					<span
						class="text-[calc(34px*var(--ui-fs))] leading-none font-semibold text-[#ffd9b8] tabular-nums">
						{{ game.attackRemaining }}
					</span>
				</div>
				<p
					class="min-w-[180px] flex-1 text-[calc(13.5px*var(--ui-small-fs))] leading-5 text-white/45">
					防御值不高于剩余攻击值的目标可以解决。被「弃掉」的敌人不触发任何效果。
				</p>
			</div>

			<div
				class="mt-3.5 grid grid-cols-2 items-start gap-2.5 sm:grid-cols-3 md:grid-cols-4">
				<div
					v-for="t in game.targetsView"
					:key="`${t.kind}:${t.uid}`"
					class="flex flex-col rounded-2xl border p-2"
					:class="[
						t.kind === 'mission' ? 'col-span-2' : '',
						t.eligible
							? 'border-white/10 bg-white/[0.03]'
							: 'border-rose-400/25 bg-rose-500/[0.05]',
					]">
					<div
						class="mx-auto w-full"
						:class="
							t.kind === 'mission'
								? 'max-w-[300px]'
								: 'max-w-[160px]'
						">
						<ResistCard
							:image="t.image ?? ''"
							:alt="t.name"
							:badge="t.defense"
							:badge-tone="
								t.kind === 'mission' ? 'danger' : 'accent'
							"
							:dim="
								!t.eligible || t.defense > game.attackRemaining
							" />
					</div>
					<p
						v-if="!t.eligible"
						class="mt-1 text-center text-[calc(12.5px*var(--ui-small-fs))] leading-4 text-rose-200/85">
						{{ t.block }}
					</p>
					<div class="mt-auto pt-2">
						<button
							type="button"
							class="w-full rounded-xl border px-2 py-1.5 text-[calc(13.5px*var(--ui-small-fs))] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-[#ffd9b8]/60 focus-visible:outline-none"
							:class="
								t.eligible && t.defense <= game.attackRemaining
									? 'cursor-pointer border-[#f1a66a]/55 bg-[#f1a66a]/20 text-[#ffe3c8] hover:bg-[#f1a66a]/30'
									: 'cursor-not-allowed border-white/10 bg-white/[0.02] text-white/30'
							"
							:disabled="
								!t.eligible ||
								t.defense > game.attackRemaining ||
								game.isBusy
							"
							@click="onDefeat(t.kind, t.uid)">
							{{
								!t.eligible
									? "暂不可解决"
									: t.defense > game.attackRemaining
										? "攻击值不足"
										: `解决 · 支付 ${t.defense}`
							}}
						</button>
					</div>
				</div>
			</div>
			<p
				class="mt-3 text-center text-[calc(12.5px*var(--ui-small-fs))] text-white/30">
				没有付得起的目标时自动进入后果阶段。
			</p>
		</ResistModal>

		<!-- 效果选择弹窗 -->
		<ResistModal
			:show="!!promptReq && !game.replayMode"
			:closable="false"
			:eyebrow="promptReq?.eyebrow"
			:title="promptReq?.title ?? ''"
			:hint="promptReq?.hint"
			:max-width="promptMaxWidth">
			<div v-if="promptReq" class="grid gap-2.5" :class="promptGridClass">
				<button
					v-for="opt in promptReq.options"
					:key="opt.key"
					type="button"
					class="group flex cursor-pointer flex-col items-stretch rounded-2xl border border-white/10 bg-white/[0.035] text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[#f1a66a]/55 hover:bg-[#f1a66a]/[0.08] focus-visible:ring-2 focus-visible:ring-[#ffd9b8]/70 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
					:class="promptHasImages ? 'p-2' : 'p-3.5'"
					:disabled="opt.disabled"
					@mouseenter="
						opt.image &&
						hoverCardEnter($event, opt.image, opt.label, undefined)
					"
					@mouseleave="hoverCardLeave"
					@click="answerPrompt(opt.key)">
					<span v-if="opt.image" class="relative block">
						<img
							:src="opt.image"
							:alt="opt.label"
							draggable="false"
							class="block w-full rounded-xl border border-white/10 object-cover" />
						<ResistZoomBadge
							compact
							@zoom="openZoom(opt.image, opt.label)" />
					</span>
					<span
						class="block text-[calc(14px*var(--ui-fs))] leading-4 font-semibold text-white/90"
						:class="opt.image ? 'mt-2 px-0.5' : ''">
						{{ opt.label }}
					</span>
					<span
						v-if="opt.detail"
						class="mt-1 block text-[calc(12.5px*var(--ui-small-fs))] leading-4 text-white/45"
						:class="opt.image ? 'px-0.5' : ''">
						{{ opt.detail }}
					</span>
				</button>
			</div>
		</ResistModal>

		<!-- 查看牌库顶 -->
		<ResistModal
			:show="!!lookReq && !game.replayMode"
			:closable="false"
			eyebrow="查看与调整"
			:title="lookReq?.title ?? ''"
			:hint="lookReq?.hint"
			max-width="1000px">
			<div
				v-if="lookReq"
				class="rounded-xl border border-white/10 bg-white/[0.025] px-3 py-2 text-[calc(13px*var(--ui-small-fs))] leading-4 text-white/50">
				{{ lookMarkHint }}
				<span class="ml-1 text-white/30"
					>顺序从左到右：越靠左越先被抽到。</span
				>
			</div>
			<div
				v-if="lookReq"
				class="mt-3 flex flex-wrap items-start justify-center gap-3">
				<div
					v-for="(c, i) in lookCards"
					:key="c.key"
					class="flex w-[200px] shrink-0 flex-col items-stretch sm:w-[220px]">
					<div
						class="mb-1 flex items-center justify-between px-0.5 text-[calc(12px*var(--ui-small-fs))] text-white/35">
						<span>第 {{ i + 1 }} 张</span>
						<span class="flex gap-1">
							<button
								type="button"
								class="grid h-5 w-5 cursor-pointer place-items-center rounded-md border border-white/10 bg-white/5 text-white/55 transition-colors hover:border-white/30 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-25"
								:disabled="i === 0"
								title="前移（更靠近牌库顶）"
								@click="lookMove(c.key, -1)">
								↑
							</button>
							<button
								type="button"
								class="grid h-5 w-5 cursor-pointer place-items-center rounded-md border border-white/10 bg-white/5 text-white/55 transition-colors hover:border-white/30 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-25"
								:disabled="i === lookCards.length - 1"
								title="后移（更靠近牌库底）"
								@click="lookMove(c.key, 1)">
								↓
							</button>
						</span>
					</div>
					<ResistCard
						:image="c.image"
						:alt="c.label"
						:selected="lookMarked.includes(c.key)"
						clickable
						lift
						@click="lookToggle(c.key)" />
					<span
						class="mt-1.5 block rounded-lg border px-1.5 py-1 text-center text-[calc(12.5px*var(--ui-small-fs))] leading-4"
						:class="lookCardState(c.key).cls">
						{{ lookCardState(c.key).text }}
					</span>
				</div>
			</div>
			<div
				v-if="lookReq"
				class="mt-4 flex flex-wrap items-center justify-end gap-2">
				<span
					class="mr-auto text-[calc(13px*var(--ui-small-fs))] text-white/35">
					{{
						lookIsPick
							? `已选 ${lookMarked.length} / 1`
							: `已标记 ${lookMarked.length} 张`
					}}
				</span>
				<button
					type="button"
					class="rounded-xl px-4 py-2 text-[calc(14.5px*var(--ui-fs))] font-semibold transition-all duration-200 focus-visible:ring-2 focus-visible:ring-white/50 focus-visible:outline-none"
					:class="
						lookCanSubmit
							? 'cursor-pointer bg-[#f1a66a] text-[#1c0f09] hover:-translate-y-0.5'
							: 'cursor-not-allowed border border-white/10 bg-white/[0.03] text-white/30'
					"
					:disabled="!lookCanSubmit"
					@click="lookSubmit">
					{{ lookConfirmLabel }}
				</button>
			</div>
		</ResistModal>

		<!-- 选择身份与行动：上方大图，下方按钮 -->
		<ResistModal
			:show="
				!!playDialog &&
				!!playTargetDef &&
				!game.isBusy &&
				!game.replayMode
			"
			:eyebrow="`${game.step === 'plan' ? '筹划阶段' : '攻击阶段'} · 选择身份与行动`"
			:title="playTargetDef?.name ?? ''"
			max-width="880px"
			@close="closePlayDialog">
			<div class="flex flex-col items-center">
				<div
					class="play-dialog-img relative overflow-hidden rounded-2xl border border-white/10 shadow-[0_24px_56px_-24px_rgba(0,0,0,0.98)]">
					<img
						:src="playImage"
						:alt="`${playTargetDef?.name ?? ''} · 隐匿与现身`"
						draggable="false"
						class="block w-full select-none" />
					<span
						class="dialog-half left"
						:class="{
							dim: playHover === 'revealed',
							'glow-hidden': playHover === 'hidden',
						}"
						aria-hidden="true" />
					<span
						class="dialog-half right"
						:class="{
							dim: playHover === 'hidden',
							'glow-revealed': playHover === 'revealed',
						}"
						aria-hidden="true" />
				</div>
				<div class="mt-3 grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
					<div
						v-for="opt in playOptions"
						:key="opt.persona"
						class="flex flex-col rounded-2xl border p-3 transition-colors"
						:class="opt.columnClass"
						@mouseenter="playHover = opt.persona"
						@mouseleave="playHover = null">
						<p
							class="text-[calc(13.5px*var(--ui-small-fs))] font-semibold tracking-[0.14em]"
							:class="opt.titleClass">
							{{ opt.label }} · 攻击 {{ opt.attack }}
						</p>
						<p
							v-if="opt.hasAction"
							class="mt-1 text-[calc(13.5px*var(--ui-small-fs))] leading-4 text-white/55">
							{{ opt.actionLabel }}
						</p>
						<p
							v-else
							class="mt-1 text-[calc(13.5px*var(--ui-small-fs))] leading-4 text-white/35">
							该身份没有行动
						</p>

						<div class="mt-2.5 flex flex-1 flex-col gap-1.5">
							<button
								type="button"
								class="w-full rounded-xl border px-3 py-2 text-[calc(14px*var(--ui-fs))] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-white/50 focus-visible:outline-none"
								:class="
									opt.canPlain
										? 'cursor-pointer border-white/15 bg-white/[0.06] text-white/85 hover:border-white/35 hover:bg-white/[0.1]'
										: 'cursor-not-allowed border-white/10 bg-white/[0.02] text-white/30'
								"
								:disabled="!opt.canPlain"
								@click="doPlay(opt.persona, false)">
								仅打出（攻击 {{ opt.attack }}）
							</button>
							<button
								v-if="opt.hasAction"
								type="button"
								class="w-full rounded-xl border px-3 py-2 text-[calc(14px*var(--ui-fs))] font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-[#ffd9b8]/65 focus-visible:outline-none"
								:class="
									opt.canAction
										? 'cursor-pointer border-[#f1a66a]/55 bg-[#f1a66a]/20 text-[#ffe3c8] hover:bg-[#f1a66a]/30'
										: 'cursor-not-allowed border-white/10 bg-white/[0.02] text-white/30'
								"
								:disabled="!opt.canAction"
								@click="doPlay(opt.persona, true)">
								打出并发动行动
							</button>
							<p
								v-if="opt.blockReason"
								class="text-[calc(13px*var(--ui-small-fs))] leading-4 text-rose-200/85">
								{{ opt.blockReason }}
							</p>
							<p
								v-else-if="opt.actionReason"
								class="text-[calc(13px*var(--ui-small-fs))] leading-4 text-amber-200/75">
								{{ opt.actionReason }}
							</p>
						</div>
					</div>
				</div>
			</div>
		</ResistModal>

		<!-- 结算 -->
		<ResistModal
			:show="!!resultMeta && !game.replayMode"
			:closable="false"
			eyebrow="抵抗结算"
			:title="resultTitle"
			:hint="resultHint"
			max-width="580px">
			<div v-if="result && resultMeta" class="flex flex-col gap-3">
				<div
					class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3"
					:class="resultMeta.cls">
					<div>
						<p
							class="text-[calc(12.5px*var(--ui-small-fs))] tracking-[0.18em] opacity-70">
							结局
						</p>
						<p
							class="mt-0.5 text-[calc(20px*var(--ui-fs))] leading-7 font-semibold">
							{{ resultMeta.badge }}
						</p>
					</div>
					<div class="text-right">
						<p
							class="text-[calc(12.5px*var(--ui-small-fs))] tracking-[0.18em] opacity-70">
							最终胜利点
						</p>
						<p
							class="mt-0.5 text-[calc(30px*var(--ui-fs))] leading-none font-semibold tabular-nums">
							{{ result.vp }}
						</p>
					</div>
				</div>

				<p
					class="text-[calc(13.5px*var(--ui-small-fs))] leading-5 text-white/45">
					{{ resultMeta.detail }}
				</p>

				<p
					v-if="game.scenarioDef"
					class="rounded-xl border border-[#f1a66a]/25 bg-[#f1a66a]/[0.05] px-3 py-2 text-[calc(13px*var(--ui-small-fs))] leading-4.5 text-white/55">
					<span class="text-[#ffd9b8]/90">
						{{ game.scenarioDef.code }}胜利条件：
					</span>
					{{ game.scenarioDef.win }}
				</p>

				<dl class="grid grid-cols-2 gap-2 sm:grid-cols-3">
					<div
						v-for="stat in resultStats"
						:key="stat.label"
						class="rounded-xl border border-white/10 bg-white/[0.025] px-3 py-2">
						<dt
							class="text-[calc(12.5px*var(--ui-small-fs))] text-white/40">
							{{ stat.label }}
						</dt>
						<dd
							class="mt-0.5 text-[calc(15px*var(--ui-fs))] font-semibold text-white/90 tabular-nums">
							{{ stat.value }}
						</dd>
					</div>
				</dl>

				<p
					v-if="!game.scenarioDef"
					class="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-[calc(12.5px*var(--ui-small-fs))] leading-4 text-white/40">
					评级参考：完成全部 10 个任务为史诗胜利；主动收手时 22+
					重大胜利 · 19–21 胜利 · 15–18 小胜 · 1–14
					平局；失败结局不计分。
				</p>
				<p
					v-else
					class="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-[calc(12.5px*var(--ui-small-fs))] leading-4 text-white/40">
					{{
						game.scenarioDef.kind === "historical"
							? "历史战役：通关后将保存战役进度，依次挑战后续历史剧本；失败不计分。"
							: "剧本模式：达成胜利条件即通关；未达成或失败不计分。"
					}}
				</p>

				<div class="mt-1 flex flex-wrap items-center justify-end gap-2">
					<button
						type="button"
						:disabled="replaySaved"
						class="rounded-xl border px-3.5 py-2 text-[calc(14px*var(--ui-fs))] transition-colors focus-visible:ring-2 focus-visible:ring-[#ffd9b8]/60 focus-visible:outline-none"
						:class="
							replaySaved
								? 'cursor-default border-emerald-300/35 bg-emerald-400/10 text-emerald-100/80'
								: 'cursor-pointer border-[#f1a66a]/45 bg-[#f1a66a]/10 text-[#ffe3c8] hover:border-[#f1a66a]/70 hover:bg-[#f1a66a]/20'
						"
						@click="saveReplay">
						{{ replaySaved ? "回放已保存" : "保存回放" }}
					</button>
					<button
						type="button"
						class="cursor-pointer rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-[calc(14px*var(--ui-fs))] text-white/55 transition-colors hover:border-white/25 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
						@click="leaveHome">
						返回主页
					</button>
					<button
						type="button"
						class="cursor-pointer rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-[calc(14px*var(--ui-fs))] text-white/70 transition-colors hover:border-white/30 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
						@click="backToSetup">
						返回设置
					</button>
					<button
						type="button"
						class="cursor-pointer rounded-xl bg-[#f1a66a] px-4 py-2 text-[calc(14.5px*var(--ui-fs))] font-semibold text-[#1c0f09] transition-transform duration-200 hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
						@click="restartSame">
						再来一局（{{ modeLabel }}）
					</button>
				</div>
			</div>
		</ResistModal>

		<!-- 日志 -->
		<ResistModal
			v-model:show="logShow"
			eyebrow="本局"
			title="行动日志"
			max-width="560px">
			<ResistLog :entries="game.log" class="max-h-[62vh]" />
		</ResistModal>

		<GameExitDialog
			:show="exitShow && !game.replayMode"
			title="退出游戏"
			subtitle="本局进度不会保存：返回设置或主页后，需要重新开始一局。"
			@cancel="exitShow = false"
			@setup="backToSetup"
			@home="leaveHome" />

		<!-- 回放控制条 -->
		<ReplayBar
			v-if="game.replayMode"
			:collapsed="replayCollapsed"
			:index="game.replayIndex"
			:total="replayTotal"
			:label="replayLabel"
			accent="#f1a66a"
			@step="replayStep"
			@goto="replayGoto"
			@collapse="replayCollapsed = true"
			@expand="replayCollapsed = false"
			@exit="closeReplay" />

		<!-- 悬浮预览（PC）与全屏放大 -->
		<ResistHoverPreview />
		<ResistZoom />
	</div>
</template>

<style scoped>
/* 场上已打出牌：突出选择的一面 */
.played-card {
	position: relative;
	overflow: hidden;
	border-radius: 12px;
	transition:
		box-shadow 220ms ease,
		transform 220ms ease;
}
.played-card.is-hidden {
	box-shadow:
		0 0 22px -4px rgba(56, 189, 248, 0.55),
		0 12px 26px -14px rgba(0, 0, 0, 0.95);
}
.played-card.is-revealed {
	box-shadow:
		0 0 22px -4px rgba(249, 115, 22, 0.62),
		0 12px 26px -14px rgba(0, 0, 0, 0.95);
}
.played-half {
	position: absolute;
	top: 0;
	bottom: 0;
	width: 50%;
	pointer-events: none;
	transition:
		background 240ms ease,
		box-shadow 240ms ease;
}
.played-half.left {
	left: 0;
	border-radius: 12px 0 0 12px;
}
.played-half.right {
	left: 50%;
	border-radius: 0 12px 12px 0;
}
.played-card.is-hidden .played-half.right,
.played-card.is-revealed .played-half.left {
	background: rgba(8, 6, 5, 0.58);
	-webkit-backdrop-filter: grayscale(1) brightness(0.62);
	backdrop-filter: grayscale(1) brightness(0.62);
}
.played-card.is-hidden .played-half.left {
	animation: playedGlowHidden 2.6s ease-in-out infinite;
}
.played-card.is-revealed .played-half.right {
	animation: playedGlowRevealed 2.6s ease-in-out infinite;
}
@keyframes playedGlowHidden {
	0%,
	100% {
		box-shadow:
			inset 0 0 0 2px rgba(125, 211, 252, 0.88),
			inset 0 0 22px rgba(56, 189, 248, 0.36);
	}
	50% {
		box-shadow:
			inset 0 0 0 2px rgba(186, 230, 253, 1),
			inset 0 0 42px rgba(56, 189, 248, 0.68);
	}
}
@keyframes playedGlowRevealed {
	0%,
	100% {
		box-shadow:
			inset 0 0 0 2px rgba(251, 146, 60, 0.9),
			inset 0 0 22px rgba(249, 115, 22, 0.4);
	}
	50% {
		box-shadow:
			inset 0 0 0 2px rgba(254, 215, 170, 1),
			inset 0 0 42px rgba(249, 115, 22, 0.72);
	}
}

/* 打出弹窗：悬停某侧时高亮对应半边 */
.dialog-half {
	position: absolute;
	top: 0;
	bottom: 0;
	width: 50%;
	pointer-events: none;
	transition:
		background 180ms ease,
		box-shadow 180ms ease,
		opacity 180ms ease;
}
.dialog-half.left {
	left: 0;
	border-radius: 16px 0 0 16px;
}
.dialog-half.right {
	left: 50%;
	border-radius: 0 16px 16px 0;
}
.dialog-half.dim {
	background: rgba(8, 6, 5, 0.58);
	-webkit-backdrop-filter: grayscale(1) brightness(0.64);
	backdrop-filter: grayscale(1) brightness(0.64);
}
.dialog-half.glow-hidden {
	box-shadow:
		inset 0 0 0 3px rgba(125, 211, 252, 0.95),
		inset 0 0 46px rgba(56, 189, 248, 0.45);
}
.dialog-half.glow-revealed {
	box-shadow:
		inset 0 0 0 3px rgba(251, 146, 60, 0.95),
		inset 0 0 46px rgba(249, 115, 22, 0.48);
}

/* 任务预览：非模态浮层 */
.mission-pop-enter-active,
.mission-pop-leave-active {
	transition: opacity 160ms ease;
}
.mission-pop-enter-active .mission-pop-panel,
.mission-pop-leave-active .mission-pop-panel {
	transition:
		transform 200ms cubic-bezier(0.22, 1, 0.36, 1),
		opacity 180ms ease;
}
.mission-pop-enter-from,
.mission-pop-leave-to {
	opacity: 0;
}
.mission-pop-enter-from .mission-pop-panel,
.mission-pop-leave-to .mission-pop-panel {
	transform: translateY(10px) scale(0.97);
	opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
	.played-card.is-hidden .played-half.left,
	.played-card.is-revealed .played-half.right {
		animation: none;
		box-shadow:
			inset 0 0 0 2px rgba(255, 255, 255, 0.85),
			inset 0 0 22px rgba(255, 255, 255, 0.18);
	}
	.mission-pop-enter-active,
	.mission-pop-leave-active,
	.mission-pop-enter-active .mission-pop-panel,
	.mission-pop-leave-active .mission-pop-panel {
		transition: none;
	}
}

/* 卡牌尺寸：随视口放大（手牌 / 场上牌 / 间谍同宽；任务与敌人同步放大） */
.card-hand {
	width: 172px;
}
.card-mission {
	max-width: 320px;
}
.card-enemy {
	width: 148px;
}
@media (min-width: 640px) {
	.card-hand {
		width: 244px;
	}
	.card-mission {
		max-width: 356px;
	}
	.card-enemy {
		width: 168px;
	}
}
@media (min-width: 1024px) {
	.card-hand {
		width: 188px;
	}
	.card-mission {
		max-width: 300px;
	}
	.card-enemy {
		width: 144px;
	}
}
@media (min-width: 1280px) {
	.card-hand {
		width: 232px;
	}
	.card-mission {
		max-width: 328px;
	}
	.card-enemy {
		width: 164px;
	}
}
@media (min-width: 1440px) {
	.card-hand {
		width: 252px;
	}
	.card-mission {
		max-width: 368px;
	}
	.card-enemy {
		width: 172px;
	}
}
@media (min-width: 1680px) {
	.resist-board {
		max-width: 1680px;
	}
	.card-hand {
		width: 300px;
	}
	.card-mission {
		max-width: 440px;
	}
	.card-enemy {
		width: 204px;
	}
}

/* 任务预览与打出弹窗大图：按视口高度自适应放大 */
.mission-preview-img {
	width: min(88vw, calc(76dvh * 1.522), 780px);
}
.play-dialog-img {
	width: min(88vw, calc(52dvh * 1.522), 720px);
}

/* PC 视口高度较低时：压缩区块留白，优先保证不出现滚动条 */
@media (min-width: 1024px) and (max-height: 1100px) {
	.resist-board {
		padding-bottom: 8px !important;
	}
	.resist-board section {
		padding: 10px !important;
	}
	.resist-board section + section {
		margin-top: 8px !important;
	}
	.resist-board > header {
		margin-bottom: 8px;
	}
	.resist-board .phase-hint {
		margin-bottom: 8px;
	}
	.resist-board .enemy-row,
	.resist-board .card-row {
		margin-top: 8px;
	}
	.resist-board .attack-start-row {
		margin-top: 8px;
		padding-top: 8px;
	}
}

/* 中等高度的 PC 视口（如 1440×900）：卡牌略收一档 */
@media (min-width: 1024px) and (min-height: 841px) and (max-height: 920px) {
	.card-hand {
		width: 236px;
	}
	.card-mission {
		max-width: 336px;
	}
	.card-enemy {
		width: 160px;
	}
}

/* 较矮的 PC 视口（如 1366×768）：进一步压缩并以略小尺寸保证完整显示 */
@media (min-width: 1024px) and (max-height: 840px) {
	.resist-board section {
		padding: 8px !important;
	}
	.resist-board section + section {
		margin-top: 6px !important;
	}
	.resist-board > header {
		margin-bottom: 6px;
	}
	.resist-board .phase-hint {
		margin-bottom: 6px;
	}
	.resist-board .enemy-row,
	.resist-board .card-row {
		margin-top: 6px;
	}
	.resist-board .attack-start-row {
		margin-top: 6px;
		padding-top: 6px;
	}
	.card-hand {
		width: 184px;
	}
	.card-mission {
		max-width: 270px;
	}
	.card-enemy {
		width: 136px;
	}
}
@media (max-width: 639px) {
	.resist-mode-detail,
	.resist-scenario-sub,
	.resist-scenario-tag {
		display: none;
	}
	.resist-scenario-grid,
	.resist-campaign-grid {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
}
@media (min-width: 1024px) {
	.resist-mobile-bar,
	.resist-mobile-mask,
	.resist-drawer-close {
		display: none;
	}
}
@media (max-width: 1023px) {
	.resist-board {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
		overflow: hidden;
		padding-bottom: 0;
	}
	.resist-main {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		padding-bottom: 0.75rem;
	}
	.resist-drawer {
		position: fixed;
		left: 0;
		right: 0;
		bottom: 0;
		z-index: 70;
		max-height: min(76dvh, 680px);
		padding: 0.85rem 0.75rem 5rem;
		border: 1px solid rgb(241 166 106 / 0.3);
		border-bottom: 0;
		border-radius: 18px 18px 0 0;
		background: #17120d;
		box-shadow: 0 -20px 60px -20px rgb(0 0 0 / 0.9);
		overflow-y: auto;
		visibility: hidden;
		pointer-events: none;
		transform: translateY(105%);
		transition: transform 240ms cubic-bezier(0.32, 0.72, 0, 1);
	}
	.resist-drawer.is-open {
		visibility: visible;
		pointer-events: auto;
		transform: translateY(0);
	}
	.resist-drawer-close {
		position: sticky;
		top: 0;
		z-index: 5;
		display: inline-flex;
		margin-bottom: 0.5rem;
		margin-left: auto;
		border: 1px solid rgb(241 166 106 / 0.35);
		border-radius: 999px;
		background: rgb(23 18 13 / 0.95);
		padding: 0.25rem 0.75rem;
		color: #ffe3c8;
		font-size: calc(13px * var(--ui-small-fs));
		cursor: pointer;
	}
	.resist-mobile-mask {
		position: fixed;
		inset: 0;
		z-index: 60;
		background: rgb(0 0 0 / 0.62);
		backdrop-filter: blur(2px);
	}
	.resist-mobile-bar {
		position: sticky;
		bottom: 0;
		z-index: 80;
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding-top: 0.5rem;
		border-top: 1px solid rgb(241 166 106 / 0.2);
		background: rgb(10 8 7 / 0.96);
	}
	.resist-mobile-bar .is-active {
		border-color: rgb(241 166 106 / 0.7);
		background: rgb(241 166 106 / 0.16);
		color: #ffe3c8;
	}
	/* 手牌占满整行宽度 */
	.resist-hand-row > .card-hand {
		width: 100%;
	}
}
</style>
