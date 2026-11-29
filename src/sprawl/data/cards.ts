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

const CARD_MAP = new Map(CARDS.map((card) => [card.no, card]));

export function getCard(no: number): CityCard {
	const card = CARD_MAP.get(no);
	if (!card) throw new Error(`未知的城市卡：${no}`);
	return card;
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
	return `/SprawlOpolis/c${no}.webp`;
}

/** 目标卡图片 */
export function objectiveImage(no: number): string {
	return `/SprawlOpolis/t${no}.webp`;
}
