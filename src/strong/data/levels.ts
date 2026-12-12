/**
 * 《太阳哨兵》难度等级（规则书 1.0 第 2 页「难度等级」）。
 *
 * 等级 1 就是正常游戏；此后每升一级，设置阶段都必须：
 * 1. 削减骰子：废除 1 颗骰子 或 消耗 3 颗骰子（二选一）；
 * 2. 任务 +1：抽取数与完成数各 +1（表中始终差 1）。
 * 因此等级 N 一共要削减 N-1 次骰子。
 */
export interface StrongLevel {
	level: number;
	title: string;
	/** 设置阶段从任务牌堆抽取的张数 */
	draw: number;
	/** 本等级需要完成的任务张数 */
	complete: number;
}

export const STRONG_LEVELS: StrongLevel[] = [
	{ level: 1, title: "太阳士兵", draw: 4, complete: 3 },
	{ level: 2, title: "太阳特种兵", draw: 5, complete: 4 },
	{ level: 3, title: "太阳中士", draw: 6, complete: 5 },
	{ level: 4, title: "太阳上士", draw: 7, complete: 6 },
	{ level: 5, title: "太阳哨兵", draw: 8, complete: 7 },
	{ level: 6, title: "高级太阳哨兵", draw: 9, complete: 8 },
];

export const MAX_STRONG_LEVEL = STRONG_LEVELS.length;

export function getStrongLevel(level: number): StrongLevel {
	return (
		STRONG_LEVELS.find((item) => item.level === level) ??
		STRONG_LEVELS[0]!
	);
}

/** 等级 N 需要在设置阶段削减骰子的次数（等级 1 为 0） */
export function levelDiceCost(level: number) {
	return Math.max(0, Math.min(MAX_STRONG_LEVEL, level) - 1);
}
