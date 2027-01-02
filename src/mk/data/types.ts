/** 《MK》核心类型（按原版规则：攻击分近战/远程/攻城，元素分物理/火/冰/寒火） */

export type ManaColor = "red" | "blue" | "green" | "white" | "gold";
/** 魔力骰面：四种基本色 + 金 / 黑（白昼金万能、黑枯竭；黑夜黑万能、金枯竭） */
export type ManaDieFace = ManaColor | "black";
export interface ManaDie {
	id: number;
	face: ManaDieFace;
}
/** 元素类型：物理 / 火 / 冰 / 寒火 */
export type Element = "physical" | "fire" | "ice" | "coldfire";
/** 攻击方式：近战 / 远程 / 攻城 */
export type AttackKind = "melee" | "ranged" | "siege";
/** 击败敌人时由该攻击触发的附加奖励 */
export interface KillBonus {
	fame?: number;
	reputation?: number;
	/** 按敌人抗性获得魔晶（抗火→红、抗冰→蓝、抗物理→绿，否则白） */
	crystalOnKill?: boolean;
}
export interface AttackPart {
	kind: AttackKind;
	element: Element;
	amount: number;
	kill?: KillBonus;
}
export interface BlockPart {
	element: Element;
	amount: number;
}

/** 虚拟玩家行动的展示数据（全屏特写） */
export interface DummyShowcase {
	heroName: string;
	portrait: string;
	tacticName: string;
	tacticOrder: number;
	/** 本次弃掉的牌（按弃牌顺序，含追加弃牌） */
	cards: string[];
	/** 其中因同色魔晶追加的张数 */
	extra: number;
	extraColor?: CrystalColor;
	deckBefore: number;
	deckAfter: number;
	/** 牌库已空，宣告本轮结束 */
	declared: boolean;
}
export type CrystalColor = "red" | "blue" | "green" | "white";
/** 横置打出的 +1 基本效果（移动/影响力任何时候；攻击仅攻击阶段；格挡仅格挡阶段） */
export type SidewaysMode = "move" | "attack" | "block" | "influence";
export type AttackType = Element;
export type ResistType = Element | "magic";
export type TerrainType =
	| "plain"
	| "forest"
	| "hills"
	| "mountain"
	| "swamp"
	| "desert"
	| "water"
	| "village"
	| "monastery"
	| "mine"
	| "ruin"
	| "city";

export interface HeroSkill {
	id: string;
	name: string;
	desc: string;
	/** 每回合一次的即时加成（攻击为近战） */
	bonus?: Partial<{
		move: number;
		attack: number;
		block: number;
		influence: number;
		fireAttack: number;
		iceAttack: number;
	}>;
	/** 仅白天 / 仅夜晚生效 */
	only?: "day" | "night";
}

export interface HeroDef {
	id: string;
	name: string;
	enName: string;
	title: string;
	portrait: string;
	accent: string;
	expansion?: boolean;
	bio: string;
	stats: {
		move: number;
		attack: number;
		block: number;
		initiative: number;
		fire: number;
		ice: number;
		green: number;
		gold: number;
		hand: number;
		life: number;
		/** 英雄护甲：伤害分配阶段每张创伤卡可抵扣的伤害点数 */
		armor: number;
	};
	skills: HeroSkill[];
	/** 替换基础牌的专属卡 id */
	specialCards: string[];
}

export interface CardOption {
	/** 选项按钮文字，如「攻击 +2」 */
	label: string;
	effect: CardEffect;
	/** 选择该选项需额外支付 1 点该色魔力（金魔力可替代任意基本色） */
	payMana?: ManaColor;
	/** 选择该选项需承受的创伤卡张数（创伤卡直接进入手牌） */
	takeWound?: number;
}

export interface CardEffect {
	/** 攻击：可包含多段（近战/远程/攻城 × 物理/火/冰/寒火） */
	attacks?: AttackPart[];
	/** 格挡：可包含多段（物理/火/冰/寒火格挡） */
	blocks?: BlockPart[];
	move?: number;
	influence?: number;
	/** 声誉（可正可负） */
	reputation?: number;
	/** 名望（可正可负） */
	fame?: number;
	draw?: number;
	heal?: number;
	crystal?: CrystalColor;
	mana?: ManaColor;
	/** 仅在站点交涉中生效（所在地块有未清理站点） */
	interactionFame?: number;
	interactionReputation?: number;
	/** 特殊效果处理器 id（store.applySpecial 分派） */
	special?: string;
	/** 多选一：打出时由玩家选择其中一项结算 */
	choice?: CardOption[];
	/** 本回合沼泽移动消耗降为 1 */
	swampCost1?: boolean;
	/** 本回合可以进入水域（湖泊消耗 1） */
	waterPassable?: boolean;
	/** 本回合可以用影响力作为该类格挡（物理/火/冰） */
	influenceAsBlock?: "physical" | "fire" | "ice";
	/** 本回合下一张提供移动的牌额外 +N 移动 */
	moveBonusNext?: number;
	/** 本回合之后所有提供移动的牌额外 +N 移动 */
	moveBonusAll?: number;
	/** 野蛮收获：本回合可弃牌换魔晶（1=一次，2=每次移动） */
	harvest?: 1 | 2;
	/** 迂回避：使本场战斗当前敌人攻击降低 N */
	reduceEnemyAttack?: number;
	/** 不屈不挠：需先弃牌换加成（basic/strong） */
	unyielding?: "basic" | "strong";
	/** 欢悦魔晶：回合结束可弃一张牌收回手牌（basic 非创伤 / strong 含创伤） */
	retain?: "basic" | "strong";
	/** 英雄事迹：本回合招募部队时额外 +1 声誉、+1 名望 */
	recruitBonus?: boolean;
	/** 再生：使所有部队恢复就绪并解除击伤 */
	readyUnits?: boolean;
	/** 学习：支付 2 影响力从 3 张高级行动牌中选 1 张加入手牌 */
	advancedOffer?: boolean;
	/** 重整一支部队：使一支已行动或受伤的部队恢复就绪并解除击伤 */
	readyOne?: boolean;
	/** 本回合下一次移动消耗降低 N（最低 2） */
	moveDiscountNext?: number;
	/** 本回合所有移动消耗降低 N（最低 2） */
	moveDiscountAll?: number;
	/** 攻击阶段接下来 2 张提供攻击的牌（含横置）攻击 +N */
	attackBoostNext?: number;
	/** 回合结束时若本场战斗受到过创伤，可弃掉 1 张创伤 */
	combatWoundCleanup?: boolean;
	/** 本回合招募部队费用 -N（以此法招募则声誉 -1） */
	recruitDiscount?: number;
	/** 战斗中使当前敌人护甲降低 N（最低 1，持续本场战斗） */
	reduceEnemyArmor?: number;
	/** 本回合平原 / 荒漠 / 沼泽移动费用降低 N（最低 0） */
	terrainDiscount?: number;
	/** 本回合穿越湖泊时湖泊移动费用为 0（需支付 1 点蓝魔力） */
	waterFree?: boolean;
	/** 本回合第一张用于攻击的卡牌数值 +N（与 firstBlockNext 先打出者生效） */
	firstAttackNext?: number;
	/** 本回合第一张用于格挡的卡牌数值 +N（与 firstAttackNext 先打出者生效） */
	firstBlockNext?: number;
	/* ---- 第五批：灵魂 / 回收 / 分解 / 魔晶 / 反戈 / 法术熔炉 / 公正之剑 ---- */
	/** 打出时自身承受 N 张创伤卡（加入手牌、生命 -N） */
	takeWound?: number;
	/** 获得 N 点任意颜色魔力（含金色；由玩家逐点选择颜色） */
	manaAny?: number;
	/** 可支付 1 点基本色魔力换取同色魔晶（接在 manaAny 选择之后） */
	crystalForMana?: boolean;
	/** 回合结束时将本牌放到牌库顶 / 牌库底而非弃牌堆 */
	recycle?: "top" | "bottom";
	/** 分解：从手牌移除一张行动牌换取魔晶（same=同色 2 颗 / different=不同色 2 颗） */
	salvage?: "same" | "different";
	/** 选择 1 / 2 颗基本色魔晶（1 颗任选；2 颗须不同色） */
	crystalChoose?: number;
	/** 魔晶精通：获得 1 颗你已拥有魔晶的同色魔晶 */
	crystalOwned?: boolean;
	/** 魔晶精通强化：回合结束时返还本回合支付的所有魔晶 */
	refundCrystals?: boolean;
	/** 反戈一击：本回合每格挡过一个敌人，本次攻击额外 +N */
	blockedAttackPer?: number;
	/** 本回合每击败一个敌人，名望额外 +N（公正之剑） */
	killFameBonus?: number;
	/** 本回合攻击阶段物理攻击总值翻倍（公正之剑强化） */
	doublePhysicalAttack?: boolean;
	/** 本回合所有敌人失去物理抗性（公正之剑强化） */
	stripPhysicalResist?: boolean;
}

export interface ActionCardDef {
	id: string;
	name: string;
	enName?: string;
	/** 卡面中文原画（原版卡牌扫描）；缺省时用文字卡兜底 */
	image?: string;
	kind: "basic" | "advanced" | "skill" | "artifact" | "spell";
	/** 附魔所需魔晶颜色；无则不可附魔 */
	crystal?: CrystalColor;
	/** 普通效果 */
	effect: CardEffect;
	/** 强化效果（消耗对应魔晶 / 魔力） */
	enhanced?: CardEffect;
	desc: string;
	count?: number;
}

export interface EnemyDef {
	id: string;
	name: string;
	token: string;
	/** 左侧拳头：攻击值 */
	attack: number;
	/** 攻击元素（默认物理） */
	attackElement?: Element;
	/** 顶部盾牌：护甲（达到该值即击败，无生命值） */
	armor: number;
	resists: ResistType[];
	abilities?: string[];
	/** 城防：1=远程无效（仅攻城可用），2=远程阶段完全无法指定 */
	fortified?: number;
	swift?: boolean;
	brutal?: boolean;
	poison?: boolean;
	/** 底部红旗：击败获得的名望 */
	fame: number;
	/** 强度等级（用于经验/分阶） */
	tier: number;
}

export type SiteType =
	| "village"
	| "monastery"
	| "mine"
	| "ruin"
	| "city"
	| "tower"
	/** 冒险站点：怪物巢穴 / 地牢 / 古墓 */
	| "den"
	| "dungeon"
	| "tomb";

export interface SiteDef {
	id: string;
	name: string;
	type: SiteType;
	token: string;
	desc: string;
	crystal?: CrystalColor;
}

export interface HexDef {
	id: string;
	q: number;
	r: number;
	terrain: TerrainType;
	/** 是否已探索揭示（板块放置后均为 true） */
	revealed: boolean;
	/** 移动消耗；-1 表示不可进入（水域） */
	cost: number;
	site?: SiteDef;
	enemy?: EnemyDef;
	/** 守军/增援：击败主敌人后加入战斗的第二波敌人 id */
	garrison?: string;
	/** 站点/遗迹是否已处理 */
	cleared?: boolean;
}

/** 部队能力：战斗中提供攻击/格挡，或战斗外提供移动/影响力/治疗 */
export interface UnitAbility {
	kind: "attack" | "block" | "move" | "influence" | "heal";
	amount: number;
	/** 攻击方式（仅 kind=attack） */
	attackKind?: AttackKind;
	/** 攻击/格挡元素（仅 kind=attack|block） */
	element?: Element;
	/** 激活需支付的魔力（无则免费） */
	mana?: ManaColor;
	label: string;
}
/** 部队定义：村庄以影响力招募；每轮可激活一次；可替英雄吸收 1 张创伤 */
export interface UnitDef {
	id: string;
	name: string;
	enName?: string;
	/** 招募所需影响力 */
	cost: number;
	/** 部队护甲（被击伤后本轮不可再用；下一轮恢复） */
	armor: number;
	/** 招募后占用的指挥位 */
	glyph: string;
	ability: UnitAbility;
	desc: string;
}
/** 已招募的部队 */
export interface OwnedUnit {
	id: string;
	/** 本轮是否可激活 */
	ready: boolean;
	/** 是否被击伤（本轮不可激活，可用治疗恢复） */
	wounded: boolean;
}
export type CombatPhase = "ranged" | "block" | "attack";

export interface CombatState {
	enemyId: string;
	hexId: string;
	/** 当前阶段：远程/攻城攻击 → 格挡 → 攻击 */
	phase: CombatPhase;
	/** 本阶段已累积的攻击 */
	attackPool: AttackPart[];
	/** 本阶段已累积的格挡 */
	blockPool: BlockPart[];
	/** 迂回避：敌人攻击降低值 */
	attackReduction: number;
	/** 保留到攻击阶段的额外攻击（迂回避） */
	attackPhaseBonus: number;
	/** 格挡阶段结果 */
	blockResult?: "blocked" | "hit";
	/** 本场战斗累计创伤 */
	woundsTaken: number;
	knockedOut: boolean;
	/** 已击败的波次（守军增援：0=主敌人，1=守军已上场） */
	wave?: number;
	/** 站点战斗奖励类型（怪物巢穴） */
	siteReward?: "den";
	/** 本场战斗敌人护甲降低值（寒冰之盾等，最低 1） */
	armorReduce?: number;
	log: string[];
}

/** 卡牌打出后的待选流程（特殊卡牌） */
export type PendingPick =
	| { kind: "mana-draw"; pull?: boolean; left?: number }
	| { kind: "concentration"; bonus?: number }
	/** 战术「三思后行 / 午夜冥想」：从手牌选择至多 max 张弃掉 / 洗回牌库 */
	| { kind: "tactic-discard"; mode: "day-2" | "night-4"; max: number }
	/** 战术「万全准备」：从牌库自选 1 张牌 */
	| { kind: "tactic-search" }
	/** 战术「积蓄力量」：扣牌 / 取回 */
	| { kind: "tactic-stack"; count: number }
	| { kind: "improvise"; cardId: string; enhanced: boolean }
	| { kind: "axe"; bonus: number }
	| { kind: "harvest" }
	| { kind: "unyielding"; cardId: string; enhanced: boolean }
	/** 受到伤害时选择由英雄或就绪部队承受（remaining=尚待分配的创伤张数） */
	| { kind: "damage"; remaining: number; total: number; poison: boolean; absorbed: number; heroTaken: number }
	/* ---- 第五批 ---- */
	/** 鲜血仪式：逐点选择任意颜色魔力；全部选完后若 crystalForMana 则继续询问是否买魔晶 */
	| { kind: "mana-any"; left: number; crystalForMana?: boolean }
	/** 鲜血仪式（强化）：支付 1 点基本色魔力 → 获得 1 颗同色魔晶 */
	| { kind: "crystal-for-mana" }
	/** 法术熔炉 / 魔力选择：选 count 颗基本色魔晶（distinct=true 时不可重复） */
	| { kind: "crystal-choose"; count: number; distinct: boolean }
	/** 魔晶精通：从已拥有的魔晶颜色中选 1 种 +1 */
	| { kind: "crystal-own"; colors: CrystalColor[] }
	/** 分解：从手牌移除一张行动牌 */
	| { kind: "salvage"; enhanced: boolean }
	/** 分解（强化）：从除 exclude 外的颜色中选 need 颗不同色魔晶 */
	| { kind: "salvage-color"; exclude?: CrystalColor; need: number }
	/** 无尽宝石袋：为掷到的金色骰选择魔晶颜色 */
	| { kind: "gem-color"; left: number }
	/** 公正之剑：从手牌弃掉任意数量行动牌换攻击 */
	| { kind: "sword"; enhanced: boolean };

export interface GameSnapshot {
	phase: "select" | "play" | "combat" | "levelup" | "gameover";
	round: number;
	timeOfDay: "day" | "night";
	turn: number;
	heroId: string;
	heroName: string;
	life: number;
	maxLife: number;
	/** 英雄护甲：伤害分配时每张创伤卡抵扣的伤害点数 */
	armor: number;
	/** 手牌中的创伤卡数量 */
	wounds: number;
	level: number;
	xp: number;
	fame: number;
	reputation: number;
	handLimit: number;
	move: number;
	influence: number;
	mana: Record<ManaColor, number>;
	/** 本回合无限魔力（神器效果） */
	infiniteMana?: ManaColor[];
	crystals: Record<CrystalColor, number>;
	/** 魔力源：公共魔力骰子池（单人 3 颗） */
	manaSource: ManaDie[];
	/** 本回合是否已取用魔力源骰子（每回合限 1 颗） */
	sourceTaken?: boolean;
	/** 本回合已取用次数（含魔力汲取额外次数） */
	sourceTakes?: number;
	/** 本回合可额外取用魔力源骰子的次数（魔力汲取） */
	extraSourceTake?: number;
	/** 战术「魔力搜寻」本回合是否已重掷 */
	sourceRerollUsed?: boolean;
	/** 已取走待回合末放回的骰子（重掷） */
	sourcePending?: number;
	/** 取走且不重掷、按固定颜色放回的骰子（魔力汲取强化） */
	sourceHeld?: ManaColor[];
	/** 战术「魔力窃取」所持骰子（用后重掷放回魔力源） */
	tacticHeldDie?: ManaColor | null;
	/** 本回合移动加成 */
	moveBonusNext?: number;
	moveBonusAll?: number;
	/** 本回合移动消耗减免（驱鲁伊之道等） */
	moveDiscount?: number;
	/** 本回合平原 / 荒漠 / 沼泽地形减免（清风之歌） */
	terrainDiscount?: number;
	/** 本回合穿越湖泊免费（需支付 1 点蓝魔力） */
	waterFree?: boolean;
	/** 本回合已格挡过的敌人数（反戈一击） */
	blockedThisTurn?: number;
	/** 本回合每击败一个敌人额外名望（公正之剑） */
	killFameBonus?: number;
	/** 本回合攻击阶段物理攻击总值翻倍 */
	doublePhysicalAttack?: boolean;
	/** 本回合所有敌人失去物理抗性 */
	stripPhysicalResist?: boolean;
	/** 回合结束时将回到牌库顶 / 底的牌 */
	recycle?: { id: string; mode: "top" | "bottom" } | null;
	/** 地形修正 */
	swampCost1?: boolean;
	waterPassable?: boolean;
	/** 影响力当格挡 */
	influenceBlock?: "" | "physical" | "fire" | "ice";
	/** 野蛮收获状态 */
	harvestMode?: 0 | 1 | 2;
	/** 欢悦魔晶待收回：{ cardId, allowWound } */
	retained?: { id: string; allowWound: boolean }[];
	drawPile: string[];
	discardPile: string[];
	hand: string[];
	artifacts: string[];
	/** 本回合已使用（未弃置）的神器 */
	usedArtifacts: string[];
	/** 已招募的部队 */
	units: OwnedUnit[];
	/** 指挥上限（可同时指挥的部队数，随等级提升） */
	command: number;
	/** 村庄当前可招募的部队 */
	unitOffer: string[];
	skills: string[];
	hexes: HexDef[];
	heroHex: string;
	/** 待探索的板块牌堆 */
	tileDeck: string[];
	tilesRevealed: number;
	/** 可探索的虚线板块候选（站在板块边缘时出现） */
	exploreGhosts?: { q: number; r: number; tileId: string; affordable: boolean }[];
	combat: CombatState | null;
	offer: string[];
	offerReason?: "level" | "site" | "tower" | "advanced" | "";
	pendingChoice: { cardName: string; options: CardOption[]; bonus?: number } | null;
	pendingPick?: PendingPick | null;
	usedSkills: string[];
	usedActions: boolean;
	log: string[];
	actionText: string;
	outcome?: "win" | "lose";
	/** 战术牌：待选列表 / 本轮玩家战术 / 虚拟玩家战术 / 已用（本局移除） */
	tacticOffer: string[];
	tacticPlayer: string;
	tacticDummy: string;
	usedTactics: string[];
	tacticExtraTurn?: boolean;
	tacticPlanBonus?: number;
	tacticLongNight?: boolean;
	/** 战术「积蓄力量」扣在战术牌下的牌 */
	tacticStack?: string[];
	/** 战术「积蓄力量」是否已翻面取回 */
	tacticStored?: boolean;
	/** 单人虚拟玩家 */
	dummyHeroId: string;
	dummyHeroName: string;
	dummyPortrait: string;
	dummyDeck: string[];
	dummyDiscard: string[];
	dummyCrystals: Record<CrystalColor, number>;
	dummyDeclared?: boolean;
	/** 虚拟玩家行动特写（待玩家确认） */
	dummyShowcase?: DummyShowcase | null;
}

/** 战术牌定义：白昼 / 黑夜各 6 张，编号 1-6 决定行动顺序（小者先动） */
export interface TacticDef {
	id: string;
	name: string;
	side: "day" | "night";
	/** 编号 1-6：越小越先行动 */
	order: number;
	image: string;
	/** 原版卡面文字（扫描图校对） */
	raw: string;
	/** 本作实装效果 */
	desc: string;
}
