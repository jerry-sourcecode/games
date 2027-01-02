import type {
	ActionCardDef,
	AttackKind,
	AttackPart,
	BlockPart,
	CardEffect,
	CrystalColor,
	Element,
	KillBonus,
} from "./types";

/** 构造攻击段 */
function atk(
	amount: number,
	kind: AttackKind = "melee",
	element: Element = "physical",
	kill?: KillBonus,
): AttackPart {
	return kill ? { kind, element, amount, kill } : { kind, element, amount };
}
/** 构造格挡段 */
function blk(amount: number, element: Element = "physical"): BlockPart {
	return { amount, element };
}
const BASIC_COLORS: CrystalColor[] = ["red", "blue", "green", "white"];
const LABEL: Record<CrystalColor, string> = { red: "红", blue: "蓝", green: "绿", white: "白" };

/**
 * 基础行动牌：12 种标准牌，数值与效果按中文卡图逐字校对。
 * 攻击默认近战；「远程攻击」「攻城攻击」按卡面区分。
 */
export const BASIC_CARDS: ActionCardDef[] = [
	{ id: "rage", name: "狂怒", image: "/mk/cards/card-22.jpg", kind: "basic", crystal: "red",
		effect: { choice: [
			{ label: "攻击 +2（近战）", effect: { attacks: [atk(2)] } },
			{ label: "格挡 +2", effect: { blocks: [blk(2)] } },
		] },
		enhanced: { attacks: [atk(4)] },
		desc: "攻击 2 或格挡 2（二选一）；消耗红晶：攻击 4（近战）" },
	{ id: "determination", name: "决心", image: "/mk/cards/card-17.jpg", kind: "basic", crystal: "blue",
		effect: { choice: [
			{ label: "攻击 +2（近战）", effect: { attacks: [atk(2)] } },
			{ label: "格挡 +2", effect: { blocks: [blk(2)] } },
		] },
		enhanced: { blocks: [blk(5)] },
		desc: "攻击 2 或格挡 2（二选一）；消耗蓝晶：格挡 5" },
	{ id: "swiftness", name: "敏捷", image: "/mk/cards/card-08.jpg", kind: "basic", crystal: "white",
		effect: { move: 2 },
		enhanced: { attacks: [atk(3, "ranged")] },
		desc: "移动 2；消耗白晶：远程攻击 3" },
	{ id: "march", name: "行进", image: "/mk/cards/card-01.jpg", kind: "basic", crystal: "green",
		effect: { move: 2 }, enhanced: { move: 4 },
		desc: "移动 2；消耗绿晶：移动 4" },
	{ id: "stamina", name: "耐力", image: "/mk/cards/card-15.jpg", kind: "basic", crystal: "blue",
		effect: { move: 2 }, enhanced: { move: 4 },
		desc: "移动 2；消耗蓝晶：移动 4" },
	{ id: "tranquility", name: "宁静", image: "/mk/cards/card-02.jpg", kind: "basic", crystal: "green",
		effect: { choice: [
			{ label: "治疗 +1", effect: { heal: 1 } },
			{ label: "抽 1 张牌", effect: { draw: 1 } },
		] },
		enhanced: { choice: [
			{ label: "治疗 +2", effect: { heal: 2 } },
			{ label: "抽 2 张牌", effect: { draw: 2 } },
		] },
		desc: "治疗 1 点或抽 1 张牌（二选一）；消耗绿晶：治疗 2 点或抽 2 张牌" },
	{ id: "promise", name: "承诺", image: "/mk/cards/card-09.jpg", kind: "basic", crystal: "white",
		effect: { influence: 2 }, enhanced: { influence: 4 },
		desc: "影响力 2；消耗白晶：影响力 4" },
	{ id: "threaten", name: "威胁", image: "/mk/cards/card-23.jpg", kind: "basic", crystal: "red",
		effect: { influence: 2 },
		enhanced: { influence: 5, reputation: -1 },
		desc: "影响力 2；消耗红晶：影响力 5、声誉 -1" },
	{ id: "crystallize", name: "晶化", image: "/mk/cards/card-16.jpg", kind: "basic", crystal: "blue",
		effect: { choice: BASIC_COLORS.map((c) => ({
			label: `支付 1 点${LABEL[c]}魔力 → 获得 1 颗${LABEL[c]}魔晶`,
			payMana: c as "red" | "blue" | "green" | "white",
			effect: { crystal: c },
		})) },
		enhanced: { choice: BASIC_COLORS.map((c) => ({
			label: `获得 1 颗${LABEL[c]}魔晶`,
			effect: { crystal: c },
		})) },
		desc: "支付 1 点基本色魔力：获得 1 颗同色魔晶；消耗蓝晶：获得 1 颗任意基础色魔晶" },
	{ id: "mana-draw", name: "魔力汲取", image: "/mk/cards/card-10.jpg", kind: "basic", crystal: "blue",
		effect: { special: "extra-source" },
		enhanced: { special: "mana-draw" },
		desc: "本回合中你可以使用魔力源中额外一颗骰子；消耗蓝晶：从魔力源拿取一颗骰子，转化为任意非金色颜色，获得 2 点该色魔力，该骰子回合末放回时不重掷" },
	{ id: "concentration", name: "全神贯注", image: "/mk/cards/card-07.jpg", kind: "basic", crystal: "green",
		effect: { choice: [
			{ label: "获得 1 点红魔力", effect: { mana: "red" } },
			{ label: "获得 1 点蓝魔力", effect: { mana: "blue" } },
			{ label: "获得 1 点白魔力", effect: { mana: "white" } },
			{ label: "获得 1 颗绿魔晶", effect: { crystal: "green" } },
		] },
		enhanced: { special: "concentration" },
		desc: "获得 1 点红/蓝/白魔力或 1 颗绿晶；消耗绿晶：与另一张行动牌一起打出，免费获得其强化效果，若该效果给予移动/影响力/格挡/攻击则数值 +3" },
	{ id: "improvisation", name: "随机应变", image: "/mk/cards/card-24.jpg", kind: "basic", crystal: "red",
		effect: { special: "improvise", choice: [
			{ label: "移动 +3", effect: { move: 3 } },
			{ label: "影响力 +3", effect: { influence: 3 } },
			{ label: "攻击 +3（近战）", effect: { attacks: [atk(3)] } },
			{ label: "格挡 +3", effect: { blocks: [blk(3)] } },
		] },
		enhanced: { special: "improvise", choice: [
			{ label: "移动 +5", effect: { move: 5 } },
			{ label: "影响力 +5", effect: { influence: 5 } },
			{ label: "攻击 +5（近战）", effect: { attacks: [atk(5)] } },
			{ label: "格挡 +5", effect: { blocks: [blk(5)] } },
		] },
		desc: "从手牌弃掉另一张牌：移动 3、影响力 3、攻击 3 或格挡 3（四选一）；消耗红晶：数值改为 5" },
];

/** 扩展基础行动牌（7 张，剩余卡面素材；可通过修道院 / 遗迹的「发现宝藏」获得） */
export const EXTRA_BASIC_POOL: ActionCardDef[] = [
	{ id: "solidify", name: "凝结", image: "/mk/cards/card-03.jpg", kind: "basic", crystal: "green",
		effect: { choice: [
			{ label: "获得 1 点蓝魔力", effect: { mana: "blue" } },
			{ label: "获得 1 点白魔力", effect: { mana: "white" } },
			{ label: "获得 1 点红魔力", effect: { mana: "red" } },
		] },
		enhanced: { special: "combo2" },
		desc: "获得 1 点蓝 / 白 / 红魔力（三选一）；消耗绿晶：与另一张行动牌一起打出，免费发动其强化效果，若给予移动 / 影响力 / 格挡 / 攻击则数值 +2" },
	{ id: "refreshing-vigor", name: "活力焕发", image: "/mk/cards/card-06.jpg", kind: "basic", crystal: "green",
		effect: { choice: [
			{ label: "治疗 1 张创伤", effect: { heal: 1 } },
			{ label: "抽 1 张牌", effect: { draw: 1 } },
			{ label: "获得 1 点绿魔力", effect: { mana: "green" } },
			{ label: "重整一支部队（恢复就绪并解除击伤）", effect: { readyOne: true } },
		] },
		enhanced: { choice: [
			{ label: "治疗 2 张创伤", effect: { heal: 2 } },
			{ label: "抽 2 张牌", effect: { draw: 2 } },
			{ label: "获得 1 颗绿魔晶", effect: { crystal: "green" } },
			{ label: "重整一支部队（恢复就绪并解除击伤）", effect: { readyOne: true } },
		] },
		desc: "治疗 1、抽 1 张、获得 1 点绿魔力或重整一支部队（四选一）；消耗绿晶：改为治疗 2 / 抽 2 张 / 获得 1 颗绿晶 / 重整一支部队" },
	{ id: "swift-reflexes", name: "迅捷反应", image: "/mk/cards/card-11.jpg", kind: "basic", crystal: "white",
		effect: { choice: [
			{ label: "移动 +2", effect: { move: 2 } },
			{ label: "远程攻击 +1", effect: { attacks: [atk(1, "ranged")] } },
			{ label: "敌人攻击 -1", effect: { reduceEnemyAttack: 1 } },
		] },
		enhanced: { choice: [
			{ label: "移动 +4", effect: { move: 4 } },
			{ label: "远程攻击 +3", effect: { attacks: [atk(3, "ranged")] } },
			{ label: "敌人攻击 -2", effect: { reduceEnemyAttack: 2 } },
		] },
		desc: "移动 2、远程攻击 1 或使当前敌人攻击 -1（三选一）；消耗白晶：改为移动 4 / 远程攻击 3 / 敌人攻击 -2" },
	{ id: "mana-pull", name: "魔力征引", image: "/mk/cards/card-14.jpg", kind: "basic", crystal: "blue",
		effect: { special: "extra-source" },
		enhanced: { special: "mana-pull" },
		desc: "本回合中你可以使用魔力源中额外一颗骰子（若为黑色可作任意颜色）；消耗蓝晶：从魔力源拿取 2 颗骰子，各得 1 点任意颜色魔力，放回时不重掷" },
	{ id: "druid-path", name: "德鲁伊之道", image: "/mk/cards/card-19.jpg", kind: "basic", crystal: "blue",
		effect: { move: 2, moveDiscountNext: 1 },
		enhanced: { move: 4, moveDiscountAll: 1 },
		desc: "移动 2；本回合下一次移动消耗 -1（最低 2）；消耗蓝晶：移动 4，本回合所有移动消耗 -1（最低 2）" },
	{ id: "battle-rage", name: "战怒", image: "/mk/cards/card-26.jpg", kind: "basic", crystal: "red",
		effect: { choice: [
			{ label: "攻击 +2（近战）", effect: { attacks: [atk(2)] } },
			{ label: "格挡 +2", effect: { blocks: [blk(2)] } },
		], combatWoundCleanup: true },
		enhanced: { attacks: [atk(4)], attackBoostNext: 1, combatWoundCleanup: true },
		desc: "攻击 2 或格挡 2（二选一）；本回合结束时，可弃掉本场战斗中受到的一张创伤卡；消耗红晶：攻击 +4（近战），攻击阶段接下来 2 张提供攻击的牌（含横置）攻击 +1，并同样可在回合末弃 1 张本场创伤" },
	{ id: "ruthless-coercion-card", name: "无情威压", image: "/mk/cards/card-27.jpg", kind: "basic", crystal: "white",
		effect: { influence: 2, recruitDiscount: 2 },
		enhanced: { influence: 6, reputation: -1, special: "ready-all" },
		desc: "影响力 2，本回合招募部队费用 -2（以此法招募则声誉 -1）；消耗白晶：影响力 6、声誉 -1，并可支付 2 影响力重整所有部队" },
];

/** 英雄专属替换卡：按卡面逐字重校 */
export const HERO_SPECIAL_CARDS: ActionCardDef[] = [
	{ id: "battle-versatility", name: "灵活战斗", image: "/mk/cards/card-25.jpg", kind: "basic", crystal: "red",
		effect: { choice: [
			{ label: "攻击 +2（近战）", effect: { attacks: [atk(2)] } },
			{ label: "格挡 +2", effect: { blocks: [blk(2)] } },
			{ label: "远程攻击 +1", effect: { attacks: [atk(1, "ranged")] } },
		] },
		enhanced: { choice: [
			{ label: "攻击 +4（近战）", effect: { attacks: [atk(4)] } },
			{ label: "格挡 +4", effect: { blocks: [blk(4)] } },
			{ label: "火焰攻击 +3（近战）", effect: { attacks: [atk(3, "melee", "fire")] } },
			{ label: "火焰格挡 +3", effect: { blocks: [blk(3, "fire")] } },
			{ label: "远程攻击 +3", effect: { attacks: [atk(3, "ranged")] } },
			{ label: "攻城攻击 +2", effect: { attacks: [atk(2, "siege")] } },
		] },
		desc: "攻击 2、格挡 2 或远程攻击 1（三选一）；消耗红晶：攻击 4、格挡 4、火焰攻击 3、火焰格挡 3、远程攻击 3 或攻城攻击 2（六选一）" },
	{ id: "instinct", name: "本能", image: "/mk/cards/card-28.jpg", kind: "basic", crystal: "red",
		effect: { move: 2, influence: 2, choice: [
			{ label: "攻击 +2（近战）", effect: { attacks: [atk(2)] } },
			{ label: "格挡 +2", effect: { blocks: [blk(2)] } },
		] },
		enhanced: { move: 4, influence: 4, choice: [
			{ label: "攻击 +4（近战）", effect: { attacks: [atk(4)] } },
			{ label: "格挡 +4", effect: { blocks: [blk(4)] } },
		] },
		desc: "移动 2、影响力 2，并选择攻击 2 或格挡 2；消耗红晶：移动 4、影响力 4，并选择攻击 4 或格挡 4" },
	{ id: "savage-harvesting", name: "野蛮收获", image: "/mk/cards/card-04.jpg", kind: "basic", crystal: "green",
		effect: { move: 2, harvest: 1 },
		enhanced: { move: 4, harvest: 2 },
		desc: "移动 2；本回合一次，你移动一格时可弃掉一张牌，获得同色魔晶（神器则任选颜色）；消耗绿晶：移动 4，本回合每次移动一格都可弃牌换魔晶" },
	{ id: "cold-toughness", name: "寒冰护体", image: "/mk/cards/card-21.jpg", kind: "basic", crystal: "blue",
		effect: { choice: [
			{ label: "攻击 +2（近战）", effect: { attacks: [atk(2)] } },
			{ label: "寒冰格挡 +3", effect: { blocks: [blk(3, "ice")] } },
		] },
		enhanced: { blocks: [blk(5, "ice")], special: "cold-toughness" },
		desc: "攻击 2 或寒冰格挡 3（二选一）；消耗蓝晶：寒冰格挡 5，所格挡的敌人每有一个能力/抗性颜色再 +1" },
	{ id: "onward", name: "永不止步", image: "/mk/cards/card-18.jpg", kind: "basic", crystal: "blue",
		effect: { move: 2, moveBonusNext: 1 },
		enhanced: { move: 4, moveBonusAll: 1 },
		desc: "移动 2；本回合下一张提供移动力的牌（含横置）额外 +1；消耗蓝晶：移动 4，本回合之后每张提供移动力的牌额外 +1" },
	{ id: "one-with-the-land-card", name: "大地之子", image: "/mk/cards/card-05.jpg", kind: "basic", crystal: "green",
		effect: { move: 2, choice: [
			{ label: "治疗 +1", effect: { heal: 1 } },
			{ label: "格挡 +2", effect: { blocks: [blk(2)] } },
		] },
		enhanced: { move: 4, choice: [
			{ label: "治疗 +2", effect: { heal: 2 } },
			{ label: "地形格挡（数值＝所在格地形消耗；白昼火焰 / 黑夜寒冰）", effect: { special: "terrain-block" } },
		] },
		desc: "移动 2，并选择治疗 1 或格挡 2；消耗绿晶：移动 4，并选择治疗 2 或“格挡＝所在格地形移动消耗”（白昼为火焰格挡，黑夜为寒冰格挡）" },
	{ id: "axe-throw", name: "飞斧", image: "/mk/cards/card-12.jpg", kind: "basic", crystal: "white",
		effect: { choice: [
			{ label: "移动 +2", effect: { move: 2 } },
			{ label: "远程攻击 +1（击败敌人则声誉 +1）", effect: { attacks: [atk(1, "ranged", "physical", { reputation: 1 })] } },
		] },
		enhanced: { attacks: [atk(3, "ranged", "physical", { fame: 1 })], special: "axe-discard" },
		desc: "移动 2 或远程攻击 1（击败敌人则声誉 +1）；消耗白晶：远程攻击 3（击败敌人则名望 +1），可弃 1 张牌使攻击 +1" },
	{ id: "noble-manners", name: "高贵气质", image: "/mk/cards/card-13.jpg", kind: "basic", crystal: "white",
		effect: { influence: 2, interactionFame: 1 },
		enhanced: { influence: 4, interactionFame: 1, interactionReputation: 1 },
		desc: "影响力 2；交涉中打出：名望 +1；消耗白晶：影响力 4；交涉中打出：名望 +1、声誉 +1" },
	{ id: "crystal-joy", name: "欢悦魔晶", image: "/mk/cards/card-20.jpg", kind: "basic", crystal: "blue",
		effect: { choice: BASIC_COLORS.map((c) => ({
			label: `支付 1 点${LABEL[c]}魔力 → 获得 1 颗${LABEL[c]}魔晶`,
			payMana: c as "red" | "blue" | "green" | "white",
			effect: { crystal: c },
		})), retain: "basic" },
		enhanced: { choice: BASIC_COLORS.map((c) => ({
			label: `获得 1 颗${LABEL[c]}魔晶`,
			effect: { crystal: c },
		})), retain: "strong" },
		desc: "支付 1 点基本色魔力：获得 1 颗同色魔晶；回合结束时可弃掉另一张非创伤牌将本牌收回手牌；消耗蓝晶：获得 1 颗任意基础色魔晶，回合结束时可弃任意另一张牌（含创伤）收回本牌" },
];

/** 技能卡（升级奖励，按中文技能扫描图重新校对） */
export const SKILL_POOL: ActionCardDef[] = [
	{ id: "sk-01", name: "火焰箭矢", kind: "skill", image: "/mk/skills/skill-01.jpg", crystal: "red",
		effect: { crystal: "red" }, enhanced: { attacks: [atk(3, "ranged", "fire")] },
		desc: "获得 1 颗红晶；消耗红晶：远程火焰攻击 3" },
	{ id: "sk-02", name: "寒冰箭矢", kind: "skill", image: "/mk/skills/skill-02.jpg", crystal: "blue",
		effect: { crystal: "blue" }, enhanced: { attacks: [atk(3, "ranged", "ice")] },
		desc: "获得 1 颗蓝晶；消耗蓝晶：远程寒冰攻击 3" },
	{ id: "sk-03", name: "迅捷箭矢", kind: "skill", image: "/mk/skills/skill-03.jpg", crystal: "white",
		effect: { crystal: "white" }, enhanced: { attacks: [atk(4, "ranged")] },
		desc: "获得 1 颗白晶；消耗白晶：远程攻击 4" },
	{ id: "sk-05", name: "血色狂怒", kind: "skill", image: "/mk/skills/skill-05.jpg", crystal: "red",
		effect: { choice: [
			{ label: "攻击 +2（近战）", effect: { attacks: [atk(2)] } },
			{ label: "攻击 +5（近战），受到 1 张创伤", effect: { attacks: [atk(5)] }, takeWound: 1 },
		] },
		enhanced: { choice: [
			{ label: "攻击 +4（近战）", effect: { attacks: [atk(4)] } },
			{ label: "攻击 +9（近战），受到 1 张创伤", effect: { attacks: [atk(9)] }, takeWound: 1 },
		] },
		desc: "攻击 2，或受到 1 张创伤使攻击 +5（近战）；消耗红晶：攻击 4，或受到 1 张创伤使攻击 +9（近战）" },
	{ id: "sk-09", name: "胁迫", kind: "skill", image: "/mk/skills/skill-09.jpg", crystal: "red",
		effect: { choice: [
			{ label: "影响力 +4、声誉 -1", effect: { influence: 4, reputation: -1 } },
			{ label: "攻击 +3（近战）、声誉 -1", effect: { attacks: [atk(3)], reputation: -1 } },
		] },
		enhanced: { choice: [
			{ label: "影响力 +8、声誉 -2", effect: { influence: 8, reputation: -2 } },
			{ label: "攻击 +7（近战）、声誉 -2", effect: { attacks: [atk(7)], reputation: -2 } },
		] },
		desc: "影响力 +4 或攻击 +3（近战），声誉 -1；消耗红晶：影响力 +8 或攻击 +7（近战），声誉 -2" },
	{ id: "sk-10", name: "冰霜之桥", kind: "skill", image: "/mk/skills/skill-10.jpg", crystal: "blue",
		effect: { move: 2, swampCost1: true },
		enhanced: { move: 4, swampCost1: true, waterPassable: true },
		desc: "移动 2；本回合沼泽移动消耗降为 1；消耗蓝晶：移动 4；本回合可穿越湖泊，湖泊与沼泽移动消耗降为 1" },
	{ id: "sk-14", name: "纯净魔法", kind: "skill", image: "/mk/skills/skill-14.jpg", crystal: "blue",
		effect: { choice: [
			{ label: "支付 1 点绿魔力：移动 +4", payMana: "green", effect: { move: 4 } },
			{ label: "支付 1 点白魔力：影响力 +4", payMana: "white", effect: { influence: 4 } },
			{ label: "支付 1 点蓝魔力：格挡 +4", payMana: "blue", effect: { blocks: [blk(4)] } },
			{ label: "支付 1 点红魔力：攻击 +4（近战）", payMana: "red", effect: { attacks: [atk(4)] } },
		] },
		enhanced: { choice: [
			{ label: "支付 1 点绿魔力：移动 +7", payMana: "green", effect: { move: 7 } },
			{ label: "支付 1 点白魔力：影响力 +7", payMana: "white", effect: { influence: 7 } },
			{ label: "支付 1 点蓝魔力：格挡 +7", payMana: "blue", effect: { blocks: [blk(7)] } },
			{ label: "支付 1 点红魔力：攻击 +7（近战）", payMana: "red", effect: { attacks: [atk(7)] } },
		] },
		desc: "支付 1 点魔力：绿→移动 4 / 白→影响力 4 / 蓝→格挡 4 / 红→攻击 4（近战）；消耗蓝晶：改为 7" },
	{ id: "sk-15", name: "英雄事迹", kind: "skill", image: "/mk/skills/skill-15.jpg", crystal: "white",
		effect: { influence: 3 }, enhanced: { influence: 6, recruitBonus: true },
		desc: "影响力 3；消耗白晶：影响力 6，且本回合每次在村庄招募部队时额外 +1 声誉、+1 名望" },
	{ id: "sk-16", name: "再生", kind: "skill", image: "/mk/skills/skill-16.jpg", crystal: "green",
		effect: { heal: 1 }, enhanced: { heal: 2, readyUnits: true },
		desc: "治疗 1 张创伤；消耗绿晶：治疗 2 张创伤，并使所有部队恢复就绪并解除击伤" },
	{ id: "sk-17", name: "冲锋陷阵", kind: "skill", image: "/mk/skills/skill-17.jpg", crystal: "red",
		effect: { attacks: [atk(2)], blocks: [blk(2)] },
		enhanced: { attacks: [atk(3)], blocks: [blk(3)] },
		desc: "攻击 +2（近战）、格挡 +2；消耗红晶：攻击 +3（近战）、格挡 +3" },
	{ id: "sk-19", name: "外交", kind: "skill", image: "/mk/skills/skill-19.jpg", crystal: "white",
		effect: { influence: 2, influenceAsBlock: "physical" },
		enhanced: { influence: 4, choice: [
			{ label: "本回合可用影响力作为寒冰格挡", effect: { influenceAsBlock: "ice" } },
			{ label: "本回合可用影响力作为火焰格挡", effect: { influenceAsBlock: "fire" } },
		] },
		desc: "影响力 2；本回合可用影响力作为格挡；消耗白晶：影响力 4；本回合可用影响力作为寒冰或火焰格挡（二选一）" },
	{ id: "sk-27", name: "学习", kind: "skill", image: "/mk/skills/skill-27.jpg", crystal: "white",
		effect: { influence: 2 }, enhanced: { influence: 4, advancedOffer: true },
		desc: "影响力 2；消耗白晶：影响力 4，并可支付 2 影响力从 3 张高级行动牌中选 1 张加入手牌" },
	{ id: "sk-37", name: "迂回避", kind: "skill", image: "/mk/skills/skill-37.jpg", crystal: "white",
		effect: { reduceEnemyAttack: 2 },
		enhanced: { reduceEnemyAttack: 4 },
		desc: "战斗中使敌人攻击 -2；若在攻击阶段之前打出且手牌中没有创伤卡，攻击阶段获得攻击 +1（近战）；消耗白晶：攻击 -4" },
	{ id: "sk-38", name: "不屈不挠", kind: "skill", image: "/mk/skills/skill-38.jpg", crystal: "green",
		effect: { unyielding: "basic", move: 2, influence: 2, choice: [
			{ label: "攻击 +2（近战）", effect: { attacks: [atk(2)] } },
			{ label: "格挡 +2", effect: { blocks: [blk(2)] } },
		] },
		enhanced: { unyielding: "strong", move: 3, influence: 3, choice: [
			{ label: "攻击 +3（近战）", effect: { attacks: [atk(3)] } },
			{ label: "格挡 +3", effect: { blocks: [blk(3)] } },
		] },
		desc: "移动 2、影响力 2，并选择攻击 2 或格挡 2；可弃 1 张创伤牌使数值各 +1；消耗绿晶：基础值 3；可弃任意张牌（至多 1 张创伤），每张使数值各 +2" },
	/* ---- 原版技能第二批（按扫描图转录） ---- */
	{ id: "sk-04", name: "粉碎箭矢", kind: "skill", image: "/mk/skills/skill-04.jpg", crystal: "green",
		effect: { crystal: "green" }, enhanced: { attacks: [atk(3, "siege")] },
		desc: "获得 1 颗绿晶；消耗绿晶：攻城攻击 3" },
	{ id: "sk-06", name: "寒冰之盾", kind: "skill", image: "/mk/skills/skill-06.jpg", crystal: "blue",
		effect: { blocks: [blk(3, "ice")] }, enhanced: { blocks: [blk(3, "ice")], reduceEnemyArmor: 3 },
		desc: "寒冰格挡 3；消耗蓝晶：寒冰格挡 3，并使本场战斗中该敌人护甲降低 3（最低 1）" },
	{ id: "sk-08", name: "提神漫步", kind: "skill", image: "/mk/skills/skill-08.jpg", crystal: "green",
		effect: { move: 2, heal: 1 }, enhanced: { move: 4, heal: 2 },
		desc: "移动 2 并治疗 1 张创伤（战斗中打出仅获得移动力）；消耗绿晶：移动 4 并治疗 2 张创伤" },
	{ id: "sk-11", name: "清风之歌", kind: "skill", image: "/mk/skills/skill-11.jpg", crystal: "blue",
		effect: { move: 2, terrainDiscount: 1 }, enhanced: { move: 2, terrainDiscount: 2, waterFree: true },
		desc: "移动 2；本回合平原 / 荒漠 / 沼泽移动费用降低 1（最低 0）；消耗蓝晶：上述地形移动费用降低 2（最低 0），且本回合可支付 1 点蓝魔力穿越湖泊（湖泊移动费用 0）" },
	{ id: "sk-12", name: "迷途寻踪", kind: "skill", image: "/mk/skills/skill-12.jpg", crystal: "green",
		effect: { move: 2, moveDiscountAll: 1 }, enhanced: { move: 4, moveDiscountAll: 9 },
		desc: "移动 2；本回合所有地形移动费用降低 1（最低 2）；消耗绿晶：移动 4；本回合所有地形移动费用降至 2（最低 2）" },
	{ id: "sk-20", name: "求援", kind: "skill", image: "/mk/skills/skill-20.jpg", crystal: "green",
		effect: { influence: 3, special: "wound-influence-1" }, enhanced: { influence: 5, special: "wound-influence-2" },
		desc: "影响力 3；手牌与受伤部队中每有 1 张创伤卡，额外 +1 影响力；消耗绿晶：影响力 5，每张创伤额外 +2 影响力" },
	{ id: "sk-24", name: "伏击", kind: "skill", image: "/mk/skills/skill-24.jpg", crystal: "green",
		effect: { move: 2, firstAttackNext: 1, firstBlockNext: 2 },
		enhanced: { move: 4, firstAttackNext: 2, firstBlockNext: 4 },
		desc: "移动 2；本回合打出的第一张攻击牌数值 +1 或第一张格挡牌数值 +2（以先打出者为准）；消耗绿晶：移动 4；第一张攻击牌 +2 或第一张格挡牌 +4（以先打出者为准）" },
	/* ---- 原版技能第三批（按扫描图转录） ---- */
	{ id: "sk-13", name: "鲜血仪式", kind: "skill", image: "/mk/skills/skill-13.jpg", crystal: "red",
		effect: { takeWound: 1, crystal: "red", manaAny: 1 },
		enhanced: { takeWound: 1, manaAny: 3, crystalForMana: true },
		desc: "受到 1 张创伤；获得 1 颗红魔晶与 1 点任意颜色魔力；消耗红晶：受到 1 张创伤；获得 3 点任意颜色魔力，并可支付 1 点基本色魔力换取 1 颗同色魔晶" },
	{ id: "sk-18", name: "稳步前进", kind: "skill", image: "/mk/skills/skill-18.jpg", crystal: "blue",
		effect: { move: 2, recycle: "bottom" }, enhanced: { move: 4, recycle: "top" },
		desc: "移动 2；回合结束时可将本牌放到牌库底而非弃牌堆；消耗蓝晶：移动 4；回合结束时可将本牌放到牌库顶" },
	{ id: "sk-21", name: "分解", kind: "skill", image: "/mk/skills/skill-21.jpg", crystal: "red",
		effect: { salvage: "same" }, enhanced: { salvage: "different" },
		desc: "从手牌移除 1 张行动牌，获得 2 颗与其同色的魔晶；消耗红晶：改为获得 2 颗不同色、且均与移除牌不同色的魔晶" },
	{ id: "sk-22", name: "魔晶精通", kind: "skill", image: "/mk/skills/skill-22.jpg", crystal: "blue",
		effect: { crystalOwned: true }, enhanced: { refundCrystals: true },
		desc: "获得 1 颗你已拥有魔晶的同色魔晶（自选一种已有颜色）；消耗蓝晶：本回合结束时，你本回合支付的所有魔晶返回物品栏" },
	{ id: "sk-29", name: "反戈一击", kind: "skill", image: "/mk/skills/skill-29.jpg", crystal: "red",
		effect: { attacks: [atk(2)], blockedAttackPer: 2 },
		enhanced: { attacks: [atk(4)], blockedAttackPer: 3 },
		desc: "攻击 +2（近战）；本回合每格挡过 1 个敌人，此攻击额外 +2；消耗红晶：攻击 +4（近战），每格挡过 1 个敌人额外 +3" },
	{ id: "sk-34", name: "法术熔炉", kind: "skill", image: "/mk/skills/skill-34.jpg", crystal: "blue",
		effect: { crystalChoose: 1 }, enhanced: { crystalChoose: 2 },
		desc: "选择法术供应区 1 张法术牌，获得 1 颗同色魔晶；消耗蓝晶：获得 2 颗不同色的魔晶" },
	{ id: "sk-35", name: "骑士精神", kind: "skill", image: "/mk/skills/skill-35.jpg", crystal: "white",
		effect: { choice: [
			{ label: "攻击 +3（近战）", effect: { attacks: [atk(3)] } },
			{ label: "攻击 +2（近战），本次攻击每击败一个敌人声誉 +1", effect: { attacks: [atk(2, "melee", "physical", { reputation: 1 })] } },
		] },
		enhanced: { choice: [
			{ label: "攻击 +6（近战）", effect: { attacks: [atk(6)] } },
			{ label: "攻击 +4（近战），本次攻击每击败一个敌人声誉 +1、名望 +1", effect: { attacks: [atk(4, "melee", "physical", { reputation: 1, fame: 1 })] } },
		] },
		desc: "攻击 +3（近战），或攻击 +2（近战）且本次攻击每击败一个敌人声誉 +1；消耗白晶：攻击 +6（近战），或攻击 +4（近战）且本次攻击每击败一个敌人声誉 +1、名望 +1" },
];

/** 神器：每回合可“使用”一次基础效果，或“弃置”（移出游戏）发动强化效果 */
export const ARTIFACT_POOL: ActionCardDef[] = [
	{ id: "af-05", name: "红宝石戒指", kind: "artifact", image: "/mk/artifacts/art-05.jpg",
		effect: { mana: "red", crystal: "red", fame: 1 },
		enhanced: { special: "infinite-red" },
		desc: "每回合一次：获得 1 点红魔力、1 颗红晶、名望 +1；弃置：本回合拥有无限红魔力（夜晚兼无限黑魔力）" },
	{ id: "af-06", name: "蓝宝石戒指", kind: "artifact", image: "/mk/artifacts/art-06.jpg",
		effect: { mana: "blue", crystal: "blue", fame: 1 },
		enhanced: { special: "infinite-blue" },
		desc: "每回合一次：获得 1 点蓝魔力、1 颗蓝晶、名望 +1；弃置：本回合拥有无限蓝魔力（夜晚兼无限黑魔力）" },
	{ id: "af-07", name: "钻石戒指", kind: "artifact", image: "/mk/artifacts/art-07.jpg",
		effect: { mana: "white", crystal: "white", fame: 1 },
		enhanced: { special: "infinite-white" },
		desc: "每回合一次：获得 1 点白魔力、1 颗白晶、名望 +1；弃置：本回合拥有无限白魔力（夜晚兼无限黑魔力）" },
	{ id: "af-08", name: "翡翠戒指", kind: "artifact", image: "/mk/artifacts/art-08.jpg",
		effect: { mana: "green", crystal: "green", fame: 1 },
		enhanced: { special: "infinite-green" },
		desc: "每回合一次：获得 1 点绿魔力、1 颗绿晶、名望 +1；弃置：本回合拥有无限绿魔力（夜晚兼无限黑魔力）" },
	{ id: "af-11", name: "无尽金币包", kind: "artifact", image: "/mk/artifacts/art-11.jpg",
		effect: { influence: 4, fame: 2 },
		enhanced: { influence: 9, fame: 3 },
		desc: "每回合一次：影响力 +4、名望 +2；弃置：影响力 +9、名望 +3" },
	{ id: "af-13", name: "黄金圣杯", kind: "artifact", image: "/mk/artifacts/art-13.jpg",
		effect: { heal: 2, special: "grail-basic" },
		enhanced: { heal: 6, special: "grail-strong" },
		desc: "每回合一次：治疗 2 张创伤，每实际治疗 1 张名望 +1；弃置：治疗 6 张创伤，每实际治疗 1 张抽 1 张牌" },
	{ id: "af-20", name: "灵魂收割者", kind: "artifact", image: "/mk/artifacts/art-20.jpg",
		effect: { attacks: [atk(3, "melee", "physical", { crystalOnKill: true })] },
		enhanced: { attacks: [atk(8, "melee", "physical", { crystalOnKill: true })] },
		desc: "每回合一次：攻击 +3（近战）；弃置：攻击 +8（近战）；此攻击击败敌人时按其抗性获得魔晶（抗火→红、抗冰→蓝、抗物理→绿，否则白）" },
	{ id: "af-21", name: "亡君之盾", kind: "artifact", image: "/mk/artifacts/art-21.jpg",
		effect: { blocks: [blk(6)] }, enhanced: { blocks: [blk(8, "coldfire")] },
		desc: "每回合一次：格挡 6；弃置：寒火格挡 8" },
	{ id: "af-09", name: "公正之剑", kind: "artifact", image: "/mk/artifacts/art-09.jpg",
		effect: { special: "justice-sword", killFameBonus: 1 },
		enhanced: { special: "justice-sword-strong", killFameBonus: 1, doublePhysicalAttack: true, stripPhysicalResist: true },
		desc: "战斗中每回合一次：从手牌弃掉任意数量行动牌，每弃 1 张获得攻击 +3（近战）；本回合每击败一个敌人名望 +1；弃置：本回合攻击阶段物理攻击总值翻倍，本回合所有敌人失去物理抗性，且每击败一个敌人名望 +1" },
	{ id: "af-12", name: "无尽宝石袋", kind: "artifact", image: "/mk/artifacts/art-12.jpg",
		effect: { special: "gem-bag", fame: 1 },
		enhanced: { special: "gem-bag-strong" },
		desc: "每回合一次：投掷一颗魔力骰子两次，获得掷到的同色魔晶（金色骰可选颜色，黑色骰不获得），名望 +1；弃置：获得红 / 蓝 / 绿 / 白魔力各 1 点，并额外获得 1 点金色（万能）魔力" },
];

/**
 * 高级行动牌：在修道院 / 遗迹以影响力习得，或升级奖励。
 * 用法与基础行动牌相同：基础效果免费，强化效果需支付对应颜色魔力（或魔晶）。
 */
export const ADVANCED_POOL: ActionCardDef[] = [
	{ id: "adv-swift-stride", name: "疾风步", kind: "advanced", crystal: "green",
		effect: { move: 4 },
		enhanced: { move: 6 },
		desc: "移动 4；消耗绿晶或魔力：移动 6" },
	{ id: "adv-siege-ram", name: "攻城重锤", kind: "advanced", crystal: "red",
		effect: { attacks: [atk(3, "siege")] },
		enhanced: { attacks: [atk(5, "siege")] },
		desc: "攻城攻击 3；消耗红晶或魔力：攻城攻击 5" },
	{ id: "adv-ice-bulwark", name: "寒冰壁垒", kind: "advanced", crystal: "blue",
		effect: { blocks: [blk(4, "ice")], draw: 1 },
		enhanced: { blocks: [blk(7, "ice")], draw: 1 },
		desc: "寒冰格挡 4 并抽 1 张牌；消耗蓝晶或魔力：寒冰格挡 7 并抽 1 张牌" },
	{ id: "adv-field-medic", name: "战地急救", kind: "advanced", crystal: "green",
		effect: { heal: 2, move: 2 },
		enhanced: { heal: 3, move: 4 },
		desc: "治疗 2 张创伤并移动 2；消耗绿晶或魔力：治疗 3 张创伤并移动 4" },
	{ id: "adv-diplomacy", name: "外交斡旋", kind: "advanced", crystal: "white",
		effect: { influence: 4, reputation: 1 },
		enhanced: { influence: 7, reputation: 1 },
		desc: "影响力 4、声誉 +1；消耗白晶或魔力：影响力 7、声誉 +1" },
	{ id: "adv-flame-blade", name: "烈焰之刃", kind: "advanced", crystal: "red",
		effect: { attacks: [atk(4, "melee", "fire")] },
		enhanced: { attacks: [atk(7, "melee", "fire")] },
		desc: "近战火焰攻击 4；消耗红晶或魔力：近战火焰攻击 7" },
	{ id: "adv-warcry", name: "战场怒吼", kind: "advanced", crystal: "blue",
		effect: { move: 2, influence: 2, choice: [
			{ label: "攻击 +3（近战）", effect: { attacks: [atk(3)] } },
			{ label: "格挡 +3", effect: { blocks: [blk(3)] } },
		] },
		enhanced: { move: 4, influence: 4, choice: [
			{ label: "攻击 +5（近战）", effect: { attacks: [atk(5)] } },
			{ label: "格挡 +5", effect: { blocks: [blk(5)] } },
		] },
		desc: "移动 2、影响力 2，并选择攻击 3 或格挡 3；消耗蓝晶或魔力：移动 4、影响力 4，并选择攻击 5 或格挡 5" },
	{ id: "adv-relentless", name: "强攻猛打", kind: "advanced", crystal: "white",
		effect: { choice: [
			{ label: "攻击 +3（近战）", effect: { attacks: [atk(3)] } },
			{ label: "格挡 +3", effect: { blocks: [blk(3)] } },
			{ label: "远程攻击 +2", effect: { attacks: [atk(2, "ranged")] } },
		] },
		enhanced: { choice: [
			{ label: "攻击 +5（近战）", effect: { attacks: [atk(5)] } },
			{ label: "格挡 +5", effect: { blocks: [blk(5)] } },
			{ label: "远程攻击 +4", effect: { attacks: [atk(4, "ranged")] } },
			{ label: "攻城攻击 +3", effect: { attacks: [atk(3, "siege")] } },
		] },
		desc: "攻击 3、格挡 3 或远程攻击 2（三选一）；消耗白晶或魔力：攻击 5、格挡 5、远程攻击 4 或攻城攻击 3（四选一）" },
];

/**
 * 法术牌：只能在法师塔习得，必须支付对应颜色魔力才能施放（不能消耗魔晶代替）。
 * 基础效果：支付 1 点对应颜色魔力。
 * 强化效果：仅黑夜可用，除对应颜色魔力外额外支付 1 点黑色 / 万能魔力。
 */
export const SPELL_POOL: ActionCardDef[] = [
	{ id: "sp-flame-burst", name: "烈焰爆破", kind: "spell", crystal: "red",
		effect: { attacks: [atk(4, "ranged", "fire")] },
		enhanced: { attacks: [atk(8, "ranged", "fire")] },
		desc: "基础（1 点红魔力）：远程火焰攻击 4；强化（黑夜，红魔力 + 1 点黑/万能魔力）：远程火焰攻击 8" },
	{ id: "sp-fire-wall", name: "烈焰护墙", kind: "spell", crystal: "red",
		effect: { blocks: [blk(4, "fire")] },
		enhanced: { blocks: [blk(8, "fire")] },
		desc: "基础（1 点红魔力）：火焰格挡 4；强化（黑夜，红魔力 + 1 点黑/万能魔力）：火焰格挡 8" },
	{ id: "sp-ice-lance", name: "寒冰长矛", kind: "spell", crystal: "blue",
		effect: { attacks: [atk(4, "ranged", "ice")] },
		enhanced: { attacks: [atk(8, "ranged", "ice")] },
		desc: "基础（1 点蓝魔力）：远程寒冰攻击 4；强化（黑夜，蓝魔力 + 1 点黑/万能魔力）：远程寒冰攻击 8" },
	{ id: "sp-frost-shell", name: "霜甲术", kind: "spell", crystal: "blue",
		effect: { blocks: [blk(5, "ice")] },
		enhanced: { blocks: [blk(9, "ice")] },
		desc: "基础（1 点蓝魔力）：寒冰格挡 5；强化（黑夜，蓝魔力 + 1 点黑/万能魔力）：寒冰格挡 9" },
	{ id: "sp-time-warp", name: "时空之门", kind: "spell", crystal: "white",
		effect: { move: 4 },
		enhanced: { move: 8 },
		desc: "基础（1 点白魔力）：移动 4；强化（黑夜，白魔力 + 1 点黑/万能魔力）：移动 8" },
	{ id: "sp-mind-read", name: "读心术", kind: "spell", crystal: "white",
		effect: { influence: 4 },
		enhanced: { influence: 8, fame: 2 },
		desc: "基础（1 点白魔力）：影响力 4；强化（黑夜，白魔力 + 1 点黑/万能魔力）：影响力 8、名望 +2" },
	{ id: "sp-nature-boon", name: "大地恩泽", kind: "spell", crystal: "green",
		effect: { heal: 2 },
		enhanced: { heal: 4 },
		desc: "基础（1 点绿魔力）：治疗 2 张创伤；强化（黑夜，绿魔力 + 1 点黑/万能魔力）：治疗 4 张创伤" },
	{ id: "sp-verdant-growth", name: "藤蔓缠绕", kind: "spell", crystal: "green",
		effect: { move: 3, choice: [
			{ label: "攻击 +3（近战）", effect: { attacks: [atk(3)] } },
			{ label: "格挡 +3", effect: { blocks: [blk(3)] } },
		] },
		enhanced: { move: 5, choice: [
			{ label: "攻击 +6（近战）", effect: { attacks: [atk(6)] } },
			{ label: "格挡 +6", effect: { blocks: [blk(6)] } },
		] },
		desc: "基础（1 点绿魔力）：移动 3，并选择攻击 3 或格挡 3；强化（黑夜，绿魔力 + 1 点黑/万能魔力）：移动 5，并选择攻击 6 或格挡 6" },
];

/** 全部卡牌索引 */
export const ALL_CARDS: Record<string, ActionCardDef> = Object.fromEntries(
	[...BASIC_CARDS, ...EXTRA_BASIC_POOL, ...HERO_SPECIAL_CARDS, ...SKILL_POOL, ...ARTIFACT_POOL, ...ADVANCED_POOL, ...SPELL_POOL].map((c) => [c.id, c]),
);

export function cardOf(id: string): ActionCardDef | undefined {
	return ALL_CARDS[id];
}

/** 根据英雄构造 16 张基础行动牌（含 1 张专属替换） */
export function buildStartingDeck(specialId: string): string[] {
	const counts: Record<string, number> = {
		rage: 2, determination: 2, swiftness: 2, march: 2, stamina: 2,
		tranquility: 1, promise: 1, threaten: 1, crystallize: 1,
		"mana-draw": 1, concentration: 1, improvisation: 1,
	};
	const replacements: Record<string, string> = {
		"battle-versatility": "rage",
		"instinct": "threaten",
		"savage-harvesting": "march",
		"cold-toughness": "determination",
		"onward": "stamina",
		"one-with-the-land-card": "tranquility",
		"axe-throw": "swiftness",
		"noble-manners": "promise",
		"crystal-joy": "crystallize",
	};
	const target = replacements[specialId];
	if (target && HERO_SPECIAL_CARDS.some((c) => c.id === specialId)) {
		counts[target] = (counts[target] ?? 1) - 1;
		counts[specialId] = 1;
	}
	const deck: string[] = [];
	for (const [id, count] of Object.entries(counts)) {
		for (let i = 0; i < count; i++) deck.push(id);
	}
	return deck;
}

/** 效果是否包含任何可执行内容（用于选项/阶段过滤） */
export function hasAnyEffect(eff: CardEffect | undefined): boolean {
	if (!eff) return false;
	return Boolean(
		eff.attacks?.length ||
			eff.blocks?.length ||
			eff.move ||
			eff.influence ||
			eff.reputation ||
			eff.fame ||
			eff.draw ||
			eff.heal ||
			eff.crystal ||
			eff.mana ||
			eff.interactionFame ||
			eff.interactionReputation ||
			eff.special ||
			eff.choice?.length ||
			eff.swampCost1 ||
			eff.waterPassable ||
			eff.influenceAsBlock ||
			eff.moveBonusNext ||
			eff.moveBonusAll ||
			eff.harvest ||
			eff.reduceEnemyAttack ||
			eff.retain ||
			eff.unyielding ||
			eff.recruitBonus ||
			eff.readyUnits ||
			eff.advancedOffer ||
			eff.readyOne ||
			eff.moveDiscountNext ||
			eff.moveDiscountAll ||
			eff.combatWoundCleanup ||
			eff.recruitDiscount ||
			eff.reduceEnemyArmor ||
			eff.terrainDiscount ||
			eff.waterFree ||
			eff.firstAttackNext ||
			eff.firstBlockNext ||
			eff.attackBoostNext ||
			eff.takeWound ||
			eff.manaAny ||
			eff.crystalForMana ||
			eff.recycle ||
			eff.salvage ||
			eff.crystalChoose ||
			eff.crystalOwned ||
			eff.refundCrystals ||
			eff.blockedAttackPer ||
			eff.killFameBonus ||
			eff.doublePhysicalAttack ||
			eff.stripPhysicalResist,
	);
}
