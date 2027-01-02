import type { HeroDef } from "./types";

/** 9 位英雄：基础 4 位取自原版，扩展 5 位取自终极版扩充 */
export const HEROES: HeroDef[] = [
	{
		id: "arythea",
		name: "阿瑞西娅",
		enName: "Arythea",
		title: "血之狂信者",
		portrait: "/mk/heroes/hero-09.jpg",
		accent: "#D94436",
		bio: "以伤痛换取力量的血教战士。生命与攻击出众，擅长烈焰近战与暗影交涉。",
		stats: {
			move: 1, attack: 2, block: 2, initiative: 4,
			fire: 1, ice: 0, green: 0, gold: 1, hand: 5, life: 12, armor: 2,
		},
		skills: [
			{ id: "dark-paths", name: "黑暗之径", desc: "每回合一次：移动 +1（白天）或 +2（夜晚）。", bonus: { move: 1 }, only: "day" },
			{ id: "burning-power", name: "燃烧之力", desc: "每回合一次：攻击 +1（火焰）。", bonus: { fireAttack: 1 } },
		],
		specialCards: ["battle-versatility"],
	},
	{
		id: "volkare",
		name: "沃尔卡雷",
		enName: "Volkare",
		title: "失落的统帅",
		portrait: "/mk/heroes/hero-02.jpg",
		accent: "#C4573A",
		expansion: true,
		bio: "率军穿越破碎大地的黑铁将军。生命最高，攻防俱佳，适合正面攻坚。",
		stats: {
			move: 2, attack: 3, block: 2, initiative: 5,
			fire: 0, ice: 0, green: 0, gold: 2, hand: 5, life: 14, armor: 2,
		},
		skills: [
			{ id: "legion-command", name: "军团统帅", desc: "每回合一次：攻击 +1、格挡 +1。", bonus: { attack: 1, block: 1 } },
			{ id: "iron-will", name: "铁血意志", desc: "每回合一次：影响力 +1（黑夜 +2）。", bonus: { influence: 1 }, only: "day" },
		],
		specialCards: ["instinct"],
	},
	{
		id: "krang",
		name: "克兰格",
		enName: "Krang",
		title: "兽人萨满",
		portrait: "/mk/heroes/hero-03.jpg",
		accent: "#7C9A3C",
		expansion: true,
		bio: "被虚空议会扭曲的兽人萨满。以野蛮收割与红色魔法席卷战场。",
		stats: {
			move: 2, attack: 3, block: 1, initiative: 3,
			fire: 1, ice: 0, green: 0, gold: 1, hand: 5, life: 9, armor: 2,
		},
		skills: [
			{ id: "savage-harvest", name: "野蛮收割", desc: "每回合一次：移动 +1。", bonus: { move: 1 } },
			{ id: "ruthless-coercion", name: "无情胁迫", desc: "每回合一次：影响力 +2。", bonus: { influence: 2 } },
		],
		specialCards: ["savage-harvesting"],
	},
	{
		id: "nosfrank",
		name: "诺斯弗兰克",
		enName: "Nosfrank",
		title: "暗影法师",
		portrait: "/mk/heroes/hero-04.jpg",
		accent: "#9B4FA8",
		expansion: true,
		bio: "游走于生者与被遗忘者之间的施法者，擅长寒冰与黑夜行动。",
		stats: {
			move: 1, attack: 2, block: 2, initiative: 5,
			fire: 0, ice: 1, green: 0, gold: 1, hand: 5, life: 7, armor: 2,
		},
		skills: [
			{ id: "soul-drain", name: "灵魂汲取", desc: "每回合一次：攻击 +1（寒冰）。", bonus: { iceAttack: 1 } },
			{ id: "night-pact", name: "夜之契约", desc: "每回合一次：移动 +2（仅黑夜）。", bonus: { move: 2 }, only: "night" },
		],
		specialCards: ["cold-toughness"],
	},
	{
		id: "goldyx",
		name: "戈尔迪克斯",
		enName: "Goldyx",
		title: "翼龙之主",
		portrait: "/mk/heroes/hero-05.jpg",
		accent: "#4F9E4A",
		bio: "最强大的龙人，以水晶与魔力锻造万力，擅长机动与资源运营。",
		stats: {
			move: 2, attack: 2, block: 1, initiative: 5,
			fire: 0, ice: 1, green: 0, gold: 1, hand: 5, life: 7, armor: 2,
		},
		skills: [
			{ id: "freezing-power", name: "冻结之力", desc: "每回合一次：攻击 +1（寒冰）。", bonus: { iceAttack: 1 } },
			{ id: "potion-making", name: "制作药水", desc: "每回合一次：格挡 +1；非战斗时额外回复 1 点生命。", bonus: { block: 1 } },
		],
		specialCards: ["onward"],
	},
	{
		id: "braevalar",
		name: "布拉埃瓦拉",
		enName: "Braevalar",
		title: "林地德鲁伊",
		portrait: "/mk/heroes/hero-06.jpg",
		accent: "#8CB84B",
		expansion: true,
		bio: "来自阴影之谷的德鲁伊，与大地同行，擅长森林穿行与自然魔力。",
		stats: {
			move: 2, attack: 2, block: 2, initiative: 4,
			fire: 0, ice: 0, green: 1, gold: 1, hand: 5, life: 8, armor: 2,
		},
		skills: [
			{ id: "one-with-land", name: "与大地合一", desc: "每回合一次：移动 +1。", bonus: { move: 1 } },
			{ id: "druidic-paths", name: "德鲁伊小径", desc: "每回合一次：影响力 +1，格挡 +1。", bonus: { influence: 1, block: 1 } },
		],
		specialCards: ["one-with-the-land-card"],
	},
	{
		id: "tovak",
		name: "托瓦克",
		enName: "Tovak",
		title: "屠龙者",
		portrait: "/mk/heroes/hero-07.jpg",
		accent: "#4B6EA8",
		bio: "第九环教团最后的战士。沉稳坚毅，攻防均衡，夜战尤为致命。",
		stats: {
			move: 1, attack: 3, block: 2, initiative: 3,
			fire: 0, ice: 1, green: 0, gold: 1, hand: 5, life: 10, armor: 2,
		},
		skills: [
			{ id: "double-time", name: "快步行军", desc: "每回合一次：移动 +2（白天）或 +1（夜晚）。", bonus: { move: 2 }, only: "day" },
			{ id: "night-sharpshooting", name: "夜视狙击", desc: "每回合一次：攻击 +1（白天）或 +2（夜晚）。", bonus: { attack: 1 }, only: "day" },
		],
		specialCards: ["axe-throw"],
	},
	{
		id: "norowas",
		name: "诺罗瓦斯",
		enName: "Norowas",
		title: "精灵领主",
		portrait: "/mk/heroes/hero-08.jpg",
		accent: "#4C8C9C",
		bio: "高阶精灵议会统帅，以交涉、治愈与远程攻击统御战局。",
		stats: {
			move: 2, attack: 2, block: 2, initiative: 4,
			fire: 0, ice: 0, green: 1, gold: 2, hand: 5, life: 8, armor: 2,
		},
		skills: [
			{ id: "forward-march", name: "向前进军", desc: "每回合一次：移动 +1。", bonus: { move: 1 } },
			{ id: "day-sharpshooting", name: "日光狙击", desc: "每回合一次：攻击 +2（白天）或 +1（夜晚）。", bonus: { attack: 2 }, only: "day" },
		],
		specialCards: ["noble-manners"],
	},
	{
		id: "ymirgh",
		name: "伊米尔格",
		enName: "Ymirgh",
		title: "水晶大师",
		portrait: "/mk/heroes/hero-01.jpg",
		accent: "#6E9AA8",
		expansion: true,
		bio: "虚空议会的水晶匠师，掌控蓝色水晶与寒冰之力，擅长稳定产出资源。",
		stats: {
			move: 2, attack: 2, block: 2, initiative: 5,
			fire: 0, ice: 1, green: 0, gold: 1, hand: 5, life: 8, armor: 2,
		},
		skills: [
			{ id: "crystal-mastery", name: "水晶精通", desc: "每回合一次：格挡 +1，移动 +1。", bonus: { block: 1, move: 1 } },
			{ id: "frost-forging", name: "寒冰锻造", desc: "每回合一次：寒冰攻击 +1。", bonus: { iceAttack: 1 } },
		],
		specialCards: ["crystal-joy"],
	},
];

export const HERO_BY_ID: Record<string, HeroDef> = Object.fromEntries(
	HEROES.map((hero) => [hero.id, hero]),
);
