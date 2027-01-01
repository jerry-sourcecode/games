<script setup lang="ts">
/**
 * 《漫威群英传》核心对局界面：选择英雄 / 反派 → 回合制牌桌。
 * 交互：点击手牌看详情与打出；点击英雄 / 盟友选择行动者，再点敌人或密谋执行攻击 / 化解。
 */
import {
	computed,
	nextTick,
	onBeforeUnmount,
	onMounted,
	ref,
	watch,
} from "vue";
import BackHome from "@/components/BackHome.vue";
import GameExitDialog from "@/components/GameExitDialog.vue";
import ReplayBar from "@/components/ReplayBar.vue";
import MCard from "./component/MCard.vue";
import MDetailPanel from "./component/MDetailPanel.vue";
import MHoverPreview from "./component/MHoverPreview.vue";
import MPlayerZone from "./component/MPlayerZone.vue";
import MZoom from "./component/MZoom.vue";
import MRevealModal from "./component/MRevealModal.vue";
import MTopPickModal from "./component/MTopPickModal.vue";
import MResIcon from "./component/MResIcon.vue";
import MZoomBadge from "./component/MZoomBadge.vue";
import {
	clearHoverCard,
	setHoverCard,
	setHoverPreviewBlocked,
} from "./component/preview";
import type { DetailView, Selection } from "./component/detail";
import {
	playSound,
	preloadSounds,
	soundMuted,
	toggleSound,
} from "./game/sound";
import type { PayRequest } from "./component/payment";
import { openZoom } from "./component/zoom";
import {
	buildEncounterDeck,
	cardImage,
	HERO_SETUPS,
	MODULAR_RECOMMEND,
	MODULAR_SETS,
	VILLAIN_SETUPS,
} from "./data/cards";
import { EXPANSION_GROUPS } from "./data/expansions";
import { PLAYABLE_SCENARIOS } from "./data/scenarios";
import { STATUS_LABEL } from "./game/engine";
import { REACTIVE_EVENTS, STATUS_CARD_ID } from "./game/effects";
import { cardOf, genToken, useMarvelGame } from "./game/store";
import type { CardDef, ResourceType, StatusKind } from "./game/types";

const emit = defineEmits<{ exit: [] }>();
const game = useMarvelGame();

/* ---------------------------------------------------------- 存档 / 回放 */

const saveReplayDone = ref(false);

function saveReplay() {
	if (game.saveReplayToLastRecord()) saveReplayDone.value = true;
}

function resumeSave() {
	picked.value = null;
	showLog.value = false;
	saveReplayDone.value = false;
	game.load();
}

function pad2(value: number) {
	return String(value).padStart(2, "0");
}

const savedAtLabel = computed(() => {
	const ts = game.saveMeta?.savedAt;
	if (!ts) return "";
	const d = new Date(ts);
	return `${d.getMonth() + 1}-${d.getDate()} ${pad2(d.getHours())}:${pad2(
		d.getMinutes(),
	)}`;
});

const replayCollapsed = ref(false);
const replayCount = computed(() => game.replayFrames.length);
const replayIndex = computed(() => game.replayIndex);
const replayLabel = computed(() => {
	const next = game.replayFrames[replayIndex.value + 1];
	return next ? `下一步：${next.label}` : "本局结束";
});

function replayStep(delta: number) {
	game.showReplayFrame(replayIndex.value + delta);
}

function replayGoto(index: number) {
	game.showReplayFrame(index);
}

function closeReplay() {
	replayCollapsed.value = false;
	exitShow.value = false;
	game.exitReplay();
	// 退出回放后回到游戏主页（介绍页「游戏记录」Tab）
	emit("exit");
}

/* ---------------------------------------------------------- 选择状态 */

const picked = ref<Selection | null>(null);
/** 重整阶段：玩家自选要领弃的手牌（可多选，可为 0 张），离开重整阶段时弃掉并重抽至上限 */
const readyDiscard = ref<string[]>([]);
const showLog = ref(false);
/** 移动端底部抽屉：英雄/盟友/支援区 */
const mobileDrawer = ref(false);
const mobileSheet = ref(false);
const exitShow = ref(false);
const logRef = ref<HTMLElement | null>(null);
const viewportW = ref(typeof window !== "undefined" ? window.innerWidth : 1440);
/** 手牌尺寸：桌面端 132px，窄屏逐级收窄（仍可横向滚动） */
const handWidth = computed(() =>
	viewportW.value < 640 ? 100 : viewportW.value < 1024 ? 116 : 132,
);
/** PC 端（≥1024px）：悬浮预览 + 右侧栏玩家区域；移动端保留点选底部弹层 */
const isDesktop = computed(() => viewportW.value >= 1024);
/** 窄屏选人页：英雄 / 反派 / 模组分区切换，避免一次铺开上万像素 */
const isNarrowSetup = computed(() => viewportW.value < 768);
const setupTab = ref<"hero" | "villain" | "modular">("hero");

/* ---------------------------------------------------------- 选人界面 */

const HERO_ACCENT: Record<string, string> = {
	"iron-man": "#f59e0b",
	"spider-man": "#ef4444",
	"captain-marvel": "#eab308",
	"black-panther": "#a78bfa",
	"she-hulk": "#34d399",
	"captain-america": "#3b82f6",
	hawkeye: "#f97316",
	"ms-marvel": "#ec4899",
	"black-widow": "#dc2626",
	gam: "#16a34a",
	scw: "#a855f7",
};

const VILLAIN_INFO: Record<string, { level: string; badge: string }> = {
	rhino: {
		level: "新手",
		badge: "border-lime-300/40 bg-lime-300/10 text-lime-200",
	},
	klaw: {
		level: "进阶",
		badge: "border-orange-300/40 bg-orange-300/10 text-orange-200",
	},
	ultron: {
		level: "困难",
		badge: "border-rose-300/40 bg-rose-300/10 text-rose-200",
	},
	crossbones: {
		level: "进阶",
		badge: "border-orange-300/40 bg-orange-300/10 text-orange-200",
	},
	"absorbing-man": {
		level: "进阶",
		badge: "border-sky-300/40 bg-sky-300/10 text-sky-200",
	},
	taskmaster: {
		level: "进阶",
		badge: "border-amber-300/40 bg-amber-300/10 text-amber-200",
	},
	"red-skull": {
		level: "困难",
		badge: "border-rose-300/40 bg-rose-300/10 text-rose-200",
	},
	zola: {
		level: "进阶",
		badge: "border-emerald-300/40 bg-emerald-300/10 text-emerald-200",
	},
	"risky-business": {
		level: "困难",
		badge: "border-fuchsia-300/40 bg-fuchsia-300/10 text-fuchsia-200",
	},
	kang: {
		level: "困难",
		badge: "border-rose-300/40 bg-rose-300/10 text-rose-200",
	},
	"mutagen-formula": {
		level: "进阶",
		badge: "border-orange-300/40 bg-orange-300/10 text-orange-200",
	},
	wrecker: {
		level: "进阶",
		badge: "border-amber-300/40 bg-amber-300/10 text-amber-200",
	},
};

const MODULAR_NAME: Record<string, string> = Object.fromEntries(
	MODULAR_SETS.map((m) => [m.id, m.name]),
);

const heroes = HERO_SETUPS.map((setup) => {
	const hero = cardOf(setup.heroId);
	const alter = cardOf(setup.alterEgoId);
	return {
		setup,
		hero,
		alter,
		accent: HERO_ACCENT[hero?.set ?? ""] ?? "#dcb56b",
	};
});

const villains = VILLAIN_SETUPS.map((setup) => {
	const card = cardOf(setup.villainId);
	const info = VILLAIN_INFO[card?.set ?? ""] ?? {
		level: "未知",
		badge: "border-white/15 bg-white/5 text-bone/60",
	};
	const modular = MODULAR_RECOMMEND[card?.set ?? ""] ?? "";
	return {
		setup: {
			...setup,
			name:
				card?.set === "risky-business"
					? "绿魔（诺曼·奥斯本）"
					: setup.name,
		},
		scenarioId:
			PLAYABLE_SCENARIOS.find((s) => s.villainId === setup.villainId)
				?.id ?? "",
		card,
		info,
		modularName: MODULAR_NAME[modular] ?? modular,
		stages: setup.mainSchemes.map((id) => cardOf(id)?.name ?? id),
	};
});

/* ---- 按官方扩展分组展示 ---- */

const expansionPick = ref("all");

const expansionTabs = computed(() =>
	EXPANSION_GROUPS.map((e) => ({
		id: e.id,
		code: e.code,
		name: e.name,
		heroCount: heroes.filter((h) => e.heroes.includes(h.setup.heroId))
			.length,
		scenarioCount: villains.filter((v) =>
			e.scenarios.includes(v.scenarioId),
		).length,
		modularCount: MODULAR_SETS.filter((m) => e.modulars.includes(m.id))
			.length,
	})).filter((e) => e.heroCount + e.scenarioCount + e.modularCount > 0),
);

const heroGroups = computed(() =>
	EXPANSION_GROUPS.map((e) => ({
		expansion: e,
		items: heroes.filter((h) => e.heroes.includes(h.setup.heroId)),
	})).filter(
		(g) =>
			g.items.length > 0 &&
			(expansionPick.value === "all" ||
				g.expansion.id === expansionPick.value),
	),
);

const villainGroups = computed(() =>
	EXPANSION_GROUPS.map((e) => ({
		expansion: e,
		items: villains.filter((v) => e.scenarios.includes(v.scenarioId)),
	})).filter(
		(g) =>
			g.items.length > 0 &&
			(expansionPick.value === "all" ||
				g.expansion.id === expansionPick.value),
	),
);

const modularGroups = computed(() =>
	EXPANSION_GROUPS.map((e) => ({
		expansion: e,
		items: MODULAR_SETS.filter((m) => e.modulars.includes(m.id)),
	})).filter(
		(g) =>
			g.items.length > 0 &&
			(expansionPick.value === "all" ||
				g.expansion.id === expansionPick.value),
	),
);

const heroPick = ref(HERO_SETUPS[0]?.heroId ?? "");
const villainPick = ref(VILLAIN_SETUPS[0]?.villainId ?? "");
const modularPick = ref(
	MODULAR_RECOMMEND[pickedVillainSet(VILLAIN_SETUPS[0]?.villainId ?? "")] ??
		MODULAR_SETS[0]?.id ??
		"",
);
const expertPick = ref(false);

function pickedVillainSet(villainId: string): string {
	return cardOf(villainId)?.set ?? "";
}

const pickedHero = computed(
	() => heroes.find((h) => h.setup.heroId === heroPick.value) ?? null,
);
const pickedVillain = computed(
	() => villains.find((v) => v.setup.villainId === villainPick.value) ?? null,
);

const modularName = computed(
	() => MODULAR_NAME[modularPick.value] ?? modularPick.value,
);

const encounterPreview = computed(() => {
	if (!pickedVillain.value) return [];
	return buildEncounterDeck(
		pickedVillain.value.setup.villainId,
		modularPick.value,
		expertPick.value,
	);
});

watch(villainPick, (id) => {
	const rec = MODULAR_RECOMMEND[pickedVillainSet(id)];
	if (rec) modularPick.value = rec;
});

function startGame() {
	if (!pickedHero.value || !pickedVillain.value) return;
	picked.value = null;
	readyDiscard.value = [];
	showLog.value = false;
	saveReplayDone.value = false;
	game.newGame(
		pickedHero.value.setup.heroId,
		pickedVillain.value.setup.villainId,
		modularPick.value,
		expertPick.value,
	);
}

function restartSame() {
	picked.value = null;
	readyDiscard.value = [];
	saveReplayDone.value = false;
	game.newGame(game.heroId, game.villainId, game.modularId, game.expert);
}

function backToSetup() {
	picked.value = null;
	readyDiscard.value = [];
	showLog.value = false;
	saveReplayDone.value = false;
	game.reset();
}

function exitGame() {
	picked.value = null;
	saveReplayDone.value = false;
	game.reset();
	emit("exit");
}

/** 退出弹窗：返回选人界面 */
function exitToSetup() {
	exitShow.value = false;
	picked.value = null;
	readyDiscard.value = [];
	showLog.value = false;
	saveReplayDone.value = false;
	game.reset();
}

/** 退出弹窗：返回游戏主页（玩法介绍） */
function exitToHome() {
	exitShow.value = false;
	exitGame();
}

/* ---------------------------------------------------------- 通用展示辅助 */

function hpPct(current: number, max: number): number {
	if (max <= 0) return 0;
	return Math.max(0, Math.min(100, Math.round((current / max) * 100)));
}

function statusLabel(kind: StatusKind): string {
	return STATUS_LABEL[kind] ?? kind;
}

function statusClass(kind: StatusKind): string {
	switch (kind) {
		case "stunned":
			return "border-amber-300/40 bg-amber-300/10 text-amber-200";
		case "confused":
			return "border-violet-300/40 bg-violet-300/10 text-violet-200";
		case "tough":
			return "border-sky-300/40 bg-sky-300/10 text-sky-200";
		default:
			return "border-rose-300/40 bg-rose-300/10 text-rose-200";
	}
}

function logToneClass(tone: "info" | "good" | "bad"): string {
	if (tone === "good") return "bg-emerald-400/[0.07] text-emerald-100/85";
	if (tone === "bad") return "bg-rose-400/[0.08] text-rose-100/85";
	return "text-bone/50";
}

const phaseLabel = computed(() => {
	if (game.phase === "ready") return "重整阶段";
	if (game.phase === "player") return "玩家阶段";
	if (game.phase === "villain") return "反派阶段";
	if (game.phase === "gameover")
		return game.result === "win" ? "胜利" : "失败";
	return "准备";
});

const phaseClass = computed(() => {
	if (game.phase === "ready")
		return "border-amber-300/45 bg-amber-300/10 text-amber-200";
	if (game.phase === "player")
		return "border-emerald-400/35 bg-emerald-400/10 text-emerald-200";
	if (game.phase === "villain")
		return "border-rose-400/40 bg-rose-400/10 text-rose-200";
	return "border-brass-300/40 bg-brass-300/10 text-brass-200";
});

function isPlayableKind(card: CardDef | null): boolean {
	return (
		!!card &&
		(card.kind === "event" ||
			card.kind === "ally" ||
			card.kind === "upgrade" ||
			card.kind === "support")
	);
}

/* ---------------------------------------------------------- 牌桌派生状态 */

const threatPct = computed(() => {
	const m = game.currentMain;
	if (!m) return 0;
	return hpPct(m.threat, m.maxThreat);
});

const threatNearMax = computed(() => {
	const m = game.currentMain;
	return !!m && m.threat >= m.maxThreat - 2;
});

/** 场上有「守护」爪牙时无法攻击反派 */
const guardMinion = computed(
	() =>
		game.minions.find((m) => cardOf(m.cardId)?.text.includes("守护")) ??
		null,
);

const canAttackVillain = computed(() => !guardMinion.value);

/** 当前选中的行动者（英雄或盟友） */
const actor = computed(() => {
	const p = picked.value;
	if (!p || p.kind !== "actor") return null;
	if (p.source === "hero") {
		return {
			source: "hero",
			name: game.formName,
			attack: game.attackStat,
			thwart: game.thwartStat,
			attackBacklash: 0,
			thwartBacklash: 0,
			ready:
				game.isHero &&
				!game.heroExhausted &&
				game.phase === "player" &&
				game.result === null,
		};
	}
	const ally = game.allies.find((a) => a.uid === p.source);
	if (!ally) return null;
	const card = cardOf(ally.cardId);
	return {
		source: ally.uid,
		name: card?.name ?? "盟友",
		attack: game.allyAttack(ally.uid),
		thwart: game.allyThwart(ally.uid),
		attackBacklash: game.allySelfDamage(ally.cardId, "attack"),
		thwartBacklash: game.allySelfDamage(ally.cardId, "thwart"),
		ready:
			!ally.exhausted && game.phase === "player" && game.result === null,
	};
});

const actorActive = computed(() => !!actor.value && actor.value.ready);
/** 场上某敌人（"villain" 或爪牙 uid）当前的点燃标记数 */
function igniteOf(key: string): number {
	return game.ignite[key] ?? 0;
}

/** 牌桌点选的目标（治疗 / 伤害 / 击晕 / 化解等效果目标统一走同一交互） */
const boardPick = computed(() =>
	game.pendingTarget?.presentation === "board" ? game.pendingTarget : null,
);
/** 处于选择玩家 / 目标状态（非回放）：行动与出牌均被锁定，手牌区显示锁定特效 */
const handLocked = computed(() => !!game.pendingTarget && !game.replayMode);
const pickKeys = computed(
	() => new Set((boardPick.value?.options ?? []).map((o) => o.key)),
);
const pickLabel = computed(() => boardPick.value?.actionLabel ?? "选择");
/** 多选目标状态（牌桌点选多个目标后确认） */
const multiPick = computed(() =>
	game.pendingTarget?.multi ? game.pendingTarget : null,
);
const multiPicked = computed(() => new Set(game.pendingPicks));
function isMultiPicked(key: string): boolean {
	return multiPicked.value.has(key);
}
function canPick(key: string): boolean {
	return pickKeys.value.has(key);
}
function choosePick(key: string) {
	if (!canPick(key)) return;
	if (game.pendingTarget?.multi) game.togglePick(key);
	else game.chooseTarget(key);
}

const showAttackTargets = computed(
	() =>
		!boardPick.value &&
		!game.pendingTarget &&
		actorActive.value &&
		(actor.value?.attack ?? 0) > 0,
);
const showThwartTargets = computed(
	() =>
		!boardPick.value &&
		!game.pendingTarget &&
		actorActive.value &&
		(actor.value?.thwart ?? 0) > 0,
);
/** 移动端：选择目标期间（含选中英雄/盟友后的攻击与化解目标）隐藏手牌区 */
const hideHandForTarget = computed(
	() => !isDesktop.value && (!!game.pendingTarget || actorActive.value),
);

/** 点击敌人卡：效果点选优先，其次才是攻击 */
function onVillainClick() {
	if (canPick("villain")) choosePick("villain");
	else doAttack("villain");
}
function onMinionClick(uid: string) {
	if (canPick(uid)) choosePick(uid);
	else doAttack(uid);
}
function onMainSchemeClick() {
	if (canPick("main")) choosePick("main");
	else doThwart("main");
}
function onSideSchemeClick(uid: string) {
	if (canPick(uid)) choosePick(uid);
	else doThwart(uid);
}

watch(
	[showAttackTargets, showThwartTargets, () => game.pendingTarget],
	([attack, thwart, target]) => {
		// 弹窗选牌（如紧急联络挑弃牌堆盟友）时恢复悬浮大图，避免挡住目标卡
		setHoverPreviewBlocked((attack || thwart) && !target);
	},
	{ immediate: true },
);

/** 决策弹窗（是否打出 / 是否发动某张牌）中需要展示的卡牌；选项自带卡图时不重复展示 */
const pendingTargetCardId = computed<string | null>(() => {
	const t = game.pendingTarget;
	if (!t || !t.cardId) return null;
	if (t.options.some((o) => o.cardId)) return null;
	return t.cardId;
});

/** 详情面板内容 */
const detail = computed<DetailView | null>(() => {
	const p = picked.value;
	if (!p) return null;
	if (p.kind === "actor") {
		if (p.source === "hero") {
			const card = game.formCard;
			return {
				cardId: card?.id ?? "",
				card,
				kind: "hero",
				title: card?.name ?? "英雄",
			};
		}
		const ally = game.allies.find((a) => a.uid === p.source);
		if (!ally) return null;
		const card = cardOf(ally.cardId);
		return {
			cardId: ally.cardId,
			card,
			kind: "ally",
			title: card?.name ?? "盟友",
			ally,
		};
	}
	const card = cardOf(p.cardId);
	const fallback: Record<string, string> = {
		hand: "手牌",
		upgrade: "升级",
		support: "支援",
		attachment: "附属",
		obligation: "重担",
		status: "状态卡",
		actor: "角色",
	};
	return {
		cardId: p.cardId,
		card,
		kind: p.kind,
		title: card?.name ?? fallback[p.kind] ?? "卡牌",
	};
});

/* ---------------------------------------------------------- 选择与行动 */

function selectHero() {
	if (picked.value?.kind === "actor" && picked.value.source === "hero") {
		picked.value = null;
		return;
	}
	picked.value = { kind: "actor", source: "hero" };
}

function selectAlly(uid: string) {
	if (picked.value?.kind === "actor" && picked.value.source === uid) {
		picked.value = null;
		return;
	}
	picked.value = { kind: "actor", source: uid };
}

/** 重整阶段：该手牌是否已被标记为弃掉重抽 */
function isReadyDiscard(cardId: string): boolean {
	return readyDiscard.value.includes(cardId);
}

/** 重整阶段：点击手牌切换「弃掉重抽」标记（任意数量，再点一次取消） */
function toggleReadyDiscard(cardId: string) {
	readyDiscard.value = readyDiscard.value.includes(cardId)
		? readyDiscard.value.filter((id) => id !== cardId)
		: [...readyDiscard.value, cardId];
}

function selectHand(cardId: string) {
	if (game.pendingTarget) return;
	if (game.phase === "ready") {
		toggleReadyDiscard(cardId);
		return;
	}
	picked.value =
		picked.value?.kind === "hand" && picked.value.cardId === cardId
			? null
			: { kind: "hand", cardId };
}

function selectUpgrade(cardId: string) {
	if (isDesktop.value) return;
	picked.value =
		picked.value?.kind === "upgrade" && picked.value.cardId === cardId
			? null
			: { kind: "upgrade", cardId };
}

function selectSupport(cardId: string) {
	if (isDesktop.value) return;
	picked.value =
		picked.value?.kind === "support" && picked.value.cardId === cardId
			? null
			: { kind: "support", cardId };
}

function selectAttachment(cardId: string) {
	if (isDesktop.value) return;
	picked.value =
		picked.value?.kind === "attachment" && picked.value.cardId === cardId
			? null
			: { kind: "attachment", cardId };
}

/** 点击重担标签：移动端弹层展示该重担卡（PC 端悬浮预览） */
function selectObligation(cardId: string) {
	if (isDesktop.value) return;
	picked.value =
		picked.value?.kind === "obligation" && picked.value.cardId === cardId
			? null
			: { kind: "obligation", cardId };
}

/** 点击状态标签（不屈 / 击晕 / 困惑 / 背叛）：移动端弹层展示对应状态卡 */
function selectStatus(kind: StatusKind) {
	if (isDesktop.value) return;
	const cardId = STATUS_CARD_ID[kind];
	if (!cardId) return;
	picked.value =
		picked.value?.kind === "status" && picked.value.cardId === cardId
			? null
			: { kind: "status", cardId };
}

function isStatusPicked(kind: StatusKind): boolean {
	return (
		picked.value?.kind === "status" &&
		picked.value.cardId === STATUS_CARD_ID[kind]
	);
}

function doAttack(target: string) {
	const a = actor.value;
	if (game.pendingTarget) return;
	if (!a || !a.ready || a.attack <= 0) return;
	if (target === "villain" && !canAttackVillain.value) return;
	if (game.attack(a.source, target)) picked.value = null;
}

function doThwart(target: string) {
	const a = actor.value;
	if (game.pendingTarget) return;
	if (!a || !a.ready || a.thwart <= 0) return;
	if (target === "main" && !game.canThwartMain) return;
	if (game.thwart(a.source, target)) picked.value = null;
}

/* ---------------------------------------------------------- 手牌打出（结束回合右侧按钮） */

const selectedHandCard = computed(() =>
	picked.value?.kind === "hand" ? cardOf(picked.value.cardId) : null,
);
/** 选中手牌不能打出的原因；空串表示可打出，或尚未选中手牌（不提示，仅禁用按钮） */
const selectedHandReason = computed(() => {
	const id = picked.value?.kind === "hand" ? picked.value.cardId : "";
	if (!id) return "";
	const card = cardOf(id);
	if (!card) return "未找到这张手牌";
	if (REACTIVE_EVENTS[id]) return REACTIVE_EVENTS[id]!;
	if (!isPlayableKind(card))
		return "这张牌不能直接打出：支付费用时会作为资源从手牌弃掉。";
	return game.playBlockReason(id) ?? "";
});
const canPlaySelectedHand = computed(
	() => picked.value?.kind === "hand" && !selectedHandReason.value,
);

function playSelectedHand() {
	const id = picked.value?.kind === "hand" ? picked.value.cardId : "";
	if (!id || selectedHandReason.value) return;
	const card = cardOf(id);
	const cost = game.cardCost(id);
	// 打出的牌不能使用自身支付费用，必须支付全额费用
	if (cost > 0) {
		openPay({
			action: `打出【${card?.name ?? "手牌"}】`,
			type: "play",
			cost,
			need: cost,
			excludeId: id,
			cardId: id,
			closeOnDone: true,
		});
		return;
	}
	if (game.playCard(id)) picked.value = null;
}

/* ---------------------------------------------------------- 附属拆除 / 悬浮预览 */

function dismissAttachment(cardId: string) {
	const c = game.attachmentDismissCost(cardId);
	if (c.amount > 0) {
		openPay({
			action: `拆除附属【${cardOf(cardId)?.name ?? cardId}】`,
			type: "dismiss",
			cost: c.amount,
			need: c.amount,
			icons: c.icons,
			cardId,
			closeOnDone: true,
		});
		return;
	}
	if (game.dismissAttachment(cardId)) picked.value = null;
}

function hoverCard(cardId: string) {
	setHoverCard(cardId);
}
function unhoverCard(cardId: string) {
	clearHoverCard(cardId);
}

/* ---------------------------------------------------------- 支付资源选择 */

const RESOURCE_LABEL: Record<string, string> = {
	energy: "能量",
	physical: "物理",
	mental: "精神",
	wild: "任意",
};

const payReq = ref<PayRequest | null>(null);
/** 正在支付的卡牌（仅打出手牌时有效）；支付正义卡时「正义力量」资源翻倍 */
const payTargetId = computed(() =>
	payReq.value?.type === "play" ? payReq.value.cardId : undefined,
);
/** 已选中的手牌下标（game.hand 下标） */
const paySel = ref<number[]>([]);

interface PayChoice {
	idx: number;
	id: string;
	name: string;
	/** 这张牌能产生的资源点数（卡图左下角图标个数） */
	value: number;
	/** 印刷资源文字：如「能量 ×2」「精神」 */
	note: string;
	/** 印刷资源图标列表（逐个显示小图标） */
	types: ResourceType[];
}

const payChoices = computed<PayChoice[]>(() => {
	const req = payReq.value;
	if (!req) return [];
	const out: PayChoice[] = [];
	game.hand.forEach((id, idx) => {
		if (id === req.excludeId) return;
		// 按本次支付目标计算实际资源（支付正义卡时「正义力量」翻倍）
		const types = game.resourceIconsFor(id, payTargetId.value);
		const labels = types.map((t) => RESOURCE_LABEL[t] ?? t);
		const uniq = [...new Set(types)];
		let note = "无印刷资源";
		if (uniq.length === 1) {
			const label = labels[0] ?? "";
			note = labels.length > 1 ? `${label} ×${labels.length}` : label;
		} else if (uniq.length > 1) {
			note = labels.join("/");
		}
		out.push({
			idx,
			id,
			name: cardOf(id)?.name ?? id,
			value: types.length,
			note,
			types,
		});
	});
	return out;
});

const payNeed = computed(() => payReq.value?.need ?? 0);
/** 本次费用要求包含的资源图标（如惊奇队长能力需含 1 点能量） */
const payIcons = computed<ResourceType[]>(() => payReq.value?.icons ?? []);
/** 已生成资源选项：每个待用资源图标视作一张可选的虚拟牌 */
interface PayBonusChoice {
	idx: number;
	type: ResourceType;
	label: string;
	style: string;
}
const RESOURCE_CARD_STYLE: Record<string, string> = {
	energy: "border-amber-300/60 bg-gradient-to-b from-amber-400/25 to-amber-500/[0.06] text-amber-100",
	physical:
		"border-orange-300/60 bg-gradient-to-b from-orange-400/25 to-orange-500/[0.06] text-orange-100",
	mental: "border-sky-300/60 bg-gradient-to-b from-sky-400/25 to-sky-500/[0.06] text-sky-100",
	wild: "border-emerald-300/60 bg-gradient-to-b from-emerald-400/25 to-emerald-500/[0.06] text-emerald-100",
};
const payBonusChoices = computed<PayBonusChoice[]>(() => {
	if (!payReq.value) return [];
	return game.pendingResources.map((t, idx) => ({
		idx,
		type: t,
		label: RESOURCE_LABEL[t] ?? t,
		style: RESOURCE_CARD_STYLE[t] ?? "border-white/20 bg-white/5 text-bone",
	}));
});
/** 已选中的已生成资源下标（打开弹窗时默认全选，可逐张点掉） */
const payBonusSel = ref<number[]>([]);
/** 已选中的已生成资源图标（只有选中的才会计入支付并消耗） */
const payBonus = computed<ResourceType[]>(() =>
	payBonusChoices.value
		.filter((b) => payBonusSel.value.includes(b.idx))
		.map((b) => b.type),
);
/** 全部已生成资源文字（未选中的会保留到之后的支付） */
const payPendingNote = computed(() =>
	payBonusChoices.value.map((b) => b.label).join(" + "),
);
/** 已选中的手牌能提供的资源图标 */
const paySelectedIcons = computed<ResourceType[]>(() =>
	paySel.value.flatMap((idx) =>
		game.resourceIconsFor(game.hand[idx] ?? "", payTargetId.value),
	),
);
const payIconNote = computed(() =>
	payIcons.value.map((t) => RESOURCE_LABEL[t] ?? t).join(" + "),
);
const payPaid = computed(
	() => payBonus.value.length + paySelectedIcons.value.length,
);
const payEnough = computed(() => {
	const req = payReq.value;
	if (!req) return false;
	return game.iconsCover(
		[...payBonus.value, ...paySelectedIcons.value],
		req.need,
		req.icons,
	);
});
const payShortText = computed(() => {
	const diff = payNeed.value - payPaid.value;
	if (diff > 0) return `还需 ${diff} 点资源`;
	if (payIcons.value.length) return `还需含 ${payIconNote.value} 资源`;
	return "资源类型不足";
});
const payPct = computed(() =>
	Math.min(
		100,
		Math.round((payPaid.value / Math.max(1, payNeed.value)) * 100),
	),
);

function openPay(req: PayRequest) {
	payReq.value = req;
	paySel.value = [];
	// 已生成资源默认全部选中，玩家可逐张点掉改为不用
	payBonusSel.value = game.pendingResources.map((_, i) => i);
}

function cancelPay() {
	const req = payReq.value;
	// 强制二选一后的支付步骤不可取消（须完成支付才能继续结算）
	if (req?.hideCancel) return;
	if (req) {
		payReq.value = null;
		paySel.value = [];
		payBonusSel.value = [];
		// 紧急联络的支付步骤被取消：放弃本次打出，回滚到操作前状态
		if (req.type === "revive") game.cancelRevivePay();
	}
}

function togglePay(idx: number) {
	const at = paySel.value.indexOf(idx);
	if (at >= 0) paySel.value.splice(at, 1);
	else paySel.value.push(idx);
}

function toggleBonus(idx: number) {
	const at = payBonusSel.value.indexOf(idx);
	if (at >= 0) payBonusSel.value.splice(at, 1);
	else payBonusSel.value.push(idx);
}

function clearPay() {
	paySel.value = [];
	payBonusSel.value = [];
}

/** 自动选择：选出刚好凑够且浪费最少的组合（浪费相同时取张数更少） */
function autoPickPay() {
	if (!payReq.value) return;
	// 自动选择默认用上全部已生成资源（与 autoPickResources 的前提一致）
	payBonusSel.value = game.pendingResources.map((_, i) => i);
	const pool = [...payChoices.value];
	const pickedIds = game.autoPickResources(
		pool.map((c) => c.id),
		payReq.value.need,
		payReq.value.icons,
		payTargetId.value,
	);
	const picked: number[] = [];
	for (const id of pickedIds) {
		const at = pool.findIndex((c) => c.id === id);
		if (at < 0) continue;
		picked.push(pool[at]!.idx);
		pool.splice(at, 1);
	}
	paySel.value = picked;
}

function confirmPay() {
	const req = payReq.value;
	if (!req || !payEnough.value) return;
	const ids = paySel.value
		.map((idx) => game.hand[idx])
		.filter((id): id is string => !!id);
	// 已生成资源以代币形式与手牌 id 一起提交，未选中的保留
	const chosen = [
		...payBonusSel.value
			.slice()
			.sort((a, b) => a - b)
			.map((idx) => genToken(idx)),
		...ids,
	];
	let ok = false;
	if (req.type === "play") ok = game.playCard(req.cardId, chosen);
	else if (req.type === "ability")
		ok = game.useCardAbility(req.cardId, req.abilityId ?? "", chosen);
	else if (req.type === "hero-ability") ok = game.useHeroAbility(chosen);
	else if (req.type === "ally-ability")
		ok = game.useAllyAbility(req.uid ?? "", req.abilityId ?? "", chosen);
	else if (req.type === "dismiss")
		ok = game.dismissAttachment(req.cardId, chosen);
	else if (req.type === "revive") ok = game.confirmRevivePay(chosen);
	if (ok) {
		const close = req.closeOnDone;
		payReq.value = null;
		paySel.value = [];
		payBonusSel.value = [];
		if (close) picked.value = null;
		// 盟友增益类能力（如幻视的「化解 / 攻击」+2）结算后自动选中该盟友，
		// 方便直接点击密谋 / 敌人执行对应的基础行动
		if (req.type === "ally-ability" && req.uid) {
			const ally = game.allies.find((a) => a.uid === req.uid);
			if (
				ally &&
				!ally.exhausted &&
				game.phase === "player" &&
				game.result === null
			) {
				picked.value = { kind: "actor", source: req.uid };
			}
		}
	} else {
		// 失败时保留弹窗，剔除已不在手牌 / 待用资源中的选中项
		paySel.value = paySel.value.filter(
			(idx) => game.hand[idx] !== undefined,
		);
		payBonusSel.value = payBonusSel.value.filter(
			(idx) => idx < game.pendingResources.length,
		);
	}
}

/** 紧急联络：玩家从弃牌堆选定盟友后，自动弹出资源支付弹窗（由玩家挑选支付资源） */
watch(
	() => game.pendingRevivePay,
	(req) => {
		if (!req) {
			if (payReq.value?.type === "revive") {
				payReq.value = null;
				paySel.value = [];
				payBonusSel.value = [];
			}
			return;
		}
		openPay({
			action: req.action ?? `紧急联络：支付【${req.name}】的印刷费用`,
			type: "revive",
			cost: req.cost,
			need: req.cost,
			icons: req.icons,
			cardId: req.cardId,
			closeOnDone: false,
			hideCancel: req.noCancel,
		});
	},
);

function endTurn() {
	picked.value = null;
	game.endPlayerTurn();
}

/** 撤回上一步操作：回到上一帧局面，并清理界面的点选 / 支付弹窗等临时状态 */
function doUndo() {
	if (!game.canUndo) return;
	if (!game.undo()) return;
	picked.value = null;
	readyDiscard.value = [];
	payReq.value = null;
	paySel.value = [];
	payBonusSel.value = [];
}

/** 重整阶段结束：弃掉自选的手牌并重新抽至上限，然后进入玩家阶段 */
function startPlayerPhase() {
	picked.value = null;
	const ids = readyDiscard.value.filter((id) => game.hand.includes(id));
	readyDiscard.value = [];
	game.startPlayerPhase(ids);
}

function chooseDefense(key: string) {
	game.chooseDefense(key);
}

/** 取消目标选择（仅「选择弃牌堆中的盟友」等声明可取消的弹窗）：放弃本次打出并回滚 */
function cancelTargetSelection() {
	if (game.pendingTarget?.cancellable) game.cancelTarget();
}

/* ---------------------------------------------------------- 弹层与快捷键 */

const pendingDamage = computed(() => game.pendingDefense?.damage ?? 0);

/** 正在攻击的敌人名称（反派或爪牙） */
const pendingAttacker = computed(() => {
	const req = game.pendingDefense;
	if (!req) return "";
	if (req.kind === "villain") return game.villainCard?.name ?? "反派";
	const m = game.minions.find((x) => x.uid === req.uid);
	return (m ? cardOf(m.cardId)?.name : "") ?? "爪牙";
});

/** 攻击标签：反派固定「攻击」，爪牙按触发来源（攻击 / 迅击 等） */
const pendingAttackLabel = computed(() => {
	const req = game.pendingDefense;
	if (!req) return "攻击";
	return req.kind === "minion" ? (req.label ?? "攻击") : "攻击";
});

const identifiedAttachmentNote = computed(() => {
	if (game.armorPool > 0) return `犀牛人装甲护甲剩余 ${game.armorPool}`;
	return "";
});

watch(
	() => [game.phase, game.result, game.replayMode] as const,
	([phase, result, replay]) => {
		if (phase !== "player" || result !== null || replay) {
			payReq.value = null;
			paySel.value = [];
			payBonusSel.value = [];
		}
	},
);

watch(picked, (value) => {
	if (!value || typeof window === "undefined") {
		mobileSheet.value = false;
		return;
	}
	const sheetKind =
		value.kind === "hand" ||
		value.kind === "upgrade" ||
		value.kind === "support" ||
		value.kind === "attachment" ||
		value.kind === "obligation" ||
		value.kind === "status";
	mobileSheet.value = sheetKind && window.innerWidth < 1024;
});

watch(
	() => game.phase,
	() => {
		// 阶段切换（含开局 / 新回合进入重整、离开重整）时清空点选状态
		picked.value = null;
		readyDiscard.value = [];
	},
);

watch(
	() =>
		[
			payReq.value,
			game.pendingReveal,
			game.pendingDefense,
			game.pendingTarget,
			game.pendingRevivePay,
			game.result,
		] as const,
	([pay, reveal, defense, target, revivePay, result]) => {
		// 弹层 / 结算弹出时收起悬浮大图，避免压住弹层内容
		if (pay || reveal || defense || target || revivePay || result)
			clearHoverCard();
	},
);

watch(
	() => game.log.length,
	async () => {
		await nextTick();
		const el = logRef.value;
		if (el) el.scrollTop = el.scrollHeight;
	},
);

function onKeydown(event: KeyboardEvent) {
	// 翻开遭遇牌确认弹层独占键盘
	if (game.pendingReveal) return;
	if (event.key !== "Escape") return;
	if (payReq.value) {
		cancelPay();
		return;
	}
	if (game.pendingTarget?.cancellable) {
		cancelTargetSelection();
		return;
	}
	if (exitShow.value) {
		exitShow.value = false;
		return;
	}
	if (picked.value) picked.value = null;
	showLog.value = false;
}

function onResize() {
	viewportW.value = window.innerWidth;
	if (window.innerWidth < 1024) clearHoverCard();
}

/** 回放锁定：只允许放大镜 / 大图等只读入口，其余点击（出牌 / 选目标 / 结束回合等）一律拦下 */
function onReplayClickCapture(event: MouseEvent) {
	if (!game.replayMode) return;
	const target = event.target as HTMLElement | null;
	if (
		target?.closest?.(".replay-allow, .cursor-zoom-in, [data-zoom-overlay]")
	)
		return;
	event.preventDefault();
	event.stopPropagation();
}

watch(
	() => game.result,
	(result, prev) => {
		// 胜负结算时播放一次结算音效（回放 / 重开时不播）
		if (result && !prev && !game.replayMode) playSound("resolve");
	},
);

onMounted(() => {
	window.addEventListener("keydown", onKeydown);
	window.addEventListener("resize", onResize);
	preloadSounds();
});
onBeforeUnmount(() => {
	window.removeEventListener("keydown", onKeydown);
	window.removeEventListener("resize", onResize);
});
</script>

<template>
	<div class="marvel-root relative flex min-h-0 flex-1 flex-col">
		<!-- ============================== 选人界面 ============================== -->
		<section
			v-if="game.phase === 'setup'"
			class="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col overflow-y-auto px-1 pb-10">
			<div class="mb-4 flex items-center">
				<BackHome />
			</div>
			<div class="mb-4">
				<h1
					class="mt-1.5 font-display text-[26px] font-semibold tracking-tight text-bone sm:text-[32px]">
					选择你的英雄
				</h1>
			</div>

			<!-- 窄屏分区切换：英雄 / 反派 / 模组 -->
			<div
				v-if="isNarrowSetup"
				class="mb-3 grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1">
				<button
					v-for="tab in [
						{ id: 'hero', label: '英雄' },
						{ id: 'villain', label: '反派' },
						{ id: 'modular', label: '模组' },
					] as const"
					:key="tab.id"
					type="button"
					class="cursor-pointer rounded-lg py-1.5 text-[calc(14px*var(--ui-fs))] font-semibold transition"
					:class="
						setupTab === tab.id
							? 'bg-brass-300/20 text-brass-100'
							: 'text-bone/55'
					"
					@click="setupTab = tab.id">
					{{ tab.label }}
				</button>
			</div>

			<!-- 按官方扩展分类筛选 -->
			<div class="mb-4">
				<div
					class="mb-2 flex flex-wrap items-baseline justify-between gap-2">
					<p
						class="text-[calc(13px*var(--ui-small-fs))] text-bone/45">
						按扩展分类
					</p>
					<p
						class="text-[calc(13px*var(--ui-small-fs))] text-bone/30">
						点击扩展可只看该扩展的英雄与剧本
					</p>
				</div>
				<div class="setup-expansion-row flex flex-wrap gap-2">
					<button
						type="button"
						class="cursor-pointer rounded-xl border px-3 py-1.5 text-left transition whitespace-nowrap"
						:class="
							expansionPick === 'all'
								? 'border-brass-300/60 bg-brass-300/[0.1]'
								: 'border-white/10 bg-white/[0.03] hover:border-white/25'
						"
						@click="expansionPick = 'all'">
						<span
							class="text-[calc(14px*var(--ui-fs))] font-semibold"
							:class="
								expansionPick === 'all'
									? 'text-brass-100'
									: 'text-bone/75'
							">
							全部
						</span>
						<span
							class="ml-2 text-[calc(12.5px*var(--ui-small-fs))] text-bone/40">
							{{ heroes.length }} 英雄 ·
							{{ villains.length }} 剧本
						</span>
					</button>
					<button
						v-for="e in expansionTabs"
						:key="e.id"
						type="button"
						class="cursor-pointer rounded-xl border px-3 py-1.5 text-left transition whitespace-nowrap"
						:class="
							expansionPick === e.id
								? 'border-brass-300/60 bg-brass-300/[0.1]'
								: 'border-white/10 bg-white/[0.03] hover:border-white/25'
						"
						@click="
							expansionPick =
								expansionPick === e.id ? 'all' : e.id
						">
						<span
							class="mr-1.5 text-[calc(12px*var(--ui-small-fs))] font-medium text-brass-300/80">
							{{ e.code }}
						</span>
						<span
							class="text-[calc(14px*var(--ui-fs))] font-medium"
							:class="
								expansionPick === e.id
									? 'text-brass-100'
									: 'text-bone/75'
							">
							{{ e.name }}
						</span>
						<span
							class="ml-2 text-[calc(12.5px*var(--ui-small-fs))] text-bone/40">
							{{ e.heroCount }} 英雄 · {{ e.scenarioCount }} 剧本
						</span>
					</button>
				</div>
			</div>

			<div
				v-if="game.hasSave()"
				class="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-300/25 bg-emerald-400/[0.06] px-4 py-3">
				<div class="min-w-0">
					<p
						class="text-[calc(14.5px*var(--ui-fs))] font-semibold text-emerald-100/90">
						发现自动存档
					</p>
					<p
						class="mt-0.5 text-[calc(13px*var(--ui-small-fs))] text-bone/45">
						上次对局保存于
						{{ savedAtLabel }}，可继续未完成的战斗。
					</p>
				</div>
				<button
					type="button"
					class="press cursor-pointer rounded-xl bg-emerald-300/90 px-4 py-2 text-[calc(14px*var(--ui-fs))] font-semibold text-[#0b1a12] transition-transform duration-200 hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
					title="从上次自动存档继续对局"
					@click="resumeSave">
					继续游戏
				</button>
			</div>

			<!-- 英雄（按扩展分组） -->
			<div v-if="!isNarrowSetup || setupTab === 'hero'">
				<div class="mb-3 flex items-baseline justify-between">
					<h2
						class="text-[calc(15px*var(--ui-fs))] font-semibold tracking-wide text-bone/80">
						英雄
						<span
							class="ml-1 text-[calc(13px*var(--ui-small-fs))] font-normal text-bone/35"
							>{{
								heroGroups.reduce(
									(n, g) => n + g.items.length,
									0,
								)
							}}
							位可选</span
						>
					</h2>
				</div>
				<div
					v-for="g in heroGroups"
					:key="g.expansion.id"
					class="mb-5 last:mb-0">
					<div class="mb-2 flex flex-wrap items-center gap-2">
						<span
							class="rounded-md border border-brass-300/35 bg-brass-300/10 px-2 py-0.5 text-[calc(12px*var(--ui-small-fs))] font-medium text-brass-200">
							{{ g.expansion.code }}
						</span>
						<span
							class="text-[calc(14px*var(--ui-fs))] font-semibold text-bone/85">
							{{ g.expansion.name }}
						</span>
						<span
							class="text-[calc(12.5px*var(--ui-small-fs))] text-bone/40">
							{{ g.expansion.kind }} · {{ g.items.length }} 位
						</span>
					</div>
					<div
						class="grid grid-cols-3 gap-2 sm:gap-3 lg:grid-cols-4">
						<div
							v-for="h in g.items"
							:key="h.setup.heroId"
							role="button"
							tabindex="0"
							class="group relative flex cursor-pointer flex-col rounded-2xl border p-2.5 text-left transition duration-200 focus-visible:ring-2 focus-visible:ring-brass-300/60 focus-visible:outline-none"
							:class="
								heroPick === h.setup.heroId
									? 'border-brass-300/70 bg-brass-300/[0.07]'
									: 'border-white/10 bg-white/[0.02] hover:-translate-y-1 hover:border-white/25'
							"
							:style="
								heroPick === h.setup.heroId
									? {
											boxShadow: `0 22px 54px -28px ${h.accent}`,
										}
									: undefined
							"
							@click="heroPick = h.setup.heroId"
							@keydown.enter.prevent="heroPick = h.setup.heroId"
							@keydown.space.prevent="heroPick = h.setup.heroId">
							<div
								class="relative overflow-hidden rounded-xl border border-white/10"
								@mouseenter="setHoverCard(h.setup.heroId)"
								@mouseleave="clearHoverCard(h.setup.heroId)">
								<img
									:src="cardImage(h.setup.heroId)"
									:alt="h.hero?.name"
									class="aspect-[5/7] w-full object-cover transition duration-500 group-hover:scale-[1.03]"
									loading="lazy" />
								<span
									v-if="h.hero?.official === false"
									class="absolute top-2 left-2 rounded-full border border-amber-300/50 bg-ink-950/85 px-2 py-0.5 text-[calc(11px*var(--ui-small-fs))] font-medium text-amber-200">
									民间
								</span>
								<span
									v-if="heroPick === h.setup.heroId"
									class="pointer-events-none absolute inset-x-0 bottom-2.5 mx-auto w-max rounded-full border border-brass-300/60 bg-ink-950/90 px-2.5 py-0.5 text-[calc(12px*var(--ui-small-fs))] font-medium text-brass-200">
									已选择
								</span>
								<MZoomBadge @zoom="openZoom(h.setup.heroId)" />
							</div>
						</div>
					</div>
				</div>
			</div>

			<!-- 反派（按扩展分组） -->
			<div v-if="!isNarrowSetup || setupTab === 'villain'" class="mt-5">
				<div class="mb-3 flex items-baseline justify-between">
					<h2
						class="text-[calc(15px*var(--ui-fs))] font-semibold tracking-wide text-bone/80">
						反派
						<span
							class="ml-1 text-[calc(13px*var(--ui-small-fs))] font-normal text-bone/35"
							>{{
								villainGroups.reduce(
									(n, g) => n + g.items.length,
									0,
								)
							}}
							个剧本可选</span
						>
					</h2>
				</div>
				<div
					v-for="g in villainGroups"
					:key="g.expansion.id"
					class="mb-5 last:mb-0">
					<div class="mb-2 flex flex-wrap items-center gap-2">
						<span
							class="rounded-md border border-rose-300/35 bg-rose-300/10 px-2 py-0.5 text-[calc(12px*var(--ui-small-fs))] font-medium text-rose-200">
							{{ g.expansion.code }}
						</span>
						<span
							class="text-[calc(14px*var(--ui-fs))] font-semibold text-bone/85">
							{{ g.expansion.name }}
						</span>
						<span
							class="text-[calc(12.5px*var(--ui-small-fs))] text-bone/40">
							{{ g.expansion.kind }} · {{ g.items.length }} 个剧本
						</span>
					</div>
					<div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
						<div
							v-for="v in g.items"
							:key="v.setup.villainId"
							role="button"
							tabindex="0"
							class="group relative flex cursor-pointer items-start gap-3 rounded-2xl border p-2.5 text-left transition duration-200 focus-visible:ring-2 focus-visible:ring-rose-300/60 focus-visible:outline-none"
							:class="
								villainPick === v.setup.villainId
									? 'border-rose-300/55 bg-rose-400/[0.07]'
									: 'border-white/10 bg-white/[0.02] hover:border-white/25'
							"
							@click="villainPick = v.setup.villainId"
							@keydown.enter.prevent="
								villainPick = v.setup.villainId
							"
							@keydown.space.prevent="
								villainPick = v.setup.villainId
							">
							<div
								class="relative w-[104px] shrink-0 overflow-hidden rounded-xl border border-white/10 sm:w-[112px]"
								@mouseenter="setHoverCard(v.setup.villainId)"
								@mouseleave="clearHoverCard(v.setup.villainId)">
								<img
									:src="cardImage(v.setup.villainId)"
									:alt="v.card?.name"
									class="aspect-[5/7] w-full object-cover transition duration-500 group-hover:scale-[1.03]"
									loading="lazy" />
								<span
									v-if="villainPick === v.setup.villainId"
									class="pointer-events-none absolute inset-x-0 bottom-2 mx-auto w-max rounded-full border border-rose-300/60 bg-ink-950/90 px-2.5 py-0.5 text-[calc(12px*var(--ui-small-fs))] font-medium text-rose-200">
									已选择
								</span>
								<MZoomBadge
									@zoom="openZoom(v.setup.villainId)" />
							</div>
							<div class="min-w-0 flex-1 pt-0.5">
								<span
									class="inline-block rounded-full border px-2 py-0.5 text-[calc(12px*var(--ui-small-fs))] leading-4"
									:class="v.info.badge">
									{{ v.info.level }}
								</span>
								<p
									class="mt-2.5 text-[calc(12.5px*var(--ui-small-fs))] leading-5 text-bone/35">
									推荐模组：{{ v.modularName }}
								</p>
								<p
									class="mt-1 text-[calc(12.5px*var(--ui-small-fs))] leading-5 text-bone/35">
									主线阶段：{{ v.stages.join(" → ") }}
								</p>
							</div>
						</div>
					</div>
				</div>
			</div>

			<!-- 模组遭遇组（按扩展分组）/ 专家模式 -->
			<div
				v-if="!isNarrowSetup || setupTab === 'modular'"
				class="mt-5 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
				<div
					class="flex flex-wrap items-baseline justify-between gap-2">
					<h2
						class="text-[calc(15px*var(--ui-fs))] font-semibold tracking-wide text-bone/80">
						模组遭遇组
						<span
							class="ml-1 text-[calc(13px*var(--ui-small-fs))] font-normal text-bone/35"
							>{{
								modularGroups.reduce(
									(n, g) => n + g.items.length,
									0,
								)
							}}
							组可选</span
						>
					</h2>
				</div>
				<div
					v-for="g in modularGroups"
					:key="g.expansion.id"
					class="mt-3 first:mt-2.5">
					<div class="mb-2 flex flex-wrap items-center gap-2">
						<span
							class="rounded-md border border-brass-300/35 bg-brass-300/10 px-2 py-0.5 text-[calc(12px*var(--ui-small-fs))] font-medium text-brass-200">
							{{ g.expansion.code }}
						</span>
						<span
							class="text-[calc(13.5px*var(--ui-fs))] font-medium text-bone/75">
							{{ g.expansion.name }}
						</span>
						<span
							class="text-[calc(12.5px*var(--ui-small-fs))] text-bone/40">
							{{ g.items.length }} 组
						</span>
					</div>
					<div class="flex flex-wrap gap-2">
						<button
							v-for="m in g.items"
							:key="m.id"
							type="button"
							class="cursor-pointer rounded-xl border px-3 py-2 text-left transition"
							:class="
								modularPick === m.id
									? 'border-brass-300/60 bg-brass-300/[0.1]'
									: 'border-white/10 bg-white/[0.03] hover:border-white/25'
							"
							:title="m.name"
							@click="modularPick = m.id">
							<span
								class="block text-[calc(14px*var(--ui-fs))] font-medium"
								:class="
									modularPick === m.id
										? 'text-brass-100'
										: 'text-bone/75'
								">
								{{ m.name }}
							</span>
						</button>
					</div>
				</div>
				<div
					class="mt-3 flex flex-wrap items-center justify-between gap-2">
					<p
						class="text-[calc(13px*var(--ui-small-fs))] leading-5 text-bone/40">
						专家模式：遭遇牌库额外加入专家卡组，并采用反派的专家配置。
					</p>
					<button
						type="button"
						role="switch"
						:aria-checked="expertPick"
						class="inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-[calc(13.5px*var(--ui-small-fs))] transition"
						:class="
							expertPick
								? 'border-rose-300/55 bg-rose-400/[0.12] text-rose-100'
								: 'border-white/12 bg-white/[0.03] text-bone/55 hover:border-white/25'
						"
						@click="expertPick = !expertPick">
						<span
							class="inline-block h-3.5 w-6 rounded-full p-0.5 transition"
							:class="
								expertPick ? 'bg-rose-400/70' : 'bg-white/15'
							">
							<span
								class="block h-2.5 w-2.5 rounded-full bg-white transition"
								:class="
									expertPick
										? 'translate-x-2.5'
										: 'translate-x-0'
								" />
						</span>
						{{ expertPick ? "专家模式：开" : "专家模式：关" }}
					</button>
				</div>
			</div>

			<!-- 开始栏 -->
			<div
				class="setup-start-bar mt-5 flex flex-col gap-3 rounded-2xl border border-brass-300/25 bg-gradient-to-b from-brass-300/[0.09] to-transparent p-4 sm:flex-row sm:items-center sm:justify-between">
				<div class="min-w-0">
					<p class="eyebrow text-brass-300/75">当前选择</p>
					<p
						class="mt-1 text-[calc(16px*var(--ui-fs))] font-semibold text-bone">
						{{ pickedHero?.hero?.name }}
						<span class="mx-1.5 text-bone/30">vs</span>
						{{ pickedVillain?.card?.name }}
					</p>
					<p
						class="mt-1 text-[calc(13.5px*var(--ui-small-fs))] leading-6 text-bone/45">
						英雄牌库
						{{ pickedHero?.setup.deck.length }} 张，遭遇牌库
						{{ encounterPreview.length }} 张，模组：{{
							modularName
						}}
						{{ expertPick ? "专家模式" : "标准模式" }}
					</p>
					<p
						v-if="!isNarrowSetup"
						class="mt-0.5 text-[calc(13px*var(--ui-small-fs))] leading-5 text-bone/35">
						主线阶段：{{ pickedVillain?.stages.join(" → ") }}
					</p>
				</div>
				<div class="flex shrink-0 flex-wrap items-center gap-2">
					<button
						type="button"
						class="start-btn"
						:disabled="!pickedHero || !pickedVillain"
						@click="startGame">
						开始游戏
					</button>
				</div>
			</div>
		</section>

		<!-- ============================== 牌桌 ============================== -->
		<section
			v-else
			class="mx-auto flex min-h-0 w-full max-w-[1400px] flex-1 flex-col px-2 sm:px-4"
			:class="game.replayMode ? 'replay-view-lock select-none' : ''"
			@click.capture="onReplayClickCapture">
			<!-- 顶栏 -->
			<header
				class="mb-2.5 flex shrink-0 flex-wrap items-center justify-between gap-2">
				<div class="flex flex-wrap items-center gap-2">
					<BackHome />
					<span
						class="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[calc(13px*var(--ui-small-fs))] text-bone/70 tabular-nums">
						第 {{ game.round }} 回合
					</span>
					<span
						class="rounded-full border px-2.5 py-1 text-[calc(13.5px*var(--ui-small-fs))] font-medium"
						:class="phaseClass">
						{{ phaseLabel }}
					</span>
					<span
						v-if="game.expert"
						class="rounded-full border border-rose-300/45 bg-rose-400/10 px-2.5 py-1 text-[calc(13px*var(--ui-small-fs))] text-rose-200">
						专家模式
					</span>
					<span
						v-if="game.modularId"
						class="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[calc(13px*var(--ui-small-fs))] text-bone/50">
						模组：{{
							MODULAR_NAME[game.modularId] ?? game.modularId
						}}
					</span>
				</div>
				<div class="flex items-center gap-2">
					<button
						type="button"
						class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[calc(14px*var(--ui-fs))] text-bone/60 transition-colors hover:border-brass-300/45 hover:text-brass-100 lg:hidden"
						title="查看本局行动日志"
						@click="showLog = true">
						战报
					</button>
					<button
						type="button"
						class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[calc(14px*var(--ui-fs))] transition-colors"
						:class="
							game.canUndo
								? 'text-bone/75 hover:border-brass-300/45 hover:text-brass-100'
								: 'cursor-not-allowed text-white/25'
						"
						:disabled="!game.canUndo"
						:title="
							game.canUndo
								? '撤回上一步操作'
								: '当前无法撤回（等待决策或已结束）'
						"
						aria-label="撤回上一步操作"
						@click="doUndo">
						<svg
							viewBox="0 0 24 24"
							class="h-3.5 w-3.5"
							fill="none"
							stroke="currentColor"
							stroke-width="1.8"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true">
							<path d="M9 14 4 9l5-5" />
							<path d="M4 9h10a6 6 0 0 1 0 12h-3" />
						</svg>
						<span>撤回</span>
					</button>
					<button
						type="button"
						class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[calc(14px*var(--ui-fs))] transition-colors"
						:class="
							soundMuted
								? 'text-white/40 hover:border-white/25 hover:text-white/70'
								: 'text-brass-100/90 hover:border-brass-300/45 hover:text-brass-100'
						"
						:title="soundMuted ? '开启音效' : '关闭音效'"
						:aria-label="soundMuted ? '开启音效' : '关闭音效'"
						:aria-pressed="!soundMuted"
						@click="toggleSound">
						<svg
							v-if="!soundMuted"
							viewBox="0 0 24 24"
							class="h-3.5 w-3.5"
							fill="none"
							stroke="currentColor"
							stroke-width="1.8"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true">
							<path d="M11 5 6.5 8.8H3.5v6.4h3L11 19V5Z" />
							<path d="M15.2 8.6a4.8 4.8 0 0 1 0 6.8" />
							<path d="M18.2 5.8a8.8 8.8 0 0 1 0 12.4" />
						</svg>
						<svg
							v-else
							viewBox="0 0 24 24"
							class="h-3.5 w-3.5"
							fill="none"
							stroke="currentColor"
							stroke-width="1.8"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true">
							<path d="M11 5 6.5 8.8H3.5v6.4h3L11 19V5Z" />
							<path d="m15.5 9.5 5 5m0-5-5 5" />
						</svg>
						<span>{{ soundMuted ? "音效关" : "音效开" }}</span>
					</button>
					<button
						type="button"
						class="cursor-pointer rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[calc(14px*var(--ui-fs))] text-white/45 transition-colors hover:border-rose-400/40 hover:text-rose-200"
						@click="exitShow = true">
						退出
					</button>
				</div>
			</header>

			<div
				class="mv-layout grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] gap-3 overflow-hidden lg:grid-cols-[minmax(0,1fr)_352px]">
				<!-- 主牌桌（左栏：独立滚动） -->
				<div
					class="mv-main flex min-h-0 min-w-0 flex-col gap-3 overflow-y-auto pr-1 pb-1">
					<!-- 反派区域 -->
					<section
						class="relative rounded-2xl border border-white/[0.08] bg-gradient-to-b from-white/[0.035] to-white/[0.01] p-3 shadow-[0_20px_50px_-40px_rgba(0,0,0,0.9)]">
						<div
							class="mb-2 flex flex-wrap items-center justify-between gap-2">
							<div
								class="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[calc(13px*var(--ui-small-fs))] text-bone/35">
								<span
									>遭遇牌库
									{{ game.encounterDeck.length }}</span
								>
								<span
									>弃牌
									{{ game.encounterDiscard.length }}</span
								>
							</div>
						</div>

						<div class="flex flex-wrap items-start gap-x-4 gap-y-3">
							<!-- 反派 -->
							<div class="flex flex-col items-center gap-1.5">
								<div
									class="flex h-5 w-[116px] items-center justify-between gap-2">
									<span
										class="text-[calc(13px*var(--ui-small-fs))] tracking-wide text-bone/45"
										>反派</span
									>
								</div>
								<div class="relative w-[116px]">
									<MCard
										:card-id="game.villainId"
										:width="116"
										:interactable="
											(showAttackTargets &&
												canAttackVillain) ||
											canPick('villain')
										"
										:glow="
											canPick('villain')
												? 'gold'
												: showAttackTargets &&
													  canAttackVillain
													? 'red'
													: 'none'
										"
										@click="onVillainClick" />
									<span
										v-if="igniteOf('villain') > 0"
										class="pointer-events-none absolute -top-2 -right-2 z-10 rounded-full border border-orange-400/60 bg-ink-950/95 px-2 py-0.5 text-[calc(12px*var(--ui-small-fs))] font-semibold text-orange-300 shadow-[0_0_12px_rgba(251,146,60,0.35)]"
										:title="`点燃标记 ${igniteOf('villain')}/${game.igniteCapOf('villain')}：反派阶段结束时，受到等量伤害并移除 1 个`">
										点燃 {{ igniteOf("villain") }}/{{
											game.igniteCapOf("villain")
										}}
									</span>
									<button
										v-if="canPick('villain')"
										type="button"
										class="target-btn target-btn-gold"
										@click.stop="choosePick('villain')">
										{{ pickLabel }}
									</button>
									<button
										v-else-if="
											showAttackTargets &&
											canAttackVillain
										"
										type="button"
										class="target-btn target-btn-red"
										@click.stop="doAttack('villain')">
										攻击 {{ actor?.attack }}
									</button>
									<span
										v-else-if="
											showAttackTargets && guardMinion
										"
										class="absolute -bottom-2 left-1/2 z-10 -translate-x-1/2 rounded-full border border-white/15 bg-ink-950/95 px-2 py-0.5 text-[calc(12px*var(--ui-small-fs))] whitespace-nowrap text-bone/55">
										被守护
									</span>
								</div>
								<div class="w-[116px]">
									<div
										class="mb-1 flex items-center justify-between text-[calc(12.5px*var(--ui-small-fs))] text-bone/45">
										<span>生命</span>
										<span class="text-rose-200"
											>{{ game.villainHp }}/{{
												game.villainMaxHp
											}}</span
										>
									</div>
									<div
										class="h-1.5 overflow-hidden rounded-full bg-white/10">
										<div
											class="h-full rounded-full bg-gradient-to-r from-rose-500 to-orange-400 transition-all duration-500"
											:style="{
												width:
													hpPct(
														game.villainHp,
														game.villainMaxHp,
													) + '%',
											}" />
									</div>
								</div>
								<div
									v-if="game.villainStatus.length"
									class="flex max-w-[136px] flex-wrap justify-center gap-1">
									<button
										v-for="s in game.villainStatus"
										:key="s"
										type="button"
										class="cursor-pointer rounded-full border px-1.5 py-0.5 text-[calc(12px*var(--ui-small-fs))] leading-4 transition hover:brightness-125"
										:class="[
											statusClass(s),
											isStatusPicked(s)
												? 'ring-2 ring-white/50'
												: '',
										]"
										:title="`查看【${statusLabel(s)}】状态卡`"
										@mouseenter="
											hoverCard(STATUS_CARD_ID[s])
										"
										@mouseleave="
											unhoverCard(STATUS_CARD_ID[s])
										"
										@click="selectStatus(s)">
										{{ statusLabel(s) }}
									</button>
								</div>
							</div>

							<!-- 主线密谋 -->
							<div class="flex flex-col items-center gap-1.5">
								<div
									class="flex h-5 w-[227px] items-center justify-between gap-3">
									<span
										class="text-[calc(13px*var(--ui-small-fs))] tracking-wide text-bone/45"
										>主线密谋</span
									>
									<span
										v-if="game.mainSchemes.length > 1"
										class="text-[calc(12.5px*var(--ui-small-fs))] text-bone/40">
										阶段 {{ game.mainSchemeIndex + 1 }}/{{
											game.mainSchemes.length
										}}
									</span>
								</div>
								<div class="relative w-[227px]">
									<MCard
										:card-id="
											game.currentMain?.cardId ?? ''
										"
										:width="227"
										rotated
										:interactable="
											canPick('main') ||
											(showThwartTargets &&
												game.canThwartMain)
										"
										:glow="
											canPick('main') ||
											(showThwartTargets &&
												game.canThwartMain)
												? 'gold'
												: 'none'
										"
										@click="onMainSchemeClick" />
									<button
										v-if="canPick('main')"
										type="button"
										class="target-btn target-btn-gold"
										@click.stop="choosePick('main')">
										{{ pickLabel }}
									</button>
									<button
										v-else-if="
											showThwartTargets &&
											game.canThwartMain
										"
										type="button"
										class="target-btn target-btn-gold"
										@click.stop="doThwart('main')">
										化解 {{ actor?.thwart }}
									</button>
									<span
										v-else-if="
											showThwartTargets &&
											!game.canThwartMain
										"
										class="absolute -bottom-2 left-1/2 z-10 -translate-x-1/2 rounded-full border border-amber-300/40 bg-ink-950/95 px-2 py-0.5 text-[calc(12px*var(--ui-small-fs))] whitespace-nowrap text-amber-200">
										主线受保护
									</span>
								</div>
								<div class="w-[227px]">
									<div
										class="flex items-center justify-between text-[calc(12.5px*var(--ui-small-fs))]">
										<span class="text-bone/45">
											威胁
											<span
												v-if="
													game.totalAcceleration > 0
												"
												class="ml-1 text-rose-300"
												:title="`加速标记 ${game.acceleration} + 加速图标 ${game.accelIconCount}`">
												加速
												{{ game.totalAcceleration }}
											</span>
										</span>
										<span
											:class="
												threatNearMax
													? 'text-rose-300'
													: 'text-brass-200'
											">
											{{ game.currentMain?.threat ?? 0 }}
											/
											{{
												game.currentMain?.maxThreat ?? 0
											}}
										</span>
									</div>
									<div
										class="mt-1 h-2 overflow-hidden rounded-full bg-white/10">
										<div
											class="h-full rounded-full bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 transition-all duration-500"
											:style="{
												width: threatPct + '%',
											}" />
									</div>
									<div
										v-if="game.mainSchemes.length > 1"
										class="mt-1.5 flex items-center gap-1">
										<span
											v-for="(m, i) in game.mainSchemes"
											:key="m.uid"
											class="h-1 flex-1 rounded-full"
											:class="
												i < game.mainSchemeIndex
													? 'bg-rose-400/70'
													: i === game.mainSchemeIndex
														? 'bg-brass-300'
														: 'bg-white/12'
											"
											:title="cardOf(m.cardId)?.name" />
									</div>
									<div
										v-if="
											typeof game.scenarioState.delay ===
											'number'
										"
										class="mt-1.5 flex items-center justify-between text-[calc(12.5px*var(--ui-small-fs))]"
										title="主线密谋上的延时指示物：吸收人反派环节步骤一后 +1；部分环境 / 诡计按数量加强">
										<span class="text-bone/45"
											>延时指示物</span
										>
										<span
											class="rounded-full border border-amber-300/40 bg-amber-300/10 px-2 py-0.5 text-amber-200">
											{{ game.scenarioState.delay }}
										</span>
									</div>
									<div
										v-if="
											typeof game.scenarioState
												.testCounters === 'number'
										"
										class="mt-1.5 flex items-center justify-between text-[calc(12.5px*var(--ui-small-fs))]"
										title="佐拉主线密谋测试指示物：反派环节步骤一后 +1；满 3 个时从遭遇牌库弃至爪牙并放置进场">
										<span class="text-bone/45"
											>测试指示物</span
										>
										<span
											class="rounded-full border border-amber-300/40 bg-amber-300/10 px-2 py-0.5 text-amber-200">
											{{
												game.scenarioState.testCounters
											}}
										</span>
									</div>
								</div>
							</div>

							<!-- 附属 / 支线密谋 / 爪牙 -->
							<div
								class="flex min-w-[218px] flex-1 flex-col gap-2.5">
								<div
									v-if="game.environments.length"
									class="flex flex-col gap-1.5">
									<div class="flex h-5 items-center gap-2">
										<span
											class="text-[calc(13px*var(--ui-small-fs))] tracking-wide text-bone/45"
											>环境</span
										>
									</div>
									<div
										class="flex flex-wrap items-start gap-3">
										<div
											v-for="env in game.environments"
											:key="env"
											class="relative">
											<MCard
												:card-id="env"
												:width="126"
												interactable
												@click="openZoom(env)" />
										</div>
									</div>
									<div
										v-if="
											typeof game.scenarioState
												.notoriety === 'number' &&
											game.scenarioState.villainForm !==
												'goblin'
										"
										class="flex items-center justify-between text-[calc(12.5px*var(--ui-small-fs))]"
										title="犯罪集团的恶名指示物：归零时翻面为疯狂病态与绿魔">
										<span class="text-bone/45"
											>恶名指示物</span
										>
										<span
											class="rounded-full border border-amber-300/40 bg-amber-300/10 px-2 py-0.5 text-amber-200">
											{{ game.scenarioState.notoriety }}
										</span>
									</div>
									<div
										v-if="
											typeof game.scenarioState
												.madness === 'number' &&
											game.scenarioState.villainForm ===
												'goblin'
										"
										class="flex items-center justify-between text-[calc(12.5px*var(--ui-small-fs))]"
										title="疯狂病态的疯狂指示物：归零时翻面为犯罪集团与诺曼·奥斯本">
										<span class="text-bone/45"
											>疯狂指示物</span
										>
										<span
											class="rounded-full border border-amber-300/40 bg-amber-300/10 px-2 py-0.5 text-amber-200">
											{{ game.scenarioState.madness }}
										</span>
									</div>
								</div>
								<div
									v-if="game.attachments.length"
									class="flex flex-wrap items-center gap-1.5">
									<span
										class="text-[calc(13px*var(--ui-small-fs))] text-bone/40"
										>附属</span
									>
									<span
										v-for="id in game.attachments"
										:key="id"
										class="inline-flex items-center gap-1">
										<button
											type="button"
											class="group inline-flex cursor-pointer items-center gap-1.5 rounded-full border py-1 pr-2 pl-2.5 text-[calc(13px*var(--ui-small-fs))] text-bone/75 transition hover:border-brass-300/50 hover:text-brass-100"
											:class="
												picked?.kind === 'attachment' &&
												picked.cardId === id
													? 'border-brass-300/70 bg-brass-300/10'
													: 'border-white/12 bg-white/[0.04]'
											"
											:title="
												identifiedAttachmentNote ||
												`查看【${cardOf(id)?.name ?? '附属'}】`
											"
											@mouseenter="hoverCard(id)"
											@mouseleave="unhoverCard(id)"
											@click="selectAttachment(id)">
											{{ cardOf(id)?.name }}
											<span
												v-if="
													id ===
														'rhino-attachment-armored-rhino-suit' &&
													game.armorPool > 0
												"
												class="text-[calc(12px*var(--ui-small-fs))] text-sky-200">
												护甲 {{ game.armorPool }}
											</span>
										</button>
										<button
											v-if="
												!game.attachmentDismissReason(
													id,
												)
											"
											type="button"
											class="hidden cursor-pointer rounded-full border border-rose-300/40 bg-rose-400/10 px-2 py-[3px] text-[calc(11.5px*var(--ui-small-fs))] text-rose-200 transition hover:border-rose-300/70 hover:bg-rose-400/20 lg:inline-flex"
											:title="`拆除附属【${cardOf(id)?.name ?? ''}】`"
											@click="dismissAttachment(id)">
											拆除
										</button>
									</span>
								</div>

								<div
									v-if="game.sideSchemes.length"
									class="flex flex-col gap-1.5">
									<div class="flex h-5 items-center gap-2">
										<span
											class="text-[calc(13px*var(--ui-small-fs))] tracking-wide text-bone/45"
											>支线密谋</span
										>
									</div>
									<div
										class="flex flex-wrap items-start gap-3">
										<div
											v-for="s in game.sideSchemes"
											:key="s.uid"
											class="relative">
											<MCard
												:card-id="s.cardId"
												:width="168"
												:interactable="
													showThwartTargets ||
													canPick(s.uid)
												"
												:glow="
													showThwartTargets ||
													canPick(s.uid)
														? 'gold'
														: 'none'
												"
												@click="
													onSideSchemeClick(s.uid)
												" />
											<span
												class="absolute -top-2 -left-2 z-10 rounded-full border border-amber-300/50 bg-ink-950/95 px-2 py-0.5 text-[calc(13px*var(--ui-small-fs))] font-semibold text-amber-200 shadow-[0_0_10px_rgba(251,191,36,0.25)]"
												:title="`威胁值 ${s.threat}`">
												{{ s.threat }}
											</span>
											<button
												v-if="canPick(s.uid)"
												type="button"
												class="target-btn target-btn-gold target-btn-sm"
												@click.stop="choosePick(s.uid)">
												{{ pickLabel }}
											</button>
											<button
												v-else-if="showThwartTargets"
												type="button"
												class="target-btn target-btn-gold target-btn-sm"
												@click.stop="doThwart(s.uid)">
												化解 {{ actor?.thwart }}
											</button>
										</div>
									</div>
								</div>

								<div
									v-if="game.minions.length"
									class="flex flex-wrap items-start gap-2.5">
									<div
										v-for="m in game.minions"
										:key="m.uid"
										class="relative flex flex-col items-center gap-1">
										<div class="relative">
											<MCard
												:card-id="m.cardId"
												:width="96"
												:interactable="
													showAttackTargets ||
													canPick(m.uid)
												"
												:glow="
													canPick(m.uid)
														? 'gold'
														: showAttackTargets
															? 'red'
															: 'none'
												"
												@click="onMinionClick(m.uid)" />
											<span
												v-if="igniteOf(m.uid) > 0"
												class="pointer-events-none absolute -top-1.5 -right-1.5 z-10 rounded-full border border-orange-400/60 bg-ink-950/95 px-1.5 py-0.5 text-[calc(11px*var(--ui-small-fs))] font-semibold text-orange-300 shadow-[0_0_10px_rgba(251,146,60,0.3)]"
												:title="`点燃标记 ${igniteOf(m.uid)}/${game.igniteCapOf(m.uid)}：反派阶段结束时，受到等量伤害并移除 1 个`">
												点燃 {{ igniteOf(m.uid) }}
											</span>
											<button
												v-if="
													m.status.includes('tough')
												"
												type="button"
												class="absolute -top-1.5 -left-1.5 cursor-pointer rounded-full border border-sky-300/50 bg-ink-950/95 px-1.5 py-0.5 text-[calc(11px*var(--ui-small-fs))] text-sky-200 transition hover:brightness-125"
												:class="
													isStatusPicked('tough')
														? 'ring-2 ring-white/50'
														: ''
												"
												title="查看【不屈】状态卡"
												@mouseenter="
													hoverCard(
														STATUS_CARD_ID.tough,
													)
												"
												@mouseleave="
													unhoverCard(
														STATUS_CARD_ID.tough,
													)
												"
												@click.stop="
													selectStatus('tough')
												">
												不屈
											</button>
											<button
												v-if="canPick(m.uid)"
												type="button"
												class="target-btn target-btn-gold target-btn-sm"
												@click.stop="choosePick(m.uid)">
												{{ pickLabel }}
											</button>
											<button
												v-else-if="showAttackTargets"
												type="button"
												class="target-btn target-btn-red target-btn-sm"
												@click.stop="doAttack(m.uid)">
												攻击 {{ actor?.attack }}
											</button>
										</div>
										<div
											class="mt-1 flex w-[96px] items-center justify-center text-[calc(12px*var(--ui-small-fs))] text-rose-200">
											♥ {{ m.hp }}/{{ m.maxHp }}
										</div>
									</div>
								</div>

								<p
									v-if="
										!game.sideSchemes.length &&
										!game.minions.length &&
										!game.attachments.length &&
										!game.environments.length
									"
									class="text-[calc(13.5px*var(--ui-small-fs))] leading-6 text-bone/25">
									场上暂时没有支线密谋、爪牙、附属或环境。结束回合后反派会翻开遭遇牌。
								</p>
							</div>
						</div>
					</section>

					<!-- 提示条 + 手牌（移动端选择目标期间隐藏，给目标卡让出空间） -->
					<div
						v-if="!hideHandForTarget"
						class="mv-hand-dock mt-auto flex flex-col gap-3">
						<!-- 行动者提示条 -->
						<div
							v-if="actor && actorActive"
							class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brass-300/35 bg-brass-300/[0.08] px-3 py-2">
							<span
								class="text-[calc(14.5px*var(--ui-fs))] text-brass-100">
								已选择 <b>{{ actor.name }}</b
								>（攻击 {{ actor.attack }} / 化解
								{{ actor.thwart }}）<template
									v-if="
										actor.attackBacklash ||
										actor.thwartBacklash
									">
									，使用后受到反击：攻击
									{{ actor.attackBacklash }} / 化解
									{{ actor.thwartBacklash }}</template
								>
								— 点击敌人或密谋上的按钮执行行动
							</span>
							<button
								type="button"
								class="cursor-pointer text-[calc(13.5px*var(--ui-small-fs))] text-bone/55 underline decoration-dotted underline-offset-2 transition hover:text-bone"
								@click="picked = null">
								取消选择
							</button>
						</div>

						<!-- 手牌 -->
						<section
							class="relative rounded-2xl border border-white/[0.08] bg-gradient-to-b from-white/[0.03] to-white/[0.01] p-3"
							:class="handLocked ? 'hand-locked' : ''">
							<div
								class="mb-2 flex flex-wrap items-center justify-between gap-2">
								<div class="flex flex-wrap items-center gap-2">
									<span class="eyebrow text-brass-300/70"
										>手牌</span
									>
									<span
										class="text-[calc(13px*var(--ui-small-fs))] text-bone/40">
										{{ game.hand.length }} 张 / 上限
										{{ game.handSize }}
									</span>
									<span
										v-if="handLocked"
										class="hand-lock-badge">
										<span
											class="hand-lock-dot"
											aria-hidden="true" />
										<svg
											viewBox="0 0 24 24"
											class="h-3 w-3 shrink-0"
											fill="none"
											stroke="currentColor"
											stroke-width="2.2"
											stroke-linecap="round"
											stroke-linejoin="round"
											aria-hidden="true">
											<rect
												x="4"
												y="11"
												width="16"
												height="10"
												rx="2" />
											<path d="M8 11V7a4 4 0 0 1 8 0v4" />
										</svg>
										选择目标中 · 暂不可行动或出牌
									</span>
									<span
										v-if="game.discount > 0"
										class="rounded-full border border-emerald-300/40 bg-emerald-300/10 px-2 py-0.5 text-[calc(12.5px*var(--ui-small-fs))] text-emerald-200">
										下一张费用 -{{ game.discount }}
									</span>
									<span
										v-if="game.pendingResources.length"
										class="inline-flex items-center gap-1 rounded-full border border-sky-300/40 bg-sky-300/10 px-2 py-0.5 text-[calc(12.5px*var(--ui-small-fs))] text-sky-200">
										已生成资源：
										<MResIcon
											v-for="(
												t, i
											) in game.pendingResources"
											:key="i"
											:type="t"
											:size="16" />
									</span>
									<span
										v-if="selectedHandReason"
										class="hidden items-center gap-1 rounded-full border px-2 py-0.5 text-[calc(12px*var(--ui-small-fs))] lg:inline-flex"
										:class="
											selectedHandReason
												? 'border-rose-300/35 bg-rose-400/10 text-rose-200/85'
												: 'border-brass-300/45 bg-brass-300/10 text-brass-100'
										">
										{{ selectedHandReason }}
									</span>
								</div>
								<div class="flex items-center gap-2">
									<button
										v-if="game.phase === 'ready'"
										type="button"
										class="end-turn-btn"
										:disabled="handLocked"
										@click="startPlayerPhase">
										{{
											readyDiscard.length
												? `弃 ${readyDiscard.length} 张并进入玩家阶段`
												: "进入玩家阶段"
										}}
									</button>
									<button
										v-else
										type="button"
										class="end-turn-btn"
										:disabled="
											game.phase !== 'player' ||
											game.result !== null ||
											handLocked
										"
										@click="endTurn">
										结束回合
									</button>
									<button
										type="button"
										class="play-hand-btn hidden lg:inline-flex"
										:disabled="
											!canPlaySelectedHand || handLocked
										"
										:title="
											handLocked
												? '正在选择目标，暂不可出牌'
												: selectedHandReason ||
													undefined
										"
										@click="playSelectedHand">
										打出
									</button>
								</div>
							</div>
							<div v-if="game.hand.length" class="relative">
								<div
									class="flex items-start gap-2.5 overflow-x-auto pt-2 pb-1.5"
									:class="
										handLocked ? 'hand-locked-cards' : ''
									">
									<div
										v-for="id in game.hand"
										:key="id"
										class="relative shrink-0">
										<MCard
											:card-id="id"
											:width="handWidth"
											:interactable="true"
											:dim="
												(game.phase !== 'ready' &&
													isPlayableKind(
														cardOf(id),
													) &&
													!game.canPlayCard(id)) ||
												handLocked
											"
											:selected="
												!handLocked &&
												game.phase !== 'ready' &&
												picked?.kind === 'hand' &&
												picked.cardId === id
											"
											:glow="
												handLocked
													? 'none'
													: game.phase === 'ready'
														? isReadyDiscard(id)
															? 'red'
															: 'none'
														: picked?.kind ===
																	'hand' &&
															  picked.cardId ===
																	id
															? 'gold'
															: 'none'
											"
											@click="selectHand(id)" />
										<!-- 重整阶段：已标记弃掉重抽的角标 -->
										<span
											v-if="
												game.phase === 'ready' &&
												isReadyDiscard(id)
											"
											class="pointer-events-none absolute -top-1.5 -left-1.5 z-10 rounded-full border border-rose-200/60 bg-rose-500 px-1.5 py-0.5 text-[calc(11px*var(--ui-small-fs))] leading-none font-semibold text-white shadow-[0_2px_8px_rgba(244,63,94,0.55)]">
											弃
										</span>
									</div>
								</div>
								<!-- 选择玩家 / 目标期间：斜纹流动遮罩 + 扫光 + 锁定标签 -->
								<div
									v-if="handLocked"
									class="hand-lock-veil"
									aria-hidden="true">
									<span class="hand-lock-sheen" />
									<span class="hand-lock-tag">
										<svg
											viewBox="0 0 24 24"
											class="h-3.5 w-3.5 shrink-0"
											fill="none"
											stroke="currentColor"
											stroke-width="2.2"
											stroke-linecap="round"
											stroke-linejoin="round">
											<rect
												x="4"
												y="11"
												width="16"
												height="10"
												rx="2" />
											<path d="M8 11V7a4 4 0 0 1 8 0v4" />
										</svg>
										请先在牌桌选择目标
									</span>
								</div>
							</div>
							<p
								v-else
								class="py-4 text-center text-[calc(14px*var(--ui-fs))] text-bone/30">
								{{
									game.phase === "ready"
										? "手牌为空，进入玩家阶段时会抽至手牌上限。"
										: "手牌已打空，结束回合后会抽出新牌。"
								}}
							</p>
						</section>
					</div>
				</div>

				<!-- 右侧栏：玩家区域（原预览位置）+ 日志（上下各自独立滚动，日志最小占 30% 高度） -->
				<aside
					class="hidden min-h-0 flex-col gap-3 overflow-hidden lg:flex">
					<section
						class="flex min-h-0 flex-1 flex-col overflow-y-auto rounded-2xl border border-white/[0.08] bg-white/[0.025] p-3">
						<MPlayerZone
							v-if="isDesktop"
							:picked="picked"
							:pick-keys="
								boardPick
									? boardPick.options.map((o) => o.key)
									: []
							"
							:pick-label="pickLabel"
							:multi-picks="game.pendingPicks"
							@select-hero="selectHero"
							@select-ally="selectAlly"
							@select-upgrade="selectUpgrade"
							@select-support="selectSupport"
							@select-status="selectStatus"
							@select-obligation="selectObligation"
							@pick="choosePick"
							@pay="openPay" />
					</section>

					<section
						class="flex h-[30%] shrink-0 flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.025] p-3">
						<div
							class="mb-2 flex shrink-0 items-center justify-between">
							<span class="eyebrow text-brass-300/70"
								>行动日志</span
							>
							<span
								class="text-[calc(12.5px*var(--ui-small-fs))] text-bone/30">
								{{ game.log.length }} 条
							</span>
						</div>
						<div
							ref="logRef"
							class="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pr-1">
							<p
								v-for="(entry, i) in game.log"
								:key="i"
								class="rounded-lg px-2 py-1 text-[calc(13.5px*var(--ui-small-fs))] leading-[1.55]"
								:class="logToneClass(entry.tone)">
								{{ entry.text }}
							</p>
							<p
								v-if="!game.log.length"
								class="py-4 text-center text-[calc(13.5px*var(--ui-small-fs))] text-bone/25">
								等待行动……
							</p>
						</div>
					</section>
				</aside>
			</div>

			<!-- 移动端：英雄/盟友/支援区抽屉 -->
			<div
				v-if="!isDesktop"
				class="mv-drawer"
				:class="{ 'is-open': mobileDrawer }">
				<button
					type="button"
					class="mv-drawer-close replay-allow"
					@click="mobileDrawer = false">
					收起 ✕
				</button>
				<section
					class="relative rounded-2xl border border-white/[0.08] bg-gradient-to-b from-white/[0.03] to-white/[0.01] p-3">
					<MPlayerZone
						:picked="picked"
						:pick-keys="
							boardPick ? boardPick.options.map((o) => o.key) : []
						"
						:pick-label="pickLabel"
						:multi-picks="game.pendingPicks"
						@select-hero="selectHero"
						@select-ally="selectAlly"
						@select-upgrade="selectUpgrade"
						@select-support="selectSupport"
						@select-status="selectStatus"
						@select-obligation="selectObligation"
						@pick="choosePick"
						@pay="openPay" />
				</section>
			</div>

			<!-- 移动端底部工具栏 -->
			<div v-if="!isDesktop" class="mv-mobile-bar shrink-0">
				<button
					type="button"
					class="replay-allow flex-1 rounded-xl border border-brass-300/25 bg-brass-300/[0.08] px-3 py-2 text-[calc(14px*var(--ui-fs))] text-brass-100"
					:class="{ 'is-active': mobileDrawer }"
					@click="mobileDrawer = !mobileDrawer">
					🦸 英雄区
				</button>
				<button
					type="button"
					class="replay-allow flex-1 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[calc(14px*var(--ui-fs))] text-bone/70"
					@click="showLog = true">
					📜 日志
				</button>
			</div>
			<div
				v-if="mobileDrawer"
				class="mv-mobile-mask replay-allow"
				@click="mobileDrawer = false" />
		</section>

		<!-- ============================== 移动端：详情底部弹层 ============================== -->
		<div
			v-if="mobileSheet && detail"
			class="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/70 p-2 backdrop-blur-sm lg:hidden"
			@click.self="picked = null">
			<div
				class="max-h-[84vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-white/12 bg-ink-900 p-4 shadow-2xl">
				<MDetailPanel
					:detail="detail"
					@close="picked = null"
					@pay="openPay" />
			</div>
		</div>

		<!-- ============================== 移动端：日志弹层 ============================== -->
		<div
			v-if="showLog"
			class="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/75 p-2 backdrop-blur-sm lg:hidden"
			@click.self="showLog = false">
			<div
				class="flex max-h-[76vh] w-full max-w-lg flex-col rounded-3xl border border-white/12 bg-ink-900 p-4 shadow-2xl">
				<div class="mb-2 flex items-center justify-between">
					<span class="eyebrow text-brass-300/70">行动日志</span>
					<button
						type="button"
						class="cursor-pointer rounded-full border border-white/12 px-2.5 py-1 text-[calc(13px*var(--ui-small-fs))] text-bone/60"
						@click="showLog = false">
						关闭
					</button>
				</div>
				<div
					class="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pr-1">
					<p
						v-for="(entry, i) in game.log"
						:key="i"
						class="rounded-lg px-2 py-1 text-[calc(13.5px*var(--ui-small-fs))] leading-[1.55]"
						:class="logToneClass(entry.tone)">
						{{ entry.text }}
					</p>
				</div>
			</div>
		</div>

		<!-- ============================== 防御选择弹窗 ============================== -->
		<div
			v-if="game.pendingDefense && !game.replayMode"
			class="fixed inset-0 z-[60] grid place-items-center bg-ink-950/85 p-4 backdrop-blur-md">
			<div
				class="w-full max-w-md rounded-3xl border border-rose-400/35 bg-gradient-to-b from-rose-500/[0.12] to-ink-900 p-5 shadow-2xl">
				<h3
					class="mt-1.5 text-[calc(22px*var(--ui-fs))] font-semibold text-bone">
					{{ pendingAttacker }} 发动{{ pendingAttackLabel }}
				</h3>
				<p
					class="mt-1.5 text-[calc(14.5px*var(--ui-fs))] leading-6 text-bone/55">
					本次攻击基础伤害
					<b class="text-rose-200">{{ pendingDamage }}</b>
					点。选择一名就绪的防御者，或直接承受伤害；防御力可抵消等量伤害（盟友没有防御力，将承受全部伤害）。决定之后才会翻开增效牌，增效图标会加在这次攻击上。
				</p>
				<div class="mt-4 flex flex-col gap-2">
					<button
						v-for="d in game.defenders"
						:key="d.key"
						type="button"
						class="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2.5 text-left transition hover:border-brass-300/55 hover:bg-brass-300/10"
						@click="chooseDefense(d.key)">
						<span
							class="min-w-0 text-[calc(15px*var(--ui-fs))] font-medium text-bone">
							{{ d.kind === "hero" ? "英雄防御" : "盟友防御" }} ·
							{{ d.name }}
						</span>
						<span class="flex shrink-0 items-center gap-2">
							<span
								class="rounded-full border px-2 py-0.5 text-[calc(12.5px*var(--ui-small-fs))]"
								:class="
									d.defense > 0
										? 'border-sky-300/45 bg-sky-400/10 text-sky-100'
										: 'border-white/15 bg-white/5 text-bone/45'
								">
								防御力 {{ d.defense }}
							</span>
							<span
								class="text-[calc(13px*var(--ui-small-fs))] text-bone/50"
								>{{ d.detail }}</span
							>
						</span>
					</button>
					<button
						type="button"
						class="cursor-pointer rounded-xl border border-rose-400/35 bg-rose-500/10 px-3.5 py-2.5 text-[calc(14.5px*var(--ui-fs))] text-rose-100 transition hover:bg-rose-500/20"
						@click="chooseDefense('none')">
						不防御（随后翻开增效牌并承受伤害）
					</button>
				</div>
			</div>
		</div>

		<!-- ============================== 选择攻击 / 化解目标弹窗 ============================== -->
		<div
			v-if="
				game.pendingTarget &&
				!game.replayMode &&
				game.pendingTarget.presentation !== 'board'
			"
			class="fixed inset-0 z-[65] grid place-items-center bg-ink-950/85 p-4 backdrop-blur-md"
			@click.self="cancelTargetSelection">
			<div
				class="w-full rounded-3xl border border-brass-300/40 bg-gradient-to-b from-brass-300/[0.12] to-ink-900 p-5 shadow-2xl"
				:class="pendingTargetCardId ? 'max-w-lg' : 'max-w-md'">
				<div
					class="flex items-start gap-4"
					:class="pendingTargetCardId ? '' : 'flex-col'">
					<!-- 是否打出 / 发动某张牌的决策：展示该卡，带放大镜与悬浮大图 -->
					<MCard
						v-if="pendingTargetCardId"
						:card-id="pendingTargetCardId"
						:width="118"
						class="pointer-events-auto shrink-0" />
					<div class="min-w-0 flex-1">
						<p class="eyebrow text-brass-300/75">
							{{ game.pendingTarget.eyebrow ?? "选择目标" }}
						</p>
						<h3
							class="mt-1.5 text-[calc(22px*var(--ui-fs))] font-semibold text-bone">
							{{ game.pendingTarget.title }}
						</h3>
						<p
							v-if="game.pendingTarget.hint"
							class="mt-1.5 text-[calc(14px*var(--ui-fs))] leading-6 text-bone/55">
							{{ game.pendingTarget.hint }}
						</p>
					</div>
				</div>
				<div
					class="mt-4 flex max-h-[72dvh] flex-col gap-2 overflow-y-auto pr-0.5">
					<button
						v-for="opt in game.pendingTarget.options"
						:key="opt.key"
						type="button"
						:disabled="opt.disabled"
						class="flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition disabled:cursor-not-allowed disabled:border-white/5 disabled:opacity-40 disabled:hover:border-white/5 disabled:hover:bg-white/[0.04]"
						:class="
							game.pendingTarget.multi && isMultiPicked(opt.key)
								? 'border-brass-300/75 bg-brass-300/15'
								: 'border-white/12 bg-white/[0.04] hover:border-brass-300/55 hover:bg-brass-300/10'
						"
						@click="
							game.pendingTarget.multi
								? game.togglePick(opt.key)
								: game.chooseTarget(opt.key)
						">
						<MCard
							v-if="opt.cardId"
							:card-id="opt.cardId"
							:width="92"
							class="pointer-events-auto shrink-0" />
						<span
							class="flex min-w-0 flex-1 flex-col gap-1"
							:class="
								opt.cardId
									? ''
									: 'flex-row items-center justify-between gap-3'
							">
							<span
								class="text-[calc(15px*var(--ui-fs))] font-medium text-bone">
								{{ opt.label }}
							</span>
							<span
								v-if="opt.detail"
								class="shrink-0 text-[calc(13px*var(--ui-small-fs))] text-bone/50">
								{{ opt.detail }}
							</span>
						</span>
						<span
							v-if="
								game.pendingTarget.multi &&
								isMultiPicked(opt.key)
							"
							class="shrink-0 rounded-full border border-brass-300/60 bg-brass-300/15 px-2 py-0.5 text-[calc(12px*var(--ui-small-fs))] text-brass-100">
							已选
						</span>
					</button>
				</div>
				<p
					v-if="game.pickError"
					class="mt-2 text-[calc(13px*var(--ui-small-fs))] text-rose-300">
					{{ game.pickError }}
				</p>
				<div
					v-if="game.pendingTarget.multi"
					class="mt-3 flex items-center justify-end gap-2">
					<span
						class="mr-auto text-[calc(13px*var(--ui-small-fs))] text-bone/50">
						已选 {{ game.pendingPicks.length }} 项
					</span>
					<button
						v-if="game.pendingTarget.cancellable"
						type="button"
						class="action-btn shrink-0"
						@click="cancelTargetSelection">
						取消
					</button>
					<button
						type="button"
						class="action-btn-gold shrink-0"
						@click="game.confirmMultiPick()">
						确认（{{ game.pendingPicks.length }}）
					</button>
				</div>
				<div
					v-else-if="game.pendingTarget.cancellable"
					class="mt-3 flex justify-end">
					<button
						type="button"
						class="action-btn shrink-0"
						aria-label="取消选择（放弃本次打出）"
						@click="cancelTargetSelection">
						取消
					</button>
				</div>
			</div>
		</div>

		<!-- ============================== 支付资源选择弹窗 ============================== -->
		<div
			v-if="payReq"
			class="pay-modal fixed inset-0 z-[70] grid place-items-center bg-ink-950/85 p-3 backdrop-blur-md"
			@click.self="cancelPay">
			<div
				class="flex max-h-[92dvh] w-full max-w-3xl flex-col rounded-3xl border border-brass-300/35 bg-gradient-to-b from-brass-300/[0.09] to-ink-900 p-4 shadow-2xl sm:p-5">
				<div class="flex items-start justify-between gap-3">
					<div class="min-w-0">
						<h3
							class="mt-1 text-[calc(21px*var(--ui-fs))] font-semibold text-bone">
							选择要支付的资源牌
						</h3>
						<p
							class="mt-1 text-[calc(14px*var(--ui-fs))] leading-6 text-bone/55">
							{{ payReq.action }}
							<span class="text-bone/35">·</span>
							费用
							<b class="text-brass-200">{{ payReq.cost }}</b>
							<template
								v-if="
									payReq.type === 'play' ||
									payReq.type === 'revive'
								">
								<span class="text-bone/35">·</span>
								需支付
								<b class="text-brass-200">{{ payReq.need }}</b>
								点资源
							</template>
							<template v-else>
								<span class="text-bone/35">·</span>
								另需
								<b class="text-brass-200">{{ payReq.need }}</b>
								点资源
							</template>
							<span class="text-bone/35">·</span>
							已选
							<b class="text-brass-200">{{ payPaid }}</b>
							点
							<span
								v-if="payIcons.length"
								class="ml-1 inline-flex items-center gap-0.5 rounded-full border border-sky-300/35 bg-sky-300/10 px-2 py-0.5 align-middle text-sky-100">
								需含
								<MResIcon
									v-for="(t, i) in payIcons"
									:key="i"
									:type="t"
									:size="16" />
								资源
							</span>
						</p>
					</div>
					<button
						v-if="!payReq.hideCancel"
						type="button"
						class="pay-cancel action-btn shrink-0"
						@click="cancelPay">
						取消
					</button>
				</div>

				<!-- 已选资源进度 -->
				<div
					class="mt-3 flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
					<span
						class="shrink-0 text-[calc(13px*var(--ui-small-fs))] text-bone/55">
						已选资源
					</span>
					<div
						class="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-white/10">
						<div
							class="h-full rounded-full transition-all duration-200"
							:class="
								payPaid > payNeed
									? 'bg-gradient-to-r from-amber-300 to-rose-400'
									: 'bg-gradient-to-r from-brass-300 to-amber-400'
							"
							:style="{ width: payPct + '%' }" />
					</div>
					<span
						class="shrink-0 text-[calc(13.5px*var(--ui-small-fs))]"
						:class="
							payEnough ? 'text-emerald-300' : 'text-brass-200'
						">
						{{ payPaid }} / {{ payNeed }}
					</span>
				</div>
				<p
					v-if="payEnough && payPaid > payNeed"
					class="mt-1.5 text-center text-[calc(13px*var(--ui-small-fs))] text-amber-200/80">
					将多支付 {{ payPaid - payNeed }}
					点资源
				</p>
				<p
					v-else-if="!payEnough && payPaid >= payNeed"
					class="mt-1.5 text-center text-[calc(13px*var(--ui-small-fs))] text-amber-200/80">
					{{ payShortText }}
				</p>

				<!-- 可选资源：已生成资源 + 可弃置手牌 -->
				<div class="mt-3 min-h-0 flex-1 overflow-y-auto pr-1">
					<!-- 已生成资源：每个资源视作一张可选的虚拟牌 -->
					<div v-if="payBonusChoices.length" class="mb-3">
						<p
							class="mb-1.5 flex flex-wrap items-center justify-center gap-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-bone/50">
							<span class="eyebrow text-sky-300/80"
								>已生成资源</span
							>
						</p>
						<div class="flex flex-wrap justify-center gap-3">
							<div
								v-for="b in payBonusChoices"
								:key="b.idx"
								role="button"
								tabindex="0"
								class="pay-bonus-choice relative flex h-[146px] w-[104px] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border transition duration-150 focus-visible:ring-2 focus-visible:ring-sky-300/60 focus-visible:outline-none"
								:class="[
									b.style,
									payBonusSel.includes(b.idx)
										? 'opacity-100 shadow-[0_0_14px_rgba(125,211,252,0.22)]'
										: 'opacity-45 saturate-50 hover:opacity-80',
								]"
								:title="`已生成·${b.label}资源（点击选择 / 取消）`"
								@click="toggleBonus(b.idx)"
								@keydown.enter.prevent="toggleBonus(b.idx)"
								@keydown.space.prevent="toggleBonus(b.idx)">
								<MResIcon
									:type="b.type"
									:size="56"
									class="drop-shadow-[0_8px_16px_rgba(0,0,0,0.45)]" />
								<span
									v-if="payBonusSel.includes(b.idx)"
									class="absolute -top-1.5 -left-1.5 z-10 grid h-5 w-5 place-items-center rounded-full border border-ink-950 bg-sky-300 text-[calc(11px*var(--ui-small-fs))] font-bold text-ink-950">
									✓
								</span>
							</div>
						</div>
					</div>
					<p
						v-if="payChoices.length"
						class="eyebrow mb-1.5 text-brass-300/70">
						可弃置手牌
					</p>
					<div
						v-if="payChoices.length"
						class="flex flex-wrap justify-center gap-3">
						<div
							v-for="c in payChoices"
							:key="c.idx"
							role="button"
							tabindex="0"
							class="pay-choice relative flex cursor-pointer flex-col items-center gap-1 rounded-xl border px-1.5 pt-1.5 pb-1.5 transition duration-150 focus-visible:ring-2 focus-visible:ring-brass-300/60 focus-visible:outline-none"
							:class="
								paySel.includes(c.idx)
									? 'border-brass-300/80 bg-brass-300/10'
									: 'border-transparent hover:border-white/15 hover:bg-white/[0.03]'
							"
							:title="c.name"
							@click="togglePay(c.idx)"
							@keydown.enter.prevent="togglePay(c.idx)"
							@keydown.space.prevent="togglePay(c.idx)">
							<MCard
								:card-id="c.id"
								:width="104"
								:selected="paySel.includes(c.idx)" />
							<span
								class="flex flex-wrap items-center justify-center gap-x-1 gap-y-0.5 text-[calc(13px*var(--ui-small-fs))]"
								:class="
									paySel.includes(c.idx)
										? 'text-brass-100'
										: 'text-bone/55'
								">
								<b>+{{ c.value }}</b>
								<span
									v-if="c.types.length"
									class="flex items-center gap-0.5">
									<MResIcon
										v-for="(t, ti) in c.types"
										:key="ti"
										:type="t"
										:size="15" />
								</span>
								<span
									v-if="!c.types.length"
									class="text-bone/40">
									{{ c.note }}
								</span>
							</span>
							<span
								v-if="paySel.includes(c.idx)"
								class="absolute -top-1.5 -left-1.5 z-10 grid h-5 w-5 place-items-center rounded-full border border-ink-950 bg-brass-300 text-[calc(11px*var(--ui-small-fs))] font-bold text-ink-950">
								✓
							</span>
						</div>
					</div>
					<p
						v-else
						class="py-6 text-center text-[calc(14px*var(--ui-fs))] text-bone/35">
						手牌里没有其他可用于支付的卡牌。
					</p>
				</div>

				<!-- 操作 -->
				<div
					class="mt-4 flex flex-wrap items-center justify-between gap-2">
					<div class="flex flex-wrap gap-2">
						<button
							type="button"
							class="pay-auto action-btn"
							@click="autoPickPay">
							自动选择
						</button>
						<button
							type="button"
							class="pay-clear action-btn"
							:disabled="!paySel.length && !payBonusSel.length"
							@click="clearPay">
							清空
						</button>
					</div>
					<button
						type="button"
						class="pay-confirm start-btn"
						:disabled="!payEnough"
						@click="confirmPay">
						{{
							payEnough
								? `确认支付 ${payPaid} 点资源`
								: payShortText
						}}
					</button>
				</div>
			</div>
		</div>

		<!-- ============================== 结算弹窗 ============================== -->
		<div
			v-if="game.result && !game.replayMode"
			class="fixed inset-0 z-[60] grid place-items-center bg-ink-950/85 p-4 backdrop-blur-md">
			<div
				class="w-full max-w-sm rounded-3xl border p-6 text-center shadow-2xl"
				:class="
					game.result === 'win'
						? 'border-brass-300/45 bg-gradient-to-b from-brass-300/[0.14] to-ink-900'
						: 'border-rose-400/35 bg-gradient-to-b from-rose-500/[0.12] to-ink-900'
				">
				<p
					class="eyebrow"
					:class="
						game.result === 'win'
							? 'text-brass-300'
							: 'text-rose-300'
					">
					{{ game.result === "win" ? "VICTORY" : "DEFEATED" }}
				</p>
				<h3
					class="mt-2 text-[calc(28px*var(--ui-fs))] font-semibold text-bone">
					{{ game.result === "win" ? "胜利！" : "失败" }}
				</h3>
				<p
					class="mt-2 text-[calc(14.5px*var(--ui-fs))] leading-6 text-bone/55">
					{{
						game.result === "win"
							? `你击败了 ${game.villainCard?.name}，用时 ${game.round} 个回合。`
							: game.loseReason
					}}
				</p>
				<div
					class="mt-3 flex justify-center gap-2 text-[calc(13px*var(--ui-small-fs))] text-bone/45">
					<span>{{ game.formName }}</span>
					<span>·</span>
					<span>第 {{ game.round }} 回合</span>
				</div>
				<div class="mt-3 flex min-h-8 items-center justify-center">
					<button
						v-if="game.lastRecord && !saveReplayDone"
						type="button"
						class="cursor-pointer rounded-full border border-brass-300/40 bg-brass-300/[0.10] px-3.5 py-1.5 text-[calc(14px*var(--ui-fs))] text-brass-100 transition hover:border-brass-200/70 hover:bg-brass-300/20"
						@click="saveReplay">
						保存本局回放
					</button>
					<span
						v-else-if="saveReplayDone"
						class="text-[calc(14px*var(--ui-fs))] leading-5 text-emerald-300/75">
						回放已保存，可在游戏主页「游戏记录」中回放
					</span>
				</div>
				<div class="mt-3 flex flex-col gap-2">
					<button
						type="button"
						class="start-btn w-full"
						@click="restartSame">
						再来一局
					</button>
					<div class="flex gap-2">
						<button
							type="button"
							class="action-btn flex-1"
							@click="backToSetup">
							重新选人
						</button>
						<button
							type="button"
							class="action-btn flex-1"
							@click="exitGame">
							返回广场
						</button>
					</div>
				</div>
			</div>
		</div>

		<!-- 退出确认（样式与功能同站内其他游戏） -->
		<GameExitDialog
			:show="exitShow && !game.replayMode"
			title="退出游戏"
			subtitle="当前进度会自动保存，可随时在设置页继续游戏。"
			@cancel="exitShow = false"
			@setup="exitToSetup"
			@home="exitToHome" />

		<!-- 多选确认条（牌桌点选多目标后确认，如人多势众） -->
		<div
			v-if="multiPick && !game.replayMode"
			class="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex justify-center px-3">
			<div
				class="pointer-events-auto flex w-full max-w-xl flex-col gap-2 rounded-2xl border border-brass-300/40 bg-ink-950/95 px-4 py-3 shadow-2xl">
				<div class="flex items-start justify-between gap-3">
					<div class="min-w-0">
						<p class="eyebrow text-brass-300/75">
							{{ multiPick.eyebrow ?? "选择目标" }}
						</p>
						<h3
							class="mt-1 text-[calc(18px*var(--ui-fs))] font-semibold text-bone">
							{{ multiPick.title }}
						</h3>
						<p
							v-if="multiPick.hint"
							class="mt-1 text-[calc(13px*var(--ui-small-fs))] leading-5 text-bone/55">
							{{ multiPick.hint }}
						</p>
					</div>
					<span
						class="shrink-0 rounded-full border border-brass-300/45 bg-brass-300/10 px-2.5 py-1 text-[calc(13px*var(--ui-small-fs))] text-brass-100">
						已选 {{ game.pendingPicks.length }}
					</span>
				</div>
				<div
					v-if="game.pendingPicks.length"
					class="flex flex-wrap gap-1.5">
					<span
						v-for="key in game.pendingPicks"
						:key="`mp-${key}`"
						class="rounded-full border border-brass-300/40 bg-brass-300/10 px-2 py-0.5 text-[calc(12.5px*var(--ui-small-fs))] text-brass-100">
						{{
							multiPick.options.find((o) => o.key === key)
								?.label ?? key
						}}
					</span>
				</div>
				<p
					v-if="game.pickError"
					class="text-[calc(13px*var(--ui-small-fs))] text-rose-300">
					{{ game.pickError }}
				</p>
				<div class="flex items-center justify-end gap-2">
					<button
						v-if="multiPick.cancellable"
						type="button"
						class="action-btn shrink-0"
						@click="cancelTargetSelection">
						取消
					</button>
					<button
						type="button"
						class="action-btn-gold shrink-0"
						@click="game.confirmMultiPick()">
						确认（{{ game.pendingPicks.length }}）
					</button>
				</div>
			</div>
		</div>

		<!-- 回放控制条 -->
		<ReplayBar
			v-if="game.replayMode"
			:collapsed="replayCollapsed"
			:index="replayIndex"
			:total="Math.max(0, replayCount - 1)"
			:label="replayLabel"
			accent="#dcb56b"
			@step="replayStep"
			@goto="replayGoto"
			@collapse="replayCollapsed = true"
			@expand="replayCollapsed = false"
			@exit="closeReplay" />

		<!-- 卡图悬浮大图（PC 端：屏幕左侧中间） -->
		<MHoverPreview />

		<!-- 卡图放大弹层 -->
		<MZoom />

		<!-- 翻开遭遇牌确认弹层 -->
		<MRevealModal />

		<!-- 查看牌库顶选牌弹层（钢铁侠第二身份「未来学家」） -->
		<MTopPickModal />
	</div>
</template>

<style scoped>
/* 漫威牌桌整体字号偏小：小标题（.eyebrow）同步放大 2px */
.marvel-root :deep(.eyebrow) {
	font-size: calc(12.5px * var(--ui-small-fs));
}
.action-btn {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	border-radius: 9999px;
	border: 1px solid rgb(255 255 255 / 0.13);
	background: rgb(255 255 255 / 0.045);
	padding: 0.32rem 0.78rem;
	font-size: calc(11.5px * var(--ui-small-fs));
	line-height: 1.4;
	color: rgb(242 239 231 / 0.78);
	white-space: nowrap;
	cursor: pointer;
	transition:
		border-color 0.2s,
		background-color 0.2s,
		color 0.2s;
}
.action-btn:hover:not(:disabled) {
	border-color: rgb(220 181 107 / 0.55);
	background: rgb(220 181 107 / 0.1);
	color: #f7e6bd;
}
.action-btn:disabled {
	opacity: 0.32;
	cursor: not-allowed;
}
.action-btn-gold {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	border-radius: 9999px;
	border: 1px solid rgb(238 208 143 / 0.45);
	background: rgb(238 208 143 / 0.12);
	padding: 0.32rem 0.78rem;
	font-size: calc(11.5px * var(--ui-small-fs));
	line-height: 1.4;
	color: #fbf3dc;
	white-space: nowrap;
	cursor: pointer;
	transition:
		border-color 0.2s,
		background-color 0.2s;
}
.action-btn-gold:hover:not(:disabled) {
	border-color: rgb(238 208 143 / 0.8);
	background: rgb(238 208 143 / 0.2);
}
.action-btn-gold:disabled {
	opacity: 0.32;
	cursor: not-allowed;
}
.start-btn {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	border-radius: 9999px;
	border: 1px solid rgb(238 208 143 / 0.55);
	background: linear-gradient(
		180deg,
		rgb(238 208 143 / 0.96),
		rgb(191 150 80 / 0.96)
	);
	padding: 0.52rem 1.15rem;
	font-size: calc(13px * var(--ui-small-fs));
	font-weight: 600;
	color: #17110a;
	white-space: nowrap;
	cursor: pointer;
	transition:
		filter 0.2s,
		transform 0.2s;
	box-shadow: 0 16px 36px -22px rgb(238 208 143 / 0.9);
}
.start-btn:hover:not(:disabled) {
	filter: brightness(1.07);
	transform: translateY(-1px);
}
.start-btn:disabled {
	opacity: 0.4;
	cursor: not-allowed;
}
.end-turn-btn {
	display: inline-flex;
	align-items: center;
	border-radius: 9999px;
	border: 1px solid rgb(52 211 153 / 0.5);
	background: linear-gradient(
		180deg,
		rgb(52 211 153 / 0.9),
		rgb(16 185 129 / 0.85)
	);
	padding: 0.4rem 0.95rem;
	font-size: calc(12.5px * var(--ui-small-fs));
	font-weight: 600;
	color: #03140d;
	white-space: nowrap;
	cursor: pointer;
	transition:
		filter 0.2s,
		transform 0.2s;
	box-shadow: 0 14px 30px -18px rgb(52 211 153 / 0.8);
}
.end-turn-btn:hover:not(:disabled) {
	filter: brightness(1.08);
	transform: translateY(-1px);
}
.end-turn-btn:disabled {
	opacity: 0.32;
	cursor: not-allowed;
}
.play-hand-btn {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	border-radius: 9999px;
	border: 1px solid rgb(238 208 143 / 0.55);
	background: linear-gradient(
		180deg,
		rgb(238 208 143 / 0.95),
		rgb(191 150 80 / 0.95)
	);
	padding: 0.4rem 0.95rem;
	font-size: calc(12.5px * var(--ui-small-fs));
	font-weight: 600;
	color: #17110a;
	white-space: nowrap;
	cursor: pointer;
	transition:
		filter 0.2s,
		transform 0.2s;
	box-shadow: 0 14px 30px -18px rgb(238 208 143 / 0.8);
}
.play-hand-btn:hover:not(:disabled) {
	filter: brightness(1.08);
	transform: translateY(-1px);
}
.play-hand-btn:disabled {
	border-color: rgb(255 255 255 / 0.12);
	background: rgb(255 255 255 / 0.06);
	color: rgb(242 239 231 / 0.38);
	box-shadow: none;
	cursor: not-allowed;
}

/* 选择玩家 / 目标期间：手牌区锁定特效 */
.hand-locked {
	border-color: rgb(238 208 143 / 0.42);
	animation: hand-lock-glow 1.7s ease-in-out infinite;
}
@keyframes hand-lock-glow {
	0%,
	100% {
		box-shadow:
			0 0 0 1px rgb(238 208 143 / 0.06),
			0 0 20px -10px rgb(238 208 143 / 0.35);
	}
	50% {
		box-shadow:
			0 0 0 1px rgb(238 208 143 / 0.26),
			0 0 28px -8px rgb(238 208 143 / 0.6);
	}
}
.hand-lock-badge {
	display: inline-flex;
	align-items: center;
	gap: 0.35rem;
	border-radius: 9999px;
	border: 1px solid rgb(238 208 143 / 0.45);
	background: linear-gradient(
		90deg,
		rgb(238 208 143 / 0.16),
		rgb(238 208 143 / 0.04),
		rgb(238 208 143 / 0.16)
	);
	background-size: 200% 100%;
	animation: hand-lock-flow 2.4s linear infinite;
	padding: 0.12rem 0.6rem;
	font-size: calc(12px * var(--ui-small-fs));
	line-height: 1.5;
	color: #fbf3dc;
	white-space: nowrap;
}
.hand-lock-dot {
	width: 6px;
	height: 6px;
	border-radius: 9999px;
	background: #f2d08f;
	box-shadow: 0 0 8px #f2d08f;
	animation: hand-lock-pulse 1.15s ease-in-out infinite;
}
@keyframes hand-lock-flow {
	from {
		background-position: 200% 0;
	}
	to {
		background-position: -200% 0;
	}
}
@keyframes hand-lock-pulse {
	0%,
	100% {
		opacity: 0.35;
		transform: scale(0.82);
	}
	50% {
		opacity: 1;
		transform: scale(1.18);
	}
}
.hand-locked-cards {
	filter: saturate(0.35) brightness(0.7);
	opacity: 0.78;
	transition:
		filter 0.25s,
		opacity 0.25s;
}
.hand-lock-veil {
	pointer-events: none;
	position: absolute;
	inset: 0.3rem 0 0.2rem;
	z-index: 20;
	display: flex;
	align-items: center;
	justify-content: center;
	overflow: hidden;
	border-radius: 0.9rem;
	border: 1px dashed rgb(238 208 143 / 0.42);
	background: repeating-linear-gradient(
		-45deg,
		rgb(238 208 143 / 0.07) 0 10px,
		transparent 10px 20px
	);
	animation: hand-lock-stripes 1.5s linear infinite;
}
@keyframes hand-lock-stripes {
	from {
		background-position: 0 0;
	}
	to {
		background-position: 28px 0;
	}
}
.hand-lock-sheen {
	position: absolute;
	inset: 0;
	background: linear-gradient(
		105deg,
		transparent 35%,
		rgb(251 243 220 / 0.2) 50%,
		transparent 65%
	);
	transform: translateX(-100%);
	animation: hand-lock-sweep 1.9s ease-in-out infinite;
}
@keyframes hand-lock-sweep {
	0% {
		transform: translateX(-100%);
	}
	60%,
	100% {
		transform: translateX(100%);
	}
}
.hand-lock-tag {
	position: relative;
	display: inline-flex;
	align-items: center;
	gap: 0.4rem;
	border-radius: 9999px;
	border: 1px solid rgb(238 208 143 / 0.55);
	background: rgb(12 10 8 / 0.74);
	backdrop-filter: blur(4px);
	padding: 0.28rem 0.85rem;
	font-size: calc(12.5px * var(--ui-small-fs));
	font-weight: 600;
	letter-spacing: 0.02em;
	color: #fbf3dc;
	white-space: nowrap;
	box-shadow: 0 12px 26px -14px rgb(0 0 0 / 0.9);
}

/* 窄屏选人页：扩展筛选横滑单行 + 开始栏常驻底部，减少纵向滚动 */
@media (max-width: 767px) {
	.setup-expansion-row {
		flex-wrap: nowrap;
		overflow-x: auto;
		padding-bottom: 4px;
		scrollbar-width: none;
	}
	.setup-expansion-row::-webkit-scrollbar {
		display: none;
	}
	.setup-expansion-row > button {
		flex: none;
	}
	.setup-start-bar {
		position: sticky;
		bottom: 0;
		z-index: 20;
		background: linear-gradient(180deg, rgb(26 21 14 / 0.94), rgb(11 9 7 / 0.98));
		backdrop-filter: blur(12px);
		box-shadow: 0 -10px 30px -18px rgb(0 0 0 / 0.9);
	}
}

/* 移动端游戏界面：主牌桌单区滚动，英雄区收进底部抽屉 */
@media (min-width: 1024px) {
	.mv-drawer,
	.mv-mobile-bar,
	.mv-mobile-mask {
		display: none;
	}
}
@media (max-width: 1023px) {
	.mv-layout {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
	}
	.mv-main {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
	}
	.mv-hand-dock {
		position: sticky;
		bottom: 0;
		z-index: 15;
		background: linear-gradient(180deg, rgb(11 9 7 / 0.7), rgb(11 9 7 / 0.98) 22%);
		padding-top: 0.5rem;
	}
	.mv-drawer {
		position: fixed;
		left: 0;
		right: 0;
		bottom: 0;
		z-index: 70;
		height: min(76dvh, 680px);
		padding: 0.85rem 0.75rem 1rem;
		border: 1px solid rgb(238 208 143 / 0.28);
		border-bottom: 0;
		border-radius: 18px 18px 0 0;
		background: #13100c;
		box-shadow: 0 -20px 60px -20px rgb(0 0 0 / 0.9);
		overflow-y: auto;
		visibility: hidden;
		pointer-events: none;
		transform: translateY(105%);
		transition: transform 240ms cubic-bezier(0.32, 0.72, 0, 1);
	}
	.mv-drawer.is-open {
		visibility: visible;
		pointer-events: auto;
		transform: translateY(0);
	}
	.mv-drawer-close {
		position: sticky;
		top: 0;
		z-index: 5;
		display: inline-flex;
		margin-bottom: 0.5rem;
		margin-left: auto;
		border: 1px solid rgb(238 208 143 / 0.35);
		border-radius: 999px;
		background: rgb(19 16 12 / 0.95);
		padding: 0.25rem 0.75rem;
		color: #fbf3dc;
		font-size: calc(13px * var(--ui-small-fs));
		cursor: pointer;
	}
	.mv-mobile-mask {
		position: fixed;
		inset: 0;
		z-index: 60;
		background: rgb(0 0 0 / 0.62);
		backdrop-filter: blur(2px);
	}
	.mv-mobile-bar {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding-top: 0.5rem;
		border-top: 1px solid rgb(238 208 143 / 0.18);
	}
	.mv-mobile-bar .is-active {
		border-color: rgb(238 208 143 / 0.7);
		background: rgb(238 208 143 / 0.18);
	}
}
</style>
