import type { UnitDef } from "./types";

/**
 * 部队（Units）：
 * - 在村庄花费影响力招募（招募费用 = cost），同时指挥的部队数不能超过「指挥上限」；
 * - 每轮每支部队可激活一次：战斗外提供移动/影响力/治疗，格挡阶段提供格挡，
 *   攻击/远程阶段提供对应攻击（远程/攻城同样受城防限制）；
 * - 英雄在格挡阶段受到创伤时，可用未受伤的部队代为承受：该部队被击伤（本轮不可再激活）；
 * - 新一轮开始时全部部队恢复就绪并治愈伤势。
 */
export const UNITS: UnitDef[] = [
	{
		id: "unit-scout",
		name: "荒原斥候",
		enName: "Scout",
		cost: 3,
		armor: 1,
		glyph: "斥",
		ability: { kind: "move", amount: 2, label: "移动 +2" },
		desc: "每轮一次：战斗外移动 +2。",
	},
	{
		id: "unit-archer",
		name: "林地弓手",
		enName: "Forest Archer",
		cost: 4,
		armor: 2,
		glyph: "弓",
		ability: { kind: "attack", attackKind: "ranged", element: "physical", amount: 2, label: "远程攻击 +2" },
		desc: "每轮一次：远程阶段提供远程攻击 +2。",
	},
	{
		id: "unit-swordsman",
		name: "佣兵剑士",
		enName: "Swordsman",
		cost: 4,
		armor: 3,
		glyph: "剑",
		ability: { kind: "attack", attackKind: "melee", element: "physical", amount: 3, label: "近战攻击 +3" },
		desc: "每轮一次：攻击阶段提供近战攻击 +3。",
	},
	{
		id: "unit-guardian",
		name: "塔盾卫士",
		enName: "Guardian",
		cost: 3,
		armor: 3,
		glyph: "盾",
		ability: { kind: "block", element: "physical", amount: 3, label: "格挡 +3" },
		desc: "每轮一次：格挡阶段提供格挡 +3。",
	},
	{
		id: "unit-priest",
		name: "随军牧师",
		enName: "Priest",
		cost: 4,
		armor: 1,
		glyph: "牧",
		ability: { kind: "heal", amount: 1, label: "治疗 1 张创伤" },
		desc: "每轮一次：战斗外治疗 1 张创伤（优先治疗手牌中的创伤卡）。",
	},
	{
		id: "unit-envoy",
		name: "精灵使者",
		enName: "Envoy",
		cost: 3,
		armor: 1,
		glyph: "使",
		ability: { kind: "influence", amount: 2, label: "影响力 +2" },
		desc: "每轮一次：战斗外影响力 +2。",
	},
	{
		id: "unit-mage",
		name: "冰霜法师",
		enName: "Frost Mage",
		cost: 5,
		armor: 2,
		glyph: "法",
		ability: { kind: "attack", attackKind: "ranged", element: "ice", amount: 3, label: "寒冰远程攻击 +3" },
		desc: "每轮一次：远程阶段提供寒冰远程攻击 +3。",
	},
	{
		id: "unit-knight",
		name: "重装骑士",
		enName: "Knight",
		cost: 6,
		armor: 4,
		glyph: "骑",
		ability: { kind: "attack", attackKind: "melee", element: "physical", amount: 5, label: "近战攻击 +5" },
		desc: "每轮一次：攻击阶段提供近战攻击 +5。",
	},
];

export const UNIT_BY_ID: Record<string, UnitDef> = Object.fromEntries(
	UNITS.map((u) => [u.id, u]),
);

export function unitOf(id: string): UnitDef | undefined {
	return UNIT_BY_ID[id];
}
