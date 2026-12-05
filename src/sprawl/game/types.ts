/** 区组类型：住宅 / 商业 / 工业 / 公园 */
export type Zone = "R" | "C" | "I" | "P";

/** 卡边上的路口。T/B/L/R 为上下左右，0/1 分别位于该边的 1/4、3/4 处 */
export type Port = "T0" | "T1" | "B0" | "B1" | "L0" | "L1" | "R0" | "R1";

/** 卡内 2x2 区组：0=左上 1=右上 2=左下 3=右下 */
export type BlockIndex = 0 | 1 | 2 | 3;

/** 一条卡内道路 */
export interface CardRoad {
	/** 起点路口 */
	from: Port;
	/** 终点路口 */
	to: Port;
	/** 途经的局部区组，按 from → to 排列 */
	blocks: BlockIndex[];
}

/** 一张城市卡的牌面 */
export interface CityCard {
	no: number;
	/** TL, TR, BL, BR */
	blocks: [Zone, Zone, Zone, Zone];
	roads: CardRoad[];
	/** 海滩卡的海格（卡内局部区组），不参与城市、也不可再被任何卡覆盖 */
	water?: BlockIndex[];
	/** 施工区域卡的施工区组（卡内局部区组），覆盖它即视为完工 */
	site?: BlockIndex;
	/** 破坏王卡的怪兽所在区组（卡内局部区组） */
	monster?: BlockIndex;
	/** 道路工程卡未完成时的罚分 */
	penalty?: number;
	/** 名胜卡的金边街区（卡内局部区组） */
	poi?: BlockIndex[];
}

/** 城市里已放置的一张卡 */
export interface PlacedCard {
	cardNo: number;
	/** 左上角区组所在的格位（区组坐标，不是卡坐标） */
	bx: number;
	by: number;
	/** 是否旋转 180° */
	flipped: boolean;
}

/** 一局的状态 */
export interface CityState {
	placed: PlacedCard[];
	/** 牌库（未翻开，块面朝上的预览） */
	deck: number[];
	hand: number[];
	/** 本局的 3 个目标卡编号 */
	objectives: number[];
	turn: number;
}

/** 区组的显示名 */
export const ZONE_NAME: Record<Zone, string> = {
	R: "住宅",
	C: "商业",
	I: "工业",
	P: "公园",
};
