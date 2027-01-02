import type { EnemyDef, SiteDef, TerrainType } from "./types";

/**
 * 敌人数值按原版圆形 token 重新校对：
 * 顶部盾牌 = 护甲（Armor，达到即击败，无生命值），左侧拳头 = 攻击（Attack），底部红旗 = 名望（Fame）。
 * 右侧图标 = 特殊能力（迅捷/凶暴/剧毒/城防/抗性）。
 */
export const ENEMIES: EnemyDef[] = [
	{ id: "orc-marauder", name: "兽人掠夺者", token: "/mk/tokens/tok-030.jpg",
		attack: 4, armor: 3, resists: [], fame: 2, tier: 1 },
	{ id: "scavenger-wolf", name: "食腐狼", token: "/mk/tokens/tok-031.jpg",
		attack: 3, armor: 4, resists: [], abilities: ["迅捷"], swift: true, fame: 3, tier: 1 },
	{ id: "cave-bear", name: "洞穴巨熊", token: "/mk/tokens/tok-015.jpg",
		attack: 2, armor: 5, resists: ["physical"], abilities: ["物理抗性"], fame: 4, tier: 2 },
	{ id: "shadow-stalker", name: "暗影潜伏者", token: "/mk/tokens/tok-017.jpg",
		attack: 4, armor: 4, resists: [], abilities: ["迅捷"], swift: true, fame: 3, tier: 1 },
	{ id: "goblin-skirmisher", name: "哥布林游击兵", token: "/mk/tokens/tok-027.jpg",
		attack: 3, armor: 4, resists: [], fame: 4, tier: 1 },
	{ id: "bog-shaman", name: "沼泽巫医", token: "/mk/tokens/tok-026.jpg",
		attack: 3, armor: 5, resists: [], abilities: ["剧毒"], poison: true, fame: 3, tier: 1 },
	{ id: "venom-serpent", name: "毒沼女巫", token: "/mk/tokens/tok-020.jpg",
		attack: 5, armor: 5, resists: [], abilities: ["剧毒"], poison: true, fame: 4, tier: 2 },
	{ id: "flame-golem", name: "烈焰魔像", token: "/mk/tokens/tok-021.jpg",
		attack: 3, attackElement: "fire", armor: 4, resists: ["fire"], abilities: ["火焰攻击", "火焰抗性", "凶暴"], brutal: true, fame: 5, tier: 2 },
	{ id: "frost-wraith", name: "冰晶幽魂", token: "/mk/tokens/tok-024.jpg",
		attack: 2, attackElement: "ice", armor: 4, resists: ["ice"], abilities: ["寒冰攻击", "寒冰抗性", "迅捷"], swift: true, fame: 5, tier: 2 },
	{ id: "blood-lord", name: "血焰领主", token: "/mk/tokens/tok-033.jpg",
		attack: 5, armor: 7, resists: ["fire", "ice"], abilities: ["城防", "火焰抗性", "寒冰抗性"], fortified: 1, fame: 8, tier: 3 },
	{ id: "abyss-guardian", name: "深渊守卫", token: "/mk/tokens/tok-036.jpg",
		attack: 6, attackElement: "fire", armor: 6, resists: ["ice"], abilities: ["火焰攻击", "寒冰抗性", "凶暴"], brutal: true, fame: 7, tier: 3 },
	{ id: "red-drake", name: "赤鳞幼龙", token: "/mk/tokens/tok-035.jpg",
		attack: 3, attackElement: "ice", armor: 7, resists: ["fire"], abilities: ["寒冰攻击", "火焰抗性", "迅捷"], swift: true, fame: 7, tier: 3 },
	/* ---- 冒险站点 / 守军专属敌人 ---- */
	{ id: "den-guardian", name: "巢穴守卫", token: "/mk/tokens/tok-043.jpg",
		attack: 5, armor: 4, resists: [], abilities: ["凶暴"], brutal: true, fame: 4, tier: 2 },
	{ id: "keep-garrison", name: "要塞守军", token: "/mk/tokens/tok-014.jpg",
		attack: 3, armor: 7, resists: [], abilities: ["城防", "守军"], fortified: 1, fame: 3, tier: 2 },
];

export const ENEMY_BY_ID: Record<string, EnemyDef> = Object.fromEntries(
	ENEMIES.map((e) => [e.id, e]),
);

export const SITE_TOKENS: SiteDef[] = [
	{ id: "village", name: "村庄", type: "village", token: "/mk/tokens/tok-001.jpg",
		desc: "交互（影响力 2）：获得 1 声望与 2 名望，治疗 1 张创伤。" },
	{ id: "monastery", name: "修道院", type: "monastery", token: "/mk/tokens/tok-002.jpg",
		desc: "交互（影响力 3）：从技能/神器奖励中三选一。" },
	{ id: "blue-mine", name: "蓝晶矿", type: "mine", token: "/mk/tokens/tok-003.jpg",
		desc: "经过或停留：获得 1 蓝晶。", crystal: "blue" },
	{ id: "green-mine", name: "绿晶矿", type: "mine", token: "/mk/tokens/tok-004.jpg",
		desc: "经过或停留：获得 1 绿晶。", crystal: "green" },
	{ id: "red-mine", name: "红晶矿", type: "mine", token: "/mk/tokens/tok-005.jpg",
		desc: "经过或停留：获得 1 红晶。", crystal: "red" },
	{ id: "white-mine", name: "白晶矿", type: "mine", token: "/mk/tokens/tok-006.jpg",
		desc: "经过或停留：获得 1 白晶。", crystal: "white" },
	{ id: "ruin", name: "远古遗迹", type: "ruin", token: "/mk/tokens/tok-007.jpg",
		desc: "交互（影响力 3）：从神器/技能奖励中三选一。" },
	{ id: "city", name: "亚特兰蒂斯古城", type: "city", token: "/mk/tokens/tok-008.jpg",
		desc: "初次勘探的目标：踏入古城格即完成勘探。" },
	{ id: "altar", name: "虚空祭坛", type: "ruin", token: "/mk/tokens/tok-010.jpg",
		desc: "交互（影响力 3）：获得 1 红晶与 1 声望。" },
	{ id: "watchtower", name: "瞭望塔", type: "ruin", token: "/mk/tokens/tok-011.jpg",
		desc: "交互（影响力 2）：获得 2 名望。" },
	{ id: "mage-tower", name: "法师塔", type: "tower", token: "/mk/tokens/tok-009.jpg",
		desc: "交互（影响力 5）：从法术牌堆顶二选一习得一张法术（法术须支付对应颜色魔力才能施放，强化需黑夜额外支付黑/万能魔力）。" },
	/* ---- 冒险站点（Adventure Sites） ---- */
	{ id: "dungeon", name: "地牢", type: "dungeon", token: "/mk/tokens/tok-042.jpg",
		desc: "冒险站点（交互 2 影响力）：深入探查地牢，抽 2 张牌并获得 1 名望。" },
	{ id: "tomb", name: "古墓", type: "tomb", token: "/mk/tokens/tok-018.jpg",
		desc: "冒险站点（交互 3 影响力）：取走 1 件随机神器，但受到古墓诅咒，获得 1 张创伤卡。" },
	{ id: "monster-den", name: "怪物巢穴", type: "den", token: "/mk/tokens/tok-013.jpg",
		desc: "冒险站点（交互 2 影响力）：惊动巢穴守卫并立即开战（护甲 4 / 攻击 5·凶暴）；击败后额外获得 2 名望与 1 颗白晶。" },
];

export const SITE_BY_ID: Record<string, SiteDef> = Object.fromEntries(
	SITE_TOKENS.map((s) => [s.id, s]),
);

/** 地形规则：名称、移动消耗（白昼 / 黑夜，按原版昼夜版图）、底色、说明 */
export const TERRAIN_META: Record<
	TerrainType,
	{ name: string; cost: number; costNight?: number; color: string; note: string }
> = {
	plain: { name: "平原", cost: 2, color: "#A8BE6E", note: "开阔草地，移动消耗 2" },
	forest: { name: "森林", cost: 3, costNight: 5, color: "#3F6B42", note: "茂密林地，白昼移动 3 / 黑夜 5" },
	hills: { name: "丘陵", cost: 3, color: "#A08052", note: "起伏丘陵，移动消耗 3" },
	mountain: { name: "山脉", cost: -1, color: "#79736C", note: "险峻山脉，不可通行（无法进入或跨越）" },
	swamp: { name: "沼泽", cost: 5, color: "#55634A", note: "泥泞沼泽，移动消耗 5（冰霜之桥可降为 1）" },
	desert: { name: "荒漠", cost: 5, costNight: 3, color: "#C9AC6C", note: "干热荒漠，白昼移动 5 / 黑夜 3" },
	water: { name: "湖泊", cost: -1, color: "#3F7396", note: "湖泊 / 海域，不可步行进入（冰霜之桥强化后可穿越，消耗 1）" },
	village: { name: "村庄", cost: 2, color: "#B98A55", note: "村庄码头：影响力 2 交互（+1 声望、+2 名望、治疗 1 张创伤）" },
	monastery: { name: "修道院", cost: 2, color: "#B7A268", note: "修道院：影响力 3 交互（技能 / 神器三选一）" },
	mine: { name: "水晶矿", cost: 2, color: "#8A93B2", note: "经过或停留：获得对应颜色魔晶 1 枚" },
	ruin: { name: "遗迹", cost: 2, color: "#8F7D6A", note: "遗迹：影响力 3 交互" },
	city: { name: "古城", cost: 2, color: "#A5705C", note: "亚特兰蒂斯古城：踏入即完成勘探" },
};

/** 按昼夜取地形移动消耗（-1 表示不可步行进入） */
export function terrainCost(terrain: TerrainType, timeOfDay: "day" | "night"): number {
	const meta = TERRAIN_META[terrain];
	const c = timeOfDay === "night" ? (meta.costNight ?? meta.cost) : meta.cost;
	return c < 0 ? -1 : c;
}
