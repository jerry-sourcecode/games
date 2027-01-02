import { defineStore } from "pinia";
import { ADVANCED_POOL, ARTIFACT_POOL, EXTRA_BASIC_POOL, SKILL_POOL, SPELL_POOL, buildStartingDeck, cardOf, hasAnyEffect } from "@/mk/data/cards";
import { ENEMY_BY_ID, SITE_BY_ID, TERRAIN_META, terrainCost } from "@/mk/data/enemies";
import { HEROES, HERO_BY_ID } from "@/mk/data/heroes";
import { LEVEL_FAME } from "@/mk/data/rules";
import { UNIT_BY_ID, UNITS } from "@/mk/data/units";
import { TACTIC_BY_ID, tacticsForSide } from "@/mk/data/tactics";
import { CURRENT_SCENARIO } from "@/mk/data/scenarios";
import {
	areAdjacent,
	exploreCenters,
	hexKey,
	INITIAL_REVEALED,
	placeTile,
	setupMap,
	TILE_BLUEPRINTS,
} from "@/mk/data/map";
import { useMkRecord } from "@/mk/data/record";
import type {
	AttackKind,
	AttackPart,
	BlockPart,
	CardEffect,
	CardOption,
	CombatState,
	CrystalColor,
	DummyShowcase,
	Element,
	EnemyDef,
	GameSnapshot,
	HexDef,
	ManaColor,
	ManaDie,
	ManaDieFace,
	OwnedUnit,
	PendingPick,
	ResistType,
	SidewaysMode,
} from "@/mk/data/types";

export const MK_SAVE_KEY = "mk-save";

const MANA_COLORS: ManaColor[] = ["red", "blue", "green", "white", "gold"];
const CRYSTAL_COLORS: CrystalColor[] = ["red", "blue", "green", "white"];
const BASIC_FACES: ManaDieFace[] = ["red", "blue", "green", "white"];
const ALL_DIE_FACES: ManaDieFace[] = ["red", "blue", "green", "white", "gold", "black"];
const EMPTY_MANA = (): Record<ManaColor, number> => ({ red: 0, blue: 0, green: 0, white: 0, gold: 0 });
const EMPTY_CRYSTALS = (): Record<CrystalColor, number> => ({ red: 0, blue: 0, green: 0, white: 0 });

export const MANA_FACE_LABEL: Record<ManaDieFace, string> = {
	red: "红", blue: "蓝", green: "绿", white: "白", gold: "金", black: "黑",
};
export const SIDEWAYS_LABEL: Record<SidewaysMode, string> = {
	move: "移动",
	attack: "攻击",
	block: "格挡",
	influence: "影响力",
};
export const ELEMENT_LABEL: Record<Element, string> = {
	physical: "物理", fire: "火", ice: "冰", coldfire: "寒火",
};
export const KIND_LABEL: Record<AttackKind, string> = {
	melee: "近战", ranged: "远程", siege: "攻城",
};
export const CRYSTAL_LABEL: Record<CrystalColor, string> = {
	red: "红", blue: "蓝", green: "绿", white: "白",
};

export type Ctx = "outside" | "ranged" | "block" | "attack";

const OUTSIDE_SPECIALS = new Set([
	"extra-source", "mana-draw", "concentration", "combo2", "improvise", "mana-pull", "ready-all",
	"grail-basic", "grail-strong",
	"infinite-red", "infinite-blue", "infinite-green", "infinite-white",
	"wound-influence-1", "wound-influence-2",
	"gem-bag", "gem-bag-strong",
]);

/** 读取并校验本地存档；无效 / 已结束 / 旧格式返回 null（不改动存储） */
interface SavedGame {
	state: Record<string, unknown> & {
		phase?: string;
		heroName?: string;
		round?: number;
		timeOfDay?: "day" | "night";
		fame?: number;
		level?: number;
		hand?: string[];
		drawPile?: string[];
		discardPile?: string[];
		tacticOffer?: string[];
		usedTactics?: string[];
		dummyDeck?: string[];
		armor?: number;
		tileDeck?: string[];
		dummyHeroId?: string;
		tacticPlayer?: string;
	};
	at?: number;
}
function parseSavedGame(): SavedGame | null {
	try {
		const raw = localStorage.getItem(MK_SAVE_KEY);
		if (!raw) return null;
		const data = JSON.parse(raw) as SavedGame;
		const saved = data?.state;
		if (!saved || typeof saved !== "object") return null;
		if (saved.phase === "select" || saved.phase === "gameover") return null;
		// 旧存档（旧战斗/旧地图模型、无战力/板块字段）直接弃档
		if (
			!saved.dummyHeroId ||
			(!saved.tacticPlayer && !(saved.tacticOffer && saved.tacticOffer.length)) ||
			typeof saved.armor !== "number" ||
			!Array.isArray(saved.tileDeck)
		) {
			return null;
		}
		const known = (id: string) => id === "wound" || !!cardOf(id);
		for (const pile of [saved.hand, saved.drawPile, saved.discardPile]) {
			if (!Array.isArray(pile) || pile.some((id) => !known(String(id)))) return null;
		}
		const knownTactic = (id: string) => id === "" || !!TACTIC_BY_ID[id];
		if (
			!knownTactic(String(saved.tacticPlayer ?? "")) ||
			!knownTactic(String(data.state.tacticDummy ?? "")) ||
			(saved.tacticOffer ?? []).some((id) => !TACTIC_BY_ID[id]) ||
			(saved.usedTactics ?? []).some((id) => !TACTIC_BY_ID[id]) ||
			(saved.dummyDeck ?? []).some((id) => !known(id))
		) {
			return null;
		}
		return data;
	} catch {
		return null;
	}
}

let dieSeq = 1;
function rollFace(): ManaDieFace {
	return ALL_DIE_FACES[Math.floor(Math.random() * ALL_DIE_FACES.length)]!;
}
/** 翻开朗力源：单人模式为 玩家数 + 2 = 3 颗；至少一半须为基本色，否则重掷非基本色骰子 */
function rollSourceDice(count: number): ManaDie[] {
	const dice: ManaDie[] = Array.from({ length: count }, () => ({ id: dieSeq++, face: rollFace() }));
	const need = Math.ceil(count / 2);
	while (dice.filter((d) => BASIC_FACES.includes(d.face)).length < need) {
		for (const d of dice) if (!BASIC_FACES.includes(d.face)) d.face = rollFace();
	}
	return dice;
}
/** 骰子在当前昼夜是否枯竭：白昼黑色枯竭，黑夜金色枯竭 */
export function isDieDepleted(face: ManaDieFace, timeOfDay: "day" | "night"): boolean {
	return timeOfDay === "day" ? face === "black" : face === "gold";
}

function shuffle<T>(arr: T[]): T[] {
	const out = [...arr];
	for (let i = out.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[out[i], out[j]] = [out[j]!, out[i]!];
	}
	return out;
}

function clone<T>(value: T): T {
	return JSON.parse(JSON.stringify(value)) as T;
}

const SITE_COST: Record<string, number> = {
	village: 2, monastery: 3, mine: 0, ruin: 3, tower: 5, city: 6,
	/** 冒险站点：怪物巢穴 / 地牢 / 古墓 */
	den: 2, dungeon: 2, tomb: 3,
};

/** 敌人对某段攻击的抗性减半 */
function partVsEnemy(part: AttackPart, resists: ResistType[]): number {
	if (part.amount <= 0) return 0;
	const hit =
		(part.element === "physical" && resists.includes("physical")) ||
		(part.element === "fire" && resists.includes("fire")) ||
		(part.element === "ice" && resists.includes("ice")) ||
		(part.element === "coldfire" && resists.includes("coldfire"));
	return hit ? Math.floor(part.amount / 2) : part.amount;
}

/** 格挡效率：物理攻击任何格挡都有效；火焰攻击需寒冰/寒火格挡；寒冰攻击需火焰/寒火格挡；寒火攻击仅寒火格挡有效 */
function blockEfficient(blockEl: Element, attackEl: Element): boolean {
	if (attackEl === "physical") return true;
	if (attackEl === "fire") return blockEl === "ice" || blockEl === "coldfire";
	if (attackEl === "ice") return blockEl === "fire" || blockEl === "coldfire";
	return blockEl === "coldfire";
}
function partBlock(part: BlockPart, attackEl: Element): number {
	if (part.amount <= 0) return 0;
	return blockEfficient(part.element, attackEl) ? part.amount : Math.floor(part.amount / 2);
}

export const useMkGame = defineStore("mk-game", {
	state: () => ({
		phase: "select" as GameSnapshot["phase"],
		round: 1,
		timeOfDay: "day" as "day" | "night",
		turn: 1,
		heroId: "arythea",
		heroName: "",
		life: 12,
		maxLife: 12,
		armor: 2,
		wounds: 0,
		level: 1,
		xp: 0,
		fame: 0,
		reputation: 0,
		handLimit: 5,
		move: 0,
		influence: 0,
		mana: EMPTY_MANA(),
		infiniteMana: [] as ManaColor[],
		crystals: EMPTY_CRYSTALS(),
		manaSource: [] as ManaDie[],
		sourceTaken: false,
		sourceTakes: 0,
		extraSourceTake: 0,
		sourceRerollUsed: false,
		sourcePending: 0,
		sourceHeld: [] as ManaColor[],
		tacticHeldDie: null as ManaColor | null,
		moveBonusNext: 0,
		moveBonusAll: 0,
		swampCost1: false,
		waterPassable: false,
		influenceBlock: "" as "" | "physical" | "fire" | "ice",
		harvestMode: 0 as 0 | 1 | 2,
		retained: [] as { id: string; allowWound: boolean }[],
		recruitBonus: false,
		recruitDiscount: 0,
		moveDiscountNext: 0,
		moveDiscountAll: 0,
		terrainDiscount: 0,
		waterFree: false,
		firstAttackAmt: 0,
		firstBlockAmt: 0,
		attackBoostLeft: 0,
		attackBoostAmt: 0,
		woundCleanup: false,
		woundsThisTurn: 0,
		blockedThisTurn: 0,
		spentCrystals: EMPTY_CRYSTALS() as Record<CrystalColor, number>,
		refundCrystalsActive: false,
		recycle: null as { id: string; mode: "top" | "bottom" } | null,
		killFameBonus: 0,
		doublePhysicalAttack: false,
		stripPhysicalResist: false,
		drawPile: [] as string[],
		discardPile: [] as string[],
		hand: [] as string[],
		artifacts: [] as string[],
		usedArtifacts: [] as string[],
		units: [] as OwnedUnit[],
		command: 1,
		unitOffer: [] as string[],
		skills: [] as string[],
		hexes: [] as HexDef[],
		heroHex: "0,0",
		tileDeck: [] as string[],
		tilesRevealed: 1,
		combat: null as CombatState | null,
		offer: [] as string[],
		offerReason: "" as "level" | "site" | "tower" | "advanced" | "",
		pendingChoice: null as { cardName: string; options: CardOption[]; bonus?: number } | null,
		pendingPick: null as PendingPick | null,
		usedSkills: [] as string[],
		usedActions: false,
		log: [] as string[],
		actionText: "选择一位魔法骑士开始冒险。",
		outcome: undefined as "win" | "lose" | undefined,
		recorded: false,
		replayMode: false,
		replayFrames: [] as GameSnapshot[],
		replayIndex: 0,
		/* ---- 战术牌与单人虚拟玩家 ---- */
		tacticOffer: [] as string[],
		tacticPlayer: "",
		tacticDummy: "",
		usedTactics: [] as string[],
		tacticExtraTurn: false,
		tacticPlanBonus: 0,
		tacticLongNight: false,
		tacticMindUsed: false,
		tacticStack: [] as string[],
		tacticStored: false,
		dummyHeroId: "",
		dummyHeroName: "",
		dummyPortrait: "",
		dummyDeck: [] as string[],
		dummyDiscard: [] as string[],
		dummyCrystals: EMPTY_CRYSTALS() as Record<CrystalColor, number>,
		dummyDeclared: false,
		dummyShowcase: null as DummyShowcase | null,
	}),
	getters: {
		hero(): import("@/mk/data/types").HeroDef {
			return HERO_BY_ID[this.heroId] ?? HERO_BY_ID.arythea!;
		},
		currentHex(): HexDef | undefined {
			return this.hexes.find((h) => h.id === this.heroHex);
		},
		combatEnemy(): import("@/mk/data/types").EnemyDef | undefined {
			if (!this.combat) return undefined;
			const base = ENEMY_BY_ID[this.combat.enemyId];
			if (!base) return undefined;
			const red = this.combat.armorReduce ?? 0;
			return red > 0 ? { ...base, armor: Math.max(1, base.armor - red) } : base;
		},
		snapshot(): GameSnapshot {
			return clone({
				phase: this.phase,
				round: this.round,
				timeOfDay: this.timeOfDay,
				turn: this.turn,
				heroId: this.heroId,
				heroName: this.heroName,
				life: this.life,
				maxLife: this.maxLife,
				armor: this.armor,
				wounds: this.hand.filter((id) => id === "wound").length,
				level: this.level,
				xp: this.fame,
				fame: this.fame,
				reputation: this.reputation,
				handLimit: this.handLimit,
				move: this.move,
				influence: this.influence,
				mana: this.mana,
				infiniteMana: this.infiniteMana,
				crystals: this.crystals,
				manaSource: this.manaSource,
				sourceTaken: this.sourceTaken,
				sourceTakes: this.sourceTakes,
				extraSourceTake: this.extraSourceTake,
				sourceRerollUsed: this.sourceRerollUsed,
				sourcePending: this.sourcePending,
				sourceHeld: this.sourceHeld,
				tacticHeldDie: this.tacticHeldDie,
				moveBonusNext: this.moveBonusNext,
				moveBonusAll: this.moveBonusAll,
				moveDiscount: this.moveDiscountAll + this.moveDiscountNext,
				terrainDiscount: this.terrainDiscount,
				waterFree: this.waterFree,
				blockedThisTurn: this.blockedThisTurn,
				killFameBonus: this.killFameBonus,
				doublePhysicalAttack: this.doublePhysicalAttack,
				stripPhysicalResist: this.stripPhysicalResist,
				recycle: this.recycle,
				swampCost1: this.swampCost1,
				waterPassable: this.waterPassable,
				influenceBlock: this.influenceBlock,
				harvestMode: this.harvestMode,
				retained: this.retained,
				drawPile: this.drawPile,
				discardPile: this.discardPile,
				hand: this.hand,
				artifacts: this.artifacts,
				usedArtifacts: this.usedArtifacts,
				units: this.units,
				command: this.command,
				unitOffer: this.unitOffer,
				skills: this.skills,
				hexes: this.hexes,
				heroHex: this.heroHex,
				tileDeck: this.tileDeck,
				tilesRevealed: this.tilesRevealed,
				exploreGhosts: this.exploreGhosts,
				combat: this.combat,
				offer: this.offer,
				offerReason: this.offerReason,
				pendingChoice: this.pendingChoice,
				pendingPick: this.pendingPick,
				usedSkills: this.usedSkills,
				usedActions: this.usedActions,
				log: this.log,
				actionText: this.actionText,
				outcome: this.outcome,
				tacticOffer: this.tacticOffer,
				tacticPlayer: this.tacticPlayer,
				tacticDummy: this.tacticDummy,
				usedTactics: this.usedTactics,
				tacticExtraTurn: this.tacticExtraTurn,
				tacticPlanBonus: this.tacticPlanBonus,
				tacticLongNight: this.tacticLongNight,
				tacticStack: this.tacticStack,
				tacticStored: this.tacticStored,
				dummyHeroId: this.dummyHeroId,
				dummyHeroName: this.dummyHeroName,
				dummyPortrait: this.dummyPortrait,
				dummyDeck: this.dummyDeck,
				dummyDiscard: this.dummyDiscard,
				dummyCrystals: this.dummyCrystals,
				dummyDeclared: this.dummyDeclared,
				dummyShowcase: this.dummyShowcase,
			} as GameSnapshot);
		},
		replayFrame(): GameSnapshot | null {
			if (!this.replayMode) return null;
			return this.replayFrames[this.replayIndex] ?? null;
		},
		visible(): GameSnapshot {
			return this.replayFrame ?? this.snapshot;
		},
		canInteract(): boolean {
			const hex = this.currentHex;
			if (!hex?.site || hex.cleared) return false;
			const need = SITE_COST[hex.site.type] ?? 0;
			return need > 0 && this.influence >= need;
		},
		/** 当前是否站在村庄（可招募部队） */
		atVillage(): boolean {
			return this.currentHex?.site?.type === "village";
		},
		/** 是否可施放法术（基础：有 1 点对应颜色魔力即可；魔晶不可代替） */
		spellCastable(): (c: CrystalColor) => boolean {
			return (c: CrystalColor) =>
				this.infiniteMana.includes(c) ||
				this.infiniteMana.includes("gold") ||
				this.mana[c] > 0 ||
				this.mana.gold > 0;
		},
		/** 是否可强化施放法术（仅黑夜：1 点对应颜色魔力 + 1 点黑 / 万能魔力） */
		spellStrongCastable(): (c: CrystalColor) => boolean {
			return (c: CrystalColor) => {
				if (this.timeOfDay !== "night") return false;
				const inf = this.infiniteMana.length > 0;
				const hasColor = inf || this.mana[c] > 0 || this.mana.gold > 0;
				if (!hasColor) return false;
				if (inf) return true;
				return this.mana[c] >= 1 ? this.mana.gold >= 1 : this.mana.gold >= 2;
			};
		},
		/** 站在板块边缘且可放置新板块时的候选中心（不含移动力/牌堆判定） */
		exploreSpots(): { q: number; r: number }[] {
			if (this.phase !== "play" || this.pendingChoice || this.pendingPick) return [];
			if (this.tacticOffer.length || this.dummyShowcase || this.usedActions) return [];
			if (!this.tileDeck.length) return [];
			const here = this.hexes.find((h) => h.id === this.heroHex);
			if (!here) return [];
			return exploreCenters(here, new Set(this.hexes.map((h) => h.id)));
		},
		canExploreNow(): boolean {
			return this.move >= 2 && this.exploreSpots.length > 0;
		},
		/** 地图上渲染的虚线板块候选 */
		exploreGhosts(): { q: number; r: number; tileId: string; affordable: boolean }[] {
			const spots = this.exploreSpots;
			if (!spots.length) return [];
			const tileId = this.tileDeck[0] ?? "";
			const affordable = this.move >= 2;
			return spots.map((c) => ({ q: c.q, r: c.r, tileId, affordable }));
		},
	},
	actions: {
		note(text: string) {
			this.log.push(`R${this.round}·${this.timeOfDay === "day" ? "昼" : "夜"}｜${text}`);
			if (this.log.length > 90) this.log.splice(0, this.log.length - 90);
		},
		frame() {
			if (this.replayMode) return;
			this.wounds = this.hand.filter((id) => id === "wound").length;
			this.replayFrames.push(this.snapshot);
			if (this.replayFrames.length > 160) this.replayFrames.shift();
		},
		/** 当前行动上下文：非战斗 / 远程 / 格挡 / 攻击 */
		currentCtx(): Ctx | null {
			if (this.phase === "play") return "outside";
			if (this.phase === "combat" && this.combat) return this.combat.phase;
			return null;
		},
		/* ---------------- 魔力 / 资源 ---------------- */
		hasMana(color: ManaColor): boolean {
			if (this.infiniteMana.includes(color) || this.infiniteMana.includes("gold")) return true;
			return this.mana[color] > 0 || (color !== "gold" && this.mana.gold > 0);
		},
		spendMana(color: ManaColor): boolean {
			if (this.mana[color] > 0) {
				this.mana[color] -= 1;
				return true;
			}
			if (this.infiniteMana.includes(color)) return true;
			if (color !== "gold") {
				if (this.mana.gold > 0) {
					this.mana.gold -= 1;
					return true;
				}
				if (this.infiniteMana.includes("gold")) return true;
			}
			return false;
		},
		draw(n: number) {
			for (let i = 0; i < n; i++) {
				if (this.hand.length >= this.handLimit + 6) break;
				if (!this.drawPile.length) {
					if (!this.discardPile.length) break;
					// 战术「漫漫长夜」：本黑夜一次，牌库抽空时弃牌堆洗混并随机 3 张放回牌库
					if (this.tacticPlayer === "night-2" && !this.tacticLongNight) {
						this.tacticLongNight = true;
						const sh = shuffle(this.discardPile);
						this.drawPile = sh.slice(0, 3);
						this.discardPile = sh.slice(3);
						this.note("战术「漫漫长夜」：牌库抽空，弃牌堆洗混并随机 3 张放回牌库。");
					} else {
						this.drawPile = shuffle(this.discardPile);
						this.discardPile = [];
					}
				}
				const card = this.drawPile.pop();
				if (card) this.hand.push(card);
			}
		},
		/** 治疗：弃掉手牌中至多 n 张创伤卡并回复生命，返回实际治疗数 */
		healWounds(n: number): number {
			let healed = 0;
			while (healed < n) {
				const idx = this.hand.indexOf("wound");
				if (idx < 0) break;
				this.hand.splice(idx, 1);
				healed += 1;
			}
			if (healed) this.life = Math.min(this.maxLife, this.life + healed);
			this.wounds = this.hand.filter((id) => id === "wound").length;
			return healed;
		},
		start(heroId: string) {
			const hero = HERO_BY_ID[heroId];
			if (!hero) return;
			this.replayMode = false;
			this.replayFrames = [];
			this.replayIndex = 0;
			this.phase = "play";
			this.round = 1;
			this.timeOfDay = "day";
			this.turn = 1;
			this.heroId = hero.id;
			this.heroName = hero.name;
			this.maxLife = hero.stats.life;
			this.life = hero.stats.life;
			this.armor = hero.stats.armor;
			this.wounds = 0;
			this.level = 1;
			this.xp = 0;
			this.fame = 0;
			this.reputation = 0;
			this.handLimit = hero.stats.hand;
			this.artifacts = [];
			this.usedArtifacts = [];
			this.units = [];
			this.command = 1;
			this.unitOffer = [];
			this.skills = [];
			const opening = setupMap();
			this.hexes = opening.hexes;
			this.heroHex = "0,0";
			this.tileDeck = opening.deck;
			this.tilesRevealed = INITIAL_REVEALED;
			this.combat = null;
			this.offer = [];
			this.offerReason = "";
			this.pendingChoice = null;
			this.pendingPick = null;
			this.outcome = undefined;
			this.recorded = false;
			this.drawPile = shuffle(buildStartingDeck(hero.specialCards[0] ?? "battle-versatility"));
			this.discardPile = [];
			this.hand = [];
			this.log = [];
			this.usedTactics = [];
			this.tacticExtraTurn = false;
			this.tacticPlanBonus = 0;
			this.tacticLongNight = false;
			this.tacticMindUsed = false;
			this.tacticStack = [];
			this.tacticStored = false;
			this.dummyShowcase = null;
			this.tacticHeldDie = null;
			this.sourcePending = 0;
			this.sourceHeld = [];
			this.sourceTaken = false;
			this.sourceTakes = 0;
			this.extraSourceTake = 0;
			this.sourceRerollUsed = false;
			this.manaSource = [];
			this.resetTurnFlags();
			// 虚拟玩家：随机一位未选英雄 + 3 颗魔晶
			const others = HEROES.filter((h) => h.id !== hero.id);
			const dh = others[Math.floor(Math.random() * others.length)] ?? hero;
			this.dummyHeroId = dh.id;
			this.dummyHeroName = dh.name;
			this.dummyPortrait = dh.portrait;
			const crystals = EMPTY_CRYSTALS();
			const pool: CrystalColor[] = [];
			const pushColor = (c: CrystalColor, w: number) => {
				for (let i = 0; i < Math.max(0, w); i++) pool.push(c);
			};
			pushColor("red", dh.stats.fire);
			pushColor("blue", dh.stats.ice);
			pushColor("green", dh.stats.green);
			pushColor("white", dh.stats.gold + 1);
			for (let k = 0; k < 3; k++) {
				const pick = pool.length ? pool[Math.floor(Math.random() * pool.length)]! : "white";
				crystals[pick] += 1;
			}
			this.dummyCrystals = crystals;
			this.note(`「${hero.name}」踏入荒原——${CURRENT_SCENARIO.name}：${CURRENT_SCENARIO.goal}。`);
			this.beginRound();
			this.frame();
		},
		resetTurnFlags() {
			this.moveBonusNext = 0;
			this.moveBonusAll = 0;
			this.swampCost1 = false;
			this.waterPassable = false;
			this.influenceBlock = "";
			this.harvestMode = 0;
			this.retained = [];
			this.recruitBonus = false;
			this.recruitDiscount = 0;
			this.moveDiscountNext = 0;
			this.moveDiscountAll = 0;
			this.terrainDiscount = 0;
			this.waterFree = false;
			this.firstAttackAmt = 0;
			this.firstBlockAmt = 0;
			this.attackBoostLeft = 0;
			this.attackBoostAmt = 0;
			this.woundCleanup = false;
			this.woundsThisTurn = 0;
			this.blockedThisTurn = 0;
			this.spentCrystals = EMPTY_CRYSTALS();
			this.refundCrystalsActive = false;
			this.recycle = null;
			this.killFameBonus = 0;
			this.doublePhysicalAttack = false;
			this.stripPhysicalResist = false;
			this.infiniteMana = [];
		},
		/** 回合开始：基础魔力、取魔源次数、抽牌、清空每回合标记 */
		beginTurn() {
			const hero = this.hero;
			this.move = hero.stats.move;
			this.influence = 0;
			this.usedSkills = [];
			this.usedActions = false;
			this.usedArtifacts = [];
			this.resetTurnFlags();
			this.mana = EMPTY_MANA();
			// 英雄基础魔力（沿用站点既有数值）
			this.mana.red = hero.stats.fire;
			this.mana.blue = hero.stats.ice;
			this.mana.green = hero.stats.green;
			this.mana.gold = hero.stats.gold;
			this.mana.white += 1;
			if (MANA_COLORS.every((c) => this.mana[c] === 0)) this.mana.gold = 1;
			this.sourceTaken = false;
			this.sourceTakes = 0;
			this.extraSourceTake = 0;
			this.sourceRerollUsed = false;
			// 战术：手牌上限加成（周密计划）
			const bonusHand = this.tacticPlanBonus;
			this.tacticPlanBonus = 0;
			// 手牌上限包含创伤卡：按现有手牌数补牌
			this.draw(Math.max(0, this.handLimit + bonusHand - this.hand.length));
			this.actionText = `打出行动卡累积移动/影响力，点击相邻格移动；踏足边缘可花 2 移动力探索新板块。目标：${CURRENT_SCENARIO.goal}。`;
			this.wounds = this.hand.filter((id) => id === "wound").length;
			// 战术「午夜冥想」：本黑夜一次，回合开始前可将至多 5 张手牌洗回牌库再抽等量
			if (this.tacticPlayer === "night-4" && !this.tacticMindUsed && this.hand.length > 0) {
				this.pendingPick = { kind: "tactic-discard", mode: "night-4", max: 5 };
				this.note("战术「午夜冥想」：可将至多 5 张手牌洗回牌库，再抽等量（本黑夜一次）。");
			} else if (
				this.tacticPlayer === "night-6" &&
				!this.tacticStored &&
				(this.drawPile.length > 0 || this.tacticStack.length > 0)
			) {
				// 战术「积蓄力量」：每回合开始时选择扣牌或翻面取回
				this.pendingPick = { kind: "tactic-stack", count: this.tacticStack.length };
			}
		},
		/** 新一轮开始（白昼 / 黑夜交替）：布置虚拟玩家牌库并进入战术牌选择 */
		beginRound() {
			this.timeOfDay = this.round % 2 === 1 ? "day" : "night";
			this.turn = 1;
			this.hand = [];
			this.combat = null;
			this.pendingChoice = null;
			this.pendingPick = null;
			this.offer = [];
			this.offerReason = "";
			this.tacticPlayer = "";
			this.tacticDummy = "";
			this.tacticExtraTurn = false;
			this.tacticPlanBonus = 0;
			this.tacticLongNight = false;
			this.tacticMindUsed = false;
			this.tacticStack = [];
			this.tacticStored = false;
			this.dummyDeclared = false;
			this.tacticHeldDie = null;
			this.sourceTaken = false;
			this.sourceTakes = 0;
			this.extraSourceTake = 0;
			this.sourceRerollUsed = false;
			this.sourcePending = 0;
			this.sourceHeld = [];
			this.manaSource = rollSourceDice(3);
			for (const u of this.units) {
				u.ready = true;
				u.wounded = false;
			}
			this.unitOffer = shuffle(UNITS).slice(0, 3).map((u) => u.id);
			this.dummyDeck = shuffle(
				buildStartingDeck(HERO_BY_ID[this.dummyHeroId]?.specialCards[0] ?? "battle-versatility"),
			);
			this.dummyDiscard = [];
			const avail = tacticsForSide(this.timeOfDay).filter((t) => !this.usedTactics.includes(t.id));
			this.tacticOffer = avail.map((t) => t.id);
			if (!this.tacticOffer.length) {
				this.beginTurn();
				return;
			}
			this.actionText = `第 ${this.round} 轮（${this.timeOfDay === "day" ? "白昼" : "黑夜"}）：选择一张战术牌。`;
		},
		/** 选择战术牌：玩家先选，虚拟玩家从剩余牌中随机取一张；两张本局移除 */
		chooseTactic(tacticId: string) {
			if (this.replayMode || this.phase !== "play" || this.dummyShowcase) return;
			if (!this.tacticOffer.includes(tacticId)) return;
			const side = this.timeOfDay;
			const others = this.tacticOffer.filter((id) => id !== tacticId);
			this.tacticOffer = [];
			this.tacticPlayer = tacticId;
			this.usedTactics.push(tacticId);
			if (others.length) {
				const pick = others[Math.floor(Math.random() * others.length)]!;
				this.tacticDummy = pick;
				this.usedTactics.push(pick);
			}
			const me = TACTIC_BY_ID[tacticId];
			const dt = this.tacticDummy ? TACTIC_BY_ID[this.tacticDummy] : undefined;
			this.note(
				`选择${side === "day" ? "白昼" : "黑夜"}战术「${me?.name}」（编号 ${me?.order}）` +
					(dt ? `；虚拟玩家取得「${dt.name}」（编号 ${dt.order}）` : ""),
				);
			this.beginTurn();
			if (tacticId === "day-5") {
				this.draw(2);
				this.note("战术「完美开端」：立即抽 2 张牌。");
			} else if (tacticId === "day-2") {
				this.pendingPick = { kind: "tactic-discard", mode: "day-2", max: 3 };
				this.note("战术「三思后行」：可从手牌弃掉至多 3 张牌，再抽等量，随后将弃牌堆洗回牌库。");
			} else if (tacticId === "night-5" && this.drawPile.length) {
				this.pendingPick = { kind: "tactic-search" };
				this.note("战术「万全准备」：从牌库中搜寻 1 张牌加入手牌。");
			} else if (tacticId === "day-3") {
				const idx = this.manaSource.findIndex((d) => BASIC_FACES.includes(d.face));
				let held: ManaColor;
				if (idx >= 0) {
					const [die] = this.manaSource.splice(idx, 1);
					held = die!.face as ManaColor;
				} else {
					held = BASIC_FACES[Math.floor(Math.random() * BASIC_FACES.length)] as ManaColor;
				}
				this.tacticHeldDie = held;
				this.note(`战术「魔力窃取」：从魔力源取走一颗${MANA_FACE_LABEL[held]}魔力骰子备用。`);
			}
			if (dt && me && dt.order < me.order) {
				this.actionText = `虚拟玩家（编号 ${dt.order}）先手行动，随后轮到你。`;
				this.note(`虚拟玩家编号更小（${dt.order} < ${me.order}），先手行动。`);
				this.dummyTurn();
			}
			this.actionText = `第 ${this.round} 轮 · ${side === "day" ? "白昼" : "黑夜"}：战术「${me?.name}」生效。`;
			this.frame();
		},
		/** 虚拟玩家回合：弃 3 张，若最后一张的颜色与自己魔晶同色则追加弃牌；牌库空则宣告本轮结束 */
		dummyTurn(): "continue" | "end" {
			if (!this.dummyDeck.length) {
				this.dummyDeclared = true;
				this.note("虚拟玩家宣告本轮结束。");
				this.dummyShowcase = {
					heroName: this.dummyHeroName,
					portrait: this.dummyPortrait,
					tacticName: this.tacticDummy ? TACTIC_BY_ID[this.tacticDummy]?.name ?? "" : "",
					tacticOrder: this.tacticDummy ? TACTIC_BY_ID[this.tacticDummy]?.order ?? 0 : 0,
					cards: [],
					extra: 0,
					deckBefore: 0,
					deckAfter: 0,
					declared: true,
				};
				return "end";
			}
			const before = this.dummyDeck.length;
			const cards: string[] = [];
			for (let i = 0; i < 3; i++) {
				const c = this.dummyDeck.pop();
				if (!c) break;
				this.dummyDiscard.push(c);
				cards.push(c);
			}
			const last = cards[cards.length - 1];
			const color = last ? cardOf(last)?.crystal : undefined;
			let extra = 0;
			if (color && this.dummyCrystals[color] > 0) {
				extra = this.dummyCrystals[color];
				for (let i = 0; i < extra; i++) {
					const c = this.dummyDeck.pop();
					if (!c) break;
					this.dummyDiscard.push(c);
					cards.push(c);
				}
			}
			const extraShown = cards.length - Math.min(3, before);
			this.dummyShowcase = {
				heroName: this.dummyHeroName,
				portrait: this.dummyPortrait,
				tacticName: this.tacticDummy ? TACTIC_BY_ID[this.tacticDummy]?.name ?? "" : "",
				tacticOrder: this.tacticDummy ? TACTIC_BY_ID[this.tacticDummy]?.order ?? 0 : 0,
				cards,
				extra: extraShown,
				extraColor: extraShown ? color : undefined,
				deckBefore: before,
				deckAfter: this.dummyDeck.length,
				declared: false,
			};
			this.note(
				`虚拟玩家回合：弃 ${cards.length} 张牌${extraShown ? `（含${CRYSTAL_LABEL[color!]}晶追加 ${extraShown}）` : ""}，牌库剩 ${this.dummyDeck.length} 张。`,
			);
			if (!this.dummyDeck.length) this.note("虚拟玩家牌库已空，下回合将宣告本轮结束。");
			return "continue";
		},
		dismissDummyShowcase() {
			if (!this.dummyShowcase) return;
			this.dummyShowcase = null;
			this.frame();
		},
		/** 回合结束时：把本回合取用的魔力源骰子重掷并放回 */
		returnSourceDice() {
			const pending = this.sourcePending;
			this.sourcePending = 0;
			for (let i = 0; i < pending; i++) {
				this.manaSource.push({ id: dieSeq++, face: rollFace() });
			}
			for (const color of this.sourceHeld) {
				this.manaSource.push({ id: dieSeq++, face: color });
			}
			this.sourceHeld = [];
			this.sourceTaken = false;
			this.sourceTakes = 0;
			this.extraSourceTake = 0;
			this.sourceRerollUsed = false;
		},
		/** 取用魔力源骰子（每回合限 1 颗；魔力汲取可额外增加次数；枯竭骰子不可用） */
		takeSourceDie(dieId: number) {
			if (this.replayMode || this.phase !== "play" || this.pendingChoice || this.pendingPick || this.tacticOffer.length || this.dummyShowcase) return;
			const limit = 1 + this.extraSourceTake;
			if (this.sourceTakes >= limit) {
				this.actionText = "本回合已取完可用次数（每回合 1 颗，魔力汲取可 +1）。";
				return;
			}
			const idx = this.manaSource.findIndex((d) => d.id === dieId);
			if (idx < 0) return;
			const die = this.manaSource[idx]!;
			if (isDieDepleted(die.face, this.timeOfDay)) {
				this.actionText = `该骰子已枯竭（${this.timeOfDay === "day" ? "白昼黑色" : "黑夜金色"}），无法取用。`;
				return;
			}
			this.manaSource.splice(idx, 1);
			this.sourceTaken = true;
			this.sourceTakes += 1;
			this.sourcePending += 1;
			if (BASIC_FACES.includes(die.face)) {
				this.mana[die.face as ManaColor] += 1;
				this.note(`从魔力源取用${MANA_FACE_LABEL[die.face]}骰子：获得 1 点${MANA_FACE_LABEL[die.face]}魔力。`);
			} else {
				this.mana.gold += 1;
				this.note(`从魔力源取用${MANA_FACE_LABEL[die.face]}骰子：获得 1 点万能魔力。`);
			}
			this.actionText = `已取用魔力源${MANA_FACE_LABEL[die.face]}骰子，回合结束时重掷放回。`;
			this.frame();
		},
		useTacticHeldDie() {
			if (this.replayMode || this.phase !== "play" || this.pendingChoice || this.pendingPick || this.tacticOffer.length || this.dummyShowcase) return;
			const held = this.tacticHeldDie;
			if (!held) return;
			this.tacticHeldDie = null;
			this.mana[held] += 1;
			this.sourcePending += 1;
			this.note(`战术「魔力窃取」：使用所持${MANA_FACE_LABEL[held]}骰子，获得 1 点${MANA_FACE_LABEL[held]}魔力。`);
			this.actionText = `已使用战术所持的${MANA_FACE_LABEL[held]}魔力，回合结束时骰子重掷放回魔力源。`;
			this.frame();
		},
		useTacticReroll(ids: number[]) {
			if (this.replayMode || this.phase !== "play" || this.pendingChoice || this.pendingPick || this.tacticOffer.length || this.dummyShowcase) return;
			if (this.tacticPlayer !== "night-3") return;
			if (this.sourceRerollUsed) {
				this.actionText = "本回合已使用过战术「魔力搜寻」。";
				return;
			}
			if (this.sourceTaken) {
				this.actionText = "取用魔力源骰子之前才能重掷（魔力搜寻）。";
				return;
			}
			const picked = this.manaSource.filter((d) => ids.includes(d.id));
			const goldIds = this.manaSource.filter((d) => d.face === "gold").map((d) => d.id);
			if (!picked.length) {
				this.actionText = "请至少选择 1 颗要重掷的骰子。";
				return;
			}
			if (picked.length > 2) {
				this.actionText = "战术「魔力搜寻」每回合最多重掷 2 颗骰子。";
				return;
			}
			if (goldIds.length && picked.some((d) => d.face !== "gold")) {
				this.actionText = "魔力源中有金色骰子时，只能选择金色骰子重掷。";
				return;
			}
			for (const d of picked) d.face = rollFace();
			this.sourceRerollUsed = true;
			this.note(`战术「魔力搜寻」：重掷魔力源 ${picked.length} 颗骰子。`);
			this.actionText = `已重掷魔力源 ${picked.length} 颗骰子。`;
			this.frame();
		},
		endRound() {
			if (this.round >= CURRENT_SCENARIO.rounds) {
				this.finish("lose", `${CURRENT_SCENARIO.rounds} 轮结束，未能进入古城。`);
				return;
			}
			this.round += 1;
			this.beginRound();
		},
		/** 发动英雄起始技能（每回合一次；战斗中的攻/挡仅能在对应阶段生效） */
		useSkill(skillId: string) {
			if (this.replayMode || (this.phase !== "play" && this.phase !== "combat")) return;
			if (this.pendingChoice || this.pendingPick || this.tacticOffer.length || this.dummyShowcase) return;
			const skill = this.hero.skills.find((s) => s.id === skillId);
			if (!skill || this.usedSkills.includes(skillId)) return;
			if (skill.only && skill.only !== this.timeOfDay) {
				this.actionText = `「${skill.name}」仅可在${skill.only === "day" ? "白天" : "黑夜"}发动。`;
				return;
			}
			const b = skill.bonus ?? {};
			const ctx = this.currentCtx();
			let applied = false;
			if (ctx === "outside") {
				if (b.move) {
					this.move += b.move;
					applied = true;
				}
				if (b.influence) {
					this.influence += b.influence;
					applied = true;
				}
			} else if (ctx === "block" && this.combat) {
				const blk = (b.block ?? 0) + (b.iceAttack ?? 0);
				if (blk > 0) {
					this.combat.blockPool.push({ element: "physical", amount: blk });
					applied = true;
				}
			} else if (ctx === "attack" && this.combat) {
				const atk = (b.attack ?? 0) + (b.fireAttack ?? 0) + (b.iceAttack ?? 0);
				if (atk > 0) {
					this.combat.attackPool.push({ kind: "melee", element: b.fireAttack ? "fire" : "physical", amount: atk });
					applied = true;
				}
			}
			if (!applied) {
				this.actionText = `「${skill.name}」在当前阶段无法生效。`;
				return;
			}
			this.usedSkills.push(skillId);
			this.note(`发动技能「${skill.name}」。`);
			this.actionText = `已发动「${skill.name}」。`;
			this.frame();
		},
		/* ---------------- 卡牌 / 效果 ---------------- */
		attackUsable(part: AttackPart, ctx: Ctx, enemyId?: string): boolean {
			if (ctx === "ranged") {
				const enemy = enemyId ? ENEMY_BY_ID[enemyId] : undefined;
				const fort = enemy?.fortified ?? 0;
				if (fort >= 2) return false;
				if (part.kind === "melee") return false;
				if (fort === 1 && part.kind === "ranged") return false;
				return true;
			}
			if (ctx === "attack") return true;
			return false;
		},
		/** 按当前上下文裁剪效果：战斗外去掉攻/挡，远程阶段仅留远程/攻城攻击，格挡阶段仅留格挡，攻击阶段仅留攻击 */
		sanitizeEffect(eff: CardEffect, ctxOverride?: Ctx): CardEffect | null {
			const ctx = ctxOverride ?? this.currentCtx();
			if (!ctx) return null;
			const enemyId = this.combat?.enemyId;
			const out: CardEffect = {};
			if (eff.choice?.length) {
				const opts: CardOption[] = [];
				for (const o of eff.choice) {
					const se = this.sanitizeEffect(o.effect, ctx);
					if (se) opts.push({ ...o, effect: se });
				}
				if (opts.length) out.choice = opts;
			}
			if (ctx === "outside") {
				if (eff.move) out.move = eff.move;
				if (eff.influence) out.influence = eff.influence;
				if (eff.reputation) out.reputation = eff.reputation;
				if (eff.fame) out.fame = eff.fame;
				if (eff.draw) out.draw = eff.draw;
				if (eff.heal) out.heal = eff.heal;
				if (eff.crystal) out.crystal = eff.crystal;
				if (eff.mana) out.mana = eff.mana;
				if (eff.interactionFame) out.interactionFame = eff.interactionFame;
				if (eff.interactionReputation) out.interactionReputation = eff.interactionReputation;
				if (eff.swampCost1) out.swampCost1 = true;
				if (eff.waterPassable) out.waterPassable = true;
				if (eff.influenceAsBlock) out.influenceAsBlock = eff.influenceAsBlock;
				if (eff.moveBonusNext) out.moveBonusNext = eff.moveBonusNext;
				if (eff.moveBonusAll) out.moveBonusAll = eff.moveBonusAll;
				if (eff.harvest) out.harvest = eff.harvest;
				if (eff.retain) out.retain = eff.retain;
				if (eff.unyielding) out.unyielding = eff.unyielding;
				if (eff.recruitBonus) out.recruitBonus = true;
				if (eff.readyUnits) out.readyUnits = true;
				if (eff.advancedOffer) out.advancedOffer = true;
				if (eff.readyOne) out.readyOne = true;
				if (eff.moveDiscountNext) out.moveDiscountNext = eff.moveDiscountNext;
				if (eff.moveDiscountAll) out.moveDiscountAll = eff.moveDiscountAll;
				if (eff.terrainDiscount) out.terrainDiscount = eff.terrainDiscount;
				if (eff.waterFree) out.waterFree = true;
				if (eff.firstAttackNext) out.firstAttackNext = eff.firstAttackNext;
				if (eff.firstBlockNext) out.firstBlockNext = eff.firstBlockNext;
				if (eff.recruitDiscount) out.recruitDiscount = eff.recruitDiscount;
				if (eff.takeWound) out.takeWound = eff.takeWound;
				if (eff.manaAny) out.manaAny = eff.manaAny;
				if (eff.crystalForMana) out.crystalForMana = true;
				if (eff.recycle) out.recycle = eff.recycle;
				if (eff.salvage) out.salvage = eff.salvage;
				if (eff.crystalChoose) out.crystalChoose = eff.crystalChoose;
				if (eff.crystalOwned) out.crystalOwned = true;
				if (eff.refundCrystals) out.refundCrystals = true;
				if (eff.special && OUTSIDE_SPECIALS.has(eff.special)) out.special = eff.special;
			} else {
				const attacks = eff.attacks?.filter((p) => this.attackUsable(p, ctx, enemyId));
				if (attacks?.length) out.attacks = attacks;
				if (ctx === "block" && eff.blocks?.length) out.blocks = eff.blocks;
				const combatPayload = !!(out.attacks?.length || out.blocks?.length || out.choice?.length);
				if (combatPayload) {
					if (eff.unyielding) out.unyielding = eff.unyielding;
					if (eff.special === "improvise") out.special = eff.special;
					if (eff.special === "cold-toughness" && ctx === "block") out.special = eff.special;
					if (eff.special === "terrain-block" && ctx === "block") out.special = eff.special;
					if (eff.special === "axe-discard" && (ctx === "ranged" || ctx === "attack")) out.special = eff.special;
					if (eff.reduceEnemyArmor) out.reduceEnemyArmor = eff.reduceEnemyArmor;
				}
				if (eff.reduceEnemyAttack) out.reduceEnemyAttack = eff.reduceEnemyAttack;
				if (eff.combatWoundCleanup) out.combatWoundCleanup = true;
				if (eff.attackBoostNext) out.attackBoostNext = eff.attackBoostNext;
				if (eff.firstAttackNext) out.firstAttackNext = eff.firstAttackNext;
				if (eff.firstBlockNext) out.firstBlockNext = eff.firstBlockNext;
				if (eff.crystal) out.crystal = eff.crystal;
				if (eff.mana) out.mana = eff.mana;
				if (eff.takeWound) out.takeWound = eff.takeWound;
				if (eff.manaAny) out.manaAny = eff.manaAny;
				if (eff.crystalForMana) out.crystalForMana = true;
				if (eff.salvage) out.salvage = eff.salvage;
				if (eff.crystalChoose) out.crystalChoose = eff.crystalChoose;
				if (eff.crystalOwned) out.crystalOwned = true;
				if (eff.refundCrystals) out.refundCrystals = true;
				if (eff.blockedAttackPer) out.blockedAttackPer = eff.blockedAttackPer;
				if (eff.killFameBonus) out.killFameBonus = eff.killFameBonus;
				if (eff.doublePhysicalAttack) out.doublePhysicalAttack = true;
				if (eff.stripPhysicalResist) out.stripPhysicalResist = true;
				if (eff.special === "justice-sword" && ctx === "attack") out.special = eff.special;
				if (eff.special === "justice-sword-strong" && (ctx === "ranged" || ctx === "attack")) out.special = eff.special;
			}
			if (out.choice && out.choice.length) {
				// 若剩余选项唯一且没有其他内容，直接收敛为单选项也可，但保留弹窗由玩家确认
			} else {
				delete out.choice;
			}
			return hasAnyEffect(out) ? out : null;
		},
		/** 横置打出：非战斗时 移动/影响力 +1；格挡阶段 格挡 +1；攻击阶段 攻击 +1（近战物理） */
		playSideways(cardId: string, mode: SidewaysMode) {
			if (this.replayMode || (this.phase !== "play" && this.phase !== "combat")) return;
			if (this.pendingChoice || this.pendingPick || this.tacticOffer.length || this.dummyShowcase) return;
			const ctx = this.currentCtx();
			if (!ctx) return;
			if (ctx === "outside" && mode !== "move" && mode !== "influence") {
				this.actionText = "攻击/格挡横置只能在战斗的对应阶段使用。";
				return;
			}
			if (ctx === "ranged") {
				this.actionText = "远程/攻城阶段不能横置出牌。";
				return;
			}
			if (ctx === "block" && mode !== "block") {
				this.actionText = "格挡阶段只能横置为格挡 +1。";
				return;
			}
			if (ctx === "attack" && mode !== "attack") {
				this.actionText = "攻击阶段只能横置为攻击 +1。";
				return;
			}
			if (cardId === "wound") {
				this.actionText = "创伤卡无法打出，占据手牌上限。";
				return;
			}
			const index = this.hand.indexOf(cardId);
			if (index < 0) return;
			const card = cardOf(cardId);
			if (!card) return;
			this.hand.splice(index, 1);
			this.discardPile.push(cardId);
			if (ctx === "block" && this.combat) {
				this.combat.blockPool.push({ element: "physical", amount: 1 });
			} else if (ctx === "attack" && this.combat) {
				let amt = 1;
				if (this.attackBoostLeft > 0 && this.attackBoostAmt > 0) {
					amt += this.attackBoostAmt;
					this.attackBoostLeft -= 1;
					this.note(`战怒：横置攻击 +${this.attackBoostAmt}（剩余生效 ${this.attackBoostLeft} 张）。`);
				}
				this.combat.attackPool.push({ kind: "melee", element: "physical", amount: amt });
			} else if (mode === "move") {
				this.gainMove(1, { useNextBonus: true, bonus: 0 });
			} else if (mode === "influence") {
				this.influence += 1;
			}
			const label = SIDEWAYS_LABEL[mode];
			this.note(`横置「${card.name}」：${label} +1。`);
			this.actionText = `横置「${card.name}」：${label} +1。`;
			this.frame();
		},
		/** 增加移动力，并结算永不止步的移动加成 */
		gainMove(base: number, opts: { useNextBonus: boolean; bonus?: number }) {
			if (base <= 0) {
				if (opts.bonus) this.move += opts.bonus;
				return;
			}
			let gain = base + (opts.bonus ?? 0);
			gain += this.moveBonusAll;
			if (opts.useNextBonus && this.moveBonusNext > 0) {
				gain += this.moveBonusNext;
				this.moveBonusNext = 0;
			}
			this.move += gain;
		},
		/** 打出行动卡；enhanced=true 需要消耗对应魔晶或魔力 */
		playCard(cardId: string, enhanced = false) {
			if (this.replayMode || (this.phase !== "play" && this.phase !== "combat")) return;
			if (this.pendingChoice || this.pendingPick || this.tacticOffer.length || this.dummyShowcase) return;
			if (cardId === "wound") {
				this.actionText = "创伤卡无法打出，占据手牌上限。";
				return;
			}
			const index = this.hand.indexOf(cardId);
			if (index < 0) return;
			const card = cardOf(cardId);
			if (!card) return;
			const rawEff = enhanced ? card.enhanced : card.effect;
			if (!rawEff) return;
			const san = this.sanitizeEffect(rawEff);
			const ctx = this.currentCtx();
			if (!san || !ctx) {
				this.actionText = ctx === "ranged"
					? "远程/攻城阶段只能使用远程/攻城攻击。"
					: ctx === "block"
						? "格挡阶段只能使用格挡效果。"
						: ctx === "attack"
							? "攻击阶段只能使用攻击效果。"
							: "战斗之外无法使用攻击/格挡效果（可横置为移动或影响力）。";
				return;
			}
			// 额外前置校验
			if (san.special === "concentration" || san.special === "combo2") {
				const hasPair = this.hand.some((id, i) => i !== index && !!cardOf(id)?.enhanced);
				if (!hasPair) {
					this.actionText = "手牌中没有可配合的行动牌（需另一张有强化效果的牌）。";
					return;
				}
			}
			if (san.special === "improvise" && this.hand.filter((_, i) => i !== index).length === 0) {
				this.actionText = "需要弃掉另一张手牌才能打出「随机应变」。";
				return;
			}
			// 支付费用：
			// - 法术：基础需 1 点对应颜色魔力；强化仅黑夜可用，需对应颜色魔力 + 1 点黑/万能魔力
			// - 行动牌强化：对应魔晶 → 对应魔力 → 金魔力/无限
			const c = card.crystal;
			let paidFrom: "crystal" | "mana" | "" = "";
			if (card.kind === "spell") {
				if (!c) return;
				if (enhanced) {
					if (this.timeOfDay !== "night") {
						this.actionText = "法术强化只能在黑夜施放（额外支付 1 点黑 / 万能魔力）。";
						return;
					}
					if (!this.spellStrongCastable(c)) {
						this.actionText = `强化法术需要 1 点${CRYSTAL_LABEL[c]}魔力 + 1 点黑 / 万能魔力。`;
						return;
					}
					this.spendMana(c);
					this.spendMana("gold");
					paidFrom = "mana";
				} else {
					if (!this.spellCastable(c)) {
						this.actionText = `施放法术需要支付 1 点${CRYSTAL_LABEL[c]}魔力（魔晶不能代替施放）。`;
						return;
					}
					this.spendMana(c);
					paidFrom = "mana";
				}
			} else if (enhanced) {
				if (!c) return;
				if (this.crystals[c] > 0) {
					this.crystals[c] -= 1;
					this.spentCrystals[c] += 1;
					paidFrom = "crystal";
				} else if (this.spendMana(c)) {
					paidFrom = "mana";
				} else {
					this.actionText = `缺少${CRYSTAL_LABEL[c]}魔晶或对应魔力，无法强化。`;
					return;
				}
			}
			// 多选一：若当前上下文只筛出唯一选项，自动选择
			this.hand.splice(index, 1);
			this.discardPile.push(cardId);
			this.note(`${card.kind === "spell" ? "施放法术" : "打出"}「${card.name}」${enhanced ? "（强化）" : ""}${paidFrom === "crystal" ? "·耗魔晶" : paidFrom === "mana" ? "·耗魔力" : ""}。`);
			this.actionText = `打出「${card.name}」。`;
			if (san.choice?.length === 1) {
				const only = san.choice[0]!;
				const rest = { ...san };
				delete rest.choice;
				this.applyEffect(rest, 0, cardId);
				this.applyOption(only, 0, card.name, cardId);
				this.frame();
				return;
			}
			this.applyEffect(san, 0, cardId);
			this.frame();
		},
		/** 结算多选一的选项（含支付选项费用） */
		applyOption(option: CardOption, bonus: number, cardName: string, cardId = "") {
			if (option.payMana) {
				if (!this.spendMana(option.payMana)) {
					this.actionText = `缺少${MANA_FACE_LABEL[option.payMana]}魔力，无法选择该选项。`;
					return false;
				}
			}
			if (option.takeWound) {
				for (let i = 0; i < option.takeWound; i++) this.hand.push("wound");
				this.life = Math.max(0, this.life - option.takeWound);
				this.wounds = this.hand.filter((id) => id === "wound").length;
				this.note(`受到 ${option.takeWound} 张创伤卡。`);
			}
			this.applyEffect(option.effect, bonus, cardId);
			this.note(`「${cardName}」选择：${option.label}。`);
			this.actionText = `「${cardName}」：${option.label}。`;
			return true;
		},
		resolveChoice(index: number) {
			const pending = this.pendingChoice;
			if (!pending) return;
			const option = pending.options[index];
			if (!option) return;
			// 预先校验费用，不足时不关闭弹窗
			if (option.payMana && !this.hasMana(option.payMana)) {
				this.actionText = `缺少${MANA_FACE_LABEL[option.payMana]}魔力，无法选择该选项。`;
				return;
			}
			this.pendingChoice = null;
			this.applyOption(option, pending.bonus ?? 0, pending.cardName);
			this.frame();
		},
		/**
		 * 应用（已按上下文裁剪过的）效果。
		 * bonus 用于全神贯注 +3、不屈不挠弃牌加成等，加到移动/影响力/攻击/格挡上。
		 */
		applyEffect(eff: CardEffect, bonus = 0, cardId = "") {
			const ctx = this.currentCtx();
			// 前置流程型特殊效果
			if (eff.special === "improvise") {
				if (cardId) this.pendingPick = { kind: "improvise", cardId, enhanced: bonus === 1 };
				return;
			}
			if (eff.unyielding) {
				if (cardId) this.pendingPick = { kind: "unyielding", cardId, enhanced: eff.unyielding === "strong" };
				return;
			}
			// 多选一：先结算固定部分，再让玩家选择
			const hasChoice = !!eff.choice?.length;
			if (hasChoice) {
				this.pendingChoice = {
					cardName: cardId ? cardOf(cardId)?.name ?? "" : "",
					options: eff.choice!,
					bonus,
				};
			}
			const base = { ...eff };
			delete base.choice;
			if (base.takeWound) {
				for (let i = 0; i < base.takeWound; i++) this.hand.push("wound");
				this.life = Math.max(0, this.life - base.takeWound);
				this.woundsThisTurn += base.takeWound;
				this.wounds = this.hand.filter((id) => id === "wound").length;
				this.note(`自身承受 ${base.takeWound} 张创伤卡。`);
				if (this.life <= 0) {
					this.finish("lose", "生命归零，倒在荒原之上。");
					return;
				}
			}
			if (base.retain && cardId) {
				this.retained.push({ id: cardId, allowWound: base.retain === "strong" });
			}
			if (base.recycle && cardId) {
				this.recycle = { id: cardId, mode: base.recycle };
				this.note(`本牌回合结束时不弃置，改为放到牌库${base.recycle === "top" ? "顶" : "底"}。`);
			}
			if (base.refundCrystals) {
				this.refundCrystalsActive = true;
				this.note("魔晶精通：本回合结束时，你本回合支付的所有魔晶将返回物品栏。");
			}
			if (base.killFameBonus) {
				this.killFameBonus = Math.max(this.killFameBonus, base.killFameBonus);
				this.note(`公正之剑：本回合每击败一个敌人，名望额外 +${this.killFameBonus}。`);
			}
			if (base.doublePhysicalAttack) {
				this.doublePhysicalAttack = true;
				this.note("公正之剑：本回合攻击阶段物理攻击总值翻倍。");
			}
			if (base.stripPhysicalResist) {
				this.stripPhysicalResist = true;
				this.note("公正之剑：本回合所有敌人失去物理抗性。");
			}
			if (base.move) {
				this.gainMove(base.move, { useNextBonus: true, bonus });
			}
			if (base.influence) this.influence += base.influence + bonus;
			if (base.reputation) this.reputation += base.reputation;
			if (base.fame) this.fame += base.fame;
			if (base.crystal) this.crystals[base.crystal] += 1;
			if (base.mana) this.mana[base.mana] += 1;
			let healed = 0;
			if (base.heal) {
				healed = this.healWounds(base.heal);
				if (healed) this.note(`治疗 ${healed} 张创伤卡。`);
			}
			if (base.draw) this.draw(base.draw);
			if (base.interactionFame || base.interactionReputation) {
				const hex = this.currentHex;
				const interacting = !!hex?.site && !hex.cleared;
				if (interacting) {
					if (base.interactionFame) this.fame += base.interactionFame;
					if (base.interactionReputation) this.reputation += base.interactionReputation;
					this.note("交涉中：触发额外名望/声誉奖励。");
				}
			}
			if (base.swampCost1) this.swampCost1 = true;
			if (base.waterPassable) this.waterPassable = true;
			if (base.influenceAsBlock) this.influenceBlock = base.influenceAsBlock;
			if (base.moveBonusNext) this.moveBonusNext += base.moveBonusNext;
			if (base.moveBonusAll) this.moveBonusAll += base.moveBonusAll;
			if (base.harvest) this.harvestMode = Math.max(this.harvestMode, base.harvest) as 0 | 1 | 2;
			if (base.readyUnits) {
				for (const u of this.units) {
					u.ready = true;
					u.wounded = false;
				}
				if (this.units.length) this.note("再生：所有部队恢复就绪并解除击伤。");
			}
			if (base.recruitBonus) {
				this.recruitBonus = true;
				this.note("英雄事迹：本回合每次招募部队额外 +1 声誉、+1 名望。");
			}
			if (base.readyOne) {
				const u = this.units.find((x) => !x.ready || x.wounded);
				if (u) {
					u.ready = true;
					u.wounded = false;
					this.note(`重整部队「${UNIT_BY_ID[u.id]?.name ?? "部队"}」：恢复就绪并解除击伤。`);
				} else {
					this.note("没有需要重整的部队（均已就绪且未受伤）。");
				}
			}
			if (base.moveDiscountNext) this.moveDiscountNext += base.moveDiscountNext;
			if (base.moveDiscountAll) this.moveDiscountAll += base.moveDiscountAll;
			if (base.terrainDiscount) {
				this.terrainDiscount = Math.max(this.terrainDiscount, base.terrainDiscount);
				this.note(`本回合平原 / 荒漠 / 沼泽移动费用 -${this.terrainDiscount}（最低 0）。`);
			}
			if (base.waterFree) {
				this.waterPassable = true;
				this.waterFree = true;
				this.note("本回合可支付 1 点蓝魔力穿越湖泊（湖泊移动费用 0）。");
			}
			if (base.firstAttackNext || base.firstBlockNext) {
				this.firstAttackAmt = Math.max(this.firstAttackAmt, base.firstAttackNext ?? 0);
				this.firstBlockAmt = Math.max(this.firstBlockAmt, base.firstBlockNext ?? 0);
				this.note(`伏击：本回合第一张攻击牌 +${this.firstAttackAmt} 或第一张格挡牌 +${this.firstBlockAmt}（先打出者生效）。`);
			}
			if (base.recruitDiscount) {
				this.recruitDiscount = Math.max(this.recruitDiscount, base.recruitDiscount);
				this.note(`本回合招募部队费用 -${base.recruitDiscount}（以此法招募则声誉 -1）。`);
			}
			if (base.combatWoundCleanup) {
				this.woundCleanup = true;
				this.note("战怒：本回合结束时若本场战斗受到过创伤，可弃掉 1 张创伤。");
			}
			// 攻击段（战怒强化：接下来 2 张提供攻击的牌攻击 +N）
			if (base.attacks?.length && this.combat) {
				let boosted = false;
				for (const p of base.attacks) {
					let amt = p.amount + (p.amount > 0 ? bonus : 0);
					if (base.blockedAttackPer && p.amount > 0 && this.blockedThisTurn > 0) {
						amt += this.blockedThisTurn * base.blockedAttackPer;
						this.note(`反戈一击：本回合已格挡 ${this.blockedThisTurn} 个敌人，攻击额外 +${this.blockedThisTurn * base.blockedAttackPer}。`);
					}
					if (this.attackBoostLeft > 0 && this.attackBoostAmt > 0 && p.amount > 0 && !boosted) {
						amt += this.attackBoostAmt;
						boosted = true;
					}
					if (this.firstAttackAmt > 0 && p.amount > 0) {
						amt += this.firstAttackAmt;
						boosted = true;
					}
					this.combat.attackPool.push({ ...p, amount: amt });
				}
				if (boosted) {
					if (this.attackBoostLeft > 0 && this.attackBoostAmt > 0) {
						this.attackBoostLeft -= 1;
						this.note(`战怒：本张攻击牌攻击 +${this.attackBoostAmt}（剩余生效 ${this.attackBoostLeft} 张）。`);
					}
					if (this.firstAttackAmt > 0) {
						this.note(`伏击：本张攻击牌攻击 +${this.firstAttackAmt}。`);
					}
					this.firstAttackAmt = 0;
					this.firstBlockAmt = 0;
				}
			}
			if (base.attackBoostNext) {
				this.attackBoostLeft = 2;
				this.attackBoostAmt = base.attackBoostNext;
			}
			// 格挡段
			if (base.blocks?.length && this.combat) {
				let boosted = false;
				for (const p of base.blocks) {
					let amt = p.amount + (p.amount > 0 ? bonus : 0);
					if (this.firstBlockAmt > 0 && p.amount > 0) {
						amt += this.firstBlockAmt;
						boosted = true;
					}
					this.combat.blockPool.push({ ...p, amount: amt });
				}
				if (boosted) {
					this.note(`伏击：本张格挡牌格挡 +${this.firstBlockAmt}。`);
					this.firstAttackAmt = 0;
					this.firstBlockAmt = 0;
				}
			}
			if (base.reduceEnemyArmor && this.combat) {
				this.combat.armorReduce = (this.combat.armorReduce ?? 0) + base.reduceEnemyArmor;
				const cur = this.combatEnemy?.armor ?? 1;
				this.note(`寒冰之盾：本场战斗敌人护甲 -${base.reduceEnemyArmor}（当前护甲 ${cur}，最低 1）。`);
			}
			if (base.reduceEnemyAttack && this.combat) {
				this.combat.attackReduction += base.reduceEnemyAttack;
				if (this.combat.phase !== "attack" && !this.hand.includes("wound")) {
					this.combat.attackPhaseBonus += 1;
				}
				this.note(`敌人攻击 -${base.reduceEnemyAttack}（当前 ${Math.max(0, (this.combatEnemy?.attack ?? 0) - this.combat.attackReduction)}）。`);
			}
			// 特殊处理器
			switch (base.special) {
				case "extra-source":
					this.extraSourceTake += 1;
					this.note("魔力汲取：本回合可额外从魔力源取用 1 颗骰子。");
					break;
				case "mana-draw":
					this.pendingPick = { kind: "mana-draw" };
					break;
				case "concentration":
					this.pendingPick = { kind: "concentration" };
					break;
				case "axe-discard":
					this.pendingPick = { kind: "axe", bonus: 1 };
					break;
				case "cold-toughness": {
					const enemy = this.combatEnemy;
					const extra = enemy ? enemy.resists.length + (enemy.abilities?.length ?? 0) : 0;
					if (this.combat) {
						this.combat.blockPool.push({ element: "ice", amount: extra });
						this.note(`寒冰护体：敌人有 ${extra} 个能力/抗性，额外寒冰格挡 +${extra}。`);
					}
					break;
				}
				case "terrain-block": {
					const hex = this.currentHex;
					const rawCost = hex ? terrainCost(hex.terrain, this.timeOfDay) : 2;
					const baseCost = Math.max(1, rawCost < 0 ? 2 : rawCost);
					const el: Element = this.timeOfDay === "day" ? "fire" : "ice";
					if (this.combat) {
						this.combat.blockPool.push({ element: el, amount: baseCost });
						this.note(`大地之子：${ELEMENT_LABEL[el]}格挡 +${baseCost}。`);
					}
					break;
				}
				case "grail-basic":
					if (healed) this.fame += healed;
					break;
				case "grail-strong":
					if (healed) this.draw(healed);
					break;
				case "infinite-red":
					this.addInfinite("red");
					break;
				case "infinite-blue":
					this.addInfinite("blue");
					break;
				case "infinite-green":
					this.addInfinite("green");
					break;
				case "infinite-white":
					this.addInfinite("white");
					break;
				case "combo2":
					this.pendingPick = { kind: "concentration", bonus: 2 };
					break;
				case "mana-pull":
					this.pendingPick = { kind: "mana-draw", pull: true, left: 2 };
					break;
				case "ready-all":
					if (this.units.length && this.influence >= 2) {
						this.influence -= 2;
						for (const u of this.units) {
							u.ready = true;
							u.wounded = false;
						}
						this.note(`无情威压：支付 2 影响力，重整所有部队（${this.units.length} 支）。`);
					} else if (!this.units.length) {
						this.note("无情威压：没有可重整的部队。");
					} else {
						this.note("无情威压：影响力不足 2，无法重整部队。");
					}
					break;
				case "wound-influence-1":
				case "wound-influence-2": {
					const mult = base.special === "wound-influence-2" ? 2 : 1;
					const woundCount =
						this.hand.filter((id) => id === "wound").length +
						this.units.filter((u) => u.wounded).length;
					if (woundCount > 0) {
						const extra = woundCount * mult;
						this.influence += extra;
						this.note(`求援：${woundCount} 张创伤（手牌 + 受伤部队）额外 +${extra} 影响力。`);
					}
					break;
				}
				case "gem-bag": {
					// 无尽宝石袋：投掷一颗魔力骰子两次
					const faces: ManaDieFace[] = ["red", "blue", "green", "white", "gold", "black"];
					const rolls = [faces[Math.floor(Math.random() * faces.length)]!, faces[Math.floor(Math.random() * faces.length)]!];
					let gold = 0;
					const gained: string[] = [];
					for (const f of rolls) {
						if (f === "gold") {
							gold += 1;
						} else if (f === "black") {
							gained.push("黑色（无）");
						} else {
							this.crystals[f] += 1;
							gained.push(`${CRYSTAL_LABEL[f]}晶`);
						}
					}
					this.note(`无尽宝石袋：掷出 ${rolls.map((f) => MANA_FACE_LABEL[f]).join("、")} → ${gained.join("、")}。`);
					if (gold > 0) this.pendingPick = { kind: "gem-color", left: gold };
					break;
				}
				case "gem-bag-strong": {
					for (const c of CRYSTAL_COLORS) this.mana[c] += 1;
					this.mana.gold += 1;
					this.note("无尽宝石袋（弃置）：获得红 / 蓝 / 绿 / 白魔力各 1 点，以及 1 点金色（万能）魔力。");
					break;
				}
				case "justice-sword": {
					const others = this.hand.filter((id) => id !== "wound" && !!cardOf(id));
					if (!others.length) {
						this.note("公正之剑：手牌中没有可弃掉的行动牌。");
					} else {
						this.pendingPick = { kind: "sword", enhanced: false };
					}
					break;
				}
				case "justice-sword-strong":
					break;
				default:
					break;
			}
			// 第五批：新流程型效果（放在 switch 之后，避免与 checkLevelUp 顺序冲突）
			if (base.manaAny) {
				this.pendingPick = { kind: "mana-any", left: base.manaAny, crystalForMana: base.crystalForMana };
			} else if (base.crystalForMana) {
				this.pendingPick = { kind: "crystal-for-mana" };
			}
			if (base.salvage) {
				const others = this.hand.filter((id) => id !== "wound" && !!cardOf(id));
				if (!others.length) {
					this.note("分解：手牌中没有可移除的行动牌。");
				} else {
					this.pendingPick = { kind: "salvage", enhanced: base.salvage === "different" };
				}
			}
			if (base.crystalChoose) {
				this.pendingPick = { kind: "crystal-choose", count: base.crystalChoose, distinct: base.crystalChoose > 1 };
			}
			if (base.crystalOwned) {
				const colors = CRYSTAL_COLORS.filter((c) => this.crystals[c] > 0);
				if (!colors.length) {
					this.note("魔晶精通：物品栏中没有魔晶，无法复制。");
				} else if (colors.length === 1) {
					this.crystals[colors[0]!] += 1;
					this.note(`魔晶精通：获得 1 颗${CRYSTAL_LABEL[colors[0]!]}魔晶。`);
				} else {
					this.pendingPick = { kind: "crystal-own", colors };
				}
			}
			if (base.advancedOffer) {
				if (this.influence >= 2) {
					this.influence -= 2;
					this.note("学习：支付 2 影响力，从 3 张高级行动牌中选 1 张。");
					this.openOffer("advanced");
					return;
				}
				this.note("学习：影响力不足 2，无法换取高级行动牌。");
			}
			this.checkLevelUp();
		},
		addInfinite(color: ManaColor) {
			if (!this.infiniteMana.includes(color)) this.infiniteMana.push(color);
			if (this.timeOfDay === "night" && !this.infiniteMana.includes("gold")) this.infiniteMana.push("gold");
			this.note(`获得无限${MANA_FACE_LABEL[color]}魔力${this.timeOfDay === "night" ? "（黑夜黑色魔力视为万能）" : ""}。`);
		},
		/** 使用 / 弃置神器 */
		useArtifact(id: string, strong = false) {
			if (this.replayMode || (this.phase !== "play" && this.phase !== "combat")) return;
			if (this.pendingChoice || this.pendingPick || this.tacticOffer.length || this.dummyShowcase) return;
			const idx = this.artifacts.indexOf(id);
			if (idx < 0) return;
			const card = cardOf(id);
			if (!card) return;
			if (!strong && this.usedArtifacts.includes(id)) {
				this.actionText = `「${card.name}」本回合已使用过（可弃置发动强化效果）。`;
				return;
			}
			const rawEff = strong ? card.enhanced : card.effect;
			if (!rawEff) return;
			const san = this.sanitizeEffect(rawEff);
			if (!san) {
				this.actionText = strong ? "当前阶段无法使用该神器的强化效果。" : "当前阶段无法使用该神器。";
				return;
			}
			if (strong) {
				this.artifacts.splice(idx, 1);
				this.note(`弃置神器「${card.name}」，发动强化效果。`);
				this.actionText = `弃置神器「${card.name}」。`;
			} else {
				this.usedArtifacts.push(id);
				this.note(`使用神器「${card.name}」。`);
				this.actionText = `使用神器「${card.name}」。`;
			}
			this.applyEffect(san, 0, "");
			this.frame();
		},
		/* ---------------- 待选流程 ---------------- */
		skipPick() {
			if (!this.pendingPick) return;
			if (this.pendingPick.kind === "tactic-discard") {
				const mode = this.pendingPick.mode;
				this.pendingPick = null;
				if (mode === "day-2" && this.discardPile.length) {
					this.drawPile = shuffle([...this.drawPile, ...this.discardPile]);
					this.discardPile = [];
					this.note("战术「三思后行」：不弃牌，将弃牌堆洗回牌库。");
				} else if (mode === "night-4") {
					this.note("战术「午夜冥想」：本次跳过（本黑夜仍可使用）。");
				}
				this.actionText = "已跳过。";
				this.frame();
				return;
			}
			if (this.pendingPick.kind !== "axe" && this.pendingPick.kind !== "harvest") return;
			this.pendingPick = null;
			this.actionText = "已跳过。";
			this.frame();
		},
		/** 战术「三思后行 / 午夜冥想」：select 为手牌下标 */
		resolvePickTacticDiscard(selected: number[]) {
			const pick = this.pendingPick;
			if (pick?.kind !== "tactic-discard") return;
			const idxs = [...new Set(selected)]
				.filter((i) => i >= 0 && i < this.hand.length)
				.sort((a, b) => a - b)
				.slice(0, pick.max);
			const cards = idxs.map((i) => this.hand[i]!).filter((x) => !!x);
			for (let k = idxs.length - 1; k >= 0; k--) this.hand.splice(idxs[k]!, 1);
			this.wounds = this.hand.filter((id) => id === "wound").length;
			this.pendingPick = null;
			if (pick.mode === "day-2") {
				this.discardPile.push(...cards);
				if (cards.length) this.draw(cards.length);
				if (this.discardPile.length) {
					this.drawPile = shuffle([...this.drawPile, ...this.discardPile]);
					this.discardPile = [];
				}
				this.note(`战术「三思后行」：弃掉 ${cards.length} 张牌，抽 ${cards.length} 张，弃牌堆洗回牌库。`);
				this.actionText = "战术「三思后行」结算完成。";
			} else {
				this.drawPile = shuffle([...this.drawPile, ...cards]);
				if (cards.length) this.draw(cards.length);
				this.tacticMindUsed = true;
				this.note(`战术「午夜冥想」：将 ${cards.length} 张手牌洗回牌库，抽 ${cards.length} 张。`);
				this.actionText = "战术「午夜冥想」结算完成。";
			}
			this.frame();
		},
		/** 战术「万全准备」：按牌库位置选 1 张加入手牌 */
		resolvePickTacticSearch(index: number) {
			if (this.pendingPick?.kind !== "tactic-search") return;
			const card = this.drawPile[index];
			if (!card) return;
			this.drawPile.splice(index, 1);
			this.hand.push(card);
			this.drawPile = shuffle(this.drawPile);
			this.pendingPick = null;
			this.note(`战术「万全准备」：从牌库搜寻「${cardOf(card)?.name ?? "牌"}」加入手牌。`);
			this.actionText = `战术「万全准备」：获得「${cardOf(card)?.name ?? "牌"}」。`;
			this.frame();
		},
		/** 战术「积蓄力量」：store=true 将牌库顶扣在战术牌下；false 翻面取回全部扣牌 */
		resolvePickTacticStack(store: boolean) {
			if (this.pendingPick?.kind !== "tactic-stack") return;
			if (store) {
				const card = this.drawPile.pop();
				if (card) {
					this.tacticStack.push(card);
					this.note(`战术「积蓄力量」：将牌库顶 1 张牌扣在战术牌下（共 ${this.tacticStack.length} 张）。`);
				} else {
					this.note("战术「积蓄力量」：牌库已空，无法扣牌。");
				}
			} else {
				const take = [...this.tacticStack];
				this.tacticStack = [];
				this.hand.push(...take);
				this.tacticStored = true;
				this.note(`战术「积蓄力量」：翻开战术牌，将扣下的 ${take.length} 张牌加入手牌。`);
				this.actionText = `战术「积蓄力量」：取回 ${take.length} 张牌。`;
			}
			this.pendingPick = null;
			this.frame();
		},
		resolvePickManaDraw(dieId: number | null, color: "red" | "blue" | "green" | "white") {
			const pick = this.pendingPick;
			if (pick?.kind !== "mana-draw") return;
			if (dieId !== null) {
				const idx = this.manaSource.findIndex((d) => d.id === dieId);
				if (idx < 0) return;
				this.manaSource.splice(idx, 1);
				this.sourceHeld.push(color);
			} else if (this.manaSource.length) {
				this.actionText = "请选择一颗魔力源骰子。";
				return;
			}
			const amount = pick.pull ? 1 : 2;
			this.mana[color] += amount;
			if (pick.pull && (pick.left ?? 2) > 1) {
				this.pendingPick = { kind: "mana-draw", pull: true, left: (pick.left ?? 2) - 1 };
				this.note(`魔力征引：骰子转化为${CRYSTAL_LABEL[color]}色，获得 ${amount} 点${CRYSTAL_LABEL[color]}魔力（还可再选 ${(pick.left ?? 2) - 1} 颗）。`);
				this.actionText = `获得 ${amount} 点${CRYSTAL_LABEL[color]}魔力。`;
				this.frame();
				return;
			}
			this.pendingPick = null;
			this.note(`${pick.pull ? "魔力征引" : "魔力汲取"}：骰子转化为${CRYSTAL_LABEL[color]}色，获得 ${amount} 点${CRYSTAL_LABEL[color]}魔力（回合末不重掷放回）。`);
			this.actionText = `获得 ${amount} 点${CRYSTAL_LABEL[color]}魔力。`;
			this.frame();
		},
		resolvePickConcentration(cardId: string) {
			if (this.pendingPick?.kind !== "concentration") return;
			const boost = this.pendingPick.bonus ?? 3;
			const idx = this.hand.indexOf(cardId);
			if (idx < 0) return;
			const card = cardOf(cardId);
			if (!card?.enhanced) return;
			const san = this.sanitizeEffect(card.enhanced);
			if (!san) {
				this.actionText = `「${card.name}」的强化效果在当前阶段不可用。`;
				return;
			}
			this.hand.splice(idx, 1);
			this.discardPile.push(cardId);
			this.pendingPick = null;
			this.note(`${boost === 2 ? "凝结" : "全神贯注"}：配合「${card.name}」免费发动强化效果（数值 +${boost}）。`);
			this.actionText = `${boost === 2 ? "凝结" : "全神贯注"} → 「${card.name}」强化效果 +${boost}。`;
			this.applyEffect(san, boost, cardId);
			this.frame();
		},
		resolvePickImprovise(discardId: string) {
			const pick = this.pendingPick;
			if (pick?.kind !== "improvise") return;
			const card = cardOf(pick.cardId);
			const idx = this.hand.indexOf(discardId);
			if (!card || idx < 0) return;
			this.hand.splice(idx, 1);
			this.discardPile.push(discardId);
			const raw = pick.enhanced ? card.enhanced : card.effect;
			const san = raw ? this.sanitizeEffect(raw) : null;
			this.pendingPick = null;
			this.note(`随机应变：弃掉「${cardOf(discardId)?.name ?? "牌"}」。`);
			if (!san) return;
			const rest = { ...san };
			delete rest.special;
			if (rest.choice?.length === 1) {
				const only = rest.choice[0]!;
				delete rest.choice;
				this.applyEffect(rest, 0, pick.cardId);
				this.applyOption(only, 0, card.name, pick.cardId);
			} else {
				this.applyEffect(rest, 0, pick.cardId);
			}
			this.frame();
		},
		resolvePickAxe(cardId: string | null) {
			const pick = this.pendingPick;
			if (pick?.kind !== "axe") return;
			if (cardId) {
				const idx = this.hand.indexOf(cardId);
				if (idx < 0) return;
				this.hand.splice(idx, 1);
				this.discardPile.push(cardId);
				if (this.combat) {
					this.combat.attackPool.push({ kind: "ranged", element: "physical", amount: pick.bonus });
				}
				this.note(`飞斧：弃掉「${cardOf(cardId)?.name ?? "牌"}」，远程攻击 +${pick.bonus}。`);
			}
			this.pendingPick = null;
			this.frame();
		},
		resolvePickHarvest(cardId: string | null) {
			if (this.pendingPick?.kind !== "harvest") return;
			if (cardId) {
				const idx = this.hand.indexOf(cardId);
				const card = cardOf(cardId);
				if (idx < 0 || !card?.crystal) return;
				this.hand.splice(idx, 1);
				this.discardPile.push(cardId);
				this.crystals[card.crystal] += 1;
				this.note(`野蛮收获：弃掉「${card.name}」，获得 1 颗${CRYSTAL_LABEL[card.crystal]}魔晶。`);
			}
			if (this.harvestMode === 1) this.harvestMode = 0;
			this.pendingPick = null;
			this.frame();
		},
		resolvePickUnyielding(selectedIds: string[]) {
			const pick = this.pendingPick;
			if (pick?.kind !== "unyielding") return;
			const card = cardOf(pick.cardId);
			if (!card) return;
			// 校验：基础仅 1 张创伤；强化任意张但至多 1 张创伤
			let woundCount = 0;
			const valid: string[] = [];
			for (const id of selectedIds) {
				if (!this.hand.includes(id)) continue;
				if (id === "wound") {
					woundCount += 1;
					if (woundCount > 1) continue;
				}
				valid.push(id);
			}
			if (!pick.enhanced && valid.some((id) => id !== "wound")) {
				this.actionText = "不屈不挠（基础）：只能弃 1 张创伤卡。";
				return;
			}
			if (!pick.enhanced && valid.length > 1) return;
			for (const id of valid) {
				const idx = this.hand.indexOf(id);
				if (idx >= 0) this.hand.splice(idx, 1);
				this.discardPile.push(id);
			}
			const bonus = pick.enhanced ? valid.length * 2 : valid.length ? 1 : 0;
			const raw = pick.enhanced ? card.enhanced : card.effect;
			const san = raw ? this.sanitizeEffect(raw) : null;
			this.pendingPick = null;
			if (!san) return;
			const rest = { ...san };
			delete rest.unyielding;
			if (valid.length) this.note(`不屈不挠：弃 ${valid.length} 张牌，数值 +${bonus}。`);
			this.applyEffect(rest, bonus, pick.cardId);
			this.frame();
		},
		/* ---------------- 第五批：新待选流程 ---------------- */
		/** 鲜血仪式：逐点选择任意颜色魔力（红/蓝/绿/白/金） */
		resolvePickManaAny(color: ManaColor) {
			const pick = this.pendingPick;
			if (pick?.kind !== "mana-any") return;
			this.mana[color] += 1;
			const left = pick.left - 1;
			this.note(`鲜血仪式：获得 1 点${MANA_FACE_LABEL[color]}魔力（剩余 ${Math.max(0, left)} 点待选）。`);
			if (left > 0) {
				this.pendingPick = { kind: "mana-any", left, crystalForMana: pick.crystalForMana };
			} else if (pick.crystalForMana) {
				this.pendingPick = { kind: "crystal-for-mana" };
			} else {
				this.pendingPick = null;
				this.actionText = "鲜血仪式结算完成。";
			}
			this.frame();
		},
		/** 鲜血仪式（强化）：可支付 1 点基本色魔力换取 1 颗同色魔晶；color=null 表示不支付 */
		resolvePickCrystalForMana(color: CrystalColor | null) {
			if (this.pendingPick?.kind !== "crystal-for-mana") return;
			this.pendingPick = null;
			if (color) {
				if (!this.spendMana(color)) {
					this.actionText = `缺少${CRYSTAL_LABEL[color]}魔力，无法换取魔晶。`;
					this.frame();
					return;
				}
				this.crystals[color] += 1;
				this.note(`鲜血仪式：支付 1 点${CRYSTAL_LABEL[color]}魔力，获得 1 颗${CRYSTAL_LABEL[color]}魔晶。`);
				this.actionText = `获得 1 颗${CRYSTAL_LABEL[color]}魔晶。`;
			} else {
				this.note("鲜血仪式：不支付魔力换取魔晶。");
				this.actionText = "鲜血仪式结算完成。";
			}
			this.frame();
		},
		/** 法术熔炉 / 星辉选择：从基本色中选 count 颗魔晶（distinct 时不可重复） */
		resolvePickCrystalChoose(colors: CrystalColor[]) {
			const pick = this.pendingPick;
			if (pick?.kind !== "crystal-choose") return;
			const valid = colors.filter((c) => CRYSTAL_COLORS.includes(c));
			const uniq = [...new Set(valid)];
			if (uniq.length !== pick.count) {
				this.actionText = `请选择 ${pick.count} 颗${pick.distinct ? "不同色的" : ""}魔晶。`;
				return;
			}
			for (const c of uniq) this.crystals[c] += 1;
			this.pendingPick = null;
			this.note(`获得 ${uniq.map((c) => `${CRYSTAL_LABEL[c]}晶`).join("、")}。`);
			this.actionText = `获得 ${uniq.map((c) => `${CRYSTAL_LABEL[c]}晶`).join("、")}。`;
			this.frame();
		},
		/** 魔晶精通：选择已拥有的一种魔晶 +1 */
		resolvePickCrystalOwn(color: CrystalColor) {
			const pick = this.pendingPick;
			if (pick?.kind !== "crystal-own" || !pick.colors.includes(color)) return;
			this.crystals[color] += 1;
			this.pendingPick = null;
			this.note(`魔晶精通：复制 1 颗${CRYSTAL_LABEL[color]}魔晶。`);
			this.actionText = `魔晶精通：获得 1 颗${CRYSTAL_LABEL[color]}魔晶。`;
			this.frame();
		},
		/** 分解：从手牌移除一张行动牌（移出本局游戏），换取魔晶 */
		resolvePickSalvage(cardId: string) {
			const pick = this.pendingPick;
			if (pick?.kind !== "salvage") return;
			const card = cardOf(cardId);
			const idx = this.hand.indexOf(cardId);
			if (!card || cardId === "wound" || idx < 0) return;
			this.hand.splice(idx, 1);
			this.wounds = this.hand.filter((id) => id === "wound").length;
			const c = card.crystal;
			this.note(`分解：从手牌移除「${card.name}」。`);
			if (!pick.enhanced) {
				this.pendingPick = null;
				const gain = c ?? "white";
				this.crystals[gain] += 2;
				this.note(`分解：获得 2 颗${CRYSTAL_LABEL[gain]}魔晶。`);
				this.actionText = `分解「${card.name}」：获得 2 颗${CRYSTAL_LABEL[gain]}魔晶。`;
				this.frame();
				return;
			}
			this.pendingPick = { kind: "salvage-color", exclude: c, need: 2 };
			this.frame();
		},
		/** 分解（强化）：选择 2 颗与移除牌不同色的魔晶（彼此不同色） */
		resolvePickSalvageColors(colors: CrystalColor[]) {
			const pick = this.pendingPick;
			if (pick?.kind !== "salvage-color") return;
			const uniq = [...new Set(colors)].filter((c) => CRYSTAL_COLORS.includes(c) && c !== pick.exclude);
			if (uniq.length !== pick.need) {
				this.actionText = `请选择 ${pick.need} 颗不同的、且与移除牌不同色的魔晶。`;
				return;
			}
			for (const c of uniq) this.crystals[c] += 1;
			this.pendingPick = null;
			this.note(`分解：获得 ${uniq.map((c) => `${CRYSTAL_LABEL[c]}晶`).join("、")}。`);
			this.actionText = `分解：获得 ${uniq.map((c) => `${CRYSTAL_LABEL[c]}晶`).join("、")}。`;
			this.frame();
		},
		/** 无尽宝石袋：为掷到的金色骰选择魔晶颜色 */
		resolvePickGemColor(color: CrystalColor) {
			const pick = this.pendingPick;
			if (pick?.kind !== "gem-color") return;
			this.crystals[color] += 1;
			const left = pick.left - 1;
			this.note(`无尽宝石袋：金色骰选择获得 1 颗${CRYSTAL_LABEL[color]}魔晶。`);
			if (left > 0) {
				this.pendingPick = { kind: "gem-color", left };
			} else {
				this.pendingPick = null;
				this.actionText = "无尽宝石袋结算完成。";
			}
			this.frame();
		},
		/** 公正之剑：弃掉选中的手牌行动牌，每张获得攻击 3（近战） */
		resolvePickSword(selectedIds: string[]) {
			const pick = this.pendingPick;
			if (pick?.kind !== "sword") return;
			const valid: string[] = [];
			for (const id of selectedIds) {
				if (id === "wound" || !cardOf(id)) continue;
				if (this.hand.includes(id)) valid.push(id);
			}
			const unique = [...new Set(valid)];
			for (const id of unique) {
				const idx = this.hand.indexOf(id);
				if (idx >= 0) this.hand.splice(idx, 1);
				this.discardPile.push(id);
			}
			this.pendingPick = null;
			if (unique.length) {
				for (let i = 0; i < unique.length; i++) {
					if (this.combat) {
						this.combat.attackPool.push({ kind: "melee", element: "physical", amount: 3 });
					}
				}
				this.note(`公正之剑：弃掉 ${unique.length} 张牌，获得攻击 +${unique.length * 3}（近战）。`);
				this.actionText = `公正之剑：弃 ${unique.length} 张牌，攻击 +${unique.length * 3}。`;
			} else {
				this.note("公正之剑：未弃牌，未获得攻击。");
				this.actionText = "公正之剑结算完成。";
			}
			this.frame();
		},
		/* ---------------- 移动 / 探索 ---------------- */
		/** 移动到相邻格；若该格有敌人则进入战斗 */
		moveTo(hexId: string) {
			if (this.replayMode || this.phase !== "play") return;
			if (this.pendingChoice || this.pendingPick || this.tacticOffer.length || this.dummyShowcase) return;
			const target = this.hexes.find((h) => h.id === hexId);
			const here = this.currentHex;
			if (!target || !here) return;
			if (target.id === here.id) return;
			if (!areAdjacent(here, target)) {
				this.actionText = "只能移动到相邻格。";
				return;
			}
			if (target.enemy) {
				this.startCombat(hexId);
				return;
			}
			let cost = terrainCost(target.terrain, this.timeOfDay);
			if (cost < 0) {
				if (target.terrain === "mountain") {
					this.actionText = "山脉不可通行：无法进入或跨越。";
					return;
				}
				if (this.waterPassable && target.terrain === "water") {
					if (this.waterFree) {
						if (!this.spendMana("blue")) {
							this.actionText = "清风之歌：穿越湖泊需支付 1 点蓝魔力。";
							return;
						}
						cost = 0;
					} else {
						cost = 1;
					}
				} else {
					this.actionText = "湖泊无法直接步行进入（冰霜之桥强化后可穿越）。";
					return;
				}
			}
			if (target.terrain === "swamp" && this.swampCost1) cost = 1;
			// 清风之歌：本回合平原 / 荒漠 / 沼泽移动费用降低 N（最低 0）
			if (
				this.terrainDiscount > 0 &&
				(target.terrain === "plain" || target.terrain === "desert" || target.terrain === "swamp")
			) {
				cost = Math.max(0, cost - this.terrainDiscount);
			}
			// 德鲁伊之道等：本回合移动消耗减免（最低 2）
			const discount =
				this.moveDiscountAll + (this.moveDiscountNext > 0 ? this.moveDiscountNext : 0);
			const discounted = discount > 0 && cost >= 2;
			if (discounted) cost = Math.max(2, cost - discount);
			if (this.move < cost) {
				this.actionText = `移动点不足：需要 ${cost}，当前 ${this.move}。`;
				return;
			}
			this.move -= cost;
			if (discounted && this.moveDiscountNext > 0) this.moveDiscountNext = 0;
			this.heroHex = target.id;
			this.note(`移动至 ${TERRAIN_META[target.terrain].name}${target.site ? `（${target.site.name}）` : ""}，消耗 ${cost} 移动。`);
			if (target.site?.crystal && !target.cleared) {
				this.crystals[target.site.crystal] += 1;
				target.cleared = true;
				this.note(`采集 ${target.site.name}：获得 1 ${CRYSTAL_LABEL[target.site.crystal]}魔晶。`);
			}
			if (target.terrain === "city") {
				target.cleared = true;
				this.note(`踏入「${target.site?.name ?? "古城"}」，初次勘探完成！`);
				this.finish("win", `踏入古城，${CURRENT_SCENARIO.name}完成！`);
				return;
			}
			this.actionText = target.site && !target.cleared
				? `到达${target.site.name}，影响力足够时可点击「交互」。`
				: "继续移动、探索边缘或结束回合。";
			if (this.harvestMode > 0) {
				this.pendingPick = { kind: "harvest" };
			}
			this.frame();
		},
		/** 探索：点击虚线板块，站在地图边缘（右侧 / 右上方向可容纳 7 格板块）花 2 点移动力翻开并放置一张新板块，名望 +1 */
		explore(at?: { q: number; r: number }) {
			if (!this.canExploreNow) return;
			const dirs = this.exploreSpots;
			if (!dirs.length) return;
			const center = at
				? dirs.find((d) => d.q === at.q && d.r === at.r) ?? dirs[0]!
				: dirs[0]!;
			const tileId = this.tileDeck.shift()!;
			const newHexes = placeTile(tileId, center.q, center.r);
			this.hexes.push(...newHexes);
			this.tilesRevealed += 1;
			this.move -= 2;
			this.fame += 1;
			const bp = TILE_BLUEPRINTS[tileId];
			this.note(
				`花费 2 移动力探索新板块「${bp?.name ?? tileId}」（中心 ${hexKey(center.q, center.r)}）：名望 +1。`,
			);
			this.actionText = `揭示新板块「${bp?.name ?? tileId}」，继续探索吧。`;
			this.checkLevelUp();
			this.frame();
		},
		/* ---------------- 战斗（原版四阶段） ---------------- */
		startCombat(hexId: string) {
			if (this.replayMode || this.phase !== "play") return;
			if (this.pendingChoice || this.pendingPick || this.tacticOffer.length || this.dummyShowcase) return;
			const hex = this.hexes.find((h) => h.id === hexId);
			const enemy = hex?.enemy;
			if (!enemy) return;
			this.phase = "combat";
			const el = enemy.attackElement ?? "physical";
			this.combat = {
				enemyId: enemy.id,
				hexId,
				phase: "ranged",
				attackPool: [],
				blockPool: [],
				attackReduction: 0,
				attackPhaseBonus: 0,
				woundsTaken: 0,
				knockedOut: false,
				log: [
					`遭遇「${enemy.name}」：护甲 ${enemy.armor} / 攻击 ${enemy.attack}（${ELEMENT_LABEL[el]}） / 名望 ${enemy.fame}`,
				],
			};
			this.move = 0;
			this.note(`向「${enemy.name}」发起战斗。`);
			this.actionText = "远程/攻城攻击阶段：可打出远程/攻城牌，或直接进入格挡阶段。";
			this.frame();
		},
		enemyEffectiveAttack(): number {
			const c = this.combat;
			const enemy = c ? ENEMY_BY_ID[c.enemyId] : undefined;
			if (!c || !enemy) return 0;
			return Math.max(0, enemy.attack - c.attackReduction);
		},
		attackPoolTotal(parts: AttackPart[]): number {
			const enemy = this.combatEnemy;
			if (!enemy) return 0;
			const resists = this.stripPhysicalResist
				? enemy.resists.filter((r) => r !== "physical")
				: enemy.resists;
			const dbl = this.doublePhysicalAttack && this.combat?.phase === "attack";
			return parts.reduce((sum, p) => {
				const eff = dbl && p.element === "physical" ? { ...p, amount: p.amount * 2 } : p;
				return sum + partVsEnemy(eff, resists);
			}, 0);
		},
		blockPoolTotal(): number {
			const c = this.combat;
			const enemy = this.combatEnemy;
			if (!c || !enemy) return 0;
			const atkEl = enemy.attackElement ?? "physical";
			let total = c.blockPool.reduce((sum, p) => sum + partBlock(p, atkEl), 0);
			if (this.influenceBlock) {
				total += partBlock({ element: this.influenceBlock, amount: this.influence }, atkEl);
			}
			return total;
		},
		/** 远程/攻城阶段结算 */
		resolveRanged() {
			if (this.replayMode || this.phase !== "combat" || !this.combat || this.pendingChoice || this.pendingPick || this.dummyShowcase) return;
			const c = this.combat;
			if (c.phase !== "ranged") return;
			const enemy = this.combatEnemy;
			if (!enemy) return;
			const parts = c.attackPool;
			const total = this.attackPoolTotal(parts);
			if (!parts.length) {
				c.log.push("跳过远程/攻城阶段。");
				c.phase = "block";
				c.attackPool = [];
				this.actionText = "格挡阶段：打出格挡牌抵消敌人攻击。";
				this.frame();
				return;
			}
			if (total >= enemy.armor) {
				c.log.push(`远程/攻城攻击合计 ${total} ≥ 护甲 ${enemy.armor}：击败「${enemy.name}」`);
				this.defeatEnemy(parts);
				return;
			}
			c.log.push(`远程/攻城攻击合计 ${total} < 护甲 ${enemy.armor}：未击破，进入格挡阶段`);
			c.phase = "block";
			c.attackPool = [];
			this.actionText = "远程攻击未击破护甲，进入格挡阶段。";
			this.note(`远程/攻城攻击合计 ${total}，未击破「${enemy.name}」护甲 ${enemy.armor}。`);
			this.frame();
		},
		/** 格挡阶段结算；未挡下则进入伤害分配（玩家选择英雄或就绪部队承受） */
		resolveBlock() {
			if (this.replayMode || this.phase !== "combat" || !this.combat || this.pendingChoice || this.pendingPick || this.dummyShowcase) return;
			const c = this.combat;
			if (c.phase !== "block") return;
			const enemy = ENEMY_BY_ID[c.enemyId];
			if (!enemy) return;
			const effAtk = this.enemyEffectiveAttack();
			const need = effAtk * (enemy.swift ? 2 : 1);
			const total = this.blockPoolTotal();
			if (total >= need) {
				c.blockResult = "blocked";
				this.blockedThisTurn += 1;
				c.log.push(`格挡 ${total} ≥ 需要 ${need}${enemy.swift ? "（迅捷 ×2）" : ""}：挡下攻击`);
				this.note(`格挡 ${total} 挡下「${enemy.name}」的攻击（需要 ${need}）。`);
				this.enterAttackPhase();
				this.frame();
				return;
			}
			c.blockResult = "hit";
			let dmg = effAtk * (enemy.brutal ? 2 : 1);
			const raw = dmg;
			const armor = Math.max(1, this.armor);
			let w = 0;
			while (dmg > 0) {
				w += 1;
				dmg -= armor;
			}
			c.log.push(
				`未挡下：伤害 ${raw}（攻击 ${effAtk}${enemy.brutal ? "×2 凶暴" : ""}）÷ 护甲 ${armor} → 将受到 ${w} 张创伤卡`,
			);
			const helpers = this.units.filter((u) => u.ready && !u.wounded).length;
			if (w > 0 && helpers > 0) {
				this.pendingPick = { kind: "damage", remaining: w, total: w, poison: !!enemy.poison, absorbed: 0, heroTaken: 0 };
				this.actionText = `受到 ${w} 张创伤：选择由英雄或就绪部队承受。`;
				this.frame();
				return;
			}
			this.applyWounds(c, enemy, w, 0, raw, effAtk, armor);
		},
		/** 伤害分配：target = "hero" 英雄承受 1 张；"heroAll" 剩余全部由英雄承受；数字 = 对应部队代受 1 张 */
		resolvePickDamage(target: "hero" | "heroAll" | number) {
			if (this.replayMode || this.phase !== "combat" || !this.combat || this.pendingPick?.kind !== "damage") return;
			const c = this.combat;
			const enemy = ENEMY_BY_ID[c.enemyId];
			const pick = this.pendingPick;
			if (!enemy || pick.kind !== "damage") return;
			let remaining = pick.remaining;
			let absorbed = pick.absorbed;
			let heroTaken = pick.heroTaken;
			if (target === "heroAll") {
				heroTaken += remaining;
				remaining = 0;
			} else if (target === "hero") {
				heroTaken += 1;
				remaining -= 1;
			} else {
				const u = this.units[target];
				const def = u ? UNIT_BY_ID[u.id] : undefined;
				if (!u || !u.ready || u.wounded) return;
				u.wounded = true;
				u.ready = false;
				absorbed += 1;
				remaining -= 1;
				c.log.push(`部队「${def?.name ?? "部队"}」代英雄承受 1 张创伤（被击伤，本轮不可再激活）`);
			}
			const helpers = this.units.filter((u) => u.ready && !u.wounded).length;
			if (remaining > 0 && helpers > 0) {
				this.pendingPick = { kind: "damage", remaining, total: pick.total, poison: pick.poison, absorbed, heroTaken };
				this.actionText = `还剩 ${remaining} 张创伤待分配：选择由英雄或就绪部队承受。`;
				this.frame();
				return;
			}
			// 余下创伤全部由英雄承受
			heroTaken += remaining;
			const raw = this.enemyEffectiveAttack() * (enemy.brutal ? 2 : 1);
			const armor = Math.max(1, this.armor);
			this.pendingPick = null;
			this.applyWounds(c, enemy, heroTaken, absorbed, raw, this.enemyEffectiveAttack(), armor);
		},
		/** 将 heroWounds 张创伤记入英雄手牌（剧毒另加弃牌堆），检查击倒与生命归零，然后进入攻击阶段 */
		applyWounds(c: CombatState, enemy: EnemyDef, heroWounds: number, absorbed: number, raw: number, effAtk: number, armor: number) {
			for (let i = 0; i < heroWounds; i++) this.hand.push("wound");
			this.woundsThisTurn += heroWounds;
			if (enemy.poison) {
				for (let i = 0; i < heroWounds; i++) this.discardPile.push("wound");
			}
			this.wounds = this.hand.filter((id) => id === "wound").length;
			this.life = Math.max(0, this.life - heroWounds);
			c.woundsTaken += heroWounds;
			c.log.push(
				`未挡下：伤害 ${raw}（攻击 ${effAtk}${enemy.brutal ? "×2 凶暴" : ""}）÷ 护甲 ${armor} → 英雄承受 ${heroWounds} 张创伤卡${absorbed ? `、部队承担 ${absorbed} 张（被击伤）` : ""}${enemy.poison && heroWounds ? `（剧毒：弃牌堆另加 ${heroWounds} 张）` : ""}`,
			);
			this.note(`未挡下「${enemy.name}」攻击：英雄承受 ${heroWounds} 张创伤卡${absorbed ? `，部队承担 ${absorbed} 张` : ""}。`);
			const unmodifiedHand = this.hero.stats.hand;
			if (c.woundsTaken >= unmodifiedHand) {
				c.knockedOut = true;
				const kept = this.hand.filter((id) => id === "wound");
				const dropped = this.hand.length - kept.length;
				this.hand = kept;
				this.wounds = kept.length;
				c.log.push(`本场战斗累计 ${c.woundsTaken} 张创伤 ≥ 手牌上限 ${unmodifiedHand}：击倒，弃掉 ${dropped} 张非创伤手牌`);
				this.note(`被击倒：弃掉 ${dropped} 张非创伤手牌。`);
			}
			if (this.life <= 0) {
				this.finish("lose", "生命归零，倒在荒原之上。");
				return;
			}
			this.enterAttackPhase();
			this.frame();
		},
		enterAttackPhase() {
			const c = this.combat;
			if (!c) return;
			c.phase = "attack";
			c.blockPool = [];
			if (c.attackPhaseBonus > 0) {
				this.attackPoolPush({ kind: "melee", element: "physical", amount: c.attackPhaseBonus });
				c.log.push(`迂回避：攻击阶段获得攻击 +${c.attackPhaseBonus}`);
				c.attackPhaseBonus = 0;
			}
			this.actionText = "攻击阶段：打出攻击牌（可横置为攻击 +1），再点「结算攻击」。";
		},
		attackPoolPush(part: AttackPart) {
			this.combat?.attackPool.push(part);
		},
		/** 攻击阶段结算：合计 ≥ 护甲则击败；否则战斗结束，敌人留在原地 */
		resolveAttack() {
			if (this.replayMode || this.phase !== "combat" || !this.combat || this.pendingChoice || this.pendingPick || this.dummyShowcase) return;
			const c = this.combat;
			if (c.phase !== "attack") return;
			const enemy = this.combatEnemy;
			if (!enemy) return;
			const parts = c.attackPool;
			const total = this.attackPoolTotal(parts);
			if (total >= enemy.armor) {
				c.log.push(`攻击合计 ${total} ≥ 护甲 ${enemy.armor}：击败「${enemy.name}」`);
				this.defeatEnemy(parts);
				return;
			}
			c.log.push(`攻击合计 ${total} < 护甲 ${enemy.armor}：未击破，战斗结束，敌人留在原地`);
			this.note(`攻击合计 ${total}，未能击破「${enemy.name}」护甲 ${enemy.armor}，战斗结束。`);
			this.combat = null;
			this.phase = "play";
			this.actionText = "未能击破敌人护甲，战斗结束（敌人留在原地）。";
			this.frame();
		},
		/** 击败当前敌人：结算名望/经验/击杀奖励并踏入该格 */
		defeatEnemy(parts: AttackPart[]) {
			const c = this.combat;
			if (!c) return;
			const enemy = ENEMY_BY_ID[c.enemyId];
			if (!enemy) return;
			const hex = this.hexes.find((h) => h.id === c.hexId);
			let bonusFame = 0;
			let bonusRep = 0;
			let crystalsGained = 0;
			if (this.killFameBonus > 0) {
				bonusFame += this.killFameBonus;
				c.log.push(`公正之剑：击败敌人名望额外 +${this.killFameBonus}`);
			}
			for (const p of parts) {
				if (!p.kill) continue;
				bonusFame += p.kill.fame ?? 0;
				bonusRep += p.kill.reputation ?? 0;
				if (p.kill.crystalOnKill) {
					const color: CrystalColor = enemy.resists.includes("fire")
						? "red"
						: enemy.resists.includes("ice")
							? "blue"
							: enemy.resists.includes("physical")
								? "green"
								: "white";
					this.crystals[color] += 1;
					crystalsGained += 1;
					c.log.push(`灵魂收割者：按敌人抗性获得 1 颗${CRYSTAL_LABEL[color]}魔晶`);
				}
			}
			/* 守军增援：击败主敌人后，守军加入战斗（仍在同一格，不踏入） */
			if (hex?.garrison && (c.wave ?? 0) === 0) {
				const guard = ENEMY_BY_ID[hex.garrison];
				if (guard) {
					this.fame += enemy.fame + bonusFame;
					this.reputation += bonusRep;
					c.wave = 1;
					c.enemyId = guard.id;
					c.phase = "ranged";
					c.attackPool = [];
					c.blockPool = [];
					c.blockResult = undefined;
					c.attackReduction = 0;
					c.attackPhaseBonus = 0;
					c.armorReduce = 0;
					c.log.push(
						`击败「${enemy.name}」（+${enemy.fame + bonusFame} 名望）；守军增援「${guard.name}」加入战斗：护甲 ${guard.armor} / 攻击 ${guard.attack} / 名望 ${guard.fame}`,
					);
					this.note(`击败「${enemy.name}」（+${enemy.fame + bonusFame} 名望），但守军「${guard.name}」增援加入战斗！`);
					this.actionText = `守军增援「${guard.name}」：回到远程/攻城阶段重新开始战斗。`;
					this.checkLevelUp();
					this.frame();
					return;
				}
			}
			/* 怪物巢穴：击败巢穴守卫的额外奖励 */
			let denFame = 0;
			if (c.siteReward === "den") {
				denFame = 2;
				this.crystals.white += 1;
				crystalsGained += 1;
				c.log.push("巢穴宝藏：额外 +2 名望、获得 1 颗白晶");
			}
			if (hex) {
				hex.enemy = undefined;
				hex.garrison = undefined;
				hex.cleared = true;
			}
			this.heroHex = c.hexId;
			this.fame += enemy.fame + bonusFame + denFame;
			this.reputation += bonusRep;
			const totalFame = enemy.fame + bonusFame + denFame;
			this.combat = null;
			this.phase = "play";
			this.note(
				`击败「${enemy.name}」：+${totalFame} 名望` +
					(bonusRep ? `、声誉 +${bonusRep}` : "") +
					(crystalsGained ? `、获得 ${crystalsGained} 颗魔晶` : "") + "。",
			);
			if (hex?.terrain === "city") {
				hex.cleared = true;
				this.finish("win", `踏入古城，${CURRENT_SCENARIO.name}完成！`);
				return;
			}
			this.actionText = "战斗胜利，继续探索。";
			this.checkLevelUp();
			this.frame();
		},
		/** 远程阶段撤退（未进入格挡前） */
		fleeCombat() {
			if (this.replayMode || this.phase !== "combat" || !this.combat || this.pendingChoice || this.pendingPick || this.dummyShowcase) return;
			const c = this.combat;
			if (c.phase !== "ranged") {
				this.actionText = "只能在远程/攻城阶段撤退（进入格挡阶段后必须结算）。";
				return;
			}
			const enemy = ENEMY_BY_ID[c.enemyId];
			this.combat = null;
			this.phase = "play";
			this.note(`在远程阶段从「${enemy?.name ?? "敌人"}」面前撤回，脱离战斗。`);
			this.actionText = "已脱离战斗，继续行动。";
			this.frame();
		},
		/* ---------------- 站点 / 升级 / 回合 ---------------- */
		interactSite() {
			if (this.replayMode || this.phase !== "play" || this.usedActions || this.pendingChoice || this.pendingPick || this.tacticOffer.length || this.dummyShowcase) return;
			const hex = this.currentHex;
			const site = hex?.site;
			if (!hex || !site || hex.cleared) return;
			const need = SITE_COST[site.type] ?? 0;
			if (this.influence < need) {
				this.actionText = `影响力不足：需要 ${need}，当前 ${this.influence}。`;
				return;
			}
			if (site.type === "mine") return;
			this.influence -= need;
			hex.cleared = true;
			this.usedActions = true;
			if (site.type === "village") {
				this.reputation += 1;
				this.fame += 2;
				const h = this.healWounds(1);
				this.note(`交互「${site.name}」：+1 声望、+2 名望${h ? "、治疗 1 张创伤" : ""}。`);
				this.actionText = "交互完成，继续探索或结束回合。";
				this.checkOutcome();
				if (this.outcome) return;
				this.checkLevelUp();
				this.frame();
				return;
			}
			if (site.type === "ruin") {
				if (site.id === "altar") {
					this.crystals.red += 1;
					this.reputation += 1;
					this.note(`交互「${site.name}」：获得 1 红晶、+1 声望。`);
				} else {
					this.fame += 2;
					this.note(`交互「${site.name}」：+2 名望，发现一件宝藏。`);
				}
				this.checkOutcome();
				if (this.outcome) return;
				this.openOffer("site");
				this.frame();
				return;
			}
			if (site.type === "monastery") {
				this.note(`交互「${site.name}」：从技能 / 高级行动牌 / 神器奖励中三选一。`);
				this.openOffer("site");
				this.frame();
				return;
			}
			if (site.type === "tower") {
				this.note(`交互「${site.name}」：从法术牌堆顶二选一习得一张法术。`);
				this.openOffer("tower");
				this.frame();
				return;
			}
			/* ---- 冒险站点 ---- */
			if (site.type === "dungeon") {
				this.draw(2);
				this.fame += 1;
				this.note(`探索「${site.name}」：抽 2 张牌、+1 名望。`);
				this.actionText = "地牢探索完成，继续行动。";
				this.checkOutcome();
				if (this.outcome) return;
				this.checkLevelUp();
				this.frame();
				return;
			}
			if (site.type === "tomb") {
				const pool = ARTIFACT_POOL.filter((a) => !this.artifacts.includes(a.id));
				const relic = pool.length ? pool[Math.floor(Math.random() * pool.length)] : undefined;
				if (relic) {
					this.artifacts.push(relic.id);
					this.note(`探索「${site.name}」：获得神器「${relic.name}」，但受到古墓诅咒——获得 1 张创伤卡。`);
				} else {
					this.fame += 2;
					this.note(`探索「${site.name}」：神器已被取尽，改为 +2 名望，并受到古墓诅咒——获得 1 张创伤卡。`);
				}
				this.hand.push("wound");
				this.wounds = this.hand.filter((id) => id === "wound").length;
				this.life = Math.max(0, this.life - 1);
				this.note(`探索「${site.name}」：受到古墓诅咒——获得 1 张创伤卡。`);
				this.actionText = "古墓探索完成，继续行动。";
				this.checkOutcome();
				if (this.outcome) return;
				this.checkLevelUp();
				this.frame();
				return;
			}
			if (site.type === "den") {
				const guardian = ENEMY_BY_ID["den-guardian"];
				if (!guardian) {
					this.actionText = "巢穴中空无一物。";
					this.frame();
					return;
				}
				this.phase = "combat";
				this.combat = {
					enemyId: guardian.id,
					hexId: hex.id,
					phase: "ranged",
					attackPool: [],
					blockPool: [],
					attackReduction: 0,
					attackPhaseBonus: 0,
					woundsTaken: 0,
					knockedOut: false,
					siteReward: "den",
					log: [
						`惊动「${site.name}」：巢穴守卫（护甲 ${guardian.armor} / 攻击 ${guardian.attack}·凶暴 / 名望 ${guardian.fame}）；击败后额外 +2 名望与 1 颗白晶`,
					],
				};
				this.move = 0;
				this.note(`交互「${site.name}」：惊动巢穴守卫，进入战斗！`);
				this.actionText = "远程/攻城攻击阶段：可打出远程/攻城牌，或直接进入格挡阶段。";
				this.frame();
				return;
			}
			this.actionText = "交互完成，继续探索或结束回合。";
			this.frame();
		},
		openOffer(reason: "level" | "site" | "tower" | "advanced") {
			let ids: string[] = [];
			if (reason === "level") {
				ids = shuffle(SKILL_POOL).slice(0, 2).map((c) => c.id);
			} else if (reason === "tower") {
				ids = shuffle(SPELL_POOL).slice(0, 2).map((c) => c.id);
			} else if (reason === "advanced") {
				ids = shuffle(ADVANCED_POOL).slice(0, 3).map((c) => c.id);
			} else {
				const seen = new Set<string>();
				ids = shuffle([...ARTIFACT_POOL, ...ADVANCED_POOL, ...SKILL_POOL, ...EXTRA_BASIC_POOL])
					.filter((c) => {
						if (seen.has(c.id)) return false;
						seen.add(c.id);
						return true;
					})
					.slice(0, 3)
					.map((c) => c.id);
			}
			this.offer = ids;
			this.offerReason = reason;
			this.phase = "levelup";
			this.actionText =
				reason === "level"
					? `升至 Lv.${this.level}：从 2 张技能牌中选择 1 张。`
					: reason === "tower"
						? "法师塔：从 2 张法术牌中选择 1 张加入牌库。"
						: reason === "advanced"
							? "学习：从 3 张高级行动牌中选择 1 张加入手牌。"
							: "从三张奖励中任选一张。";
		},
		chooseOffer(cardId: string) {
			if (this.replayMode || this.phase !== "levelup" || !this.offer.includes(cardId)) return;
			const card = cardOf(cardId);
			if (!card) return;
			if (this.offerReason === "advanced") {
				this.hand.push(card.id);
				this.note(`学习：获得高级行动牌「${card.name}」并加入手牌。`);
			} else if (card.kind === "artifact") {
				this.artifacts.push(card.id);
				this.note(`获得神器「${card.name}」。`);
			} else if (card.kind === "spell") {
				this.skills.push(card.id);
				this.drawPile.push(card.id);
				this.note(`习得法术「${card.name}」，加入牌库（需对应颜色魔力施放）。`);
			} else {
				this.skills.push(card.id);
				this.drawPile.push(card.id);
				this.note(`习得「${card.name}」，加入牌库。`);
			}
			this.offer = [];
			this.offerReason = "";
			this.phase = "play";
			this.actionText = "奖励已加入，继续行动。";
			this.checkLevelUp();
			this.frame();
		},
		/** 名望达到阈值时升级（原版名望轨道 3 / 8 / 15 / 24）：偶数等级选技能，奇数等级护甲+1、手牌上限+1、指挥上限+1 */
		checkLevelUp() {
			if (this.replayMode || this.outcome) return;
			if (this.phase !== "play") return;
			if (this.pendingChoice || this.pendingPick || this.offer.length || this.tacticOffer.length || this.dummyShowcase) return;
			let leveled = false;
			while (this.level < LEVEL_FAME.length - 1 && this.fame >= (LEVEL_FAME[this.level] ?? Number.POSITIVE_INFINITY)) {
				this.level += 1;
				leveled = true;
				if (this.level % 2 === 0) {
					this.note(`名望达到 ${this.fame}，升至 Lv.${this.level}：从 2 张技能牌中选择 1 张。`);
					this.openOffer("level");
					return;
				}
				this.armor += 1;
				this.handLimit = Math.min(8, this.handLimit + 1);
				this.command += 1;
				this.note(`名望达到 ${this.fame}，升至 Lv.${this.level}：护甲 +1、手牌上限 +1、指挥上限 +1（当前 ${this.command}）。`);
			}
			if (leveled) this.actionText = `升至 Lv.${this.level}！`;
		},
		/* ---------------- 部队 ---------------- */
		/** 在村庄用影响力招募部队（占用指挥位） */
		recruitUnit(unitId: string) {
			if (this.replayMode || this.phase !== "play" || this.pendingChoice || this.pendingPick || this.tacticOffer.length || this.dummyShowcase) return;
			const hex = this.currentHex;
			if (hex?.site?.type !== "village") {
				this.actionText = "只能在村庄招募部队。";
				return;
			}
			const def = UNIT_BY_ID[unitId];
			if (!def) return;
			if (!this.unitOffer.includes(unitId)) {
				this.actionText = "该部队已不在本轮的可招募列表中。";
				return;
			}
			if (this.units.length >= this.command) {
				this.actionText = `指挥上限已满（${this.units.length}/${this.command}）：提升等级才能指挥更多部队。`;
				return;
			}
			const price = Math.max(0, def.cost - this.recruitDiscount);
			if (this.influence < price) {
				this.actionText = `影响力不足：招募「${def.name}」需要 ${price}，当前 ${this.influence}。`;
				return;
			}
			this.influence -= price;
			if (this.recruitDiscount > 0) {
				this.reputation -= 1;
				this.note(`无情威压：本次招募费用 -${def.cost - price}，声誉 -1。`);
			}
			this.unitOffer = this.unitOffer.filter((id) => id !== unitId);
			this.units.push({ id: unitId, ready: true, wounded: false });
			this.note(`在村庄招募「${def.name}」（花费 ${price} 影响力，指挥 ${this.units.length}/${this.command}）。`);
			if (this.recruitBonus) {
				this.reputation += 1;
				this.fame += 1;
				this.note("英雄事迹：招募部队额外 +1 声誉、+1 名望。");
			}
			this.actionText = `「${def.name}」加入队伍：${def.ability.label}。`;
			this.checkOutcome();
			if (this.outcome) return;
			this.checkLevelUp();
			this.frame();
		},
		/** 激活部队：每轮一次。战斗外提供移动/影响力/治疗；格挡阶段提供格挡；攻击/远程阶段提供攻击 */
		activateUnit(index: number) {
			if (this.replayMode || (this.phase !== "play" && this.phase !== "combat")) return;
			if (this.pendingChoice || this.pendingPick || this.tacticOffer.length || this.dummyShowcase) return;
			const u = this.units[index];
			const def = u ? UNIT_BY_ID[u.id] : undefined;
			if (!u || !def) return;
			if (u.wounded) {
				this.actionText = `「${def.name}」受伤中，本轮无法行动。`;
				return;
			}
			if (!u.ready) {
				this.actionText = `「${def.name}」本轮已行动过。`;
				return;
			}
			const ab = def.ability;
			const ctx = this.currentCtx();
			if (!ctx) return;
			if (ctx === "outside") {
				if (ab.kind === "move") {
					this.gainMove(ab.amount, { useNextBonus: false, bonus: 0 });
				} else if (ab.kind === "influence") {
					this.influence += ab.amount;
				} else if (ab.kind === "heal") {
					const h = this.healWounds(ab.amount);
					if (h) this.note(`部队「${def.name}」治疗 ${h} 张创伤。`);
				} else {
					this.actionText = `「${def.name}」只能在${ab.kind === "block" ? "格挡阶段" : ab.attackKind === "ranged" ? "远程/攻击阶段" : "攻击阶段"}发动。`;
					return;
				}
			} else if (ctx === "block") {
				if (ab.kind !== "block") {
					this.actionText = `格挡阶段只能发动格挡类部队（「${def.name}」为${ab.label}）。`;
					return;
				}
				this.combat!.blockPool.push({ element: ab.element ?? "physical", amount: ab.amount });
			} else {
				// ranged / attack 阶段
				if (ab.kind !== "attack") {
					this.actionText = "当前战斗阶段只能发动攻击类部队。";
					return;
				}
				const part: AttackPart = {
					kind: ab.attackKind ?? "melee",
					element: ab.element ?? "physical",
					amount: ab.amount,
				};
				if (!this.attackUsable(part, ctx, this.combat?.enemyId)) {
					this.actionText = ctx === "ranged" ? "远程/攻城阶段只能发动远程/攻城攻击（城防会限制攻击类型）。" : "该部队在当前阶段无法发动。";
					return;
				}
				this.combat!.attackPool.push(part);
			}
			u.ready = false;
			this.note(`部队「${def.name}」发动：${ab.label}。`);
			this.actionText = `「${def.name}」：${ab.label}。`;
			this.frame();
		},
		/** 回合结束：结算欢悦魔晶收回、保留创伤卡于手牌、弃非创伤手牌、骰子放回，再让虚拟玩家行动 */
		endTurn() {
			if (this.replayMode || this.phase !== "play" || this.pendingChoice || this.pendingPick || this.tacticOffer.length || this.dummyShowcase) return;
			// 欢悦魔晶：回合结束可弃 1 张牌收回手牌
			for (const r of this.retained) {
				const dIdx = this.discardPile.indexOf(r.id);
				if (dIdx < 0) continue;
				const candidates = this.hand.filter((id) => r.allowWound || id !== "wound");
				if (!candidates.length) continue;
				const pick = candidates.find((id) => id !== "wound") ?? candidates[0]!;
				const hIdx = this.hand.indexOf(pick);
				if (hIdx < 0) continue;
				this.hand.splice(hIdx, 1);
				this.discardPile.push(pick);
				this.discardPile.splice(this.discardPile.indexOf(r.id), 1);
				this.hand.push(r.id);
				if (r.allowWound) this.wounds = this.hand.filter((id) => id === "wound").length;
				this.note(`欢悦魔晶：弃掉「${cardOf(pick)?.name ?? "创伤卡"}」，将「欢悦魔晶」收回手牌。`);
			}
			this.retained = [];
			// 战怒：本回合结束时若本场战斗受到过创伤，可弃掉 1 张创伤
			if (this.woundCleanup && this.woundsThisTurn > 0) {
				const healed = this.healWounds(1);
				if (healed) this.note("战怒：弃掉本场战斗中受到的 1 张创伤卡。");
			}
			// 稳步前进：回合结束时将本牌放到牌库顶 / 底而非弃牌堆
			if (this.recycle) {
				const r = this.recycle;
				this.recycle = null;
				const idx = this.discardPile.lastIndexOf(r.id);
				if (idx >= 0) {
					this.discardPile.splice(idx, 1);
					if (r.mode === "top") this.drawPile.push(r.id);
					else this.drawPile.unshift(r.id);
					this.note(`稳步前进：「${cardOf(r.id)?.name ?? "牌"}」放回牌库${r.mode === "top" ? "顶" : "底"}。`);
				}
			}
			// 魔晶精通（强化）：本回合支付的所有魔晶返回物品栏
			if (this.refundCrystalsActive) {
				let refunded = 0;
				for (const c of CRYSTAL_COLORS) {
					const n = this.spentCrystals[c] ?? 0;
					if (n > 0) {
						this.crystals[c] += n;
						refunded += n;
					}
				}
				this.spentCrystals = EMPTY_CRYSTALS();
				this.refundCrystalsActive = false;
				if (refunded > 0) this.note(`魔晶精通：返还本回合支付的 ${refunded} 颗魔晶。`);
			}
			// 回合结束：取用的魔力源骰子重掷放回
			this.returnSourceDice();
			// 战术「最佳时机」：本轮首次结束回合后，立即额外获得一个回合（虚拟玩家不行动）
			if (this.tacticPlayer === "day-6" && !this.tacticExtraTurn) {
				this.tacticExtraTurn = true;
				this.discardNonWounds();
				this.turn += 1;
				this.note("战术「最佳时机」：立即额外进行一个回合。");
				this.beginTurn();
				this.actionText = "战术「最佳时机」：额外回合开始。";
				this.frame();
				return;
			}
			// 战术「周密计划」：回合结束手牌 ≥2 → 下回合抽牌 +1
			if (this.tacticPlayer === "day-4" && this.hand.length >= 2) {
				this.tacticPlanBonus = 1;
				this.note("战术「周密计划」：下回合抽牌 +1。");
			}
			this.discardNonWounds();
			this.turn += 1;
			const res = this.dummyTurn();
			if (res === "end") {
				this.endRound();
				this.frame();
				return;
			}
			this.beginTurn();
			this.actionText = "虚拟玩家行动完毕，继续你的回合。";
			this.frame();
		},
		/** 弃掉手牌中的非创伤卡（创伤卡留在手牌占用手牌上限） */
		discardNonWounds() {
			const kept = this.hand.filter((id) => id === "wound");
			const drop = this.hand.filter((id) => id !== "wound");
			this.discardPile.push(...drop);
			this.hand = kept;
			this.wounds = kept.length;
		},
		checkOutcome() {
			if (this.outcome) return;
			const here = this.currentHex;
			if (here?.terrain === "city") {
				here.cleared = true;
				this.finish("win", `踏入古城，${CURRENT_SCENARIO.name}完成！`);
			}
		},
		finish(outcome: "win" | "lose", text: string) {
			this.phase = "gameover";
			this.outcome = outcome;
			this.actionText = text;
			this.note(text);
			this.frame();
			if (!this.recorded) {
				this.recorded = true;
				useMkRecord().add({
					id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
					time: Date.now(),
					heroId: this.heroId,
					heroName: this.heroName,
					outcome,
					fame: this.fame,
					level: this.level,
					rounds: this.round,
					note: text,
					replay: clone(this.replayFrames),
				});
			}
		},
		/* ---------------- 回放 / 存档 ---------------- */
		startReplay(frames: GameSnapshot[]): boolean {
			if (!frames.length) return false;
			this.replayFrames = clone(frames);
			this.replayMode = true;
			this.replayIndex = 0;
			return true;
		},
		setReplayIndex(index: number) {
			this.replayIndex = Math.max(0, Math.min(this.replayFrames.length - 1, index));
		},
		exitReplay() {
			this.replayMode = false;
			this.replayFrames = [];
			this.replayIndex = 0;
		},
		/** 仅查看存档摘要（不读入状态） */
		peekSave(): { heroName: string; round: number; timeOfDay: "day" | "night"; fame: number; level: number; at: number } | null {
			const data = parseSavedGame();
			if (!data?.state) return null;
			const s = data.state;
			return {
				heroName: String(s.heroName ?? "魔法骑士"),
				round: Number(s.round ?? 1),
				timeOfDay: s.timeOfDay === "night" ? "night" : "day",
				fame: Number(s.fame ?? 0),
				level: Number(s.level ?? 1),
				at: Number(data.at ?? 0),
			};
		},
		hasSave(): boolean {
			return !!parseSavedGame();
		},
		clearSave() {
			try {
				localStorage.removeItem(MK_SAVE_KEY);
			} catch {
				// 忽略存储失败
			}
		},
		/** 放弃当前对局回到选人（同时清除存档） */
		resetForSelect() {
			if (this.replayMode) return;
			this.clearSave();
			this.phase = "select";
			this.pendingChoice = null;
			this.pendingPick = null;
			this.offer = [];
			this.offerReason = "";
			this.tacticOffer = [];
			this.dummyShowcase = null;
			this.combat = null;
		},
		loadSave() {
			try {
				const data = parseSavedGame();
				if (!data?.state) {
					if (localStorage.getItem(MK_SAVE_KEY)) localStorage.removeItem(MK_SAVE_KEY);
					return false;
				}
				const saved = data.state;
				this.$patch((s) => {
					Object.assign(s, saved);
				});
				this.pendingChoice = null;
				this.pendingPick = null;
				this.dummyShowcase = null;
				if (!Array.isArray(this.manaSource) || !this.manaSource.length) {
					this.manaSource = rollSourceDice(3);
				}
				if (typeof this.sourcePending !== "number") this.sourcePending = 0;
				if (!Array.isArray(this.sourceHeld)) this.sourceHeld = [];
				if (typeof this.sourceTakes !== "number") this.sourceTakes = 0;
				if (typeof this.extraSourceTake !== "number") this.extraSourceTake = 0;
				this.wounds = this.hand.filter((id) => id === "wound").length;
				if (!Array.isArray(this.units)) this.units = [];
				if (typeof this.command !== "number") this.command = 1;
				if (!Array.isArray(this.unitOffer)) this.unitOffer = [];
				if (!Array.isArray(this.skills)) this.skills = [];
				if (typeof this.blockedThisTurn !== "number") this.blockedThisTurn = 0;
				if (typeof this.killFameBonus !== "number") this.killFameBonus = 0;
				if (typeof this.doublePhysicalAttack !== "boolean") this.doublePhysicalAttack = false;
				if (typeof this.stripPhysicalResist !== "boolean") this.stripPhysicalResist = false;
				if (!this.recycle || typeof this.recycle !== "object") this.recycle = null;
				if (!this.spentCrystals || typeof this.spentCrystals !== "object") this.spentCrystals = EMPTY_CRYSTALS();
				if (typeof this.refundCrystalsActive !== "boolean") this.refundCrystalsActive = false;
				return true;
			} catch {
				return false;
			}
		},
		writeSave() {
			try {
				if (this.replayMode) return;
				if (this.phase === "gameover") {
					localStorage.removeItem(MK_SAVE_KEY);
					return;
				}
				// 选人阶段（含设置页）不覆盖已有存档
				if (this.phase === "select") return;
				localStorage.setItem(MK_SAVE_KEY, JSON.stringify({
					state: this.snapshot,
					heroId: this.heroId,
					at: Date.now(),
				}));
			} catch {
				// 忽略存储失败
			}
		},
	},
});
