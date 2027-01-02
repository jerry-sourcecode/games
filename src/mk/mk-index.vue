<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import "@/mk/mk-theme.css";
import BackHome from "@/components/BackHome.vue";
import GameExitDialog from "@/components/GameExitDialog.vue";
import ReplayBar from "@/components/ReplayBar.vue";
import CardHand from "@/mk/component/card-hand.vue";
import HexMap from "@/mk/component/hex-map.vue";
import HeroPicker from "@/mk/component/hero-picker.vue";
import ManaSource from "@/mk/component/mana-source.vue";
import { cardOf } from "@/mk/data/cards";
import { ENEMY_BY_ID, TERRAIN_META, terrainCost } from "@/mk/data/enemies";
import { HEROES, HERO_BY_ID } from "@/mk/data/heroes";
import { LEVEL_FAME, RESIST_META } from "@/mk/data/rules";
import { UNIT_BY_ID } from "@/mk/data/units";
import { CURRENT_SCENARIO } from "@/mk/data/scenarios";
import { TACTIC_BY_ID } from "@/mk/data/tactics";
import {
	CRYSTAL_LABEL,
	ELEMENT_LABEL,
	KIND_LABEL,
	SIDEWAYS_LABEL,
	useMkGame,
	type Ctx,
} from "@/mk/game/store";
import type {
	ActionCardDef,
	AttackPart,
	BlockPart,
	CombatPhase,
	CrystalColor,
	Element,
	HexDef,
	ManaColor,
	ManaDie,
	ManaDieFace,
	OwnedUnit,
	ResistType,
	UnitDef,
	SidewaysMode,
} from "@/mk/data/types";

const emit = defineEmits<{ exit: [] }>();
const game = useMkGame();
/* ---------- 开局设置页 ---------- */
const setupMode = ref(true);
const resumable = ref<ReturnType<typeof game.peekSave>>(null);
const exitShow = ref(false);
function refreshResume() {
	resumable.value = game.peekSave();
}
const showSetup = computed(() => setupMode.value && !game.replayMode);
/** 设置页「开始游戏」：清掉旧存档并进入选英雄 */
function startNewGame() {
	game.resetForSelect();
	setupMode.value = false;
	drawer.value = "";
	inspectedHexId.value = null;
	resetZoom();
}
/** 设置页「继续游戏」：读档回到上次进度 */
function continueGame() {
	if (!game.loadSave()) {
		refreshResume();
		return;
	}
	setupMode.value = false;
	drawer.value = "";
	inspectedHexId.value = null;
	resetZoom();
}
/** 退出弹窗：返回设置页（保留当前进度，可继续游戏） */
function backToSetup() {
	exitShow.value = false;
	if (game.phase !== "gameover" && game.phase !== "select") game.writeSave();
	refreshResume();
	setupMode.value = true;
}
/** 退出弹窗：保存并返回游戏主页 */
function goHome() {
	exitShow.value = false;
	if (game.phase !== "gameover" && game.phase !== "select") game.writeSave();
	refreshResume();
	setupMode.value = true;
	emit("exit");
}
/** 供外层在组件常驻复用时复位到设置页 */
function resetToSetup() {
	exitShow.value = false;
	drawer.value = "";
	inspectedHexId.value = null;
	refreshResume();
	setupMode.value = true;
}
defineExpose({ resetToSetup });
watch(
	() => game.replayMode,
	(active) => {
		if (active) {
			setupMode.value = false;
			exitShow.value = false;
		} else {
			refreshResume();
			setupMode.value = true;
		}
	},
);
const view = computed(() => game.visible);
const scenario = CURRENT_SCENARIO;
const drawer = ref<"" | "hand" | "hero" | "log">("");
const replayCollapsed = ref(false);
const inspectedHexId = ref<string | null>(null);

/* ---------- 版图缩放 / 拖动 ---------- */
const zoom = ref(1);
const panX = ref(0);
const panY = ref(0);
const boardViewport = ref<HTMLElement | null>(null);
const boardWorld = ref<HTMLElement | null>(null);
const BOARD_MIN_ZOOM = 0.6;
const BOARD_MAX_ZOOM = 2.6;
let boardMoved = false;
const boardDragging = ref(false);
let suppressBoardClick = false;
const boardPointers = new Map<number, { x: number; y: number }>();
let panStart: { x: number; y: number; panX: number; panY: number } | null =
	null;
let pinchStart: {
	dist: number;
	zoom: number;
	cx: number;
	cy: number;
	panX: number;
	panY: number;
} | null = null;

const zoomLabel = computed(() => `${Math.round(zoom.value * 100)}%`);

const CRYSTAL_COLOR: Record<CrystalColor, string> = {
	red: "#cf5a4e",
	blue: "#5b93dc",
	green: "#57a866",
	white: "#ddd6c0",
};
const CRYSTAL_ORDER: CrystalColor[] = ["red", "blue", "green", "white"];
const MANA_COLOR: Record<ManaColor, string> = {
	red: "#cf5a4e",
	blue: "#5b93dc",
	green: "#57a866",
	white: "#ddd6c0",
	gold: "#e3be6b",
};
const MANA_LABEL: Record<ManaColor, string> = {
	red: "红",
	blue: "蓝",
	green: "绿",
	white: "白",
	gold: "金",
};
const MANA_ORDER: ManaColor[] = ["red", "blue", "green", "white", "gold"];

const activeHero = computed(() => HERO_BY_ID[view.value.heroId]);
/* ---------- 战术牌 & 虚拟玩家 ---------- */
const tacticChoices = computed(() =>
	(view.value.tacticOffer ?? [])
		.map((id) => TACTIC_BY_ID[id])
		.filter((t): t is NonNullable<typeof t> => Boolean(t))
		.sort((a, b) => a.order - b.order),
);
const currentTactic = computed(() =>
	view.value.tacticPlayer
		? (TACTIC_BY_ID[view.value.tacticPlayer] ?? null)
		: null,
);
const dummyTactic = computed(() =>
	view.value.tacticDummy
		? (TACTIC_BY_ID[view.value.tacticDummy] ?? null)
		: null,
);
const lifePercent = computed(() => {
	const max = Math.max(1, view.value.maxLife);
	return Math.max(0, Math.min(100, (view.value.life / max) * 100));
});
const showcase = computed(() => view.value.dummyShowcase ?? null);
const tacticActionBlocked = computed(
	() =>
		game.replayMode ||
		view.value.phase !== "play" ||
		!!game.pendingChoice ||
		awaitingTactic.value ||
		!!view.value.dummyShowcase,
);
const canRerollSource = computed(
	() =>
		!tacticActionBlocked.value &&
		view.value.tacticPlayer === "night-3" &&
		!view.value.sourceRerollUsed &&
		!view.value.sourceTaken,
);
/* ---------- 魔力搜寻：手动选择要重掷的骰子 ---------- */
const DIE_COLOR: Record<ManaDieFace, string> = {
	red: "#cf5a4e",
	blue: "#5b93dc",
	green: "#57a866",
	white: "#ddd6c0",
	gold: "#e3be6b",
	black: "#4a4f5e",
};
const DIE_LABEL: Record<ManaDieFace, string> = {
	red: "红",
	blue: "蓝",
	green: "绿",
	white: "白",
	gold: "金",
	black: "黑",
};
const rerollOpen = ref(false);
const rerollPick = ref<number[]>([]);
const rerollDice = computed<ManaDie[]>(() => view.value.manaSource ?? []);
const rerollGoldIds = computed(() =>
	rerollDice.value.filter((d) => d.face === "gold").map((d) => d.id),
);
const rerollHasGold = computed(() => rerollGoldIds.value.length > 0);
function openRerollPicker() {
	if (!canRerollSource.value) return;
	rerollPick.value = rerollGoldIds.value.slice(0, 2);
	rerollOpen.value = true;
}
function closeRerollPicker() {
	rerollOpen.value = false;
}
function toggleRerollDie(die: ManaDie) {
	if (rerollHasGold.value && die.face !== "gold") return;
	const cur = rerollPick.value;
	if (cur.includes(die.id)) {
		rerollPick.value = cur.filter((id) => id !== die.id);
	} else if (cur.length < 2) {
		rerollPick.value = [...cur, die.id];
	}
}
function confirmReroll() {
	if (!rerollPick.value.length) return;
	game.useTacticReroll(rerollPick.value);
	rerollOpen.value = false;
}
/* ---------- 横置打出（由手牌 Popover 直接选择 +1 效果） ---------- */
function onSideways(cardId: string, mode: SidewaysMode) {
	game.playSideways(cardId, mode);
}
/* ---------- 虚拟玩家弃牌预览 ---------- */
const showcaseZoom = ref<string | null>(null);
const showcaseZoomCard = computed(() =>
	showcaseZoom.value ? (cardOf(showcaseZoom.value) ?? null) : null,
);
watch(showcase, (s) => {
	if (!s) showcaseZoom.value = null;
});
watch(canRerollSource, (ok) => {
	if (!ok) rerollOpen.value = false;
});
const awaitingTactic = computed(
	() => (view.value.tacticOffer?.length ?? 0) > 0,
);
const combatEnemy = computed(() =>
	view.value.combat ? ENEMY_BY_ID[view.value.combat.enemyId] : undefined,
);
/* ---------- 战斗（原版四阶段：远程/攻城 → 格挡 → 攻击） ---------- */
const PHASE_LABEL: Record<CombatPhase, string> = {
	ranged: "远程 / 攻城",
	block: "格挡",
	attack: "攻击",
};
const PHASE_ORDER: CombatPhase[] = ["ranged", "block", "attack"];
/** 当前行动上下文：手牌 Popover 按阶段裁剪可用效果与横置 */
const combatCtx = computed<Ctx>(() => {
	const v = view.value;
	if (v.phase === "combat" && v.combat) return v.combat.phase;
	return "outside";
});
/** 战斗外 / 任一阶段都不可操作时的统一禁用 */
const handDisabled = computed(
	() =>
		game.replayMode ||
		awaitingTactic.value ||
		!!view.value.pendingPick ||
		(view.value.phase !== "play" && view.value.phase !== "combat"),
);
function partVsEnemy(part: AttackPart, resists: ResistType[]): number {
	if (part.amount <= 0) return 0;
	const hit =
		(part.element === "physical" && resists.includes("physical")) ||
		(part.element === "fire" && resists.includes("fire")) ||
		(part.element === "ice" && resists.includes("ice")) ||
		(part.element === "coldfire" && resists.includes("coldfire"));
	return hit ? Math.floor(part.amount / 2) : part.amount;
}
function blockEfficient(blockEl: Element, attackEl: Element): boolean {
	if (attackEl === "physical") return true;
	if (attackEl === "fire") return blockEl === "ice" || blockEl === "coldfire";
	if (attackEl === "ice") return blockEl === "fire" || blockEl === "coldfire";
	return blockEl === "coldfire";
}
function blockPartValue(part: BlockPart, attackEl: Element): number {
	if (part.amount <= 0) return 0;
	return blockEfficient(part.element, attackEl)
		? part.amount
		: Math.floor(part.amount / 2);
}
function fmtPart(p: AttackPart | BlockPart): string {
	if ("kind" in p) {
		const eff = "amount" in p ? p.amount : 0;
		return `${KIND_LABEL[p.kind]}${ELEMENT_LABEL[p.element]} ${eff}`;
	}
	return `${ELEMENT_LABEL[p.element]}格挡 ${p.amount}`;
}
const combatInfo = computed(() => {
	const e = combatEnemy.value;
	const c = view.value.combat;
	if (!e || !c) return null;
	const atkEl = e.attackElement ?? "physical";
	const effAtk = Math.max(0, e.attack - c.attackReduction);
	const need = effAtk * (e.swift ? 2 : 1);
	const resists = view.value.stripPhysicalResist
		? e.resists.filter((r) => r !== "physical")
		: e.resists;
	const dbl = !!view.value.doublePhysicalAttack && c.phase === "attack";
	const partAmount = (p: AttackPart) =>
		dbl && p.element === "physical" ? p.amount * 2 : p.amount;
	const attackTotal = c.attackPool.reduce(
		(sum, p) => sum + partVsEnemy({ ...p, amount: partAmount(p) }, resists),
		0,
	);
	let blockTotal = c.blockPool.reduce(
		(sum, p) => sum + blockPartValue(p, atkEl),
		0,
	);
	const infEl = view.value.influenceBlock;
	if (infEl) {
		blockTotal += blockEfficient(infEl, atkEl)
			? view.value.influence
			: Math.floor(view.value.influence / 2);
	}
	const brutalDmg = effAtk * (e.brutal ? 2 : 1);
	const armor = Math.max(1, view.value.armor);
	const woundsIfHit = Math.ceil(brutalDmg / armor);
	const handBase = activeHero.value?.stats.hand ?? view.value.handLimit;
	const wouldKnockOut = c.woundsTaken + woundsIfHit >= handBase;
	return {
		atkEl,
		effAtk,
		need,
		attackTotal,
		blockTotal,
		brutalDmg,
		woundsIfHit,
		wouldKnockOut,
		lethal: attackTotal >= e.armor,
		blocked: blockTotal >= need,
		parts: c.attackPool.map((p) => ({
			label: fmtPart(p),
			raw: partAmount(p),
			eff: partVsEnemy({ ...p, amount: partAmount(p) }, resists),
		})),
		blockParts: c.blockPool.map((p) => ({
			label: fmtPart(p),
			raw: p.amount,
			eff: blockPartValue(p, atkEl),
		})),
	};
});
/** 敌人特殊能力标签 */
function enemyAbilities(e: {
	fortified?: number;
	swift?: boolean;
	brutal?: boolean;
	poison?: boolean;
}): string[] {
	const out: string[] = [];
	if (e.fortified === 1) out.push("城防：远程无效，仅攻城可用");
	if ((e.fortified ?? 0) >= 2) out.push("城防：远程阶段无法指定");
	if (e.swift) out.push("迅捷：格挡需求 ×2");
	if (e.brutal) out.push("凶暴：未挡下伤害 ×2");
	if (e.poison) out.push("剧毒：额外弃牌堆创伤");
	return out;
}

const currentSite = computed(
	() => view.value.hexes.find((h) => h.id === view.value.heroHex)?.site,
);
const currentHex = computed(() =>
	view.value.hexes.find((h) => h.id === view.value.heroHex),
);
const siteCost = computed(() =>
	currentSite.value
		? ({
				village: 2,
				monastery: 3,
				mine: 0,
				ruin: 3,
				tower: 5,
				city: 6,
				dungeon: 2,
				tomb: 3,
				den: 2,
			}[currentSite.value.type] ?? 0)
		: 0,
);
const canInteract = computed(() =>
	Boolean(
		currentSite.value &&
		!currentHex.value?.cleared &&
		siteCost.value > 0 &&
		view.value.influence >= siteCost.value,
	),
);
const nextFame = computed(() => LEVEL_FAME[view.value.level] ?? 99);
/** 部队（含定义）+ 村庄招募列表 + 单位激活 / 招募可用性 */
const unitList = computed(() =>
	view.value.units.map((u) => ({ ...u, def: UNIT_BY_ID[u.id] })),
);
const unitOffer = computed<UnitDef[]>(() =>
	(view.value.unitOffer ?? [])
		.map((id) => UNIT_BY_ID[id])
		.filter((d): d is UnitDef => !!d),
);
const atVillage = computed(() => currentSite.value?.type === "village");
const canRecruitNow = computed(
	() =>
		atVillage.value &&
		!game.replayMode &&
		view.value.phase === "play" &&
		!awaitingTactic.value &&
		!view.value.pendingPick &&
		!game.pendingChoice &&
		!view.value.dummyShowcase,
);
function canActivateUnit(u: OwnedUnit): boolean {
	if (game.replayMode || !!view.value.dummyShowcase) return false;
	if (view.value.phase !== "play" && view.value.phase !== "combat")
		return false;
	if (awaitingTactic.value || view.value.pendingPick || game.pendingChoice)
		return false;
	return u.ready && !u.wounded;
}
const isNight = computed(() => view.value.timeOfDay === "night");
const tilesTotal = computed(
	() => view.value.tilesRevealed + (view.value.tileDeck?.length ?? 0),
);

/* ---------- 待选流程（pendingPick） ---------- */
const pick = computed(() => view.value.pendingPick ?? null);
const pickHand = computed(() =>
	view.value.hand.map((id, index) => ({
		id,
		index,
		card: cardOf(id),
	})),
);
/** 弃牌 / 收获候选中，可支付的带颜色手牌 */
const harvestList = computed(() =>
	pickHand.value.filter((x) => !!x.card?.crystal && x.id !== "wound"),
);
/** 受到伤害时可代为承受创伤的部队（未受伤且就绪） */
const damageUnits = computed(() =>
	view.value.units
		.map((u, i) => ({ u, i, def: UNIT_BY_ID[u.id] }))
		.filter((x) => x.u.ready && !x.u.wounded),
);
function cardKindText(kind?: ActionCardDef["kind"]): string {
	if (kind === "spell") return "法术";
	if (kind === "advanced") return "高级行动牌";
	if (kind === "skill") return "技能";
	if (kind === "artifact") return "神器";
	if (kind === "basic") return "行动牌";
	return "创伤";
}
/* 魔力汲取：选骰子 + 选颜色 */
const mdDieId = ref<number | null>(null);
const mdColor = ref<CrystalColor | null>(null);
/* 不屈不挠：按手牌位置多选 */
const uySel = ref<number[]>([]);
/* 战术弃牌 / 洗回：按手牌位置多选 */
const tacticSel = ref<number[]>([]);
/* 第五批：魔晶选择（法术熔炉 / 分解强化）与公正之剑弃牌多选 */
const crystalSel = ref<CrystalColor[]>([]);
const swordSel = ref<number[]>([]);
watch(
	() => pick.value?.kind,
	(kind) => {
		if (kind === "mana-draw") {
			mdDieId.value = view.value.manaSource[0]?.id ?? null;
			mdColor.value = null;
		}
		if (kind === "unyielding") uySel.value = [];
		if (kind === "tactic-discard") tacticSel.value = [];
		if (kind === "crystal-choose" || kind === "salvage-color") crystalSel.value = [];
		if (kind === "sword") swordSel.value = [];
	},
	{ immediate: true },
);
/** 可被分解 / 弃掉的行动牌（非创伤） */
const actionPickHand = computed(() =>
	pickHand.value.filter((x) => x.id !== "wound" && !!x.card),
);
/** 魔晶选择上限与可选颜色 */
const crystalSelMax = computed(() => {
	const p = pick.value;
	if (p?.kind === "crystal-choose") return p.count;
	if (p?.kind === "salvage-color") return p.need;
	return 0;
});
const crystalSelOptions = computed(() => {
	const p = pick.value;
	if (p?.kind === "salvage-color") return CRYSTAL_ORDER.filter((c) => c !== p.exclude);
	if (p?.kind === "crystal-choose") return CRYSTAL_ORDER;
	return [];
});
function toggleCrystalSel(c: CrystalColor) {
	const cur = crystalSel.value;
	if (cur.includes(c)) {
		crystalSel.value = cur.filter((x) => x !== c);
		return;
	}
	if (cur.length >= crystalSelMax.value) return;
	crystalSel.value = [...cur, c];
}
function confirmCrystalSel() {
	const p = pick.value;
	if (p?.kind === "crystal-choose") game.resolvePickCrystalChoose(crystalSel.value);
	else if (p?.kind === "salvage-color") game.resolvePickSalvageColors(crystalSel.value);
}
function toggleSword(i: number) {
	const cur = swordSel.value;
	swordSel.value = cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i];
}
function confirmSword() {
	const ids = swordSel.value
		.map((i) => view.value.hand[i])
		.filter((x): x is string => !!x);
	game.resolvePickSword(ids);
}
/** 是否还持有某色魔力（含金色 / 无限） */
function hasManaFor(c: CrystalColor): boolean {
	const v = view.value;
	if ((v.infiniteMana ?? []).includes(c) || (v.infiniteMana ?? []).includes("gold")) return true;
	return (v.mana[c] ?? 0) > 0 || (v.mana.gold ?? 0) > 0;
}
const MANA_PICK_ORDER: ManaColor[] = ["red", "blue", "green", "white", "gold"];
// 魔力征引（强化）连续两次选骰：魔力源变化后重置选择
watch(
	() => view.value.manaSource.map((d) => d.id).join(","),
	() => {
		if (pick.value?.kind === "mana-draw") {
			mdDieId.value = view.value.manaSource[0]?.id ?? null;
			mdColor.value = null;
		}
	},
);
function confirmManaDraw() {
	if (!mdColor.value) return;
	game.resolvePickManaDraw(mdDieId.value, mdColor.value);
}
function toggleTactic(i: number) {
	const p = pick.value;
	if (p?.kind !== "tactic-discard") return;
	const cur = tacticSel.value;
	if (cur.includes(i)) {
		tacticSel.value = cur.filter((x) => x !== i);
		return;
	}
	if (cur.length >= p.max) return;
	tacticSel.value = [...cur, i];
}
function confirmTacticDiscard() {
	game.resolvePickTacticDiscard(tacticSel.value);
}
/** 战术「万全准备」：牌库卡牌列表 */
const searchList = computed(() =>
	view.value.drawPile.map((id, index) => ({ id, index, card: cardOf(id) })),
);
function toggleUy(i: number) {
	const p = pick.value;
	if (p?.kind !== "unyielding") return;
	const cur = uySel.value;
	if (cur.includes(i)) {
		uySel.value = cur.filter((x) => x !== i);
		return;
	}
	const id = view.value.hand[i];
	if (!p.enhanced) {
		uySel.value = id === "wound" ? [i] : [];
		return;
	}
	if (id === "wound") {
		const hasWound = cur.some((x) => view.value.hand[x] === "wound");
		if (hasWound) return;
	}
	uySel.value = [...cur, i];
}
function confirmUy() {
	const ids = uySel.value
		.map((i) => view.value.hand[i])
		.filter((x): x is string => !!x);
	game.resolvePickUnyielding(ids);
}
function canConcentrate(cardId: string): boolean {
	const c = cardOf(cardId);
	if (!c?.enhanced) return false;
	return !!game.sanitizeEffect(c.enhanced, combatCtx.value);
}

/** 舞台背景：按英雄选用不同的主题画板 */
const stageArt = computed(() => {
	const idx = Math.max(
		0,
		HEROES.findIndex((h) => h.id === view.value.heroId),
	);
	return `/mk/maps/map-0${(idx % 8) + 1}.jpg`;
});

const inspectedHex = computed<HexDef | undefined>(() => {
	const id = inspectedHexId.value ?? view.value.heroHex;
	return view.value.hexes.find((h) => h.id === id);
});
const inspectedHere = computed(
	() => inspectedHex.value?.id === view.value.heroHex,
);

const inspectedSpeed = computed(() => {
	const hex = inspectedHex.value;
	if (!hex) return 0;
	let cost = terrainCost(hex.terrain, view.value.timeOfDay);
	if (cost < 0) {
		if (view.value.waterPassable && hex.terrain === "water")
			cost = view.value.waterFree ? 0 : 1;
	} else {
		if (hex.terrain === "swamp" && view.value.swampCost1) cost = 1;
		const td = view.value.terrainDiscount ?? 0;
		if (td > 0 && (hex.terrain === "plain" || hex.terrain === "desert" || hex.terrain === "swamp")) {
			cost = Math.max(0, cost - td);
		}
	}
	const disc = view.value.moveDiscount ?? 0;
	if (cost >= 2 && disc > 0) cost = Math.max(2, cost - disc);
	return cost;
});
const inspectedSpeedLabel = computed(() => {
	const hex = inspectedHex.value;
	const cost = inspectedSpeed.value;
	if (!hex) return "";
	if (hex.terrain === "mountain") return "不可通行";
	if (cost < 0) return "不可步行进入";
	const meta = TERRAIN_META[hex.terrain];
	const varies = meta.costNight !== undefined && meta.costNight !== meta.cost;
	const suffix = varies
		? `（${view.value.timeOfDay === "day" ? "白昼" : "黑夜"}）`
		: "";
	return `移动消耗 ${cost}${suffix}`;
});

const xpPercent = computed(() => {
	const floor = LEVEL_FAME[view.value.level - 1] ?? 0;
	const ceil = nextFame.value;
	if (ceil <= floor) return 100;
	return Math.max(
		0,
		Math.min(100, ((view.value.fame - floor) / (ceil - floor)) * 100),
	);
});

function chooseHero(heroId: string) {
	game.start(heroId);
	drawer.value = "";
	inspectedHexId.value = null;
	resetZoom();
}

function onMove(hexId: string) {
	game.moveTo(hexId);
}
function onExplore(center: { q: number; r: number }) {
	if (game.replayMode) return;
	game.explore(center);
}

function onPlay(cardId: string, enhanced: boolean) {
	game.playCard(cardId, enhanced);
}

function onInspect(hexId: string | null) {
	inspectedHexId.value = hexId;
}

/** 版图平移别拖丢：至少保留 64px 在视口内 */
function clampBoardPan() {
	const el = boardViewport.value;
	const world = boardWorld.value;
	if (!el || !world) return;
	const w = el.clientWidth;
	const h = el.clientHeight;
	const mw = world.offsetWidth * zoom.value;
	const mh = world.offsetHeight * zoom.value;
	const maxX = Math.max(0, (w + mw) / 2 - 64);
	const maxY = Math.max(0, (h + mh) / 2 - 64);
	panX.value = Math.min(maxX, Math.max(-maxX, panX.value));
	panY.value = Math.min(maxY, Math.max(-maxY, panY.value));
}

/** 以视口内某点为锚点缩放（默认中心），锚点下的地图内容保持不动 */
function setBoardZoom(next: number, anchorX?: number, anchorY?: number) {
	const clamped = Math.min(BOARD_MAX_ZOOM, Math.max(BOARD_MIN_ZOOM, next));
	if (Math.abs(clamped - zoom.value) < 0.001) return;
	const el = boardViewport.value;
	const w = el?.clientWidth ?? 0;
	const h = el?.clientHeight ?? 0;
	const ax = (anchorX ?? w / 2) - w / 2;
	const ay = (anchorY ?? h / 2) - h / 2;
	const f = clamped / zoom.value;
	panX.value = ax - (ax - panX.value) * f;
	panY.value = ay - (ay - panY.value) * f;
	zoom.value = clamped;
	clampBoardPan();
}

function resetZoom() {
	zoom.value = 1;
	panX.value = 0;
	panY.value = 0;
}

function onBoardWheel(event: WheelEvent) {
	event.preventDefault();
	const el = boardViewport.value;
	if (!el) return;
	const rect = el.getBoundingClientRect();
	const unit = event.deltaMode === 1 ? 0.05 : 0.0015;
	const factor = Math.min(
		1.6,
		Math.max(0.625, Math.exp(-event.deltaY * unit)),
	);
	setBoardZoom(
		zoom.value * factor,
		event.clientX - rect.left,
		event.clientY - rect.top,
	);
}

function onBoardPointerDown(event: PointerEvent) {
	if (event.pointerType === "mouse" && event.button !== 0) return;
	boardPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
	if (boardPointers.size >= 2) {
		const [a, b] = [...boardPointers.values()];
		if (a && b) {
			pinchStart = {
				dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
				zoom: zoom.value,
				cx: (a.x + b.x) / 2,
				cy: (a.y + b.y) / 2,
				panX: panX.value,
				panY: panY.value,
			};
		}
		panStart = null;
		boardMoved = true;
		boardDragging.value = true;
		return;
	}
	panStart = {
		x: event.clientX,
		y: event.clientY,
		panX: panX.value,
		panY: panY.value,
	};
	boardMoved = false;
}

function onBoardPointerMove(event: PointerEvent) {
	if (!boardPointers.has(event.pointerId)) return;
	boardPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

	if (pinchStart && boardPointers.size >= 2) {
		const [a, b] = [...boardPointers.values()];
		const el = boardViewport.value;
		if (!a || !b || !el) return;
		boardMoved = true;
		const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
		const rect = el.getBoundingClientRect();
		const midX = (a.x + b.x) / 2;
		const midY = (a.y + b.y) / 2;
		const baseX = pinchStart.panX + (midX - pinchStart.cx);
		const baseY = pinchStart.panY + (midY - pinchStart.cy);
		const next = Math.min(
			BOARD_MAX_ZOOM,
			Math.max(
				BOARD_MIN_ZOOM,
				pinchStart.zoom * (dist / pinchStart.dist),
			),
		);
		const relX = midX - rect.left - rect.width / 2;
		const relY = midY - rect.top - rect.height / 2;
		const f = next / pinchStart.zoom;
		panX.value = relX - (relX - baseX) * f;
		panY.value = relY - (relY - baseY) * f;
		zoom.value = next;
		clampBoardPan();
		return;
	}

	if (!panStart) return;
	const dx = event.clientX - panStart.x;
	const dy = event.clientY - panStart.y;
	if (!boardMoved && Math.hypot(dx, dy) > 4) {
		boardMoved = true;
		boardDragging.value = true;
	}
	if (!boardMoved) return;
	panX.value = panStart.panX + dx;
	panY.value = panStart.panY + dy;
	clampBoardPan();
}

function onBoardPointerUp(event: PointerEvent) {
	boardPointers.delete(event.pointerId);
	if (boardPointers.size < 2) pinchStart = null;
	if (boardPointers.size > 0) return;
	panStart = null;
	boardDragging.value = false;
	if (!boardMoved) return;
	// 拖动结束后浏览器仍会派发一次 click，需要吞掉，避免误触移动/战斗
	suppressBoardClick = true;
	window.setTimeout(() => {
		suppressBoardClick = false;
		boardMoved = false;
	}, 60);
}

/** 拖动结束时的 click 直接拦掉（捕获阶段） */
function onBoardClickCapture(event: MouseEvent) {
	if (!suppressBoardClick) return;
	event.stopPropagation();
	event.preventDefault();
}

function restart() {
	game.exitReplay();
	game.resetForSelect();
	drawer.value = "";
	inspectedHexId.value = null;
	resetZoom();
	setupMode.value = true;
	refreshResume();
}

function replayStep(delta: number) {
	game.setReplayIndex(game.replayIndex + delta);
}

function onReplayExit() {
	game.exitReplay();
	emit("exit");
}

function toggleDrawer(kind: "hand" | "hero" | "log") {
	drawer.value = drawer.value === kind ? "" : kind;
}

/** 自动保存当前对局（非回放） */
let saveTimer: number | undefined;
watch(
	() => game.replayFrames.length,
	() => {
		if (game.replayMode || game.phase === "select") return;
		if (saveTimer) window.clearTimeout(saveTimer);
		saveTimer = window.setTimeout(() => game.writeSave(), 400);
	},
);
onMounted(() => {
	if (!game.replayMode) refreshResume();
	window.addEventListener("pointerup", onBoardPointerUp);
	window.addEventListener("pointercancel", onBoardPointerUp);
});
onBeforeUnmount(() => {
	if (saveTimer) window.clearTimeout(saveTimer);
	game.writeSave();
	boardViewport.value?.removeEventListener("wheel", onBoardWheel);
	window.removeEventListener("pointerup", onBoardPointerUp);
	window.removeEventListener("pointercancel", onBoardPointerUp);
});
/** 版图视口只在非选人阶段渲染：出现时再挂滚轮监听（需 passive:false 才能阻止页面滚动） */
watch(
	boardViewport,
	(el, prev) => {
		prev?.removeEventListener("wheel", onBoardWheel);
		el?.addEventListener("wheel", onBoardWheel, { passive: false });
	},
	{ flush: "post" },
);
</script>

<template>
	<div class="mk-root mk-theme flex h-dvh min-h-0 flex-col overflow-hidden">
		<!-- ========== 开局设置 ========== -->
		<template v-if="showSetup">
			<header
				class="mkx-top mk-topbar flex shrink-0 items-center gap-2 border-b border-[color:var(--mk-line)] bg-[#0b0e15]/96 px-2 py-1.5 sm:px-3">
				<span class="mkx-back"><BackHome /></span>
				<span class="hidden shrink-0 sm:inline-flex"
					><span class="mkx-pill">{{ scenario.name }}</span></span
				>
				<span
					class="ml-auto shrink-0 whitespace-nowrap text-[calc(11px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
					{{ scenario.tag }} · {{ scenario.rounds }} 轮
				</span>
			</header>
			<main class="mkx-scroll min-h-0 flex-1 overflow-y-auto">
				<div class="mx-auto flex w-full max-w-[760px] flex-col justify-center px-3 py-5 sm:px-6 sm:py-8">
					<section class="mkx-panel is-ornate mkx-setup p-4 sm:p-6">
						<p class="text-[calc(11px*var(--ui-small-fs))] tracking-[0.28em] text-[color:var(--mk-gold)]/75 uppercase">
							Mage Knight · Ultimate Edition
						</p>
						<h1 class="mkx-ribbon mt-1 text-[calc(22px*var(--ui-fs))] sm:text-[calc(26px*var(--ui-fs))]">
							准备开局
						</h1>
						<p class="mt-2 text-[calc(13px*var(--ui-fs))] leading-relaxed text-[color:var(--mk-muted)]">
							剧本「{{ scenario.name }}」：{{ scenario.goal }}。可以继续上次未完成的进度，或开始新的一局并选择英雄。
						</p>
						<div class="mkx-setup-meta mt-3 flex flex-wrap gap-1.5">
							<span class="mkx-pill">{{ scenario.tag }}</span>
							<span class="mkx-pill">{{ scenario.rounds }} 轮</span>
							<span class="mkx-pill">{{ scenario.players }}</span>
							<span class="mkx-pill">{{ scenario.lengthLabel }}</span>
						</div>
						<div
							v-if="resumable"
							class="mkx-setup-save mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[color:var(--mk-gold)]/40 bg-[color:var(--mk-gold)]/[0.08] px-3.5 py-3">
							<div class="min-w-0">
								<p class="text-[calc(13.5px*var(--ui-fs))] font-semibold text-[color:var(--mk-gold-lit)]">
									有一局未完成的存档
								</p>
								<p class="mt-0.5 text-[calc(11.5px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
									{{ resumable.heroName }} · 第 {{ resumable.round }} 轮（{{ resumable.timeOfDay === "night" ? "黑夜" : "白昼" }}）· 名望 {{ resumable.fame }} · Lv.{{ resumable.level }}
								</p>
							</div>
							<button
								type="button"
								class="mkx-btn is-gold mkx-setup-continue px-4 py-2 text-[calc(13.5px*var(--ui-small-fs))] font-semibold"
								@click="continueGame">
								继续游戏
							</button>
						</div>
						<p
							v-else
							class="mkx-setup-nosave mt-4 rounded-2xl border border-[color:var(--mk-line-soft)] bg-black/25 px-3.5 py-3 text-[calc(12px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
							暂无未完成的存档。点击「开始游戏」选择一位魔法骑士踏上荒原。
						</p>
						<div class="mkx-setup-actions mt-4 flex flex-wrap items-center gap-2">
							<button
								type="button"
								class="mkx-btn is-gold mkx-setup-start px-5 py-2 text-[calc(14px*var(--ui-fs))] font-semibold"
								@click="startNewGame">
								开始游戏
							</button>
							<button
								type="button"
								class="mkx-btn mkx-setup-home px-4 py-2 text-[calc(12.5px*var(--ui-small-fs))]"
								@click="emit('exit')">
								返回游戏主页
							</button>
						</div>
						<p class="mt-3 text-[calc(11px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-dim)]">
							提示：开始新的一局会覆盖当前未完成的存档；对局中可随时从顶栏「退出」返回本页并继续。
						</p>
					</section>
				</div>
			</main>
		</template>

		<!-- ========== 选人 ========== -->
		<template v-else-if="view.phase === 'select'">
			<header
				class="mkx-top mk-topbar flex shrink-0 items-center gap-2 border-b border-[color:var(--mk-line)] bg-[#0b0e15]/96 px-2 py-1.5 sm:px-3">
				<span class="mkx-back"><BackHome /></span>
				<span class="hidden shrink-0 sm:inline-flex"
					><span class="mkx-pill">{{ scenario.name }}</span></span
				>
				<span
					class="ml-auto shrink-0 whitespace-nowrap text-[calc(11px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
					{{ scenario.tag }} · {{ scenario.rounds }} 轮
				</span>
			</header>
			<main class="mkx-scroll min-h-0 flex-1 overflow-y-auto">
				<HeroPicker @choose="chooseHero" />
			</main>
		</template>

		<!-- ========== 对局 ========== -->
		<template v-else>
			<!-- 顶栏 -->
			<header
				class="mkx-top mk-topbar relative z-30 flex shrink-0 items-center gap-1.5 border-b border-[color:var(--mk-line)] bg-[#0b0e15]/97 px-2 py-1.5 sm:gap-2 sm:px-3">
				<span class="mkx-back"><BackHome /></span>
				<span class="hidden shrink-0 sm:inline-flex"
					><span class="mkx-pill">{{ scenario.name }}</span></span
				>
				<span class="mkx-pill"
					><span class="hidden sm:inline">第 </span
					>{{ view.round }}/{{ scenario.rounds }} 轮</span
				>
				<span class="mkx-pill" :class="{ 'is-night': isNight }">
					<span class="hidden sm:inline">{{
						isNight ? "☾ 黑夜" : "☀ 白昼"
					}}</span>
					<span class="sm:hidden">{{ isNight ? "☾" : "☀" }}</span>
				</span>
				<div class="ml-auto flex shrink-0 items-center gap-1.5">
					<span
						class="hidden text-[calc(11px*var(--ui-small-fs))] text-[color:var(--mk-muted)] lg:inline">
						板块 {{ view.tilesRevealed }}/{{ tilesTotal }}
					</span>
					<button
						type="button"
						class="mkx-btn is-sm"
						@click="exitShow = true">
						退出
					</button>
					<button
						type="button"
						class="mkx-btn is-sm"
						@click="restart">
						换英雄
					</button>
				</div>
			</header>

			<!-- 移动端状态条 -->
			<div
				class="flex shrink-0 flex-wrap items-center gap-1 border-b border-[color:var(--mk-line-soft)] bg-[#0a0c12]/92 px-2 py-1.5 lg:hidden">
				<span class="mkx-mini is-move">移 {{ view.move }}</span>
				<span class="mkx-mini is-inf">影响力 {{ view.influence }}</span>
				<span class="mkx-mini is-life"
					>♥ {{ view.life }}/{{ view.maxLife }}</span
				>
				<span class="mkx-mini is-block">护甲 {{ view.armor }}</span>
				<span class="mkx-mini is-fame">名望 {{ view.fame }}</span>
			</div>

			<!-- 主区 -->
			<main class="relative min-h-0 flex-1 overflow-hidden">
				<div
					class="grid h-full min-h-0 grid-cols-1 lg:grid-cols-[252px_minmax(0,1fr)_286px]">
					<!-- 左：英雄 / 技能 / 神器（桌面） -->
					<aside
						class="mkx-scroll hidden min-h-0 flex-col gap-2.5 overflow-y-auto border-r border-[color:var(--mk-line-soft)] p-2.5 lg:flex">
						<section
							class="mkx-panel is-ornate relative overflow-hidden p-2.5">
							<div
								class="pointer-events-none absolute inset-x-0 top-0 h-16 opacity-25"
								:style="{
									background: `url(${activeHero?.portrait}) center 22% / cover`,
								}" />
							<div class="relative flex gap-2.5">
								<img
									v-if="activeHero"
									:src="activeHero.portrait"
									:alt="activeHero.name"
									class="h-[104px] w-[72px] shrink-0 rounded border border-[color:var(--mk-line)] object-cover object-top shadow-[0_8px_18px_-8px_#000]" />
								<div class="min-w-0 flex-1">
									<h3
										class="truncate font-[family-name:var(--mk-serif)] text-[calc(16px*var(--ui-small-fs))] font-bold text-[color:var(--mk-gold-lit)]">
										{{ activeHero?.name }}
									</h3>
									<p
										class="truncate text-[calc(11px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
										{{ activeHero?.title }}
									</p>
									<div class="mt-1.5 flex flex-wrap gap-1">
										<span class="mkx-pill"
											>Lv.{{ view.level }}</span
										>
										<span class="mkx-pill"
											>名望 {{ view.fame }}</span
										>
									</div>
									<p
										class="mt-1.5 truncate text-[calc(10.5px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
										专属牌 ·
										<span
											class="text-[color:var(--mk-gold)]"
											>{{
												cardOf(
													activeHero
														?.specialCards[0] ?? "",
												)?.name ?? "—"
											}}</span
										>
									</p>
								</div>
							</div>
							<div class="relative mt-2">
								<div
									class="flex items-center justify-between text-[calc(11px*var(--ui-small-fs))]">
									<span class="text-[#ffb9ae]">♥ 生命</span>
									<span
										class="font-bold tabular-nums text-[#ffd2c8]"
										>{{ view.life }}/{{
											view.maxLife
										}}</span
									>
								</div>
								<span
									class="mt-1 block h-2.5 w-full overflow-hidden rounded-full bg-black/55">
									<i
										class="block h-full rounded-full transition-[width] duration-300"
										:style="{
											width: `${lifePercent}%`,
											background:
												'linear-gradient(90deg,#8e2f27,#e27564)',
										}" />
								</span>
							</div>
							<p
								class="relative mt-1 flex items-center gap-2 text-[calc(10.5px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
								<span>🛡 护甲 {{ view.armor }}</span>
								<span>创伤卡 {{ view.wounds }}</span>
							</p>
							<p
								class="relative mt-2 text-[calc(11px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
								{{ activeHero?.bio }}
							</p>
						</section>

						<section class="mkx-panel p-2.5">
							<h4 class="mkx-sec">英雄技能 · 每回合一次</h4>
							<div class="mt-2 flex flex-col gap-1.5">
								<button
									v-for="skill in activeHero?.skills ?? []"
									:key="skill.id"
									type="button"
									class="mkx-skill group w-full text-left"
									:disabled="
										game.replayMode ||
										view.phase !== 'play' ||
										view.usedSkills.includes(skill.id)
									"
									@click="game.useSkill(skill.id)">
									<span
										class="flex items-center justify-between gap-2">
										<span class="mkx-skill-name">
											{{ skill.name }}
											<span
												v-if="skill.only"
												class="mkx-skill-tag"
												>仅{{
													skill.only === "day"
														? "白昼"
														: "黑夜"
												}}</span
											>
										</span>
										<span
											v-if="
												view.usedSkills.includes(
													skill.id,
												)
											"
											class="mkx-skill-used"
											>已发动</span
										>
										<span v-else class="mkx-skill-go"
											>发动</span
										>
									</span>
									<span
										class="mt-0.5 block text-[calc(11px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
										{{ skill.desc }}
									</span>
								</button>
							</div>
						</section>

						<section class="mkx-panel p-2.5">
							<h4 class="mkx-sec">
								部队
								<span
									class="ml-auto text-[calc(10px*var(--ui-small-fs))] font-normal tracking-normal normal-case text-[color:var(--mk-dim)]"
									>指挥 {{ view.units.length }}/{{
										view.command
									}}
									· 每轮一次</span
								>
							</h4>
							<p
								v-if="!view.units.length"
								class="mt-1.5 text-[calc(11px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
								站在村庄可用影响力招募部队；每轮每支部队可发动一次，
								部队还能替你承受创伤。
							</p>
							<div v-else class="mt-2 flex flex-col gap-1.5">
								<div
									v-for="(u, i) in unitList"
									:key="`${u.id}-${i}`"
									class="mkx-panel-soft flex items-start gap-2 p-1.5">
									<span class="mkx-unit-glyph">{{
										u.def?.glyph ?? "兵"
									}}</span>
									<div class="min-w-0 flex-1">
										<p
											class="truncate text-[calc(11.5px*var(--ui-small-fs))] font-semibold text-[color:var(--mk-gold-lit)]">
											{{ u.def?.name }}
											<span
												v-if="u.wounded"
												class="ml-1 text-[calc(9.5px*var(--ui-small-fs))] font-normal text-[#ffb9ae]"
												>受伤</span
											>
											<span
												v-else-if="!u.ready"
												class="ml-1 text-[calc(9.5px*var(--ui-small-fs))] font-normal text-[color:var(--mk-dim)]"
												>本轮已行动</span
											>
										</p>
										<p
											class="text-[calc(10px*var(--ui-small-fs))] leading-snug text-[color:var(--mk-muted)]">
											{{ u.def?.ability.label }}
										</p>
										<button
											type="button"
											class="mkx-btn is-sm mt-1 w-full"
											:disabled="!canActivateUnit(u)"
											@click="game.activateUnit(i)">
											发动
										</button>
									</div>
								</div>
							</div>
							<template v-if="atVillage && unitOffer.length">
								<h5
									class="mt-2 border-t border-[color:var(--mk-line-soft)] pt-1.5 text-[calc(10.5px*var(--ui-small-fs))] font-semibold text-[color:var(--mk-gold)]">
									村庄招募 · 当前影响力
									{{ view.influence }}
								</h5>
								<div class="mt-1 flex flex-col gap-1">
									<div
										v-for="d in unitOffer"
										:key="d.id"
										class="mkx-panel-soft flex items-center gap-2 p-1.5">
										<span class="mkx-unit-glyph">{{
											d.glyph
										}}</span>
										<div class="min-w-0 flex-1">
											<p
												class="truncate text-[calc(11px*var(--ui-small-fs))] font-semibold text-[color:var(--mk-gold-lit)]">
												{{ d.name }}
												<span
													class="ml-1 text-[calc(10px*var(--ui-small-fs))] font-normal text-[color:var(--mk-gold)]"
													>影响力 {{ d.cost }}</span
												>
											</p>
											<p
												class="text-[calc(10px*var(--ui-small-fs))] leading-snug text-[color:var(--mk-muted)]">
												{{ d.ability.label }}
											</p>
										</div>
										<button
											type="button"
											class="mkx-btn is-sm shrink-0"
											:disabled="
												!canRecruitNow ||
												view.units.length >=
													view.command ||
												view.influence < d.cost
											"
											@click="game.recruitUnit(d.id)">
											招募
										</button>
									</div>
								</div>
							</template>
						</section>

						<section class="mkx-panel p-2.5">
							<h4 class="mkx-sec">
								战术 · {{ isNight ? "黑夜" : "白昼" }}
								<span
									class="ml-auto text-[calc(10px*var(--ui-small-fs))] font-normal tracking-normal normal-case text-[color:var(--mk-dim)]"
									>编号小者先行动</span
								>
							</h4>
							<div v-if="currentTactic" class="mt-2 flex gap-2">
								<img
									v-hover-preview="currentTactic.image"
									:src="currentTactic.image"
									:alt="currentTactic.name"
									class="h-[70px] w-[50px] shrink-0 rounded border border-[color:var(--mk-line)] object-cover" />
								<div class="min-w-0 flex-1">
									<p
										class="flex items-center gap-1.5 text-[calc(12px*var(--ui-small-fs))] font-bold text-[color:var(--mk-gold-lit)]">
										<span class="mkx-tactic-badge"
											>No.{{ currentTactic.order }}</span
										>
										<span class="truncate">{{
											currentTactic.name
										}}</span>
									</p>
									<p
										class="mt-0.5 text-[calc(10px*var(--ui-small-fs))] leading-snug text-[color:var(--mk-muted)]">
										{{ currentTactic.desc }}
									</p>
								</div>
							</div>
							<p
								v-else
								class="mt-1.5 text-[calc(11px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
								尚未选择战术（每轮开始时选择一张）。
							</p>
							<button
								v-if="view.tacticHeldDie"
								type="button"
								class="mkx-btn is-sm is-gold mt-2 w-full"
								:disabled="tacticActionBlocked"
								@click="game.useTacticHeldDie()">
								使用所持骰子：{{
									MANA_LABEL[view.tacticHeldDie!]
								}}魔力
							</button>
							<button
								v-if="view.tacticPlayer === 'night-3'"
								type="button"
								class="mkx-btn is-sm mt-2 w-full"
								:disabled="!canRerollSource"
								@click="openRerollPicker()">
								{{
									view.sourceRerollUsed
										? "魔力搜寻：本回合已重掷"
										: "魔力搜寻：选择重掷骰子"
								}}
							</button>
							<p
								v-if="dummyTactic"
								class="mt-2 flex items-center gap-1.5 border-t border-[color:var(--mk-line-soft)] pt-1.5 text-[calc(10.5px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
								<span>虚拟玩家战术</span>
								<span class="text-[color:var(--mk-gold)]"
									>{{ dummyTactic.name }}（No.
									{{ dummyTactic.order }}）</span
								>
							</p>
						</section>

						<section
							v-if="view.artifacts.length"
							class="mkx-panel p-2.5">
							<h4 class="mkx-sec">
								神器
								<span
									class="ml-auto text-[calc(10px*var(--ui-small-fs))] font-normal tracking-normal normal-case text-[color:var(--mk-dim)]"
									>每回合用一次，或弃置强化</span
								>
							</h4>
							<div class="mt-2 flex flex-col gap-1.5">
								<div
									v-for="id in view.artifacts"
									:key="id"
									class="mkx-panel-soft flex items-start gap-2 p-1.5">
									<img
										:src="cardOf(id)?.image"
										:alt="cardOf(id)?.name"
										class="h-11 w-8 shrink-0 rounded border border-[color:var(--mk-line-soft)] object-cover" />
									<div class="min-w-0 flex-1">
										<p
											class="truncate text-[calc(11.5px*var(--ui-small-fs))] font-semibold text-[color:var(--mk-gold-lit)]">
											{{ cardOf(id)?.name }}
											<span
												v-if="
													view.usedArtifacts.includes(
														id,
													)
												"
												class="ml-1 text-[calc(9.5px*var(--ui-small-fs))] font-normal text-[color:var(--mk-dim)]"
												>本回合已用</span
											>
										</p>
										<p
											class="line-clamp-2 text-[calc(10px*var(--ui-small-fs))] leading-snug text-[color:var(--mk-muted)]">
											{{ cardOf(id)?.desc }}
										</p>
										<div class="mt-1 flex gap-1">
											<button
												type="button"
												class="mkx-btn is-sm flex-1"
												:disabled="
													game.replayMode ||
													view.phase !== 'play' ||
													view.usedArtifacts.includes(
														id,
													) ||
													!!view.pendingPick
												"
												@click="
													game.useArtifact(id, false)
												">
												使用
											</button>
											<button
												type="button"
												class="mkx-btn is-sm is-danger flex-1"
												:disabled="
													game.replayMode ||
													view.phase !== 'play' ||
													!!view.pendingPick
												"
												@click="
													game.useArtifact(id, true)
												">
												弃置·强化
											</button>
										</div>
									</div>
								</div>
							</div>
						</section>
					</aside>

					<!-- 中：地图舞台 -->
					<section class="relative min-h-0 overflow-hidden">
						<div
							class="mkx-stage-bg"
							:style="{ backgroundImage: `url(${stageArt})` }"
							aria-hidden="true" />
						<div class="mkx-stage-veil" aria-hidden="true" />

						<!-- 地块信息卡（桌面，悬浮左上） -->
						<div
							v-if="inspectedHex"
							class="mkx-panel mkx-abs is-ornate top-3 left-3 z-20 hidden w-[236px] p-2.5 lg:block">
							<template v-if="!inspectedHex.revealed">
								<div
									class="flex items-center justify-between gap-2">
									<h4
										class="font-[family-name:var(--mk-serif)] text-[calc(14px*var(--ui-small-fs))] font-bold text-[color:var(--mk-gold-lit)]">
										未探索区域
									</h4>
									<span class="mkx-pill">探索 +2</span>
								</div>
								<p
									class="mt-1.5 text-[calc(11px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
									迷雾笼罩的荒原。进入需支付地形消耗 + 2
									点探索移动力；踏入后揭示该格与周围一圈。
								</p>
							</template>
							<template v-else>
								<div
									class="flex items-center justify-between gap-2">
									<h4
										class="font-[family-name:var(--mk-serif)] text-[calc(15px*var(--ui-small-fs))] font-bold text-[color:var(--mk-gold-lit)]">
										{{
											TERRAIN_META[inspectedHex.terrain]
												.name
										}}
									</h4>
									<span class="mkx-pill">{{
										inspectedHere ? "英雄所在" : "地形"
									}}</span>
								</div>
								<div
									class="mt-1.5 flex flex-wrap items-center gap-1.5 text-[calc(11px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
									<span class="mkx-pill">{{
										inspectedSpeedLabel
									}}</span>
									<span class="text-[color:var(--mk-dim)]">{{
										TERRAIN_META[inspectedHex.terrain].note
									}}</span>
								</div>
								<template v-if="inspectedHex.enemy">
									<div
										class="mt-2 border-t border-[color:var(--mk-line-soft)] pt-1.5">
										<p
											class="text-[calc(12px*var(--ui-small-fs))] font-semibold text-[#ffc9c0]">
											{{ inspectedHex.enemy.name }}
											<span
												class="ml-1 text-[calc(10px*var(--ui-small-fs))] font-normal text-[color:var(--mk-muted)]"
												>{{
													inspectedHex.enemy.tier
												}}
												阶</span
											>
										</p>
										<p
											class="mt-0.5 text-[calc(11px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
											攻击
											{{ inspectedHex.enemy.attack }}（{{
												ELEMENT_LABEL[
													inspectedHex.enemy
														.attackElement ??
														"physical"
												]
											}}） · 护甲
											{{ inspectedHex.enemy.armor }} ·
											名望 {{ inspectedHex.enemy.fame }}
										</p>
										<p
											v-for="(ab, ai) in enemyAbilities(
												inspectedHex.enemy,
											)"
											:key="ai"
											class="mt-0.5 text-[calc(10px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
											◆ {{ ab }}
										</p>
										<div
											v-if="
												inspectedHex.enemy.resists
													.length
											"
											class="mt-1 flex flex-wrap gap-1">
											<span
												v-for="r in inspectedHex.enemy
													.resists"
												:key="r"
												class="rounded px-1.5 py-0.5 text-[calc(10px*var(--ui-small-fs))]"
												:style="{
													background: `${RESIST_META[r].color}26`,
													color: RESIST_META[r].color,
													border: `1px solid ${RESIST_META[r].color}66`,
												}">
												{{ RESIST_META[r].name }}
											</span>
										</div>
									</div>
								</template>
								<template v-else-if="inspectedHex.site">
									<div
										class="mt-2 border-t border-[color:var(--mk-line-soft)] pt-1.5">
										<p
											class="text-[calc(12px*var(--ui-small-fs))] font-semibold text-[color:var(--mk-gold-lit)]">
											{{ inspectedHex.site.name }}
											<span
												v-if="inspectedHex.cleared"
												class="ml-1 text-[calc(10px*var(--ui-small-fs))] font-normal text-[color:var(--mk-muted)]"
												>已处理</span
											>
										</p>
										<p
											class="mt-0.5 text-[calc(11px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
											{{ inspectedHex.site.desc }}
										</p>
									</div>
								</template>
							</template>
						</div>

						<!-- 地图视口：拖动平移 + 滚轮/双指/按钮缩放 -->
						<div
							ref="boardViewport"
							class="mk-board-viewport absolute inset-x-0 top-0 bottom-[132px] z-[5] flex touch-none items-center justify-center overflow-hidden p-2 select-none lg:bottom-0 lg:p-4"
							@pointerdown="onBoardPointerDown"
							@pointermove="onBoardPointerMove"
							@click.capture="onBoardClickCapture">
							<div
								ref="boardWorld"
								class="mk-board-world w-full max-w-[680px] shrink-0"
								:class="{ 'is-dragging': boardDragging }"
								:style="{
									transform: `translate(${panX}px, ${panY}px) scale(${zoom})`,
								}">
								<HexMap
									:view="view"
									:interactive="
										!game.replayMode &&
										view.phase === 'play' &&
										!awaitingTactic &&
										!view.pendingPick &&
										!game.pendingChoice
									"
									:hero-portrait="activeHero?.portrait ?? ''"
									@move="onMove"
									@inspect="onInspect"
									@explore="onExplore" />
							</div>
						</div>

						<!-- 缩放控件：与无限都市一致的胶囊（− 百分比 +） -->
						<div
							class="mkx-zoomctl absolute top-1.5 right-1.5 z-20 lg:top-3 lg:right-3">
							<button
								type="button"
								title="缩小"
								aria-label="缩小"
								@click="setBoardZoom(zoom / 1.2)">
								−
							</button>
							<button
								type="button"
								class="is-label"
								title="恢复居中"
								aria-label="恢复居中"
								@click="resetZoom">
								{{ zoomLabel }}
							</button>
							<button
								type="button"
								title="放大"
								aria-label="放大"
								@click="setBoardZoom(zoom * 1.2)">
								+
							</button>
						</div>

						<!-- 行动条（移动端，固定高度，文字变化不挤动版图） -->
						<div
							class="mkx-panel mkx-abs inset-x-2 bottom-2 z-10 h-[124px] overflow-hidden px-2.5 py-2 lg:hidden">
							<p
								class="line-clamp-2 text-[calc(12px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-text)]">
								{{ view.actionText }}
							</p>
							<div
								class="mt-1.5 flex flex-wrap items-center gap-1.5">
								<button
									v-if="canInteract"
									type="button"
									class="mkx-btn is-sm is-gold"
									@click="game.interactSite()">
									交互：{{ currentSite?.name }}（影响力
									{{ siteCost }}）
								</button>
								<button
									type="button"
									class="mkx-btn is-sm is-gold"
									:disabled="
										game.replayMode ||
										view.phase !== 'play' ||
										awaitingTactic ||
										!!view.pendingPick
									"
									@click="game.endTurn()">
									结束回合 →
								</button>
								<button
									v-for="skill in activeHero?.skills ?? []"
									:key="`mob-${skill.id}`"
									type="button"
									class="mkx-btn is-sm"
									:disabled="
										game.replayMode ||
										view.phase !== 'play' ||
										view.usedSkills.includes(skill.id)
									"
									@click="game.useSkill(skill.id)">
									{{ skill.name }}
								</button>
							</div>
						</div>
					</section>

					<!-- 右：状态 / 魔力 / 魔晶 / 升级 / 日志（桌面） -->
					<aside
						class="mkx-scroll hidden min-h-0 flex-col gap-1.5 overflow-y-auto border-l border-[color:var(--mk-line-soft)] p-2 lg:flex">
						<section class="mkx-panel p-2">
							<h4 class="mkx-sec">状态</h4>
							<div class="mt-1.5 grid grid-cols-3 gap-1">
								<div class="mkx-statebox">
									<span class="k">牌库</span
									><span class="v">{{
										view.drawPile.length
									}}</span>
								</div>
								<div class="mkx-statebox">
									<span class="k">弃牌</span
									><span class="v">{{
										view.discardPile.length
									}}</span>
								</div>
								<div class="mkx-statebox">
									<span class="k">手牌</span
									><span class="v"
										>{{ view.hand.length }}/{{
											view.handLimit
										}}</span
									>
								</div>
							</div>
							<div
								class="mkx-pillrow mt-1.5 flex flex-wrap items-center gap-1">
								<span class="mkx-pill"
									>创伤卡 {{ view.wounds }}</span
								>
								<span class="mkx-pill"
									>声望 {{ view.reputation }}</span
								>
							</div>
						</section>

						<section class="mkx-panel p-2">
							<h4 class="mkx-sec">魔力</h4>
							<div class="mt-1">
								<ManaSource />
							</div>
							<div class="mt-1 grid grid-cols-4 gap-1">
								<div
									v-for="color in CRYSTAL_ORDER"
									:key="color"
									class="mkx-ctile"
									:class="{
										'is-off': view.crystals[color] <= 0,
									}"
									:style="{ '--cc': CRYSTAL_COLOR[color] }"
									:title="`${CRYSTAL_LABEL[color]}魔晶`">
									<span
										class="mkx-diamond"
										:style="{
											background: CRYSTAL_COLOR[color],
										}" />
									<span class="mkx-ctile-n">{{
										view.crystals[color]
									}}</span>
								</div>
							</div>
							<div class="mt-1 grid grid-cols-5 gap-1">
								<div
									v-for="color in MANA_ORDER"
									:key="color"
									:title="`${MANA_LABEL[color]}魔力`"
									class="mkx-mana"
									:class="{ 'is-off': view.mana[color] <= 0 }"
									:style="{ '--mc': MANA_COLOR[color] }">
									<span class="mkx-mana-dot" />
									<span class="mkx-mana-n">{{
										view.mana[color]
									}}</span>
								</div>
							</div>
						</section>

						<section class="mkx-panel p-2">
							<h4 class="mkx-sec">名望轨道</h4>
							<div
								class="mt-1.5 flex items-center justify-between text-[calc(11px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
								<span>Lv.{{ view.level }}</span>
								<span>名望 {{ view.fame }}/{{ nextFame }}</span>
							</div>
							<div class="mkx-bar mt-1">
								<i :style="{ width: `${xpPercent}%` }" />
							</div>
						</section>

						<section
							class="mkx-panel flex min-h-[84px] flex-1 flex-col p-2">
							<h4 class="mkx-sec">行动日志</h4>
							<div
								class="mkx-scroll mt-1.5 min-h-0 flex-1 overflow-y-auto pr-1">
								<p
									v-for="(line, i) in [...view.log].reverse()"
									:key="i"
									class="border-b border-[color:var(--mk-line-soft)] py-1 text-[calc(10.5px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)] last:border-0">
									{{ line }}
								</p>
							</div>
						</section>
					</aside>
				</div>
			</main>

			<!-- 底部手牌栏（桌面） -->
			<section
				class="mkx-handbar hidden shrink-0 items-stretch gap-2.5 border-t border-[color:var(--mk-line)] bg-[#0a0d14]/97 pt-1 pr-[48px] pb-2 pl-[96px] lg:flex">
				<div class="flex w-[64px] shrink-0 flex-col gap-1.5 pt-2">
					<div class="mkx-pile">
						<span class="k">牌库</span
						><span class="v">{{ view.drawPile.length }}</span>
					</div>
					<div class="mkx-pile">
						<span class="k">弃牌</span
						><span class="v">{{ view.discardPile.length }}</span>
					</div>
				</div>
				<div class="min-w-0 flex-1">
					<CardHand
						:hand="view.hand"
						:crystals="view.crystals"
						:mana="view.mana"
						:ctx="combatCtx"
						:disabled="handDisabled"
						@play="onPlay"
						@sideways="onSideways" />
				</div>
				<div class="flex w-[196px] shrink-0 flex-col gap-1.5 pt-2">
					<div class="grid grid-cols-2 gap-1.5">
						<div class="mkx-stat">
							<span class="k">移动</span
							><span class="v">{{ view.move }}</span>
						</div>
						<div class="mkx-stat">
							<span class="k">影响力</span
							><span class="v">{{ view.influence }}</span>
						</div>
						<div class="mkx-stat">
							<span class="k">护甲</span
							><span class="v">{{ view.armor }}</span>
						</div>
						<div class="mkx-stat">
							<span class="k">声望</span
							><span class="v">{{ view.reputation }}</span>
						</div>
					</div>
					<button
						v-if="canInteract"
						type="button"
						class="mkx-btn"
						@click="game.interactSite()">
						交互：{{ currentSite?.name }}（影响力 {{ siteCost }}）
					</button>
					<button
						type="button"
						class="mkx-btn is-gold py-2"
						:disabled="
							game.replayMode ||
							view.phase !== 'play' ||
							awaitingTactic ||
							!!view.pendingPick
						"
						@click="game.endTurn()">
						结束回合 →
					</button>
				</div>
			</section>

			<!-- 移动端底部抽屉切换条 -->
			<div
				class="mk-dock flex shrink-0 items-center gap-1 border-t border-[color:var(--mk-line)] bg-[#0b0e15] py-2 pr-[48px] pl-[104px] lg:hidden">
				<button
					v-for="tab in [
						['hand', `手牌 ${view.hand.length}`],
						['hero', '英雄'],
						['log', '日志'],
					] as const"
					:key="tab[0]"
					type="button"
					class="mkx-dock-tab flex-1"
					:class="{ 'is-on': drawer === tab[0] }"
					@click="toggleDrawer(tab[0])">
					{{ tab[1] }}
				</button>
			</div>

			<!-- 战斗面板：原版四阶段（远程/攻城 → 格挡 → 攻击） -->
			<div
				v-if="view.combat && combatEnemy && combatInfo"
				class="mkx-panel mkx-float is-ornate fixed inset-x-2 top-[8%] z-50 mx-auto max-h-[86dvh] w-auto max-w-[440px] overflow-y-auto border-[rgb(207_90_78/0.55)] p-3 sm:inset-x-auto sm:top-[14%] sm:left-1/2 sm:w-[430px] sm:-translate-x-1/2">
				<div class="flex items-center gap-3">
					<div class="relative shrink-0">
						<img
							:src="combatEnemy.token"
							:alt="combatEnemy.name"
							class="h-20 w-20 rounded-full border-2 border-[rgb(207_90_78/0.75)] object-cover shadow-[0_0_22px_-6px_rgb(207_90_78/0.8)]" />
					</div>
					<div class="min-w-0 flex-1">
						<h3
							class="font-[family-name:var(--mk-serif)] text-[calc(17px*var(--ui-small-fs))] font-bold text-[#ffd2c8]">
							{{ combatEnemy.name }}
							<span
								class="ml-1 text-[calc(10px*var(--ui-small-fs))] font-normal text-[color:var(--mk-muted)]"
								>{{ combatEnemy.tier }} 阶</span
							>
						</h3>
						<p
							class="text-[calc(11px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
							攻击 {{ combatEnemy.attack }}（{{
								ELEMENT_LABEL[combatInfo.atkEl]
							}}） · 护甲 {{ combatEnemy.armor }} · 名望
							{{ combatEnemy.fame }}
						</p>
						<p
							v-if="
								combatInfo.effAtk !== combatEnemy.attack ||
								view.combat.woundsTaken > 0 ||
								view.combat.knockedOut
							"
							class="mt-0.5 text-[calc(10.5px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
							<span
								v-if="combatInfo.effAtk !== combatEnemy.attack"
								class="text-[#ffe2a8]"
								>当前攻击 {{ combatInfo.effAtk }} ·
							</span>
							<span>累计创伤 {{ view.combat.woundsTaken }}</span>
							<span
								v-if="view.combat.knockedOut"
								class="ml-1 text-[#ffb4a8]"
								>· 已击倒</span
							>
						</p>
						<div class="mt-1 flex flex-wrap gap-1">
							<span
								v-for="r in combatEnemy.resists"
								:key="r"
								class="rounded px-1.5 py-0.5 text-[calc(10px*var(--ui-small-fs))]"
								:style="{
									background: `${RESIST_META[r].color}26`,
									color: RESIST_META[r].color,
									border: `1px solid ${RESIST_META[r].color}66`,
								}">
								{{ RESIST_META[r].name }}
							</span>
						</div>
					</div>
				</div>
				<p
					v-if="enemyAbilities(combatEnemy).length"
					class="mt-1.5 flex flex-wrap gap-x-2 gap-y-0.5 text-[calc(10px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
					<span
						v-for="(ab, i) in enemyAbilities(combatEnemy)"
						:key="i"
						>◆ {{ ab }}</span
					>
				</p>

				<!-- 阶段进度 -->
				<div class="mt-2 flex items-center gap-1">
					<template v-for="(ph, i) in PHASE_ORDER" :key="ph">
						<span
							class="mkx-phase flex-1"
							:class="{
								'is-on': view.combat.phase === ph,
								'is-done':
									PHASE_ORDER.indexOf(view.combat.phase) > i,
							}">
							{{ i + 1 }}. {{ PHASE_LABEL[ph] }}
						</span>
					</template>
				</div>

				<!-- 当前阶段详情 -->
				<div
					class="mt-2 rounded border border-[color:var(--mk-line-soft)] bg-[#0c1018] px-2 py-1.5 text-left text-[calc(10.5px*var(--ui-small-fs))] leading-relaxed">
					<template v-if="view.combat.phase === 'ranged'">
						<p class="text-[color:var(--mk-muted)]">
							<b class="text-[color:var(--mk-gold-lit)]"
								>远程 / 攻城阶段</b
							>：只能打出远程或攻城攻击；近战不可用，也不能横置。
							<template v-if="(combatEnemy.fortified ?? 0) >= 2">
								此敌人城防 2：本阶段完全无法指定，直接进入格挡。
							</template>
							<template v-else-if="combatEnemy.fortified === 1">
								此敌人城防 1：远程攻击无效，仅攻城攻击可用。
							</template>
						</p>
						<p
							v-if="view.combat.attackPool.length"
							class="mt-1 text-[color:var(--mk-text)]">
							<template
								v-for="(p, i) in combatInfo.parts"
								:key="i">
								<span
									v-if="i"
									class="text-[color:var(--mk-dim)]">
									+
								</span>
								<span
									>{{ p.label
									}}<template v-if="p.eff !== p.raw">
										（抗性 → {{ p.eff }}）</template
									></span
								>
							</template>
							= 合计
							<b class="text-[#ffd2c8]">{{
								combatInfo.attackTotal
							}}</b>
							/ 护甲 {{ combatEnemy.armor }}：
							<b
								:class="
									combatInfo.lethal
										? 'text-[#9fe0a0]'
										: 'text-[#ffc9c0]'
								"
								>{{
									combatInfo.lethal
										? "足以击败敌人"
										: "不足以击破护甲"
								}}</b
							>
						</p>
						<p v-else class="mt-1 text-[color:var(--mk-dim)]">
							尚未累积远程/攻城攻击（0 / 护甲
							{{ combatEnemy.armor }}）。结算将直接进入格挡阶段。
						</p>
					</template>
					<template v-else-if="view.combat.phase === 'block'">
						<p class="text-[color:var(--mk-muted)]">
							<b class="text-[color:var(--mk-gold-lit)]"
								>格挡阶段</b
							>：只能打出格挡效果或横置为格挡 +1。需要格挡
							<b class="text-[color:var(--mk-text)]">{{
								combatInfo.need
							}}</b>
							（攻击 {{ combatInfo.effAtk
							}}<template v-if="combatEnemy.swift">
								×2 迅捷</template
							>）。
						</p>
						<p class="mt-1 text-[color:var(--mk-text)]">
							<template v-if="view.combat.blockPool.length">
								<template
									v-for="(p, i) in combatInfo.blockParts"
									:key="i">
									<span
										v-if="i"
										class="text-[color:var(--mk-dim)]">
										+
									</span>
									<span
										>{{ p.label
										}}<template v-if="p.eff !== p.raw">
											（元素不符 → {{ p.eff }}）</template
										></span
									>
								</template>
							</template>
							<template v-else>尚未累积格挡</template>
							<template v-if="view.influenceBlock">
								+ 影响力格挡
								{{
									blockEfficient(
										view.influenceBlock,
										combatInfo.atkEl,
									)
										? view.influence
										: Math.floor(view.influence / 2)
								}}
							</template>
							：合计
							<b
								:class="
									combatInfo.blocked
										? 'text-[#9fe0a0]'
										: 'text-[#ffc9c0]'
								"
								>{{ combatInfo.blockTotal }}</b
							>
							/
							{{ combatInfo.need }}
						</p>
						<p
							v-if="!combatInfo.blocked"
							class="mt-1 text-[#ffc9c0]">
							若现在结算：未挡下将承受伤害
							{{ combatInfo.brutalDmg }}（{{
								combatEnemy.brutal ? "攻击 ×2 凶暴" : "攻击"
							}}）÷ 护甲 {{ view.armor }} →
							<b>{{ combatInfo.woundsIfHit }}</b> 张创伤卡
							<template v-if="combatEnemy.poison">
								，剧毒另在弃牌堆加
								{{ combatInfo.woundsIfHit }} 张</template
							>
							<template v-if="combatInfo.wouldKnockOut">
								，且累计创伤达到手牌上限 →
								<span class="text-[#ffb4a8]"
									>击倒</span
								></template
							>
						</p>
						<p v-else class="mt-1 text-[#9fe0a0]">
							当前格挡已足够挡下攻击。
						</p>
					</template>
					<template v-else>
						<p class="text-[color:var(--mk-muted)]">
							<b class="text-[color:var(--mk-gold-lit)]"
								>攻击阶段</b
							>：打出近战/远程/攻城攻击（可混合），横置视为近战物理
							+1。合计 ≥ 护甲 {{ combatEnemy.armor }}
							即击败；否则战斗结束、敌人留在原地。
						</p>
						<p
							v-if="view.combat.attackPool.length"
							class="mt-1 text-[color:var(--mk-text)]">
							<template
								v-for="(p, i) in combatInfo.parts"
								:key="i">
								<span
									v-if="i"
									class="text-[color:var(--mk-dim)]">
									+
								</span>
								<span
									>{{ p.label
									}}<template v-if="p.eff !== p.raw">
										（抗性 → {{ p.eff }}）</template
									></span
								>
							</template>
							= 合计
							<b class="text-[#ffd2c8]">{{
								combatInfo.attackTotal
							}}</b>
							/ 护甲 {{ combatEnemy.armor }}：
							<b
								:class="
									combatInfo.lethal
										? 'text-[#9fe0a0]'
										: 'text-[#ffc9c0]'
								"
								>{{
									combatInfo.lethal
										? "足以击败敌人"
										: "不足以击破护甲"
								}}</b
							>
						</p>
						<p v-else class="mt-1 text-[color:var(--mk-dim)]">
							尚未累积攻击（0 / 护甲
							{{ combatEnemy.armor }}）。
						</p>
					</template>
				</div>

				<!-- 战斗日志 -->
				<div
					class="mkx-scroll mt-1.5 max-h-20 overflow-y-auto text-[calc(10.5px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
					<p
						v-for="(line, i) in [...view.combat.log]
							.reverse()
							.slice(0, 4)"
						:key="i">
						{{ line }}
					</p>
				</div>

				<div class="mt-2 flex gap-2">
					<button
						v-if="view.combat.phase === 'ranged'"
						type="button"
						class="mkx-btn is-danger flex-1 py-2 font-semibold"
						:disabled="
							game.replayMode ||
							!!view.pendingChoice ||
							!!view.pendingPick
						"
						@click="game.resolveRanged()">
						{{
							view.combat.attackPool.length
								? "结算远程攻击"
								: "跳过远程 → 格挡"
						}}
					</button>
					<button
						v-else-if="view.combat.phase === 'block'"
						type="button"
						class="mkx-btn is-danger flex-1 py-2 font-semibold"
						:disabled="
							game.replayMode ||
							!!view.pendingChoice ||
							!!view.pendingPick
						"
						@click="game.resolveBlock()">
						{{
							combatInfo.blocked
								? "挡下攻击 → 进入攻击阶段"
								: "结算格挡（承受伤害）"
						}}
					</button>
					<button
						v-else
						type="button"
						class="mkx-btn is-danger flex-1 py-2 font-semibold"
						:disabled="
							game.replayMode ||
							!!view.pendingChoice ||
							!!view.pendingPick
						"
						@click="game.resolveAttack()">
						结算攻击
					</button>
					<button
						v-if="view.combat.phase === 'ranged'"
						type="button"
						class="mkx-btn px-4 py-2"
						:disabled="game.replayMode"
						@click="game.fleeCombat()">
						撤退
					</button>
				</div>
			</div>

			<!-- 战术牌：每轮开始选择（玩家先选，虚拟玩家后随机取一张） -->
			<div
				v-if="
					view.phase === 'play' &&
					view.tacticOffer.length &&
					!game.replayMode
				"
				class="fixed inset-0 z-[66] flex items-center justify-center bg-black/82 p-3 backdrop-blur-sm">
				<div
					class="mkx-panel is-ornate max-h-[94dvh] w-full max-w-[1080px] overflow-y-auto p-3 sm:p-4">
					<div class="mkx-ribbon text-[calc(17px*var(--ui-fs))]">
						第 {{ view.round }} 轮 ·
						{{ isNight ? "黑夜" : "白昼" }}战术
					</div>
					<p
						class="mt-1.5 text-center text-[calc(11.5px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
						选择一张：编号越小越先行动；拿取时立即生效或在本{{
							isNight ? "黑夜" : "白昼"
						}}持续。选定后本局移除，虚拟玩家随后随机取走一张。
					</p>
					<div
						class="mkx-tactic-row mt-3 flex gap-2 overflow-x-auto pb-1">
						<button
							v-for="t in tacticChoices"
							:key="t.id"
							type="button"
							class="mkx-tactic group flex w-[168px] shrink-0 flex-col overflow-hidden text-left sm:w-auto sm:min-w-0 sm:flex-1"
							:title="t.raw"
							@click="game.chooseTactic(t.id)">
							<span class="relative block">
								<img
									:src="t.image"
									:alt="t.name"
									class="block aspect-[811/1132] w-full object-cover" />
								<span class="mkx-tactic-num">{{
									t.order
								}}</span>
							</span>
							<span class="flex flex-1 flex-col p-1.5">
								<span
									class="font-[family-name:var(--mk-serif)] text-[calc(12.5px*var(--ui-small-fs))] font-bold text-[color:var(--mk-gold-lit)]"
									>{{ t.name }}</span
								>
								<span
									class="mt-0.5 line-clamp-3 min-h-[2.7em] flex-1 text-[calc(10px*var(--ui-small-fs))] leading-snug text-[color:var(--mk-muted)]"
									>{{ t.desc }}</span
								>
								<span
									class="mt-1 text-[calc(10.5px*var(--ui-small-fs))] text-[color:var(--mk-gold)]"
									>选择 →</span
								>
							</span>
						</button>
					</div>
				</div>
			</div>

			<!-- 虚拟玩家行动：全屏特写 -->
			<div
				v-if="showcase && !game.replayMode"
				class="mkx-showcase fixed inset-0 z-[72] flex flex-col items-center justify-center overflow-y-auto bg-black/92 p-4 backdrop-blur-md"
				@click.self="game.dismissDummyShowcase()">
				<div
					class="mkx-showcase-inner my-auto w-full max-w-[820px] text-center">
					<p class="mkx-showcase-kicker">虚拟玩家行动</p>
					<div class="mt-4 flex items-center justify-center gap-4">
						<img
							:src="showcase.portrait"
							:alt="showcase.heroName"
							class="mkx-showcase-avatar" />
						<div class="text-left">
							<p
								class="font-[family-name:var(--mk-serif)] text-[calc(21px*var(--ui-fs))] font-bold text-[color:var(--mk-gold-lit)]">
								{{ showcase.heroName }}
							</p>
							<p
								v-if="showcase.tacticName"
								class="mt-0.5 text-[calc(12px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
								战术「{{ showcase.tacticName }}」· 编号
								{{ showcase.tacticOrder }}
							</p>
						</div>
					</div>

					<template v-if="showcase.declared">
						<p
							class="mt-8 text-[calc(12px*var(--ui-small-fs))] tracking-[0.3em] text-[color:var(--mk-dim)] uppercase">
							Deck Empty
						</p>
						<p
							class="mt-2 font-[family-name:var(--mk-serif)] text-[calc(28px*var(--ui-fs))] font-bold text-[color:var(--mk-gold-lit)]">
							宣告本轮结束
						</p>
						<p
							class="mt-2 text-[calc(12.5px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
							虚拟玩家牌库已空，本轮结束，昼夜切换进入下一轮。
						</p>
					</template>
					<template v-else>
						<div
							class="mt-7 flex flex-wrap items-end justify-center gap-2.5 sm:gap-3">
							<div
								v-for="(cardId, i) in showcase.cards"
								:key="`${cardId}-${i}`"
								v-hover-preview="cardOf(cardId)?.image ?? null"
								class="mkx-showcase-card"
								:class="{
									'is-extra':
										i >=
										showcase.cards.length - showcase.extra,
								}"
								:style="{ '--i': i }">
								<img
									v-if="cardOf(cardId)?.image"
									:src="cardOf(cardId)?.image"
									:alt="cardOf(cardId)?.name"
									draggable="false" />
								<span v-else class="mkx-showcase-wound">
									<b>创伤卡</b>
								</span>
								<button
									v-if="cardOf(cardId)?.image"
									type="button"
									class="mkx-showcase-zoom"
									:title="`放大查看 ${cardOf(cardId)?.name}`"
									:aria-label="`放大查看 ${cardOf(cardId)?.name}`"
									@click.stop="showcaseZoom = cardId">
									<svg
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2.2"
										stroke-linecap="round"
										aria-hidden="true">
										<circle cx="10.5" cy="10.5" r="6.5" />
										<path d="M15.5 15.5 21 21" />
									</svg>
								</button>
							</div>
						</div>
						<p
							class="mt-6 text-[calc(15px*var(--ui-fs))] font-semibold text-[color:var(--mk-text)]">
							弃 {{ showcase.cards.length }} 张牌
							<span
								v-if="showcase.extra && showcase.extraColor"
								class="ml-1 text-[calc(12.5px*var(--ui-small-fs))] font-normal text-[color:var(--mk-gold)]">
								· 末张为{{
									CRYSTAL_LABEL[showcase.extraColor]
								}}属性，触发{{
									CRYSTAL_LABEL[showcase.extraColor]
								}}晶追加 {{ showcase.extra }} 张
							</span>
						</p>
						<p
							class="mt-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
							牌库 {{ showcase.deckBefore }} →
							{{ showcase.deckAfter }} 张<span
								v-if="showcase.deckAfter === 0">
								· 牌库已空，下个虚拟玩家回合将宣告本轮结束</span
							>
						</p>
					</template>

					<button
						type="button"
						class="mkx-btn is-gold mt-8 px-9 py-2.5 text-[calc(14px*var(--ui-small-fs))]"
						@click="game.dismissDummyShowcase()">
						继续 →
					</button>
					<p
						class="mt-2 text-[calc(10.5px*var(--ui-small-fs))] text-[color:var(--mk-dim)]">
						点击「继续」返回你的回合
					</p>
				</div>
			</div>

			<!-- 卡牌多选一：打出「或」类效果时弹出 -->
			<div
				v-if="game.pendingChoice"
				class="fixed inset-0 z-[65] flex items-center justify-center bg-black/78 p-3 backdrop-blur-sm">
				<div class="mkx-panel is-ornate w-full max-w-[440px] p-4">
					<div class="mkx-ribbon text-[calc(16px*var(--ui-fs))]">
						{{ game.pendingChoice.cardName }} · 选择效果
					</div>
					<p
						class="mt-1.5 text-center text-[calc(12px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
						这张牌有不止一种用法，选择本次结算的一项
					</p>
					<div class="mt-3 flex flex-col gap-2">
						<button
							v-for="(opt, i) in game.pendingChoice.options"
							:key="i"
							type="button"
							class="mkx-btn w-full justify-center py-2.5 text-[calc(13px*var(--ui-small-fs))]"
							:disabled="
								!!opt.payMana && !game.hasMana(opt.payMana)
							"
							@click="game.resolveChoice(i)">
							{{ opt.label }}
							<span
								v-if="opt.payMana"
								class="ml-1 inline-block align-middle"
								:class="
									game.hasMana(opt.payMana)
										? 'opacity-90'
										: 'opacity-100'
								"
								:style="{
									width: '9px',
									height: '9px',
									borderRadius: '999px',
									background:
										CRYSTAL_COLOR[
											opt.payMana as CrystalColor
										],
								}"
								:title="`需要 1 点${MANA_LABEL[opt.payMana]}魔力`" />
						</button>
					</div>
					<p
						v-if="game.actionText && game.pendingChoice"
						class="mt-2 text-center text-[calc(10.5px*var(--ui-small-fs))] text-[#ffb4a8]">
						{{ game.actionText }}
					</p>
				</div>
			</div>

			<!-- 待选流程：魔力汲取 / 全神贯注 / 随机应变 / 飞斧 / 野蛮收获 / 不屈不挠 -->
			<div
				v-if="pick && !game.replayMode && !view.dummyShowcase"
				class="fixed inset-0 z-[67] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm">
				<div
					class="mkx-panel is-ornate max-h-[90dvh] w-full overflow-y-auto p-4"
				:class="
					pick.kind === 'mana-draw' || pick.kind === 'concentration' || pick.kind === 'tactic-stack' ||
					pick.kind === 'mana-any' || pick.kind === 'crystal-for-mana' || pick.kind === 'crystal-choose' ||
					pick.kind === 'crystal-own' || pick.kind === 'salvage-color' || pick.kind === 'gem-color'
						? 'max-w-[460px]'
						: 'max-w-[760px]'
				">
					<!-- 魔力汲取（强化） -->
					<template v-if="pick.kind === 'mana-draw'">
						<div class="mkx-ribbon text-[calc(16px*var(--ui-fs))]">
							{{ pick.pull ? "魔力征引" : "魔力汲取" }} · 选骰子与颜色
						</div>
						<p
							class="mt-1.5 text-center text-[calc(11.5px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
							{{
								pick.pull
									? `从魔力源拿取 1 颗骰子，转化为任意非金色颜色，获得 1 点该色魔力（共 2 颗，还可选 ${pick.left ?? 1} 颗）；放回时不重掷。`
									: "从魔力源拿取 1 颗骰子，转化为任意非金色颜色，获得 2 点该色魔力；该骰子回合末放回时不重掷。"
							}}
						</p>
						<p
							class="mt-2 text-[calc(11px*var(--ui-small-fs))] text-[color:var(--mk-gold)]">
							① 选择魔力源骰子
						</p>
						<div class="mt-1 grid grid-cols-4 gap-1.5">
							<button
								v-for="die in view.manaSource"
								:key="die.id"
								type="button"
								class="mkx-rdie"
								:class="{
									'is-on': mdDieId === die.id,
									'is-gold': die.face === 'gold',
								}"
								:style="{ '--dc': DIE_COLOR[die.face] }"
								@click="mdDieId = die.id">
								<span class="mkx-rdie-face">{{
									DIE_LABEL[die.face]
								}}</span>
								<span class="mkx-rdie-k"
									>{{ DIE_LABEL[die.face] }}骰</span
								>
								<span class="mkx-rdie-mark">
									{{
										mdDieId === die.id
											? "已选 ✓"
											: "点击选择"
									}}
								</span>
							</button>
							<span
								v-if="!view.manaSource.length"
								class="col-span-4 py-2 text-center text-[calc(11px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
								魔力源已空：直接选择颜色获得 {{ pick.pull ? 1 : 2 }} 点魔力。
							</span>
						</div>
						<p
							class="mt-2 text-[calc(11px*var(--ui-small-fs))] text-[color:var(--mk-gold)]">
							② 选择转化颜色（获得 {{ pick.pull ? 1 : 2 }} 点该色魔力）
						</p>
						<div class="mt-1 grid grid-cols-4 gap-1.5">
							<button
								v-for="c in CRYSTAL_ORDER"
								:key="c"
								type="button"
								class="mkx-btn is-sm justify-center"
								:class="{
									'is-gold': mdColor === c,
								}"
								@click="mdColor = c">
								<span
									class="mr-1 inline-block h-2.5 w-2.5 rounded-full align-middle"
									:style="{
										background: CRYSTAL_COLOR[c],
									}" />
								{{ CRYSTAL_LABEL[c] }}色
							</button>
						</div>
						<button
							type="button"
							class="mkx-btn is-gold mt-3 w-full py-2"
							:disabled="!mdColor"
							@click="confirmManaDraw()">
							{{
								mdColor
									? `确认：获得 ${pick.pull ? 1 : 2} 点${CRYSTAL_LABEL[mdColor]}魔力`
									: "请选择颜色"
							}}
						</button>
					</template>

					<!-- 全神贯注（强化） -->
					<template v-else-if="pick.kind === 'concentration'">
						<div class="mkx-ribbon text-[calc(16px*var(--ui-fs))]">
							{{ pick.bonus === 2 ? "凝结" : "全神贯注" }} · 选择配合的行动牌
						</div>
						<p
							class="mt-1.5 text-center text-[calc(11.5px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
							与另一张行动牌一起打出：免费发动其强化效果（不消耗魔晶/魔力），若给予移动/影响力/格挡/攻击则数值
							+{{ pick.bonus ?? 3 }}。
						</p>
						<div class="mt-3 flex flex-col gap-1.5">
							<button
								v-for="it in pickHand.filter(
									(x) => !!x.card?.enhanced,
								)"
								:key="`${it.id}-${it.index}`"
								type="button"
								class="mkx-btn w-full justify-between py-2 text-left text-[calc(12px*var(--ui-small-fs))]"
								:disabled="!canConcentrate(it.id)"
								@click="game.resolvePickConcentration(it.id)">
								<span>{{ it.card?.name }}</span>
								<span
									class="text-[calc(10px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
									{{
										canConcentrate(it.id)
											? `强化可用（+${pick.bonus ?? 3}）`
											: "当前阶段不可用"
									}}
								</span>
							</button>
							<p
								v-if="!pickHand.some((x) => !!x.card?.enhanced)"
								class="text-center text-[calc(11px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
								手牌中没有可配合的行动牌。
							</p>
						</div>
					</template>

					<!-- 随机应变 -->
					<template v-else-if="pick.kind === 'improvise'">
						<div class="mkx-ribbon text-[calc(16px*var(--ui-fs))]">
							随机应变 · 弃掉一张手牌
						</div>
						<p
							class="mt-1.5 text-center text-[calc(11.5px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
							从下方手牌中选择要弃掉的另一张牌（点击卡牌即弃掉），然后选择本次获得的加成。
						</p>
						<div class="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
							<button
								v-for="it in pickHand"
								:key="`${it.id}-${it.index}`"
								type="button"
								class="mkx-offer group flex min-w-0 flex-col overflow-hidden text-left"
								@click="game.resolvePickImprovise(it.id)">
								<img
									v-if="it.card?.image"
									:src="it.card.image"
									:alt="it.card.name"
									class="aspect-[811/1132] w-full object-cover"
									draggable="false"
									loading="lazy" />
								<div
									v-else
									class="mkx-offer-flat !min-h-[150px]"
									:class="`tone-${it.card?.crystal ?? 'none'}`">
									<span class="mkx-offer-kind">{{
										cardKindText(it.card?.kind)
									}}</span>
									<span class="mkx-offer-name">{{
										it.card?.name ?? "创伤卡"
									}}</span>
									<span class="mkx-offer-line" />
									<span class="mkx-offer-sub">{{
										it.card?.desc ??
										"无法打出，占据手牌上限；只能通过治疗移除。"
									}}</span>
								</div>
								<div v-if="it.card?.image" class="p-2">
									<p
										class="font-[family-name:var(--mk-serif)] text-[calc(13px*var(--ui-small-fs))] font-bold text-[color:var(--mk-gold-lit)]">
										{{ it.card.name }}
									</p>
									<p
										class="mt-1 text-[calc(10.5px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
										{{ it.card.desc }}
									</p>
								</div>
								<span class="mkx-offer-cta">弃掉此牌 →</span>
							</button>
						</div>
					</template>

					<!-- 飞斧（强化） -->
					<template v-else-if="pick.kind === 'axe'">
						<div class="mkx-ribbon text-[calc(16px*var(--ui-fs))]">
							飞斧 · 是否弃牌使攻击 +1
						</div>
						<p
							class="mt-1.5 text-center text-[calc(11.5px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
							弃掉 1 张手牌，使本次远程攻击额外 +{{ pick.bonus }}；也可跳过。
						</p>
						<div class="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
							<button
								v-for="it in pickHand"
								:key="`${it.id}-${it.index}`"
								type="button"
								class="mkx-offer group flex min-w-0 flex-col overflow-hidden text-left"
								@click="game.resolvePickAxe(it.id)">
								<img
									v-if="it.card?.image"
									:src="it.card.image"
									:alt="it.card.name"
									class="aspect-[811/1132] w-full object-cover"
									draggable="false"
									loading="lazy" />
								<div
									v-else
									class="mkx-offer-flat !min-h-[150px]"
									:class="`tone-${it.card?.crystal ?? 'none'}`">
									<span class="mkx-offer-kind">{{
										cardKindText(it.card?.kind)
									}}</span>
									<span class="mkx-offer-name">{{
										it.card?.name ?? "创伤卡"
									}}</span>
									<span class="mkx-offer-line" />
									<span class="mkx-offer-sub">{{
										it.card?.desc ??
										"无法打出，占据手牌上限；只能通过治疗移除。"
									}}</span>
								</div>
								<div v-if="it.card?.image" class="p-2">
									<p
										class="font-[family-name:var(--mk-serif)] text-[calc(13px*var(--ui-small-fs))] font-bold text-[color:var(--mk-gold-lit)]">
										{{ it.card.name }}
									</p>
									<p
										class="mt-1 text-[calc(10.5px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
										{{ it.card.desc }}
									</p>
								</div>
								<span class="mkx-offer-cta">弃此牌 · 远程攻击 +{{ pick.bonus }} →</span>
							</button>
						</div>
						<button
							type="button"
							class="mkx-btn is-sm mt-2 w-full"
							@click="game.skipPick()">
							不弃牌，跳过
						</button>
					</template>

					<!-- 野蛮收获 -->
					<template v-else-if="pick.kind === 'harvest'">
						<div class="mkx-ribbon text-[calc(16px*var(--ui-fs))]">
							野蛮收获 · 弃牌换魔晶
						</div>
						<p
							class="mt-1.5 text-center text-[calc(11.5px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
							弃掉 1 张有颜色属性的手牌，获得 1 颗同色魔晶；也可跳过。
						</p>
						<div class="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
							<button
								v-for="it in harvestList"
								:key="`${it.id}-${it.index}`"
								type="button"
								class="mkx-offer group flex min-w-0 flex-col overflow-hidden text-left"
								@click="game.resolvePickHarvest(it.id)">
								<img
									v-if="it.card?.image"
									:src="it.card.image"
									:alt="it.card.name"
									class="aspect-[811/1132] w-full object-cover"
									draggable="false"
									loading="lazy" />
								<div
									v-else
									class="mkx-offer-flat !min-h-[150px]"
									:class="`tone-${it.card?.crystal ?? 'none'}`">
									<span class="mkx-offer-kind">{{
										cardKindText(it.card?.kind)
									}}</span>
									<span class="mkx-offer-name">{{
										it.card?.name ?? "创伤卡"
									}}</span>
									<span class="mkx-offer-line" />
									<span class="mkx-offer-sub">{{
										it.card?.desc ??
										"无法打出，占据手牌上限；只能通过治疗移除。"
									}}</span>
								</div>
								<div v-if="it.card?.image" class="p-2">
									<p
										class="font-[family-name:var(--mk-serif)] text-[calc(13px*var(--ui-small-fs))] font-bold text-[color:var(--mk-gold-lit)]">
										{{ it.card.name }}
									</p>
									<p
										class="mt-1 text-[calc(10.5px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
										{{ it.card.desc }}
									</p>
								</div>
								<span class="mkx-offer-cta">弃牌 → 获得 1 颗{{ it.card?.crystal ? CRYSTAL_LABEL[it.card.crystal] : "" }}魔晶</span>
							</button>
						</div>
						<p
							v-if="!harvestList.length"
							class="mt-2 text-center text-[calc(11px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
							没有可弃的有色手牌。
						</p>
						<button
							type="button"
							class="mkx-btn is-sm mt-2 w-full"
							@click="game.skipPick()">
							跳过
						</button>
					</template>

					<!-- 不屈不挠 -->
					<template v-else-if="pick.kind === 'unyielding'">
						<div class="mkx-ribbon text-[calc(16px*var(--ui-fs))]">
							不屈不挠 · 选择要弃掉的牌
						</div>
						<p
							class="mt-1.5 text-center text-[calc(11.5px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
							{{
								pick.enhanced
									? "可弃任意张牌（至多 1 张创伤卡），每张使移动/影响力/攻击/格挡各 +2。"
									: "只能弃 1 张创伤卡，使其移动/影响力/攻击/格挡各 +1。"
							}}
						</p>
						<div class="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
							<button
								v-for="it in pickHand"
								:key="`${it.id}-${it.index}`"
								type="button"
								class="mkx-offer group flex min-w-0 flex-col overflow-hidden text-left"
								:class="{ 'is-picked': uySel.includes(it.index) }"
								:disabled="
									(!pick.enhanced && it.id !== 'wound') ||
									(pick.enhanced &&
										it.id === 'wound' &&
										!uySel.includes(it.index) &&
										uySel.some(
											(x) => view.hand[x] === 'wound',
										))
								"
								@click="toggleUy(it.index)">
								<img
									v-if="it.card?.image"
									:src="it.card.image"
									:alt="it.card.name"
									class="aspect-[811/1132] w-full object-cover"
									draggable="false"
									loading="lazy" />
								<div
									v-else
									class="mkx-offer-flat !min-h-[150px]"
									:class="`tone-${it.card?.crystal ?? 'none'}`">
									<span class="mkx-offer-kind">{{
										cardKindText(it.card?.kind)
									}}</span>
									<span class="mkx-offer-name">{{
										it.card?.name ?? "创伤卡"
									}}</span>
									<span class="mkx-offer-line" />
									<span class="mkx-offer-sub">{{
										it.card?.desc ??
										"无法打出，占据手牌上限；只能通过治疗移除。"
									}}</span>
								</div>
								<div v-if="it.card?.image" class="p-2">
									<p
										class="font-[family-name:var(--mk-serif)] text-[calc(13px*var(--ui-small-fs))] font-bold text-[color:var(--mk-gold-lit)]">
										{{ it.card.name }}
									</p>
									<p
										class="mt-1 text-[calc(10.5px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
										{{ it.card.desc }}
									</p>
								</div>
								<span class="mkx-offer-cta"><template v-if="uySel.includes(it.index)">已选 ✓（点击取消）</template><template v-else>点击选择</template></span>
							</button>
						</div>
						<p
							class="mt-2 text-center text-[calc(11px*var(--ui-small-fs))] text-[color:var(--mk-gold)]">
							已选 {{ uySel.length }} 张{{
								uySel.length
									? `：数值 +${
											pick.enhanced ? uySel.length * 2 : 1
										}`
									: ""
							}}
						</p>
						<button
							type="button"
							class="mkx-btn is-gold mt-3 w-full py-2"
							@click="confirmUy()">
							{{
								uySel.length
									? `确认弃 ${uySel.length} 张牌`
									: "不弃牌，直接结算"
							}}
						</button>
					</template>

					<!-- 鲜血仪式：逐点选择任意颜色魔力 -->
					<template v-else-if="pick.kind === 'mana-any'">
						<div class="mkx-ribbon text-[calc(16px*var(--ui-fs))]">
							鲜血仪式 · 选择魔力颜色（剩余 {{ pick.left }} 点）
						</div>
						<p class="mt-1.5 text-center text-[calc(11.5px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
							每选一种颜色获得 1 点该色魔力（可选金色万能魔力）。
						</p>
						<div class="mt-3 grid grid-cols-5 gap-1.5">
							<button
								v-for="c in MANA_PICK_ORDER"
								:key="c"
								type="button"
								class="mkx-btn is-sm justify-center py-2"
								@click="game.resolvePickManaAny(c)">
								<span
									class="mr-1 inline-block h-2.5 w-2.5 rounded-full align-middle"
									:style="{ background: MANA_COLOR[c] }" />
								{{ MANA_LABEL[c] }}
							</button>
						</div>
						<p class="mt-2 text-center text-[calc(10.5px*var(--ui-small-fs))] text-[color:var(--mk-dim)]">
							当前魔力：红 {{ view.mana.red }} · 蓝 {{ view.mana.blue }} · 绿 {{ view.mana.green }} · 白 {{ view.mana.white }} · 金 {{ view.mana.gold }}
						</p>
					</template>

					<!-- 鲜血仪式（强化）：支付 1 点基本色魔力换取同色魔晶 -->
					<template v-else-if="pick.kind === 'crystal-for-mana'">
						<div class="mkx-ribbon text-[calc(16px*var(--ui-fs))]">
							鲜血仪式 · 支付魔力换取魔晶
						</div>
						<p class="mt-1.5 text-center text-[calc(11.5px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
							可支付 1 点基本色魔力（金 / 万能可代），获得 1 颗同色魔晶；也可以不支付。
						</p>
						<div class="mt-3 grid grid-cols-4 gap-1.5">
							<button
								v-for="c in CRYSTAL_ORDER"
								:key="c"
								type="button"
								class="mkx-btn is-sm justify-center py-2"
								:disabled="!hasManaFor(c)"
								@click="game.resolvePickCrystalForMana(c)">
								<span
									class="mr-1 inline-block h-2.5 w-2.5 rounded-full align-middle"
									:style="{ background: CRYSTAL_COLOR[c] }" />
								{{ CRYSTAL_LABEL[c] }}魔力 → {{ CRYSTAL_LABEL[c] }}晶
							</button>
						</div>
						<button
							type="button"
							class="mkx-btn mt-3 w-full py-2 text-[calc(12px*var(--ui-small-fs))]"
							@click="game.resolvePickCrystalForMana(null)">
							不支付，直接结算
						</button>
					</template>

					<!-- 法术熔炉 / 分解（强化）：选择魔晶颜色 -->
					<template v-else-if="pick.kind === 'crystal-choose' || pick.kind === 'salvage-color'">
						<div class="mkx-ribbon text-[calc(16px*var(--ui-fs))]">
							{{ pick.kind === "crystal-choose" ? "法术熔炉" : "分解（强化）" }} · 选择 {{ crystalSelMax }} 颗魔晶
						</div>
						<p class="mt-1.5 text-center text-[calc(11.5px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
							{{
								pick.kind === "crystal-choose"
									? crystalSelMax > 1
										? "从法术供应区选择 2 张不同色的法术牌，获得 2 颗与它们同色的魔晶（两色不可相同）。"
										: "选择法术供应区一张法术牌，获得 1 颗与它同色的魔晶。"
									: `选择 ${crystalSelMax} 颗彼此不同色、且与移除牌不同色的魔晶。`
							}}
						</p>
						<div class="mt-3 grid grid-cols-4 gap-1.5">
							<button
								v-for="c in crystalSelOptions"
								:key="c"
								type="button"
								class="mkx-btn is-sm justify-center py-2"
								:class="{ 'is-gold': crystalSel.includes(c) }"
								@click="toggleCrystalSel(c)">
								<span
									class="mr-1 inline-block h-2.5 w-2.5 rounded-full align-middle"
									:style="{ background: CRYSTAL_COLOR[c] }" />
								{{ CRYSTAL_LABEL[c] }}晶{{ crystalSel.includes(c) ? " ✓" : "" }}
							</button>
						</div>
						<button
							type="button"
							class="mkx-btn is-gold mt-3 w-full py-2"
							:disabled="crystalSel.length !== crystalSelMax"
							@click="confirmCrystalSel()">
							确认（已选 {{ crystalSel.length }}/{{ crystalSelMax }}）
						</button>
					</template>

					<!-- 魔晶精通：复制已有魔晶 -->
					<template v-else-if="pick.kind === 'crystal-own'">
						<div class="mkx-ribbon text-[calc(16px*var(--ui-fs))]">
							魔晶精通 · 选择已有魔晶
						</div>
						<p class="mt-1.5 text-center text-[calc(11.5px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
							从你已拥有的魔晶颜色中选择一种，额外获得 1 颗同色魔晶。
						</p>
						<div class="mt-3 grid grid-cols-4 gap-1.5">
							<button
								v-for="c in pick.colors"
								:key="c"
								type="button"
								class="mkx-btn is-sm justify-center py-2"
								@click="game.resolvePickCrystalOwn(c)">
								<span
									class="mr-1 inline-block h-2.5 w-2.5 rounded-full align-middle"
									:style="{ background: CRYSTAL_COLOR[c] }" />
								{{ CRYSTAL_LABEL[c] }}晶 ×{{ view.crystals[c] }} → +1
							</button>
						</div>
					</template>

					<!-- 无尽宝石袋：为金色骰选择魔晶颜色 -->
					<template v-else-if="pick.kind === 'gem-color'">
						<div class="mkx-ribbon text-[calc(16px*var(--ui-fs))]">
							无尽宝石袋 · 金色骰选择颜色（剩余 {{ pick.left }} 颗）
						</div>
						<p class="mt-1.5 text-center text-[calc(11.5px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
							掷到金色骰：选择获得 1 颗任意基本色魔晶。
						</p>
						<div class="mt-3 grid grid-cols-4 gap-1.5">
							<button
								v-for="c in CRYSTAL_ORDER"
								:key="c"
								type="button"
								class="mkx-btn is-sm justify-center py-2"
								@click="game.resolvePickGemColor(c)">
								<span
									class="mr-1 inline-block h-2.5 w-2.5 rounded-full align-middle"
									:style="{ background: CRYSTAL_COLOR[c] }" />
								{{ CRYSTAL_LABEL[c] }}晶
							</button>
						</div>
					</template>

					<!-- 分解：从手牌移除一张行动牌 -->
					<template v-else-if="pick.kind === 'salvage'">
						<div class="mkx-ribbon text-[calc(16px*var(--ui-fs))]">
							分解 · 选择要移除的行动牌
						</div>
						<p class="mt-1.5 text-center text-[calc(11.5px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
							{{
								pick.enhanced
									? "从手牌移除 1 张行动牌（移出本局游戏），然后选择 2 颗不同色、且与它不同色的魔晶。"
									: "从手牌移除 1 张行动牌（移出本局游戏），获得 2 颗与它同色的魔晶。"
							}}
						</p>
						<div class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
							<button
								v-for="it in actionPickHand"
								:key="`${it.id}-${it.index}`"
								type="button"
								class="mkx-offer group flex min-w-0 flex-col overflow-hidden text-left"
								@click="game.resolvePickSalvage(it.id)">
								<img
									v-if="it.card?.image"
									:src="it.card.image"
									:alt="it.card?.name"
									class="aspect-[3/4] w-full object-cover"
									draggable="false" />
								<span v-else class="mkx-offer-flat !min-h-[120px]">
									<span class="mkx-offer-kind">{{ cardKindText(it.card?.kind) }}</span>
									<span class="mkx-offer-name">{{ it.card?.name }}</span>
									<span class="mkx-offer-line" />
									<span class="mkx-offer-sub">{{ it.card?.desc }}</span>
								</span>
								<span class="flex items-center justify-between gap-1 px-2 py-1.5">
									<span class="mkx-offer-sub truncate">{{ it.card?.name }}</span>
									<span class="mkx-offer-cta">移除此牌 →</span>
								</span>
							</button>
						</div>
					</template>

					<!-- 公正之剑：弃牌换攻击 -->
					<template v-else-if="pick.kind === 'sword'">
						<div class="mkx-ribbon text-[calc(16px*var(--ui-fs))]">
							公正之剑 · 弃掉行动牌换取攻击
						</div>
						<p class="mt-1.5 text-center text-[calc(11.5px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
							从手牌弃掉任意数量行动牌，每弃 1 张获得攻击 +3（近战，本回合每击败一个敌人名望 +1）。
						</p>
						<div class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
							<button
								v-for="it in actionPickHand"
								:key="`${it.id}-${it.index}`"
								type="button"
								class="mkx-offer group flex min-w-0 flex-col overflow-hidden text-left"
								:class="{ 'is-picked': swordSel.includes(it.index) }"
								@click="toggleSword(it.index)">
								<img
									v-if="it.card?.image"
									:src="it.card.image"
									:alt="it.card?.name"
									class="aspect-[3/4] w-full object-cover"
									draggable="false" />
								<span v-else class="mkx-offer-flat !min-h-[120px]">
									<span class="mkx-offer-kind">{{ cardKindText(it.card?.kind) }}</span>
									<span class="mkx-offer-name">{{ it.card?.name }}</span>
									<span class="mkx-offer-line" />
									<span class="mkx-offer-sub">{{ it.card?.desc }}</span>
								</span>
								<span class="flex items-center justify-between gap-1 px-2 py-1.5">
									<span class="mkx-offer-sub truncate">{{ it.card?.name }}</span>
									<span class="mkx-offer-cta">
										{{ swordSel.includes(it.index) ? "已选 ✓" : "点击选择" }}
									</span>
								</span>
							</button>
						</div>
						<button
							type="button"
							class="mkx-btn is-gold mt-3 w-full py-2"
							@click="confirmSword()">
							{{
								swordSel.length
									? `确认：弃 ${swordSel.length} 张牌，获得攻击 +${swordSel.length * 3}`
									: "不弃牌，直接结算"
							}}
						</button>
					</template>

					<!-- 受到伤害：选择由英雄或部队承受 -->
					<template v-else-if="pick.kind === 'damage'">
						<div class="mkx-ribbon text-[calc(16px*var(--ui-fs))]">
							受到伤害 · 选择承受者
						</div>
						<p
							class="mt-1.5 text-center text-[calc(11.5px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
							未挡下攻击，共受到
							<b class="text-[color:var(--mk-gold-lit)]">{{ pick.total }}</b>
							张创伤卡{{
								pick.poison
									? "（剧毒：英雄每承受 1 张，弃牌堆另加 1 张）"
									: ""
							}}。剩余
							<b class="text-[color:var(--mk-gold-lit)]">{{ pick.remaining }}</b>
							张待分配：交给英雄（加入手牌、生命 -1），或由未受伤且就绪的部队代受（该部队被击伤，本轮不可再激活）。
						</p>
						<div class="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
							<button
								type="button"
								class="mkx-offer flex flex-col items-start gap-1 p-3 text-left"
								@click="game.resolvePickDamage('hero')">
								<span
									class="mkx-offer-name !text-[calc(15px*var(--ui-small-fs))]"
									>英雄承受 1 张创伤</span
								>
								<span class="mkx-offer-sub"
									>生命 {{ view.life - pick.heroTaken }}/{{
										view.maxLife
									}} → {{
										view.life - pick.heroTaken - 1
									}} · 护甲 {{ view.armor }} · 已分给英雄
									{{ pick.heroTaken }} 张 / 部队代受
									{{ pick.absorbed }} 张</span
								>
							</button>
							<button
								v-for="x in damageUnits"
								:key="x.i"
								type="button"
								class="mkx-offer flex flex-col items-start gap-1 p-3 text-left"
								:title="x.def?.desc"
								@click="game.resolvePickDamage(x.i)">
								<span
									class="mkx-offer-name !text-[calc(15px*var(--ui-small-fs))]"
									>部队「{{ x.def?.name ?? x.u.id }}」代受 1
									张</span
								>
								<span class="mkx-offer-sub"
									>{{ x.def?.ability.label }} ·
									代受后被击伤，本轮不可再激活</span
								>
							</button>
						</div>
						<p
							v-if="!damageUnits.length"
							class="mt-2 text-center text-[calc(11px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
							没有可代伤的部队（已行动或已受伤）。
						</p>
						<button
							type="button"
							class="mkx-btn is-sm mt-2 w-full"
							@click="game.resolvePickDamage('heroAll')">
							剩余 {{ pick.remaining }} 张全部由英雄承受
						</button>
					</template>

					<!-- 战术「三思后行 / 午夜冥想」：弃牌 / 洗回牌库 -->
					<template v-else-if="pick.kind === 'tactic-discard'">
						<div class="mkx-ribbon text-[calc(16px*var(--ui-fs))]">
							{{
								pick.mode === "day-2"
									? "三思后行 · 选择要弃掉的牌"
									: "午夜冥想 · 选择要洗回牌库的牌"
							}}
						</div>
						<p
							class="mt-1.5 text-center text-[calc(11.5px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
							{{
								pick.mode === "day-2"
									? `最多弃掉 ${pick.max} 张手牌，再抽同等数量；随后将弃牌堆洗回牌库。`
									: `最多将 ${pick.max} 张手牌（含创伤）洗回牌库并抽同等数量（本黑夜一次）。`
							}}
						</p>
						<div class="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
							<button
								v-for="it in pickHand"
								:key="`${it.id}-${it.index}`"
								type="button"
								class="mkx-offer group flex min-w-0 flex-col overflow-hidden text-left"
								:class="{ 'is-picked': tacticSel.includes(it.index) }"
								:disabled="
									!tacticSel.includes(it.index) &&
									tacticSel.length >= pick.max
								"
								@click="toggleTactic(it.index)">
								<img
									v-if="it.card?.image"
									:src="it.card.image"
									:alt="it.card.name"
									class="aspect-[811/1132] w-full object-cover"
									draggable="false"
									loading="lazy" />
								<div
									v-else
									class="mkx-offer-flat !min-h-[150px]"
									:class="`tone-${it.card?.crystal ?? 'none'}`">
									<span class="mkx-offer-kind">{{ cardKindText(it.card?.kind) }}</span>
									<span class="mkx-offer-name">{{ it.card?.name ?? "创伤卡" }}</span>
									<span class="mkx-offer-line" />
									<span class="mkx-offer-sub">{{ it.card?.desc ?? "无法打出，占据手牌上限；只能通过治疗移除。" }}</span>
								</div>
								<div v-if="it.card?.image" class="p-2">
									<p
										class="font-[family-name:var(--mk-serif)] text-[calc(13px*var(--ui-small-fs))] font-bold text-[color:var(--mk-gold-lit)]">
										{{ it.card.name }}
									</p>
									<p
										class="mt-1 text-[calc(10.5px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
										{{ it.card.desc }}
									</p>
								</div>
								<span class="mkx-offer-cta">{{
									tacticSel.includes(it.index)
										? "已选 ✓（点击取消）"
										: "点击选择"
								}}</span>
							</button>
						</div>
						<p
							class="mt-2 text-center text-[calc(11px*var(--ui-small-fs))] text-[color:var(--mk-gold)]">
							已选 {{ tacticSel.length }} / {{ pick.max }} 张
						</p>
						<div class="mt-2 flex flex-col gap-1.5 sm:flex-row">
							<button
								type="button"
								class="mkx-btn is-gold flex-1 py-2"
								@click="confirmTacticDiscard()">
								{{
									tacticSel.length
										? `确认：处理 ${tacticSel.length} 张牌`
										: "确认（不选牌）"
								}}
							</button>
							<button
								v-if="pick.mode === 'night-4'"
								type="button"
								class="mkx-btn is-sm flex-1"
								@click="game.skipPick()">
								跳过（本黑夜仍可使用）
							</button>
						</div>
					</template>

					<!-- 战术「万全准备」：从牌库自选 1 张 -->
					<template v-else-if="pick.kind === 'tactic-search'">
						<div class="mkx-ribbon text-[calc(16px*var(--ui-fs))]">
							万全准备 · 从牌库搜寻一张牌
						</div>
						<p
							class="mt-1.5 text-center text-[calc(11.5px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
							从下方牌库中选择 1 张加入手牌，随后洗混牌库。
						</p>
						<div class="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
							<button
								v-for="it in searchList"
								:key="`${it.id}-${it.index}`"
								type="button"
								class="mkx-offer group flex min-w-0 flex-col overflow-hidden text-left"
								@click="game.resolvePickTacticSearch(it.index)">
								<img
									v-if="it.card?.image"
									:src="it.card.image"
									:alt="it.card.name"
									class="aspect-[811/1132] w-full object-cover"
									draggable="false"
									loading="lazy" />
								<div
									v-else
									class="mkx-offer-flat !min-h-[150px]"
									:class="`tone-${it.card?.crystal ?? 'none'}`">
									<span class="mkx-offer-kind">{{ cardKindText(it.card?.kind) }}</span>
									<span class="mkx-offer-name">{{ it.card?.name ?? "创伤卡" }}</span>
									<span class="mkx-offer-line" />
									<span class="mkx-offer-sub">{{ it.card?.desc ?? "无法打出，占据手牌上限；只能通过治疗移除。" }}</span>
								</div>
								<div v-if="it.card?.image" class="p-2">
									<p
										class="font-[family-name:var(--mk-serif)] text-[calc(13px*var(--ui-small-fs))] font-bold text-[color:var(--mk-gold-lit)]">
										{{ it.card.name }}
									</p>
									<p
										class="mt-1 text-[calc(10.5px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
										{{ it.card.desc }}
									</p>
								</div>
								<span class="mkx-offer-cta">加入手牌 →</span>
							</button>
						</div>
						<p
							v-if="!searchList.length"
							class="mt-2 text-center text-[calc(11px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
							牌库已空。
						</p>
					</template>

					<!-- 战术「积蓄力量」：扣牌或取回 -->
					<template v-else-if="pick.kind === 'tactic-stack'">
						<div class="mkx-ribbon text-[calc(16px*var(--ui-fs))]">
							积蓄力量 · 扣牌或取回
						</div>
						<p
							class="mt-1.5 text-center text-[calc(11.5px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
							战术牌下已扣下
							<b class="text-[color:var(--mk-gold-lit)]">{{ pick.count }}</b>
							张牌（牌面朝下）。本回合开始时选择：
						</p>
						<div class="mt-3 grid grid-cols-1 gap-2">
							<button
								type="button"
								class="mkx-offer flex flex-col items-start gap-1 p-3 text-left"
								:disabled="!view.drawPile.length"
								@click="game.resolvePickTacticStack(true)">
								<span class="mkx-offer-name !text-[calc(14px*var(--ui-small-fs))]"
									>扣下牌库顶 1 张牌</span
								>
								<span class="mkx-offer-sub"
									>将牌库顶的一张牌正面朝下扣在战术牌下（牌库剩
									{{ view.drawPile.length }} 张）。</span
								>
							</button>
							<button
								v-if="pick.count > 0"
								type="button"
								class="mkx-offer flex flex-col items-start gap-1 p-3 text-left"
								@click="game.resolvePickTacticStack(false)">
								<span class="mkx-offer-name !text-[calc(14px*var(--ui-small-fs))]"
									>翻回战术牌并取回 {{ pick.count }} 张牌</span
								>
								<span class="mkx-offer-sub"
									>将扣下的全部牌加入手牌，本黑夜此战术不再生效。</span
								>
							</button>
						</div>
					</template>
				</div>
			</div>

			<!-- 魔力搜寻：手动选择要重掷的骰子 -->
			<div
				v-if="rerollOpen"
				class="fixed inset-0 z-[66] flex items-center justify-center bg-black/78 p-3 backdrop-blur-sm"
				@click.self="closeRerollPicker()">
				<div class="mkx-panel is-ornate w-full max-w-[430px] p-4">
					<div class="mkx-ribbon text-[calc(16px*var(--ui-fs))]">
						战术「魔力搜寻」· 选择重掷骰子
					</div>
					<p
						class="mt-1.5 text-center text-[calc(12px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
						最多选择 2
						颗骰子重掷；魔力源中有金色（枯竭）骰子时，只能选择金色骰子。
					</p>
					<div class="mt-3 grid grid-cols-3 gap-2">
						<button
							v-for="die in rerollDice"
							:key="die.id"
							type="button"
							class="mkx-rdie"
							:class="{
								'is-on': rerollPick.includes(die.id),
								'is-gold': die.face === 'gold',
								'is-locked':
									rerollHasGold && die.face !== 'gold',
							}"
							:style="{ '--dc': DIE_COLOR[die.face] }"
							:disabled="rerollHasGold && die.face !== 'gold'"
							@click="toggleRerollDie(die)">
							<span class="mkx-rdie-face">{{
								DIE_LABEL[die.face]
							}}</span>
							<span class="mkx-rdie-k">
								{{ DIE_LABEL[die.face] }}骰
								<template v-if="die.face === 'gold'">
									· 枯竭
								</template>
							</span>
							<span class="mkx-rdie-mark">
								{{
									rerollPick.includes(die.id)
										? "已选 ✓"
										: rerollHasGold && die.face !== "gold"
											? "不可选"
											: "点击选择"
								}}
							</span>
						</button>
					</div>
					<p
						class="mt-2.5 text-center text-[calc(11.5px*var(--ui-small-fs))] text-[color:var(--mk-gold)]">
						已选 {{ rerollPick.length }} / 2 颗
					</p>
					<div class="mt-3 grid grid-cols-2 gap-2">
						<button
							type="button"
							class="mkx-btn"
							@click="closeRerollPicker()">
							取消
						</button>
						<button
							type="button"
							class="mkx-btn is-gold"
							:disabled="!rerollPick.length"
							@click="confirmReroll()">
							确认重掷（{{ rerollPick.length }}）
						</button>
					</div>
				</div>
			</div>

			<!-- 虚拟玩家弃牌：全屏大图 -->
			<Teleport to="body">
				<div
					v-if="showcaseZoomCard?.image"
					class="mkx-zoom-mask"
					role="dialog"
					aria-modal="true"
					:aria-label="`卡牌预览：${showcaseZoomCard.name}`"
					@click="showcaseZoom = null">
					<img
						:src="showcaseZoomCard.image"
						:alt="showcaseZoomCard.name"
						class="mkx-zoom-img"
						draggable="false" />
				</div>
			</Teleport>

			<!-- 三选一奖励 -->
			<div
				v-if="view.phase === 'levelup'"
				class="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm">
				<div
					class="mkx-panel is-ornate w-full max-w-[760px] p-3 sm:p-5">
					<div class="mkx-ribbon text-[calc(18px*var(--ui-fs))]">
						{{
							view.offerReason === "level"
								? "升级奖励 · 技能二选一"
								: view.offerReason === "tower"
									? "法师塔 · 法术二选一"
									: view.offerReason === "advanced"
										? "学习 · 高级行动牌三选一"
										: "发现宝藏 · 三选一"
						}}
					</div>
					<p
						class="mt-1 text-center text-[calc(12px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
						{{
							view.offerReason === "level"
								? `升至 Lv.${view.level}：选择 1 张技能牌加入牌库`
								: view.offerReason === "tower"
									? "选择 1 张法术加入牌库（施放需对应颜色魔力，强化仅限黑夜）"
									: view.offerReason === "advanced"
										? "已支付 2 影响力：选择 1 张高级行动牌加入手牌"
										: "从遗迹 / 修道院中取走一件奖励（神器 / 高级行动牌 / 技能）"
						}}
					</p>
					<div
						class="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3"
						:class="
							view.offer.length === 2
								? 'mx-auto max-w-[520px] sm:grid-cols-2'
								: ''
						">
						<button
							v-for="id in view.offer"
							:key="id"
							type="button"
							class="mkx-offer group flex flex-col overflow-hidden text-left"
							@click="game.chooseOffer(id)">
							<img
								v-if="cardOf(id)?.image"
								:src="cardOf(id)?.image"
								:alt="cardOf(id)?.name"
								class="aspect-[811/1132] w-full object-cover" />
							<div
								v-else
								class="mkx-offer-flat"
								:class="`tone-${cardOf(id)?.crystal ?? 'none'}`">
								<span class="mkx-offer-kind">{{
									cardOf(id)?.kind === "spell"
										? "法术"
										: cardOf(id)?.kind === "advanced"
											? "高级行动牌"
											: cardOf(id)?.kind === "skill"
												? "技能"
												: "卡牌"
								}}</span>
								<span class="mkx-offer-name">{{
									cardOf(id)?.name
								}}</span>
								<span class="mkx-offer-line" />
								<span class="mkx-offer-sub">{{
									cardOf(id)?.desc
								}}</span>
							</div>
							<div class="p-2.5">
								<p
									v-if="cardOf(id)?.image"
									class="font-[family-name:var(--mk-serif)] text-[calc(14px*var(--ui-small-fs))] font-bold text-[color:var(--mk-gold-lit)]">
									{{ cardOf(id)?.name }}
								</p>
								<p
									v-if="cardOf(id)?.image"
									class="mt-1 text-[calc(11px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
									{{ cardOf(id)?.desc }}
								</p>
								<span
									class="mt-1.5 block text-[calc(11px*var(--ui-small-fs))] text-[color:var(--mk-gold)]"
									>选择 →</span
								>
							</div>
						</button>
					</div>
				</div>
			</div>

			<!-- 结算 -->
			<div
				v-if="view.phase === 'gameover'"
				class="fixed inset-0 z-[60] flex items-center justify-center bg-black/82 p-4 backdrop-blur-sm">
				<div
					class="mkx-panel is-ornate w-full max-w-[430px] p-5 text-center">
					<p
						class="text-[calc(11px*var(--ui-small-fs))] tracking-[0.3em] text-[color:var(--mk-dim)] uppercase">
						{{ scenario.name }} · Campaign End
					</p>
					<h3
						class="mt-1 font-[family-name:var(--mk-serif)] text-[calc(26px*var(--ui-fs))] font-bold"
						:class="
							view.outcome === 'win'
								? 'text-[color:var(--mk-gold-lit)]'
								: 'text-[#ffb4a8]'
						">
						{{ view.outcome === "win" ? "传奇胜利" : "远征失败" }}
					</h3>
					<p
						class="mt-2 text-[calc(13px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
						{{ view.actionText }}
					</p>
					<div class="mt-3 grid grid-cols-4 gap-1.5">
						<div class="mkx-panel-soft py-2">
							<p class="k">名望</p>
							<p class="v">{{ view.fame }}</p>
						</div>
						<div class="mkx-panel-soft py-2">
							<p class="k">等级</p>
							<p class="v">{{ view.level }}</p>
						</div>
						<div class="mkx-panel-soft py-2">
							<p class="k">轮次</p>
							<p class="v">{{ view.round }}</p>
						</div>
						<div class="mkx-panel-soft py-2">
							<p class="k">探索</p>
							<p class="v">
								{{ view.tilesRevealed }}/{{ tilesTotal }}
							</p>
						</div>
					</div>
					<div class="mt-4 flex items-center justify-center gap-2">
						<button
							type="button"
							class="mkx-btn is-gold px-5 py-2"
							@click="restart">
							再来一局
						</button>
						<BackHome />
					</div>
				</div>
			</div>
		</template>

		<!-- 移动端底部抽屉 -->
		<template v-if="drawer">
			<div
				class="fixed inset-0 z-40 bg-black/65 lg:hidden"
				@click="drawer = ''" />
			<section
				class="mk-drawer mkx-panel mkx-float is-ornate fixed inset-x-0 bottom-0 z-50 max-h-[72dvh] overflow-y-auto rounded-b-none p-3 pb-16 lg:hidden">
				<div class="mb-2 flex items-center justify-between">
					<h3
						class="font-[family-name:var(--mk-serif)] text-[calc(15px*var(--ui-small-fs))] font-bold text-[color:var(--mk-gold-lit)]">
						{{
							drawer === "hand"
								? `手牌 ${view.hand.length}/${view.handLimit}`
								: drawer === "hero"
									? `${view.heroName} · Lv.${view.level}`
									: "行动日志"
						}}
					</h3>
					<button
						type="button"
						class="mkx-btn is-sm"
						@click="drawer = ''">
						收起 ✕
					</button>
				</div>
				<CardHand
					v-if="drawer === 'hand'"
					:hand="view.hand"
					:crystals="view.crystals"
					:mana="view.mana"
					:ctx="combatCtx"
					:disabled="handDisabled"
					@play="onPlay"
					@sideways="onSideways" />
				<div v-else-if="drawer === 'hero'" class="space-y-2.5">
					<div class="flex flex-wrap gap-1.5">
						<span class="mkx-pill is-danger"
							>♥ {{ view.life }}/{{ view.maxLife }}</span
						>
						<span class="mkx-pill">创伤卡 {{ view.wounds }}</span>
						<span class="mkx-pill"
							>牌库 {{ view.drawPile.length }}</span
						>
						<span class="mkx-pill"
							>弃牌 {{ view.discardPile.length }}</span
						>
						<span class="mkx-pill"
							>升级 {{ view.fame }}/{{ nextFame }}</span
						>
						<span class="mkx-pill">名望 {{ view.fame }}</span>
					</div>
					<ManaSource />
					<div
						v-if="
							view.units.length || (atVillage && unitOffer.length)
						"
						class="rounded border border-[color:var(--mk-line-soft)] bg-[#0c1018] px-2 py-1.5">
						<p
							class="text-[calc(11.5px*var(--ui-small-fs))] font-bold text-[color:var(--mk-gold-lit)]">
							部队 · 指挥 {{ view.units.length }}/{{
								view.command
							}}
						</p>
						<div class="mt-1 flex flex-col gap-1">
							<div
								v-for="(u, i) in unitList"
								:key="`mu-${u.id}-${i}`"
								class="flex items-center gap-2">
								<span class="mkx-unit-glyph">{{
									u.def?.glyph ?? "兵"
								}}</span>
								<div class="min-w-0 flex-1">
									<p
										class="truncate text-[calc(11px*var(--ui-small-fs))] font-semibold text-[color:var(--mk-gold-lit)]">
										{{ u.def?.name }}
										<span
											v-if="u.wounded"
											class="ml-1 text-[calc(9.5px*var(--ui-small-fs))] font-normal text-[#ffb9ae]"
											>受伤</span
										>
									</p>
									<p
										class="text-[calc(10px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
										{{ u.def?.ability.label }}
									</p>
								</div>
								<button
									type="button"
									class="mkx-btn is-sm shrink-0"
									:disabled="!canActivateUnit(u)"
									@click="game.activateUnit(i)">
									发动
								</button>
							</div>
							<template v-if="atVillage">
								<template
									v-for="d in unitOffer"
									:key="`mo-${d.id}`">
									<div class="flex items-center gap-2">
										<span class="mkx-unit-glyph">{{
											d.glyph
										}}</span>
										<div class="min-w-0 flex-1">
											<p
												class="truncate text-[calc(11px*var(--ui-small-fs))] font-semibold text-[color:var(--mk-gold-lit)]">
												{{ d.name }}
												<span
													class="ml-1 text-[calc(10px*var(--ui-small-fs))] font-normal text-[color:var(--mk-gold)]"
													>影响力 {{ d.cost }}</span
												>
											</p>
											<p
												class="text-[calc(10px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
												{{ d.ability.label }}
											</p>
										</div>
										<button
											type="button"
											class="mkx-btn is-sm shrink-0"
											:disabled="
												!canRecruitNow ||
												view.units.length >=
													view.command ||
												view.influence < d.cost
											"
											@click="game.recruitUnit(d.id)">
											招募
										</button>
									</div>
								</template>
							</template>
						</div>
					</div>
					<div class="grid grid-cols-5 gap-1.5">
						<div
							v-for="color in MANA_ORDER"
							:key="`d-${color}`"
							:title="`${MANA_LABEL[color]}魔力`"
							class="mkx-mana"
							:class="{ 'is-off': view.mana[color] <= 0 }"
							:style="{ '--mc': MANA_COLOR[color] }">
							<span class="mkx-mana-dot" />
							<span class="mkx-mana-n">{{
								view.mana[color]
							}}</span>
						</div>
					</div>
					<div class="flex flex-wrap gap-1.5">
						<span
							v-for="color in CRYSTAL_ORDER"
							:key="`dc-${color}`"
							class="mkx-pill"
							:style="{
								borderColor: `${CRYSTAL_COLOR[color]}66`,
								color: CRYSTAL_COLOR[color],
							}">
							{{ CRYSTAL_LABEL[color] }}晶
							{{ view.crystals[color] }}
						</span>
					</div>
					<div
						v-if="view.dummyHeroId"
						class="rounded border border-[color:var(--mk-line-soft)] bg-[#0c1018] px-2 py-1.5">
						<div class="flex items-center gap-2">
							<img
								:src="view.dummyPortrait"
								:alt="view.dummyHeroName"
								class="h-7 w-7 rounded-full border border-[color:var(--mk-line)] object-cover object-top" />
							<div class="min-w-0 flex-1">
								<p
									class="text-[calc(12px*var(--ui-small-fs))] font-bold text-[color:var(--mk-gold-lit)]">
									虚拟玩家 · {{ view.dummyHeroName }}
								</p>
								<p
									class="text-[calc(10.5px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
									战术
									{{ dummyTactic?.name ?? "—"
									}}{{
										dummyTactic
											? `（编号 ${dummyTactic.order}）`
											: ""
									}}
									· 牌库 {{ view.dummyDeck.length }} 张
								</p>
							</div>
						</div>
						<div class="mt-1.5 flex flex-wrap gap-1">
							<span
								v-for="color in CRYSTAL_ORDER"
								:key="`dmc-${color}`"
								class="mkx-pill"
								:style="{
									borderColor: `${CRYSTAL_COLOR[color]}66`,
									color: CRYSTAL_COLOR[color],
								}"
								>{{ CRYSTAL_LABEL[color] }}晶
								{{ view.dummyCrystals[color] }}</span
							>
						</div>
						<p
							class="mt-1 text-[calc(10px*var(--ui-small-fs))] leading-snug text-[color:var(--mk-dim)]">
							每个你的回合结束后，虚拟玩家弃 3
							张牌（同色魔晶会追加弃牌）；牌库抽空即宣告本轮结束。
						</p>
					</div>
					<button
						v-for="skill in activeHero?.skills ?? []"
						:key="`d-${skill.id}`"
						type="button"
						class="mkx-skill w-full text-left"
						:disabled="
							game.replayMode ||
							view.phase !== 'play' ||
							view.usedSkills.includes(skill.id)
						"
						@click="game.useSkill(skill.id)">
						<span class="flex items-center justify-between gap-2">
							<span class="mkx-skill-name">{{ skill.name }}</span>
							<span
								v-if="view.usedSkills.includes(skill.id)"
								class="mkx-skill-used"
								>已发动</span
							>
							<span v-else class="mkx-skill-go">发动</span>
						</span>
						<span
							class="mt-0.5 block text-[calc(11px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)]">
							{{ skill.desc }}
						</span>
					</button>
					<div
						class="rounded border border-[color:var(--mk-line-soft)] bg-[#0c1018] px-2 py-1.5">
						<p
							class="text-[calc(10.5px*var(--ui-small-fs))] font-semibold text-[color:var(--mk-gold)]">
							战术 · {{ isNight ? "黑夜" : "白昼" }}
						</p>
						<div v-if="currentTactic" class="mt-1 flex gap-2">
							<img
								v-hover-preview="currentTactic.image"
								:src="currentTactic.image"
								:alt="currentTactic.name"
								class="h-[54px] w-[38px] shrink-0 rounded border border-[color:var(--mk-line)] object-cover" />
							<div class="min-w-0 flex-1">
								<p
									class="text-[calc(12px*var(--ui-small-fs))] font-bold text-[color:var(--mk-gold-lit)]">
									No.{{ currentTactic.order }}
									{{ currentTactic.name }}
								</p>
								<p
									class="text-[calc(10.5px*var(--ui-small-fs))] leading-snug text-[color:var(--mk-muted)]">
									{{ currentTactic.desc }}
								</p>
							</div>
						</div>
						<p
							v-else
							class="mt-1 text-[calc(11px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
							尚未选择战术。
						</p>
						<button
							v-if="view.tacticHeldDie"
							type="button"
							class="mkx-btn is-sm is-gold mt-1.5 w-full"
							:disabled="tacticActionBlocked"
							@click="game.useTacticHeldDie()">
							使用所持骰子：{{
								MANA_LABEL[view.tacticHeldDie!]
							}}魔力
						</button>
						<button
							v-if="view.tacticPlayer === 'night-3'"
							type="button"
							class="mkx-btn is-sm mt-1.5 w-full"
							:disabled="!canRerollSource"
							@click="openRerollPicker()">
							{{
								view.sourceRerollUsed
									? "魔力搜寻：本回合已重掷"
									: "魔力搜寻：选择重掷骰子"
							}}
						</button>
						<p
							v-if="dummyTactic"
							class="mt-1 text-[calc(10.5px*var(--ui-small-fs))] text-[color:var(--mk-muted)]">
							虚拟玩家战术：
							<span class="text-[color:var(--mk-gold)]"
								>{{ dummyTactic.name }}（编号
								{{ dummyTactic.order }}）</span
							>
						</p>
					</div>
					<div
						v-if="view.artifacts.length"
						class="flex flex-wrap gap-1.5">
						<span
							v-for="id in view.artifacts"
							:key="id"
							class="mkx-pill">
							{{ cardOf(id)?.name }}
						</span>
					</div>
				</div>
				<div v-else class="space-y-1">
					<p
						v-for="(line, i) in [...view.log].reverse()"
						:key="i"
						class="border-b border-[color:var(--mk-line-soft)] py-1 text-[calc(12px*var(--ui-small-fs))] leading-relaxed text-[color:var(--mk-muted)] last:border-0">
						{{ line }}
					</p>
				</div>
			</section>
		</template>

		<!-- 回放条 -->
		<ReplayBar
			v-if="game.replayMode"
			:collapsed="replayCollapsed"
			:index="game.replayIndex"
			:total="Math.max(0, game.replayFrames.length - 1)"
			:label="`第 ${view.round} 轮 · ${view.actionText}`"
			@step="replayStep"
			@goto="game.setReplayIndex"
			@collapse="replayCollapsed = true"
			@expand="replayCollapsed = false"
			@exit="onReplayExit" />

		<GameExitDialog
			:show="exitShow"
			@cancel="exitShow = false"
			@setup="backToSetup"
			@home="goHome" />
	</div>
</template>

<style scoped>
.mk-root {
	background: var(--mk-bg-0);
}

/* 侧栏分区不参与 flex 压缩（内容超高时改为滚动，避免分区被压扁裁切） */
aside.mkx-scroll > section {
	flex-shrink: 0;
}

/* 顶栏 */
.mkx-top {
	backdrop-filter: blur(6px);
}
.mkx-back {
	flex: 0 0 auto;
	display: inline-flex;
}
.mkx-back :deep(button) {
	white-space: nowrap;
}
.mkx-pillrow :deep(.mkx-pill),
.mkx-pillrow .mkx-pill {
	padding: 1px 6px;
	font-size: calc(10px * var(--ui-small-fs));
	line-height: 1.4;
}
.mkx-statebox {
	display: flex;
	flex-direction: column;
	gap: 1px;
	border: 1px solid rgb(216 178 90 / 0.2);
	border-radius: 6px;
	background: rgb(10 12 18 / 0.6);
	padding: 4px 6px;
}
.mkx-statebox .k {
	font-size: calc(10px * var(--ui-small-fs));
	color: var(--mk-muted);
	line-height: 1.2;
}
.mkx-statebox .v {
	font-size: calc(14px * var(--ui-fs));
	font-weight: 700;
	color: var(--mk-gold-lit);
	line-height: 1.1;
	font-variant-numeric: tabular-nums;
}
.mkx-ctile {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 1px;
	border: 1px solid rgb(216 178 90 / 0.2);
	border-radius: 6px;
	background: rgb(9 11 17 / 0.6);
	padding: 4px 0 3px;
}
.mkx-ctile.is-off {
	opacity: 0.5;
}
.mkx-ctile-n {
	font-size: calc(13px * var(--ui-small-fs));
	font-weight: 700;
	color: var(--mk-gold-lit);
	line-height: 1.1;
}
.mkx-ctile-k {
	font-size: calc(9.5px * var(--ui-small-fs));
	color: var(--mk-muted);
	line-height: 1.1;
}
.mkx-brand {
	display: inline-flex;
	align-items: center;
	gap: 6px;
	flex-shrink: 0;
}
.mkx-shield {
	display: inline-grid;
	place-items: center;
	width: 21px;
	height: 25px;
	background: linear-gradient(160deg, #f7e8b8, #c99d45 55%, #7a5a1e);
	clip-path: polygon(50% 0, 100% 18%, 100% 58%, 50% 100%, 0 58%, 0 18%);
	color: #1c1407;
	font-size: 9px;
	font-weight: 800;
	letter-spacing: 0.02em;
}
.mkx-brand-name {
	font-family: var(--mk-serif);
	font-size: calc(15px * var(--ui-small-fs));
	font-weight: 700;
	letter-spacing: 0.12em;
	color: var(--mk-gold-lit);
	text-shadow: 0 1px 0 #000;
}

/* 地图舞台背景 */
.mkx-stage-bg {
	position: absolute;
	inset: 0;
	background-position: center 28%;
	background-size: cover;
	opacity: 0.26;
	filter: saturate(0.85) brightness(0.72);
	pointer-events: none;
}
.mkx-stage-veil {
	position: absolute;
	inset: 0;
	background:
		radial-gradient(
			75% 62% at 50% 46%,
			transparent 0%,
			rgb(7 9 13 / 0.55) 72%,
			rgb(7 9 13 / 0.92) 100%
		),
		linear-gradient(
			180deg,
			rgb(7 9 13 / 0.5),
			rgb(7 9 13 / 0.2) 40%,
			rgb(7 9 13 / 0.7)
		);
	pointer-events: none;
}
.mk-board-viewport {
	cursor: grab;
}
.mk-board-viewport:has(.is-dragging) {
	cursor: grabbing;
}
.mk-board-world {
	transform-origin: center center;
	will-change: transform;
	transition: transform 140ms ease;
}
.mk-board-world.is-dragging {
	transition: none;
}
.mk-board-world :deep(.mkx-hex) {
	cursor: pointer;
}
.mk-board-world.is-dragging :deep(.mkx-hex) {
	cursor: grabbing;
}

/* 缩放控件（对齐无限都市的胶囊样式） */
.mkx-zoomctl {
	display: inline-flex;
	align-items: center;
	gap: 2px;
	padding: 2px;
	border: 1px solid rgb(216 178 90 / 0.36);
	border-radius: 999px;
	background: rgb(8 10 16 / 0.72);
	backdrop-filter: blur(6px);
	box-shadow: 0 10px 24px -14px #000;
}
.mkx-zoomctl button {
	display: grid;
	place-items: center;
	width: 28px;
	height: 28px;
	padding: 0;
	border: 0;
	border-radius: 999px;
	background: transparent;
	color: rgb(232 226 210 / 0.72);
	font-size: calc(14px * var(--ui-fs));
	line-height: 1;
	cursor: pointer;
	transition:
		background 140ms ease,
		color 140ms ease;
}
.mkx-zoomctl button:hover {
	background: rgb(216 178 90 / 0.16);
	color: #f4e2a8;
}
.mkx-zoomctl button:focus-visible {
	outline: 2px solid rgb(216 178 90 / 0.6);
	outline-offset: 1px;
}
.mkx-zoomctl .is-label {
	width: auto;
	min-width: 48px;
	padding: 0 4px;
	font-size: calc(11.5px * var(--ui-small-fs));
	font-weight: 600;
	font-variant-numeric: tabular-nums;
}

/* 技能按钮 */
.mkx-skill {
	display: block;
	border: 1px solid rgb(216 178 90 / 0.22);
	border-radius: 6px;
	background: linear-gradient(
		180deg,
		rgb(34 39 54 / 0.85),
		rgb(16 19 28 / 0.9)
	);
	padding: 7px 9px;
	cursor: pointer;
	transition:
		border-color 140ms ease,
		box-shadow 140ms ease;
}
.mkx-skill:hover:not(:disabled) {
	border-color: rgb(244 226 168 / 0.7);
	box-shadow: 0 0 18px -8px rgb(216 178 90 / 0.7);
}
.mkx-skill:disabled {
	opacity: 0.45;
	cursor: not-allowed;
}
.mkx-skill-name {
	font-size: calc(12px * var(--ui-small-fs));
	font-weight: 700;
	color: var(--mk-gold-lit);
}
.mkx-skill-tag {
	margin-left: 4px;
	font-size: calc(10px * var(--ui-small-fs));
	font-weight: 400;
	color: var(--mk-muted);
}
.mkx-skill-go {
	font-size: calc(10px * var(--ui-small-fs));
	color: var(--mk-gold);
}
.mkx-skill-used {
	font-size: calc(10px * var(--ui-small-fs));
	color: var(--mk-dim);
}

/* 右侧：魔晶 / 魔力 */
.mkx-diamond {
	display: inline-block;
	width: 9px;
	height: 9px;
	transform: rotate(45deg);
	border-radius: 2px;
	box-shadow: 0 0 8px currentColor;
	flex-shrink: 0;
}
.mkx-pip {
	display: inline-block;
	width: 7px;
	height: 7px;
	border-radius: 999px;
	background: var(--pip);
	box-shadow: 0 0 6px var(--pip);
}
.mkx-pip.is-off {
	background: rgb(255 255 255 / 0.08);
	box-shadow: none;
	border: 1px solid rgb(255 255 255 / 0.14);
}
.mkx-mana {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 1px;
	border: 1px solid rgb(216 178 90 / 0.2);
	border-radius: 6px;
	padding: 4px 0 3px;
	background: rgb(9 11 17 / 0.6);
}
.mkx-mana.is-off {
	opacity: 0.42;
}
.mkx-mana-dot {
	width: 13px;
	height: 13px;
	border-radius: 999px;
	background:
		radial-gradient(circle at 35% 30%, #fff9, transparent 45%), var(--mc);
	box-shadow: 0 0 10px color-mix(in srgb, var(--mc) 70%, transparent);
	border: 1px solid rgb(0 0 0 / 0.4);
}
.mkx-mana-n {
	font-size: calc(13px * var(--ui-small-fs));
	font-weight: 700;
	color: var(--mk-gold-lit);
	line-height: 1.1;
}
.mkx-mana-k {
	font-size: calc(9.5px * var(--ui-small-fs));
	color: var(--mk-muted);
	line-height: 1.1;
}

/* 底部牌堆 */
.mkx-pile {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 1px;
	border: 1px solid rgb(216 178 90 / 0.25);
	border-radius: 6px;
	background: linear-gradient(180deg, #1b2030, #0e1119);
	padding: 5px 2px;
}
.mkx-pile .k {
	font-size: calc(10px * var(--ui-small-fs));
	color: var(--mk-muted);
	line-height: 1.1;
}
.mkx-pile .v {
	font-size: calc(16px * var(--ui-small-fs));
	font-weight: 700;
	color: var(--mk-gold-lit);
	line-height: 1.1;
}

/* 移动端小胶囊 */
.mkx-mini {
	display: inline-flex;
	align-items: center;
	border: 1px solid rgb(216 178 90 / 0.22);
	border-radius: 999px;
	background: rgb(10 12 18 / 0.7);
	padding: 1px 7px;
	font-size: calc(10.5px * var(--ui-small-fs));
	color: var(--mk-text);
	line-height: 1.6;
}
.mkx-mini.is-atk {
	color: #ffc9b8;
}
.mkx-mini.is-move {
	color: #bfe6b8;
}
.mkx-mini.is-block {
	color: #b8dcff;
}
.mkx-mini.is-inf {
	color: #ffe2a8;
}
.mkx-mini.is-life {
	color: #ffb9ae;
}
.mkx-mini.is-fame {
	color: var(--mk-gold-lit);
}

/* 移动端抽屉 tab */
.mkx-dock-tab {
	border: 1px solid rgb(216 178 90 / 0.3);
	border-radius: 6px;
	background: linear-gradient(
		180deg,
		rgb(28 33 47 / 0.9),
		rgb(13 16 24 / 0.95)
	);
	padding: 7px 4px;
	font-size: calc(12px * var(--ui-small-fs));
	font-weight: 600;
	color: var(--mk-text);
	cursor: pointer;
}
.mkx-dock-tab.is-on {
	border-color: #f4e2a8;
	background: linear-gradient(180deg, #f3e2ab, #c79a3e);
	color: #22180a;
}

/* 结算 / 奖励小字 */
.mkx-panel-soft .k {
	font-size: calc(10.5px * var(--ui-small-fs));
	color: var(--mk-muted);
	line-height: 1.2;
}
.mkx-panel-soft .v {
	font-size: calc(16px * var(--ui-fs));
	font-weight: 700;
	color: var(--mk-gold-lit);
	line-height: 1.25;
}

.mkx-offer {
	border: 1px solid rgb(216 178 90 / 0.35);
	border-radius: 8px;
	background: linear-gradient(180deg, #1c2130, #0e1119);
	cursor: pointer;
	transition:
		border-color 150ms ease,
		transform 150ms ease,
		box-shadow 150ms ease;
}
.mkx-offer:hover {
	border-color: #f4e2a8;
	transform: translateY(-2px);
	box-shadow: 0 0 26px -10px rgb(216 178 90 / 0.7);
}

.mkx-mini.is-danger {
	color: #ffb4a8;
}

/* 战术牌卡片 */
.mkx-tactic {
	border: 1px solid rgb(216 178 90 / 0.35);
	border-radius: 8px;
	background: linear-gradient(180deg, #1c2130, #0e1119);
	cursor: pointer;
	transition:
		border-color 150ms ease,
		transform 150ms ease,
		box-shadow 150ms ease;
}
.mkx-tactic:hover {
	border-color: #f4e2a8;
	transform: translateY(-2px);
	box-shadow: 0 0 26px -10px rgb(216 178 90 / 0.7);
}
.mkx-tactic-num {
	position: absolute;
	top: 6px;
	right: 6px;
	display: inline-flex;
	align-items: center;
	justify-content: center;
	min-width: 24px;
	height: 24px;
	padding: 0 6px;
	border: 1px solid rgb(244 226 168 / 0.75);
	border-radius: 999px;
	background: rgb(10 12 18 / 0.86);
	font-family: var(--mk-serif);
	font-size: calc(13px * var(--ui-small-fs));
	font-weight: 700;
	color: #f4e2a8;
	line-height: 1;
	box-shadow: 0 4px 12px -6px #000;
}

.mkx-tactic-row {
	scrollbar-width: thin;
}
.mkx-tactic-row::-webkit-scrollbar {
	height: 4px;
}
.mkx-tactic-row::-webkit-scrollbar-thumb {
	border-radius: 999px;
	background: rgb(216 178 90 / 0.35);
}
.mkx-tactic-badge {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	flex-shrink: 0;
	min-width: 24px;
	padding: 1px 5px;
	border: 1px solid rgb(244 226 168 / 0.55);
	border-radius: 999px;
	background: rgb(10 12 18 / 0.8);
	font-size: calc(9.5px * var(--ui-small-fs));
	font-weight: 700;
	color: #f4e2a8;
	line-height: 1.3;
}

/* 虚拟玩家行动全屏特写 */
.mkx-showcase {
	animation: mkx-showcase-fade 220ms ease both;
}
.mkx-showcase-inner {
	animation: mkx-showcase-rise 320ms cubic-bezier(0.2, 0.7, 0.2, 1) both;
}
.mkx-showcase-kicker {
	display: inline-flex;
	align-items: center;
	gap: 8px;
	font-size: calc(11px * var(--ui-small-fs));
	letter-spacing: 0.34em;
	text-transform: uppercase;
	color: var(--mk-gold);
}
.mkx-showcase-kicker::before,
.mkx-showcase-kicker::after {
	content: "";
	display: block;
	width: 46px;
	height: 1px;
	background: linear-gradient(90deg, transparent, rgb(216 178 90 / 0.75));
}
.mkx-showcase-kicker::after {
	transform: scaleX(-1);
}
.mkx-showcase-avatar {
	width: 74px;
	height: 74px;
	border-radius: 999px;
	border: 2px solid rgb(216 178 90 / 0.75);
	object-fit: cover;
	object-position: center top;
	box-shadow: 0 0 28px -6px rgb(216 178 90 / 0.55);
	flex-shrink: 0;
}
.mkx-showcase-card {
	position: relative;
	width: 92px;
	aspect-ratio: 811 / 1132;
	overflow: hidden;
	border-radius: 8px;
	border: 1px solid rgb(216 178 90 / 0.4);
	background: linear-gradient(180deg, #1c2130, #0e1119);
	box-shadow: 0 16px 28px -14px #000;
	animation: mkx-showcase-card-in 420ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
	animation-delay: calc(120ms + var(--i, 0) * 110ms);
}
.mkx-showcase-zoom {
	position: absolute;
	top: 4px;
	right: 4px;
	z-index: 4;
	display: grid;
	place-items: center;
	width: 22px;
	height: 22px;
	padding: 0;
	border: 0;
	border-radius: 6px;
	background: rgb(0 0 0 / 0.62);
	color: rgb(255 255 255 / 0.86);
	backdrop-filter: blur(4px);
	cursor: zoom-in;
	transition:
		background 140ms ease,
		color 140ms ease;
}
.mkx-showcase-zoom:hover {
	background: rgb(0 0 0 / 0.86);
	color: #fff;
}
.mkx-showcase-zoom svg {
	width: 15px;
	height: 15px;
}
.mkx-showcase-card img {
	display: block;
	width: 100%;
	height: 100%;
	object-fit: cover;
}
.mkx-showcase-card.is-extra {
	border-color: #f4e2a8;
	box-shadow:
		0 0 0 1px rgb(244 226 168 / 0.55),
		0 0 26px -6px rgb(244 226 168 / 0.65),
		0 16px 28px -14px #000;
}
.mkx-showcase-wound {
	display: grid;
	place-items: center;
	width: 100%;
	height: 100%;
	background: linear-gradient(180deg, #3a2224, #1a1012);
	color: #ffb4a8;
	font-size: calc(12px * var(--ui-small-fs));
}

/* 虚拟玩家弃牌：全屏大图预览 */
.mkx-zoom-mask {
	position: fixed;
	inset: 0;
	z-index: 130;
	display: grid;
	place-items: center;
	padding: 6px;
	background: rgb(4 6 10 / 0.94);
	backdrop-filter: blur(8px);
	cursor: zoom-out;
	animation: mkxZoomFade 150ms ease;
}
.mkx-zoom-img {
	display: block;
	max-height: 94dvh;
	max-width: 96vw;
	border-radius: 16px;
	box-shadow: 0 30px 70px -20px rgb(0 0 0 / 0.95);
	outline: 1px solid rgb(216 178 90 / 0.35);
	user-select: none;
}
@keyframes mkxZoomFade {
	from {
		opacity: 0;
	}
	to {
		opacity: 1;
	}
}

/* 魔力搜寻：选择重掷骰子 */
.mkx-rdie {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 3px;
	padding: 8px 4px 6px;
	border: 1px solid color-mix(in srgb, var(--dc) 55%, transparent);
	border-radius: 8px;
	background: linear-gradient(
		180deg,
		color-mix(in srgb, var(--dc) 22%, #12151f),
		rgb(9 11 17 / 0.92)
	);
	cursor: pointer;
	transition:
		border-color 140ms ease,
		box-shadow 140ms ease,
		transform 140ms ease,
		opacity 140ms ease;
}
.mkx-rdie:hover:not(:disabled) {
	border-color: var(--dc);
	box-shadow: 0 0 16px -4px var(--dc);
	transform: translateY(-1px);
}
.mkx-rdie:disabled {
	cursor: not-allowed;
	opacity: 0.38;
}
.mkx-rdie.is-locked {
	filter: grayscale(0.7);
}
.mkx-rdie.is-on {
	border-color: #f4e2a8;
	background: linear-gradient(
		180deg,
		color-mix(in srgb, var(--dc) 38%, #241c10),
		rgb(20 15 8 / 0.95)
	);
	box-shadow:
		0 0 0 1px rgb(244 226 168 / 0.55),
		0 0 18px -4px rgb(244 226 168 / 0.6);
}
.mkx-rdie-face {
	display: grid;
	place-items: center;
	width: 30px;
	height: 30px;
	border-radius: 7px;
	background: var(--dc);
	color: #10131b;
	font-size: calc(15px * var(--ui-small-fs));
	font-weight: 800;
	line-height: 1;
	box-shadow: 0 1px 0 rgb(255 255 255 / 0.25) inset;
}
.mkx-rdie.is-gold .mkx-rdie-face {
	border-radius: 999px;
}
.mkx-rdie-k {
	font-size: calc(11px * var(--ui-small-fs));
	color: var(--mk-muted);
	line-height: 1.2;
}
.mkx-rdie-mark {
	font-size: calc(10px * var(--ui-small-fs));
	font-weight: 600;
	color: var(--mk-gold);
	line-height: 1.2;
}

@media (max-width: 480px) {
	.mkx-showcase-card {
		width: 64px;
	}
	.mkx-showcase-avatar {
		width: 56px;
		height: 56px;
	}
}
@keyframes mkx-showcase-fade {
	from {
		opacity: 0;
	}
	to {
		opacity: 1;
	}
}
@keyframes mkx-showcase-rise {
	from {
		opacity: 0;
		transform: translateY(14px) scale(0.98);
	}
	to {
		opacity: 1;
		transform: translateY(0) scale(1);
	}
}
@keyframes mkx-showcase-card-in {
	from {
		opacity: 0;
		transform: translateY(26px) scale(0.82) rotate(-4deg);
	}
	to {
		opacity: 1;
		transform: translateY(0) scale(1) rotate(0);
	}
}

.mk-dock {
	padding-bottom: max(0.5rem, env(safe-area-inset-bottom));
}

/* 部队徽记 */
.mkx-unit-glyph {
	display: inline-flex;
	flex: 0 0 auto;
	align-items: center;
	justify-content: center;
	width: 26px;
	height: 26px;
	border-radius: 999px;
	border: 1px solid rgb(216 178 90 / 0.55);
	background:
		radial-gradient(
			circle at 35% 28%,
			rgb(244 226 168 / 0.28),
			transparent 55%
		),
		#1b2130;
	color: var(--mk-gold-lit);
	font-family: var(--mk-serif);
	font-size: 13px;
	font-weight: 700;
}

/* 无原画奖励卡（法师塔法术 / 高级行动牌 / 技能） */
.mkx-offer-flat {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 8px;
	min-height: 210px;
	padding: 16px 14px;
	text-align: center;
	background:
		radial-gradient(
			120% 70% at 50% 0%,
			rgb(244 226 168 / 0.16),
			transparent 62%
		),
		linear-gradient(168deg, var(--tint-a, #3a3424), #131722 78%);
}
.mkx-offer-kind {
	font-size: calc(10px * var(--ui-small-fs));
	letter-spacing: 0.28em;
	color: var(--mk-dim);
	text-transform: uppercase;
}
.mkx-offer-name {
	font-family: var(--mk-serif);
	font-size: calc(20px * var(--ui-small-fs));
	font-weight: 700;
	letter-spacing: 0.08em;
	color: var(--mk-gold-lit);
}
.mkx-offer-line {
	width: 70%;
	height: 1px;
	background: linear-gradient(
		90deg,
		transparent,
		rgb(216 178 90 / 0.65),
		transparent
	);
}
.mkx-offer-sub {
	font-size: calc(11px * var(--ui-small-fs));
	line-height: 1.6;
	color: var(--mk-text);
}

/* 弃牌 / 伤害选择卡牌瓦片 */
.mkx-offer-cta {
	display: block;
	padding: 0 10px 10px;
	font-size: calc(11px * var(--ui-small-fs));
	font-weight: 600;
	color: var(--mk-gold);
}
.mkx-offer.is-picked {
	border-color: #f4e2a8;
	box-shadow:
		0 0 0 2px rgb(244 226 168 / 0.55),
		0 0 24px -8px rgb(216 178 90 / 0.85);
}
.mkx-offer:disabled {
	opacity: 0.42;
	cursor: not-allowed;
	transform: none;
	box-shadow: none;
}
.mkx-offer:disabled:hover {
	border-color: rgb(216 178 90 / 0.35);
	transform: none;
	box-shadow: none;
}
.tone-red {
	--tint-a: #5e2823;
}
.tone-blue {
	--tint-a: #233f6b;
}
.tone-green {
	--tint-a: #274a30;
}
.tone-white {
	--tint-a: #4a4636;
}
.tone-none,
.tone-wound {
	--tint-a: #3a3424;
}
</style>
