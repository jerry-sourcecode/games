import type {
	BlockIndex,
	CardRoad,
	CityCard,
	PlacedCard,
	Port,
	Zone,
} from "../game/types";

/**
 * 18 张城市卡的牌面。
 *
 * blocks 按 TL、TR、BL、BR 顺序记录区组；每张卡恰好四种区组各一个。
 * roads 记录卡内道路：起止路口 + 途经的局部区组（按 from → to 排列）。
 * 路口的 0/1 分别位于该边的 1/4、3/4 处，因此相邻两卡的同一编号路口天然对齐。
 */
export const CARDS: CityCard[] = [
	{ no: 1, blocks: ["C", "P", "I", "R"], roads: [r("T0", "L0", 0), r("L1", "R1", 2, 3)] },
	{ no: 2, blocks: ["I", "C", "P", "R"], roads: [r("T0", "L0", 0), r("T1", "B1", 1, 3)] },
	{ no: 3, blocks: ["P", "C", "R", "I"], roads: [r("T1", "L1", 1, 3, 2)] },
	{ no: 4, blocks: ["C", "P", "I", "R"], roads: [r("T0", "R1", 0, 2, 3)] },
	{ no: 5, blocks: ["I", "P", "R", "C"], roads: [r("T0", "L0", 0), r("L1", "R1", 2, 3)] },
	{ no: 6, blocks: ["R", "P", "C", "I"], roads: [r("T0", "R1", 0, 2, 3)] },
	{ no: 7, blocks: ["P", "R", "I", "C"], roads: [r("T1", "R0", 1), r("L1", "R1", 2, 3)] },
	{ no: 8, blocks: ["P", "R", "I", "C"], roads: [r("T1", "L1", 1, 3, 2)] },
	{ no: 9, blocks: ["P", "I", "C", "R"], roads: [r("T1", "B1", 1, 3), r("L1", "B0", 2)] },
	{ no: 10, blocks: ["P", "I", "C", "R"], roads: [r("T1", "R0", 1), r("L1", "R1", 2, 3)] },
	{ no: 11, blocks: ["P", "C", "R", "I"], roads: [r("T1", "R0", 1), r("L1", "R1", 2, 3)] },
	{ no: 12, blocks: ["P", "R", "I", "C"], roads: [r("T1", "B1", 1, 3), r("L1", "B0", 2)] },
	{ no: 13, blocks: ["C", "R", "P", "I"], roads: [r("T0", "L0", 0), r("T1", "B1", 1, 3)] },
	{ no: 14, blocks: ["P", "I", "C", "R"], roads: [r("T1", "L1", 1, 3, 2)] },
	{ no: 15, blocks: ["R", "I", "P", "C"], roads: [r("T0", "L0", 0), r("T1", "B1", 1, 3)] },
	{ no: 16, blocks: ["R", "P", "C", "I"], roads: [r("T0", "L0", 0), r("L1", "R1", 2, 3)] },
	{ no: 17, blocks: ["P", "C", "R", "I"], roads: [r("T1", "B1", 1, 3), r("L1", "B0", 2)] },
	{ no: 18, blocks: ["I", "P", "R", "C"], roads: [r("T0", "R1", 0, 2, 3)] },
];

function r(from: Port, to: Port, ...blocks: BlockIndex[]): CardRoad {
	return { from, to, blocks };
}

/**
 * 海滩卡（Beach 扩展）在卡号空间里的偏移：101 表示第 1 张海滩卡。
 * 它们和普通城市卡共用 cardNo / 牌库 / 手牌 / 存档结构，只是多了 water 字段。
 */
export const BEACH_BASE = 100;
/** 施工区域卡在卡号空间里的偏移：201 表示第 1 张施工区域卡 */
export const CZ_BASE = 200;
/** 破坏王卡在卡号空间里的偏移：301 表示破坏王 */
export const MONSTER_BASE = 300;
/** 道路工程卡在卡号空间里的偏移：401 表示第 1 张工程订单 */
export const ROADWORK_BASE = 400;
/** 名胜卡在卡号空间里的偏移：501 表示第 1 张名胜 */
export const POI_BASE = 500;

export function isBeachCard(no: number): boolean {
	return no > BEACH_BASE && no < CZ_BASE;
}

export function isCzCard(no: number): boolean {
	return no > CZ_BASE && no < MONSTER_BASE;
}

export function isMonsterCard(no: number): boolean {
	return no > MONSTER_BASE && no < ROADWORK_BASE;
}

export function isRoadworkCard(no: number): boolean {
	return no > ROADWORK_BASE && no < POI_BASE;
}

export function isPoiCard(no: number): boolean {
	return no > POI_BASE;
}

/**
 * 4 张海滩卡：半张是城市（2 个区组），半张是海（2 个海格）。
 * 海格不参与城市，也不能再被任何卡覆盖，因此天然形成水岸线。
 *
 * water 记录海格所在的局部区组；旋转 180° 后自动映射到对侧，
 * 所以每张卡可以朝两个相反方向铺。
 */
export const BEACH_CARDS: CityCard[] = [
	// 海在左（0、2 是水），城市在右列；竖路 T1–B1 穿过 TR、BR
	{
		no: 101,
		blocks: ["C", "C", "R", "R"],
		water: [0, 2],
		roads: [r("T1", "B1", 1, 3)],
	},
	// 海在右（1、3 是水），城市在左列；弯道 T0–L0 穿过 TL
	{
		no: 102,
		blocks: ["C", "C", "P", "P"],
		water: [1, 3],
		roads: [r("T0", "L0", 0)],
	},
	// 海在上（0、1 是水），城市在下行；弯道 R1–B1 穿过 BR
	{
		no: 103,
		blocks: ["P", "P", "P", "I"],
		water: [0, 1],
		roads: [r("R1", "B1", 3)],
	},
	// 海在下（2、3 是水），城市在上行；横路 L0–R0 穿过 TL、TR
	{
		no: 104,
		blocks: ["I", "R", "R", "R"],
		water: [2, 3],
		roads: [r("L0", "R0", 0, 1)],
	},
];

/**
 * 4 张施工区域卡（Construction Zone 扩展）。
 *
 * 每张卡是一个普通 2×2 城市卡，其中一个区组是施工区组（site，卡面画着拆迁工地）。
 * 区组与道路和基础卡完全对应：cz-c1≈9、cz-c2≈15、cz-c3≈11、cz-c4≈18。
 */
export const CZ_CARDS: CityCard[] = [
	// 施工在左上（公园）；竖路 T1–B1 穿过 TR、BR，弯道 L1–B0 穿过 BL
	{
		no: 201,
		blocks: ["P", "I", "C", "R"],
		site: 0,
		roads: [r("T1", "B1", 1, 3), r("L1", "B0", 2)],
	},
	// 施工在右下（商业）；弯道 T0–L0 穿过 TL，竖路 T1–B1 穿过 TR、BR
	{
		no: 202,
		blocks: ["R", "I", "P", "C"],
		site: 3,
		roads: [r("T0", "L0", 0), r("T1", "B1", 1, 3)],
	},
	// 施工在右下（工业）；弯道 T1–R0 穿过 TR，横路 L1–R1 穿过 BL、BR
	{
		no: 203,
		blocks: ["P", "C", "R", "I"],
		site: 3,
		roads: [r("T1", "R0", 1), r("L1", "R1", 2, 3)],
	},
	// 施工在左下（住宅）；一条 T0–R1 的路穿过 TL、BL、BR
	{
		no: 204,
		blocks: ["I", "P", "R", "C"],
		site: 2,
		roads: [r("T0", "R1", 0, 2, 3)],
	},
];

/**
 * 破坏王（Monster 扩展）：整张卡只有一张，洗进牌库。
 *
 * 区组 R/I/P/C，怪兽画在右下那格商业区上；道路为 L0–R0（横穿 TL、TR）与 B1–R1（穿过 BR）。
 */
export const MONSTER_CARDS: CityCard[] = [
	{
		no: 301,
		blocks: ["R", "I", "P", "C"],
		monster: 3,
		roads: [r("L0", "R0", 0, 1), r("B1", "R1", 3)],
	},
];

/**
 * 4 张道路工程卡（Roadwork 扩展）：开局抽 1 张当工程订单。
 *
 * 卡面道路必须每一端都接到已有道路上才能打出；否则终局按 penalty 扣分。
 */
export const ROADWORK_CARDS: CityCard[] = [
	// 三条弯道：T0–L0、L1–B0、R1–B1；罚 3
	{
		no: 401,
		blocks: ["I", "P", "R", "C"],
		penalty: 3,
		roads: [r("T0", "L0", 0), r("L1", "B0", 2), r("R1", "B1", 3)],
	},
	// 竖路 T1–B1 + 横路 L1–R1；罚 2
	{
		no: 402,
		blocks: ["P", "C", "R", "I"],
		penalty: 2,
		roads: [r("T1", "B1", 1, 3), r("L1", "R1", 2, 3)],
	},
	// 竖路 T1–B1 + 横路 L1–R1；罚 2
	{
		no: 403,
		blocks: ["P", "I", "C", "R"],
		penalty: 2,
		roads: [r("T1", "B1", 1, 3), r("L1", "R1", 2, 3)],
	},
	// 左边缘 U 形弯 L0–L1 + 右下弯道 B1–R1；罚 1
	{
		no: 404,
		blocks: ["C", "P", "I", "R"],
		penalty: 1,
		roads: [r("L0", "L1", 0, 2), r("B1", "R1", 3)],
	},
];

/**
 * 2 张名胜卡（Points of Interest 扩展）：取代普通起始卡。
 *
 * 每张卡有两处金边街区（左上、右下），各自按「相邻卡是否含同型街区」计分。
 */
export const POI_CARDS: CityCard[] = [
	// 金边：左上工业、右下商业；道路 L1–B0
	{
		no: 501,
		blocks: ["I", "P", "R", "C"],
		poi: [0, 3],
		roads: [r("L1", "B0", 2)],
	},
	// 金边：左上住宅、右下公园；道路 T1–R0、L1–B0
	{
		no: 502,
		blocks: ["R", "C", "I", "P"],
		poi: [0, 3],
		roads: [r("T1", "R0", 1), r("L1", "B0", 2)],
	},
];

const CARD_MAP = new Map(
	[
		...CARDS,
		...BEACH_CARDS,
		...CZ_CARDS,
		...MONSTER_CARDS,
		...ROADWORK_CARDS,
		...POI_CARDS,
	].map((card) => [card.no, card]),
);

export function getCard(no: number): CityCard {
	const card = CARD_MAP.get(no);
	if (!card) throw new Error(`未知的城市卡：${no}`);
	return card;
}

/** 海格在「已旋转」状态下的实际位置 */
export function waterBlocks(card: CityCard, flipped: boolean): BlockIndex[] {
	const water = card.water;
	if (!water) return [];
	return flipped ? water.map(flipBlock) : [...water];
}

/** 施工区组在「已旋转」状态下的实际位置；不是施工卡返回 null */
export function siteBlocks(card: CityCard, flipped: boolean): BlockIndex | null {
	const site = card.site;
	if (site === undefined) return null;
	return flipped ? flipBlock(site) : site;
}

/** 怪兽所在区组在「已旋转」状态下的实际位置；不是破坏王返回 null */
export function monsterBlocks(
	card: CityCard,
	flipped: boolean,
): BlockIndex | null {
	const monster = card.monster;
	if (monster === undefined) return null;
	return flipped ? flipBlock(monster) : monster;
}

/** 名胜的金边街区在「已旋转」状态下的实际位置 */
export function poiBlocks(card: CityCard, flipped: boolean): BlockIndex[] {
	const poi = card.poi;
	if (!poi) return [];
	return flipped ? poi.map(flipBlock) : [...poi];
}

/** 路口所贴的卡内区组 */
export const PORT_BLOCK: Record<Port, BlockIndex> = {
	T0: 0,
	T1: 1,
	B0: 2,
	B1: 3,
	L0: 0,
	L1: 2,
	R0: 1,
	R1: 3,
};

/** 相邻卡上与之对齐的路口 */
export const OPPOSITE_PORT: Record<Port, Port> = {
	T0: "B0",
	T1: "B1",
	B0: "T0",
	B1: "T1",
	L0: "R0",
	L1: "R1",
	R0: "L0",
	R1: "L1",
};

/** 路口朝向的格位偏移 */
export const PORT_NEIGHBOR: Record<Port, { dc: number; dr: number }> = {
	T0: { dc: 0, dr: -1 },
	T1: { dc: 0, dr: -1 },
	B0: { dc: 0, dr: 1 },
	B1: { dc: 0, dr: 1 },
	L0: { dc: -1, dr: 0 },
	L1: { dc: -1, dr: 0 },
	R0: { dc: 1, dr: 0 },
	R1: { dc: 1, dr: 0 },
};

/** 旋转 180° 后的路口 */
export const FLIP_PORT: Record<Port, Port> = {
	T0: "B1",
	T1: "B0",
	B0: "T1",
	B1: "T0",
	L0: "R1",
	L1: "R0",
	R0: "L1",
	R1: "L0",
};

/** 旋转 180° 后的区组位置：左上↔右下，右上↔左下 */
export function flipBlock(index: BlockIndex): BlockIndex {
	return (3 - index) as BlockIndex;
}

export interface EffectiveRoad {
	from: Port;
	to: Port;
	/** 途经区组，按 from → to 排列 */
	zones: Zone[];
	/** 途经的局部区组 */
	blocks: BlockIndex[];
}

/** 卡在某次放置下的实际区组（考虑旋转） */
export function cardBlocks(placed: PlacedCard): [Zone, Zone, Zone, Zone] {
	const blocks = getCard(placed.cardNo).blocks;
	if (!placed.flipped) return blocks;
	return [
		blocks[3]!,
		blocks[2]!,
		blocks[1]!,
		blocks[0]!,
	];
}

/** 卡在某次放置下的实际道路（考虑旋转，会把 from/to 对调以保持顺序） */
export function cardRoads(placed: PlacedCard): EffectiveRoad[] {
	const card = getCard(placed.cardNo);
	const blocks = cardBlocks(placed);
	if (!placed.flipped) {
		return card.roads.map((road) => ({
			from: road.from,
			to: road.to,
			blocks: [...road.blocks],
			zones: road.blocks.map((i) => blocks[i]!),
		}));
	}
	return card.roads.map((road) => {
		const flippedBlocks = road.blocks.map(flipBlock);
		return {
			from: FLIP_PORT[road.from],
			to: FLIP_PORT[road.to],
			blocks: flippedBlocks,
			zones: flippedBlocks.map((i) => blocks[i]!),
		};
	});
}

/** 卡面图片（900px 宽的 webp） */
export function cardImage(no: number): string {
	if (isBeachCard(no)) return `/SprawlOpolis/b-c${no - BEACH_BASE}.webp`;
	if (isCzCard(no)) return `/SprawlOpolis/cz-c${no - CZ_BASE}.webp`;
	if (isMonsterCard(no)) return "/SprawlOpolis/monster.webp";
	if (isRoadworkCard(no)) return `/SprawlOpolis/r-c${no - ROADWORK_BASE}.webp`;
	if (isPoiCard(no)) return `/SprawlOpolis/f-c${no - POI_BASE}.webp`;
	return `/SprawlOpolis/c${no}.webp`;
}

/** 道路工程卡（工程订单）的罚分 */
export function roadworkPenalty(no: number): number {
	return getCard(no).penalty ?? 0;
}

/** 目标卡图片 */
export function objectiveImage(no: number): string {
	return `/SprawlOpolis/t${no}.webp`;
}

/** 海滩目标卡图片（no 为 1~4） */
export function beachObjectiveImage(no: number): string {
	return `/SprawlOpolis/b-t${no}.webp`;
}

/** 施工区域任务卡图片（no 为 1~4） */
export function czObjectiveImage(no: number): string {
	return `/SprawlOpolis/cz-t${no}.webp`;
}
