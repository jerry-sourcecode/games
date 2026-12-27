/**
 * 《抵抗！》（Resist! / Résistance !）卡牌数据
 * 数值与卡面文字依据 G:\PnP\resist\Mods\output_en\card_ocr_transcript.md 整理，
 * 任务卡驻军值缺失的 4 张（08/11/14/18）已按卡面左下角印刷数字补全：
 * 08→5、11→4、14→4、18→3。
 */

export type Persona = "hidden" | "revealed";
export type ActionPhase = "plan" | "attack";

export type MaquisActionKind =
	| "draw-hidden"
	| "remove-spy-hand"
	| "discard-spy-draw"
	| "move-enemy"
	| "reveal-any-mission"
	| "flip-some-discard"
	| "discard-enemy-1"
	| "discard-enemy-2"
	| "discard-enemy-gain-def"
	| "discard-all-elite"
	| "ignore-mission"
	| "halve-mission-defense"
	| "bonus-per-revealed"
	| "bonus-per-graveyard"
	| "bonus-per-other"
	| "look-recruit-pick-hidden"
	| "look-recruit-bottom"
	| "recruit-draw-hand"
	| "look-hidden-discard"
	| "exile-to-hidden-top"
	| "exile-to-hand"
	| "look-enemy-top"
	| "benigno-defense"
	| "copy-hidden-action"
	| "draw-hidden-2";

export interface MaquisAction {
	phase: ActionPhase[];
	label: string;
	kind: MaquisActionKind;
}

export interface MaquisSide {
	attack: number;
	action?: MaquisAction;
}

export interface MaquisCard {
	id: string;
	no: string;
	name: string;
	nameEn: string;
	hidden: MaquisSide;
	revealed: MaquisSide;
}

const plan: ActionPhase[] = ["plan"];
const attack: ActionPhase[] = ["attack"];
const both: ActionPhase[] = ["plan", "attack"];

export const MAQUIS: MaquisCard[] = [
	{
		id: "m01",
		no: "01",
		name: "曼努埃拉",
		nameEn: "Manuela",
		hidden: {
			attack: 1,
			action: {
				phase: plan,
				kind: "draw-hidden",
				label: "从隐匿牌库抽 1 张牌。",
			},
		},
		revealed: {
			attack: 2,
			action: {
				phase: both,
				kind: "remove-spy-hand",
				label: "将你手牌中的 1 张间谍牌移出游戏。",
			},
		},
	},
	{
		id: "m02",
		no: "02",
		name: "贝尼尼奥",
		nameEn: "Benigno",
		hidden: { attack: 2 },
		revealed: {
			attack: 0,
			action: {
				phase: attack,
				kind: "benigno-defense",
				label: "每个防御值为 2 或更高的敌人 −1 防御值。",
			},
		},
	},
	{
		id: "m03",
		no: "03",
		name: "安东尼奥",
		nameEn: "Antonio",
		hidden: {
			attack: 1,
			action: {
				phase: both,
				kind: "discard-spy-draw",
				label: "弃掉手中的 1 张间谍牌至隐匿弃牌堆，然后从隐匿牌库抽 1 张牌。",
			},
		},
		revealed: {
			attack: 2,
			action: {
				phase: both,
				kind: "look-recruit-pick-hidden",
				label: "查看招募牌库顶 3 张牌，将其中 1 张置于隐匿牌库顶，其余放回招募牌库顶。",
			},
		},
	},
	{
		id: "m04",
		no: "04",
		name: "阿德拉",
		nameEn: "Adela",
		hidden: {
			attack: 1,
			action: {
				phase: attack,
				kind: "move-enemy",
				label: "将此任务中的 1 张敌人牌移到另一个任务。",
			},
		},
		revealed: {
			attack: 1,
			action: {
				phase: attack,
				kind: "discard-all-elite",
				label: "弃掉此任务中的所有精锐部队牌。",
			},
		},
	},
	{
		id: "m05",
		no: "05",
		name: "曼努埃拉",
		nameEn: "Manuela",
		hidden: {
			attack: 1,
			action: {
				phase: attack,
				kind: "draw-hidden",
				label: "从隐匿牌库抽 1 张牌。",
			},
		},
		revealed: {
			attack: 2,
			action: {
				phase: attack,
				kind: "halve-mission-defense",
				label: "此任务牌的防御值减半（向上取整）。",
			},
		},
	},
	{
		id: "m06",
		no: "06",
		name: "索莱达",
		nameEn: "Soledad",
		hidden: {
			attack: 1,
			action: {
				phase: attack,
				kind: "bonus-per-revealed",
				label: "在场的每张现身游击队牌提供 +1 攻击值。",
			},
		},
		revealed: {
			attack: 1,
			action: {
				phase: attack,
				kind: "discard-all-elite",
				label: "弃掉此任务中的所有精锐部队牌。",
			},
		},
	},
	{
		id: "m07",
		no: "07",
		name: "胡安娜",
		nameEn: "Juana",
		hidden: {
			attack: 1,
			action: {
				phase: both,
				kind: "look-hidden-discard",
				label: "查看隐匿牌库顶 3 张牌，弃掉其中任意张，其余以任意顺序放回牌库顶。",
			},
		},
		revealed: {
			attack: 2,
			action: {
				phase: both,
				kind: "exile-to-hidden-top",
				label: "从现身弃牌堆选择 1 张牌，置于隐匿牌库顶。",
			},
		},
	},
	{
		id: "m08",
		no: "08",
		name: "曼努埃尔",
		nameEn: "Manuel",
		hidden: {
			attack: 1,
			action: {
				phase: plan,
				kind: "reveal-any-mission",
				label: "将一个任务中的所有敌人牌翻至正面朝上。",
			},
		},
		revealed: {
			attack: 2,
			action: {
				phase: both,
				kind: "remove-spy-hand",
				label: "将你手牌中的 1 张间谍牌移出游戏。",
			},
		},
	},
	{
		id: "m09",
		no: "09",
		name: "尼古拉斯",
		nameEn: "Nicolas",
		hidden: {
			attack: 1,
			action: {
				phase: attack,
				kind: "draw-hidden",
				label: "从隐匿牌库抽 1 张牌。",
			},
		},
		revealed: { attack: 0 },
	},
	{
		id: "m10",
		no: "10",
		name: "萨格拉里奥",
		nameEn: "Sagrario",
		hidden: { attack: 2 },
		revealed: {
			attack: 2,
			action: {
				phase: attack,
				kind: "draw-hidden-2",
				label: "从隐匿牌库抽 2 张牌。",
			},
		},
	},
	{
		id: "m11",
		no: "11",
		name: "蕾蒙娜",
		nameEn: "Ramona",
		hidden: {
			attack: 2,
			action: {
				phase: plan,
				kind: "look-recruit-bottom",
				label: "查看招募牌库顶 3 张牌，将其中任意张放到牌库底，其余放回牌库顶。",
			},
		},
		revealed: {
			attack: 2,
			action: {
				phase: attack,
				kind: "recruit-draw-hand",
				label: "从招募牌库抽 1 张牌，加入手牌。",
			},
		},
	},
	{
		id: "m12",
		no: "12",
		name: "庇拉尔",
		nameEn: "Pilar",
		hidden: {
			attack: 0,
			action: {
				phase: plan,
				kind: "flip-some-discard",
				label: "将一个任务中的 1 或 2 张背面朝上的敌人牌翻至正面朝上，然后弃掉其中 1 张。",
			},
		},
		revealed: {
			attack: 2,
			action: {
				phase: plan,
				kind: "ignore-mission",
				label: "忽略你在本轮选择的那个任务牌上的效果。",
			},
		},
	},
	{
		id: "m13",
		no: "13",
		name: "阿道夫",
		nameEn: "Adolfo",
		hidden: {
			attack: 0,
			action: {
				phase: attack,
				kind: "discard-enemy-1",
				label: "弃掉此任务中的 1 张敌人牌。",
			},
		},
		revealed: {
			attack: 3,
			action: {
				phase: plan,
				kind: "reveal-any-mission",
				label: "将一个任务中的所有敌人牌翻至正面朝上。",
			},
		},
	},
	{
		id: "m14",
		no: "14",
		name: "阿贝尔",
		nameEn: "Abel",
		hidden: {
			attack: 1,
			action: {
				phase: attack,
				kind: "bonus-per-revealed",
				label: "在场的每张现身游击队牌提供 +1 攻击值。",
			},
		},
		revealed: {
			attack: 2,
			action: {
				phase: attack,
				kind: "bonus-per-graveyard",
				label: "墓地中的每张平民牌提供 +1 攻击值。",
			},
		},
	},
	{
		id: "m15",
		no: "15",
		name: "西莉亚",
		nameEn: "Celia",
		hidden: {
			attack: 1,
			action: {
				phase: both,
				kind: "discard-spy-draw",
				label: "弃掉手中的 1 张间谍牌至隐匿弃牌堆，然后从隐匿牌库抽 1 张牌。",
			},
		},
		revealed: {
			attack: 0,
			action: {
				phase: attack,
				kind: "exile-to-hand",
				label: "从现身弃牌堆选择 1 张牌，加入手牌。",
			},
		},
	},
	{
		id: "m16",
		no: "16",
		name: "康苏埃洛",
		nameEn: "Consuelo",
		hidden: { attack: 2 },
		revealed: {
			attack: 0,
			action: {
				phase: attack,
				kind: "discard-enemy-gain-def",
				label: "弃掉此任务中的 1 张敌人牌，获得等同于其防御值的攻击值。",
			},
		},
	},
	{
		id: "m17",
		no: "17",
		name: "卡洛斯",
		nameEn: "Carlos",
		hidden: { attack: 2 },
		revealed: {
			attack: 2,
			action: {
				phase: plan,
				kind: "draw-hidden-2",
				label: "从隐匿牌库抽 2 张牌。",
			},
		},
	},
	{
		id: "m18",
		no: "18",
		name: "马塞利诺",
		nameEn: "Marcelino",
		hidden: {
			attack: 1,
			action: {
				phase: plan,
				kind: "draw-hidden",
				label: "从隐匿牌库抽 1 张牌。",
			},
		},
		revealed: {
			attack: 2,
			action: {
				phase: attack,
				kind: "bonus-per-other",
				label: "在场的每张其他游击队牌（隐匿或现身）提供 +1 攻击值。",
			},
		},
	},
	{
		id: "m19",
		no: "19",
		name: "哈辛托",
		nameEn: "Jacinto",
		hidden: {
			attack: 1,
			action: {
				phase: both,
				kind: "look-hidden-discard",
				label: "查看隐匿牌库顶 3 张牌，弃掉其中任意张，其余以任意顺序放回牌库顶。",
			},
		},
		revealed: {
			attack: 3,
			action: {
				phase: both,
				kind: "exile-to-hand",
				label: "从现身弃牌堆选择 1 张牌，加入手牌。",
			},
		},
	},
	{
		id: "m20",
		no: "20",
		name: "康苏埃洛",
		nameEn: "Consuelo",
		hidden: {
			attack: 1,
			action: {
				phase: plan,
				kind: "flip-some-discard",
				label: "将一个任务中的 1 或 2 张背面朝上的敌人牌翻至正面朝上，然后弃掉其中 1 张。",
			},
		},
		revealed: {
			attack: 3,
			action: {
				phase: both,
				kind: "look-hidden-discard",
				label: "查看隐匿牌库顶 3 张牌，弃掉其中任意张，其余以任意顺序放回牌库顶。",
			},
		},
	},
	{
		id: "m21",
		no: "21",
		name: "罗伯托",
		nameEn: "Roberto",
		hidden: {
			attack: 2,
			action: {
				phase: plan,
				kind: "look-enemy-top",
				label: "查看敌人牌库顶 3 张牌，弃掉其中任意张，其余以任意顺序放回牌库顶。",
			},
		},
		revealed: { attack: 0 },
	},
	{
		id: "m22",
		no: "22",
		name: "帕基塔",
		nameEn: "Paquita",
		hidden: {
			attack: 1,
			action: {
				phase: plan,
				kind: "reveal-any-mission",
				label: "将一个任务中的所有敌人牌翻至正面朝上。",
			},
		},
		revealed: {
			attack: 0,
			action: {
				phase: attack,
				kind: "discard-enemy-2",
				label: "弃掉此任务中的 2 张敌人牌。",
			},
		},
	},
	{
		id: "m23",
		no: "23",
		name: "阿纳斯塔",
		nameEn: "Anasta",
		hidden: {
			attack: 0,
			action: {
				phase: attack,
				kind: "discard-enemy-1",
				label: "弃掉此任务中的 1 张敌人牌。",
			},
		},
		revealed: {
			attack: 2,
			action: {
				phase: attack,
				kind: "discard-enemy-1",
				label: "弃掉此任务中的 1 张敌人牌。",
			},
		},
	},
	{
		id: "m24",
		no: "24",
		name: "埃米利奥",
		nameEn: "Emilio",
		hidden: {
			attack: 0,
			action: {
				phase: both,
				kind: "copy-hidden-action",
				label: "复制在场的一张隐匿游击队牌上的隐匿行动（所选行动的阶段须与当前阶段相符）。",
			},
		},
		revealed: {
			attack: 2,
			action: {
				phase: attack,
				kind: "discard-enemy-1",
				label: "弃掉此任务中的 1 张敌人牌。",
			},
		},
	},
];

export const MAQUIS_BY_ID: Record<string, MaquisCard> = Object.fromEntries(
	MAQUIS.map((m) => [m.id, m]),
);

/* ---------------------------------------------------------- 敌人 */

export type EnemyTrait =
	| "engineer"
	| "radio"
	| "jailer"
	| "elite"
	| "soldier"
	| "agent"
	| "sentry"
	| "veteran";

export type EnemyEffectKind = "defend" | "defeat" | "survive";

export interface EnemyCard {
	id: string;
	no: string;
	name: string;
	nameEn: string;
	defense: number;
	effect: EnemyEffectKind;
	trait: EnemyTrait;
	text: string;
}

export const ENEMIES: EnemyCard[] = [
	{ id: "e01", no: "01", name: "工兵", nameEn: "Engineer", defense: 3, effect: "defend", trait: "engineer", text: "本任务中除工兵以外的所有其他敌人防御值 +1。" },
	{ id: "e02", no: "02", name: "发报员", nameEn: "Radio Operator", defense: 2, effect: "survive", trait: "radio", text: "在所有其他任务中放置 1 张正面朝下的敌人牌。" },
	{ id: "e03", no: "03", name: "发报员", nameEn: "Radio Operator", defense: 3, effect: "survive", trait: "radio", text: "在所有其他任务中放置 1 张正面朝下的敌人牌。" },
	{ id: "e04", no: "04", name: "狱卒", nameEn: "Jailer", defense: 2, effect: "defeat", trait: "jailer", text: "从招募牌库抽 1 张牌，将它放入隐匿弃牌堆。" },
	{ id: "e05", no: "05", name: "狱卒", nameEn: "Jailer", defense: 3, effect: "defeat", trait: "jailer", text: "从招募牌库抽 1 张牌，将它放入隐匿弃牌堆。" },
	{ id: "e06", no: "06", name: "精锐部队", nameEn: "Elite Troops", defense: 1, effect: "survive", trait: "elite", text: "从平民牌库抽 1 张牌，将它正面朝上放入墓地。" },
	{ id: "e07", no: "07", name: "精锐部队", nameEn: "Elite Troops", defense: 2, effect: "survive", trait: "elite", text: "从平民牌库抽 1 张牌，将它正面朝上放入墓地。" },
	{ id: "e08", no: "08", name: "精锐部队", nameEn: "Elite Troops", defense: 3, effect: "survive", trait: "elite", text: "从平民牌库抽 1 张牌，将它正面朝上放入墓地。" },
	{ id: "e09", no: "09", name: "精锐部队", nameEn: "Elite Troops", defense: 4, effect: "survive", trait: "elite", text: "从平民牌库抽 1 张牌，将它正面朝上放入墓地。" },
	{ id: "e10", no: "10", name: "士兵", nameEn: "Soldier", defense: 1, effect: "survive", trait: "soldier", text: "洗混在场的所有隐匿游击队牌，将其中 1 张移出游戏。" },
	{ id: "e11", no: "11", name: "士兵", nameEn: "Soldier", defense: 2, effect: "survive", trait: "soldier", text: "洗混在场的所有隐匿游击队牌，将其中 1 张移出游戏。" },
	{ id: "e12", no: "12", name: "士兵", nameEn: "Soldier", defense: 3, effect: "survive", trait: "soldier", text: "洗混在场的所有隐匿游击队牌，将其中 1 张移出游戏。" },
	{ id: "e13", no: "13", name: "特工头目", nameEn: "Agent Leader", defense: 2, effect: "survive", trait: "agent", text: "将 1 张新的间谍牌加入隐匿弃牌堆。" },
	{ id: "e14", no: "14", name: "哨兵", nameEn: "Sentry", defense: 1, effect: "defend", trait: "sentry", text: "你必须在解决任务之前解决所有哨兵。" },
	{ id: "e15", no: "15", name: "工兵", nameEn: "Engineer", defense: 2, effect: "defend", trait: "engineer", text: "本任务中除工兵以外的所有其他敌人防御值 +1。" },
	{ id: "e16", no: "16", name: "老兵", nameEn: "Veteran", defense: 2, effect: "defend", trait: "veteran", text: "你必须在解决任务之前解决所有老兵。" },
	{ id: "e17", no: "17", name: "哨兵", nameEn: "Sentry", defense: 3, effect: "defend", trait: "sentry", text: "你必须在解决任务之前解决所有哨兵。" },
	{ id: "e18", no: "18", name: "士兵", nameEn: "Soldier", defense: 4, effect: "survive", trait: "soldier", text: "洗混在场的所有隐匿游击队牌，将其中 1 张移出游戏。" },
	{ id: "e19", no: "19", name: "哨兵", nameEn: "Sentry", defense: 2, effect: "defend", trait: "sentry", text: "你必须在解决任务之前解决所有哨兵。" },
	{ id: "e20", no: "20", name: "老兵", nameEn: "Veteran", defense: 1, effect: "defend", trait: "veteran", text: "你必须在解决任务之前解决所有老兵。" },
	{ id: "e21", no: "21", name: "特工头目", nameEn: "Agent Leader", defense: 1, effect: "survive", trait: "agent", text: "将 1 张新的间谍牌加入隐匿弃牌堆。" },
	{ id: "e22", no: "22", name: "特工头目", nameEn: "Agent Leader", defense: 3, effect: "survive", trait: "agent", text: "将 1 张新的间谍牌加入隐匿弃牌堆。" },
	{ id: "e23", no: "23", name: "特工头目", nameEn: "Agent Leader", defense: 4, effect: "survive", trait: "agent", text: "将 1 张新的间谍牌加入隐匿弃牌堆。" },
];

export const ENEMY_BY_ID: Record<string, EnemyCard> = Object.fromEntries(
	ENEMIES.map((e) => [e.id, e]),
);

/** 32 张敌人牌组：23 种卡面 + 9 张副本 */
export const ENEMY_DECK: string[] = [
	...ENEMIES.map((e) => e.id),
	"e06",
	"e07",
	"e08",
	"e09",
	"e14",
	"e19",
	"e16",
	"e20",
	"e20",
];

/* ---------------------------------------------------------- 任务 */

export type MissionEra = 1 | 2 | 3;

export type MissionTrait =
	| "barracks"
	| "ambush"
	| "holdFarmhouse"
	| "retakeFarmhouse"
	| "jailbreak"
	| "trainStation"
	| "stealSupplies"
	| "hqCivilians"
	| "mayorHouse"
	| "crossBorder"
	| "policeStation"
	| "destroyBunker"
	| "scoutPass"
	| "retreatCave"
	| "interceptCommander"
	| "railroadBridge"
	| "supplyConvoy"
	| "crossroads";

export interface MissionCard {
	id: string;
	no: string;
	name: string;
	nameEn: string;
	era: MissionEra;
	garrison: number;
	defense: number;
	vp: number;
	effect: "defend" | "defeat";
	trait: MissionTrait;
	text: string;
}

export const MISSIONS: MissionCard[] = [
	{ id: "ms01", no: "01", name: "摧毁兵营", nameEn: "Destroy the Barracks", era: 1, garrison: 3, defense: 4, vp: 2, effect: "defeat", trait: "barracks", text: "为所有其他任务各添加 1 张正面朝下的敌人牌。" },
	{ id: "ms02", no: "02", name: "山谷伏击", nameEn: "Ambush in the Valley", era: 1, garrison: 1, defense: 6, vp: 2, effect: "defeat", trait: "ambush", text: "恢复阶段中，从隐匿牌库中多抽 1 张牌。" },
	{ id: "ms03", no: "03", name: "坚守农舍", nameEn: "Hold the Farmhouse", era: 3, garrison: 4, defense: 7, vp: 4, effect: "defeat", trait: "holdFarmhouse", text: "洗混在场的所有隐匿游击队牌，将其中 1 张移出游戏。" },
	{ id: "ms04", no: "04", name: "夺回农舍", nameEn: "Retake the Farmhouse", era: 2, garrison: 4, defense: 8, vp: 2, effect: "defeat", trait: "retakeFarmhouse", text: "从现身弃牌堆选择 1 张牌，将它放入隐匿弃牌堆。" },
	{ id: "ms05", no: "05", name: "冲破囚牢", nameEn: "Jailbreak at the Prison", era: 2, garrison: 6, defense: 3, vp: 3, effect: "defeat", trait: "jailbreak", text: "从招募牌库抽 1 张牌，将它放入隐匿弃牌堆。" },
	{ id: "ms06", no: "06", name: "摧毁车站", nameEn: "Destroy the Train Station", era: 3, garrison: 4, defense: 8, vp: 4, effect: "defend", trait: "trainStation", text: "当这个任务被选中时，只有 1 张游击队牌可以在这个轮次的攻击阶段中现身。" },
	{ id: "ms07", no: "07", name: "窃取车站补给", nameEn: "Steal Station Supplies", era: 2, garrison: 3, defense: 4, vp: 3, effect: "defend", trait: "stealSupplies", text: "当这个任务被选中时，游击队牌不能在这个轮次的攻击阶段中现身。" },
	{ id: "ms08", no: "08", name: "攻击弗朗奇的总部", nameEn: "Attack Franco's HQ", era: 3, garrison: 5, defense: 7, vp: 5, effect: "defeat", trait: "hqCivilians", text: "在这个任务中每有 1 张未被解决的敌人牌，从平民牌库中抽 1 张牌，放入墓地中。" },
	{ id: "ms09", no: "09", name: "攻击市长的住宅", nameEn: "Attack the Mayor's House", era: 3, garrison: 5, defense: 5, vp: 4, effect: "defend", trait: "mayorHouse", text: "这个任务中的所有敌人获得 1 防御值。" },
	{ id: "ms10", no: "10", name: "跨过边境", nameEn: "Cross the Border", era: 1, garrison: 3, defense: 3, vp: 1, effect: "defeat", trait: "crossBorder", text: "恢复阶段中，从隐匿牌库中少抽 1 张牌。" },
	{ id: "ms11", no: "11", name: "攻击反游击部队指挥部", nameEn: "Attack the CounterGuerrilla HQ", era: 2, garrison: 4, defense: 7, vp: 4, effect: "defeat", trait: "hqCivilians", text: "在这个任务中每有 1 张未被解决的敌人牌，从平民牌库中抽 1 张牌，放入墓地中。" },
	{ id: "ms12", no: "12", name: "攻击警察局", nameEn: "Attack the Police Station", era: 3, garrison: 4, defense: 8, vp: 5, effect: "defeat", trait: "policeStation", text: "查看隐匿牌库最上方的 3 张卡牌，将其中的间谍牌放回牌库最上方，弃掉其余卡牌。" },
	{ id: "ms13", no: "13", name: "摧毁碉堡", nameEn: "Destroy the Bunker", era: 1, garrison: 2, defense: 5, vp: 1, effect: "defend", trait: "destroyBunker", text: "当这个任务被选中时，从你手中弃掉 1 张游击队牌（非间谍牌）。" },
	{ id: "ms14", no: "14", name: "侦查山口", nameEn: "Scout the Mountain Pass", era: 1, garrison: 4, defense: 5, vp: 1, effect: "defeat", trait: "scoutPass", text: "将一个任务中的所有敌人牌翻至正面朝上。" },
	{ id: "ms15", no: "15", name: "攻击指挥官的别墅", nameEn: "Attack the Commander's Villa", era: 1, garrison: 4, defense: 5, vp: 3, effect: "defeat", trait: "hqCivilians", text: "在这个任务中每有 1 张未被解决的敌人牌，从平民牌库中抽 1 张牌，放入墓地中。" },
	{ id: "ms16", no: "16", name: "撤回洞穴", nameEn: "Retreat to the Cave", era: 2, garrison: 4, defense: 6, vp: 4, effect: "defeat", trait: "retreatCave", text: "将 1 张新的间谍牌加入隐匿弃牌堆。" },
	{ id: "ms17", no: "17", name: "拦截指挥官", nameEn: "Intercept the Commander", era: 1, garrison: 4, defense: 6, vp: 1, effect: "defeat", trait: "interceptCommander", text: "将你手中的 1 张间谍牌移出游戏。" },
	{ id: "ms18", no: "18", name: "摧毁铁路桥", nameEn: "Destroy the Railroad Bridge", era: 1, garrison: 3, defense: 8, vp: 2, effect: "defeat", trait: "railroadBridge", text: "从另一个任务中弃掉 1 张敌人牌。" },
	{ id: "ms19", no: "19", name: "摧毁补给车队", nameEn: "Destroy the Supply Convoy", era: 2, garrison: 5, defense: 7, vp: 2, effect: "defeat", trait: "supplyConvoy", text: "从每个其他任务中弃掉 1 张敌人牌。" },
	{ id: "ms20", no: "20", name: "防守十字路口", nameEn: "Defend the Crossroads", era: 3, garrison: 4, defense: 6, vp: 3, effect: "defend", trait: "crossroads", text: "当这个任务被选中时，立刻弃掉在场的所有游击队牌。" },
];

export const MISSION_BY_ID: Record<string, MissionCard> = Object.fromEntries(
	MISSIONS.map((m) => [m.id, m]),
);

/* ---------------------------------------------------------- 平民 / 间谍 */

export interface CivilianCard {
	id: string;
	value: number;
	text: string;
}

export const CIVILIANS: CivilianCard[] = [
	{ id: "civ0", value: 0, text: "抽到这张牌时，立即将它洗回平民牌库（不另补抽）。" },
	{ id: "civ1", value: 1, text: "墓地平民数 +1。" },
	{ id: "civ2", value: 2, text: "墓地平民数 +2。" },
	{ id: "civ3", value: 3, text: "墓地平民数 +3。" },
];

export const CIVILIAN_BY_ID: Record<string, CivilianCard> = Object.fromEntries(
	CIVILIANS.map((c) => [c.id, c]),
);

/** 8 张平民牌组：0/1/2/3 各 2 张 */
export const CIVILIAN_DECK: string[] = [
	"civ0",
	"civ0",
	"civ1",
	"civ1",
	"civ2",
	"civ2",
	"civ3",
	"civ3",
];

export const SPY_IDS = ["spy1", "spy2", "spy3", "spy4", "spy5", "spy6"];

/* ---------------------------------------------------------- 图片与判定辅助 */

export function isSpyId(id: string): boolean {
	return id.startsWith("spy");
}

export function isMaquisId(id: string): boolean {
	return id.startsWith("m") && id.length === 3;
}

/** 游击队员整张卡图（左半隐匿 / 右半现身，素材来自 maquis 整卡） */
export function maquisImage(cardId: string): string {
	return `/resist/cards/maquis/${cardId}-full.webp`;
}

export function enemyImage(cardId: string): string {
	return `/resist/cards/enemies/${cardId}.webp`;
}

export function missionImage(cardId: string): string {
	return `/resist/cards/missions/m${cardId.replace("ms", "")}.webp`;
}

export function spyImage(id: string): string {
	const no = id.replace("spy", "").padStart(2, "0");
	return `/resist/cards/spies/spy-${no}.webp`;
}

export function civilianImage(id: string): string {
	return `/resist/cards/civilians/${id}.webp`;
}

export function cardImageForAny(id: string): string {
	if (isSpyId(id)) return spyImage(id);
	if (CIVILIAN_BY_ID[id]) return civilianImage(id);
	if (ENEMY_BY_ID[id]) return enemyImage(id);
	if (MISSION_BY_ID[id]) return missionImage(id);
	const maq = MAQUIS_BY_ID[id];
	if (maq) return maquisImage(id);
	return "/resist/index.webp";
}
