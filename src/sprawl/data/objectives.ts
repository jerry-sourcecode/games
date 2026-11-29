import {
	allCells,
	beachAdjacentCells,
	cellRoadIndex,
	isBeachAdjacent,
	isCornerCell,
	isEdgeCell,
	neighbors4,
	neighborsDiagonal,
	type Analysis,
} from "../game/analyze";
import type { Zone } from "../game/types";
import { beachObjectiveImage, objectiveImage } from "./cards";

export interface ScoreResult {
	score: number;
	/** 给玩家看的计算说明 */
	detail: string;
	/** 参与计分的区组格，可用于棋盘高亮 */
	blocks?: { gx: number; gy: number }[];
	/** 参与计分的道路索引（下标对应 analysis.roads） */
	roads?: number[];
}

export interface ObjectiveDef {
	/** 卡号，同时也是该目标的分值 */
	no: number;
	name: string;
	desc: string;
	image: string;
	score: (analysis: Analysis) => ScoreResult;
}

const cells = (list: { gx: number; gy: number }[]) =>
	list.map(({ gx, gy }) => ({ gx, gy }));

/** 某一行/列上所有可见区组格 */
function lineBlocks(analysis: Analysis, axis: "row" | "col", index: number) {
	const out: { gx: number; gy: number }[] = [];
	if (axis === "row") {
		for (let gx = analysis.minGx; gx <= analysis.maxGx; gx += 1) {
			if (analysis.cellAt(gx, index)) out.push({ gx, gy: index });
		}
	} else {
		for (let gy = analysis.minGy; gy <= analysis.maxGy; gy += 1) {
			if (analysis.cellAt(index, gy)) out.push({ gx: index, gy });
		}
	}
	return out;
}

/** 沿一条路数出 R-C-R 出现的次数 */
function countTriple(path: Zone[], a: Zone, b: Zone, c: Zone, loop: boolean) {
	const seq = loop ? [...path, ...path.slice(0, 2)] : path;
	let total = 0;
	for (let i = 0; i + 2 < seq.length; i += 1) {
		if (seq[i] === a && seq[i + 1] === b && seq[i + 2] === c) total += 1;
	}
	return total;
}

export const OBJECTIVES: ObjectiveDef[] = [
	{
		no: 1,
		name: "城市郊外",
		desc: "每条不以城市边缘为终点的道路 +1 分，每条以城市边缘为终点的道路 -1 分",
		image: objectiveImage(1),
		score(analysis) {
			let inner = 0;
			let border = 0;
			analysis.roads.forEach((road) => {
				if (road.ends.some((end) => end.atEdge)) border += 1;
				else inner += 1;
			});
			return {
				score: inner - border,
				detail: `${inner} 条路在城市内部收尾（+${inner}），${border} 条路通向城市边缘（-${border}）`,
				roads: analysis.roads.map((_, index) => index),
			};
		},
	},
	{
		no: 2,
		name: "鲜花盛开",
		desc: "每条刚好有 3 个公园的行/列 +1 分，每条没有公园的行/列 -1 分",
		image: objectiveImage(2),
		score(analysis) {
			const three: string[] = [];
			const none: string[] = [];
			const marks: { gx: number; gy: number }[] = [];
			for (const line of analysis.rows) {
				if (line.zones.P === 3) {
					three.push(`第 ${line.index + 1} 行`);
					marks.push(...lineBlocks(analysis, "row", line.index));
				} else if (line.zones.P === 0) {
					none.push(`第 ${line.index + 1} 行`);
					marks.push(...lineBlocks(analysis, "row", line.index));
				}
			}
			for (const line of analysis.cols) {
				if (line.zones.P === 3) {
					three.push(`第 ${line.index + 1} 列`);
					marks.push(...lineBlocks(analysis, "col", line.index));
				} else if (line.zones.P === 0) {
					none.push(`第 ${line.index + 1} 列`);
					marks.push(...lineBlocks(analysis, "col", line.index));
				}
			}
			return {
				score: three.length - none.length,
				detail: `恰好 3 个公园：${three.length ? three.join("、") : "无"}（+${three.length}）；没有公园：${none.length ? none.join("、") : "无"}（-${none.length}）`,
				blocks: marks,
			};
		},
	},
	{
		no: 3,
		name: "绿化环境",
		desc: "每个公园 +1 分，每个工业区 -3 分",
		image: objectiveImage(3),
		score(analysis) {
			const parks = allCells(analysis).filter((cell) => cell.zone === "P");
			const industry = allCells(analysis).filter((cell) => cell.zone === "I");
			return {
				score: parks.length - industry.length * 3,
				detail: `${parks.length} 个公园（+${parks.length}），${industry.length} 个工业区（-${industry.length * 3}）`,
				blocks: cells([...parks, ...industry]),
			};
		},
	},
	{
		no: 4,
		name: "城区汇聚",
		desc: "统计所有 2x2 的同型区组：0 组 -8 分，1 组 -5 分，2 组 -2 分，3 组 -1 分，4 组 +4 分，5 组及以上 +7 分",
		image: objectiveImage(4),
		score(analysis) {
			const count = analysis.quads.length;
			const table = [-8, -5, -2, -1, 4];
			const score = count >= 5 ? 7 : table[count]!;
			const blocks: { gx: number; gy: number }[] = [];
			for (const quad of analysis.quads) {
				blocks.push({ gx: quad.gx, gy: quad.gy });
				blocks.push({ gx: quad.gx + 1, gy: quad.gy });
				blocks.push({ gx: quad.gx, gy: quad.gy + 1 });
				blocks.push({ gx: quad.gx + 1, gy: quad.gy + 1 });
			}
			return {
				score,
				detail: `共 ${count} 个 2x2 同型区组`,
				blocks,
			};
		},
	},
	{
		no: 5,
		name: "货栈与运输车",
		desc: "每个只与商业区或工业区相邻的工业区 +2 分",
		image: objectiveImage(5),
		score(analysis) {
			const matched = allCells(analysis).filter((cell) => {
				if (cell.zone !== "I") return false;
				const list = neighbors4(analysis, cell.gx, cell.gy);
				return list.every((item) => item.zone === "C" || item.zone === "I");
			});
			return {
				score: matched.length * 2,
				detail: `${matched.length} 个工业区只挨着商业区/工业区`,
				blocks: cells(matched),
			};
		},
	},
	{
		no: 6,
		name: "总体规划",
		desc: "最大的住宅区组内的区组数减去最大的工业区组内的区组数",
		image: objectiveImage(6),
		score(analysis) {
			const residential = analysis.largest.R;
			const industrial = analysis.largest.I;
			const marks: { gx: number; gy: number }[] = [];
			for (const group of analysis.groups.R) {
				if (group.cells.length === residential)
					marks.push(...group.cells.map((cell) => ({ gx: cell.gx, gy: cell.gy })));
			}
			for (const group of analysis.groups.I) {
				if (group.cells.length === industrial)
					marks.push(...group.cells.map((cell) => ({ gx: cell.gx, gy: cell.gy })));
			}
			return {
				score: residential - industrial,
				detail: `最大住宅组 ${residential} 格，最大工业组 ${industrial} 格`,
				blocks: marks,
			};
		},
	},
	{
		no: 7,
		name: "中央公园",
		desc: "每个位于城市内部的公园 +1 分，每个位于城市边缘的公园 -2 分",
		image: objectiveImage(7),
		score(analysis) {
			const parks = allCells(analysis).filter((cell) => cell.zone === "P");
			const inner = parks.filter((cell) => !isEdgeCell(analysis, cell.gx, cell.gy));
			const edge = parks.filter((cell) => isEdgeCell(analysis, cell.gx, cell.gy));
			return {
				score: inner.length - edge.length * 2,
				detail: `内部公园 ${inner.length} 个（+${inner.length}），边缘公园 ${edge.length} 个（-${edge.length * 2}）`,
				blocks: cells(parks),
			};
		},
	},
	{
		no: 8,
		name: "郊区",
		desc: "最大的住宅区组周围，每有一个公园 +1 分，每有一个工业区 -2 分",
		image: objectiveImage(8),
		score(analysis) {
			let best: number | null = null;
			let bestText = "没有住宅区组";
			let marks: { gx: number; gy: number }[] = [];
			for (const group of analysis.groups.R) {
				if (group.cells.length !== analysis.largest.R) continue;
				const around = new Map<string, { gx: number; gy: number; zone: Zone }>();
				for (const cell of group.cells) {
					for (const item of neighbors4(analysis, cell.gx, cell.gy)) {
						if (item.zone === group.zone) continue;
						around.set(`${item.gx},${item.gy}`, {
							gx: item.gx,
							gy: item.gy,
							zone: item.zone,
						});
					}
				}
				const values = [...around.values()];
				const parks = values.filter((item) => item.zone === "P").length;
				const industry = values.filter((item) => item.zone === "I").length;
				const score = parks - industry * 2;
				if (best === null || score > best) {
					best = score;
					bestText = `住宅组周围 ${parks} 个公园（+${parks}），${industry} 个工业区（-${industry * 2}）`;
					marks = [
						...group.cells.map((cell) => ({ gx: cell.gx, gy: cell.gy })),
						...values
							.filter((item) => item.zone === "P" || item.zone === "I")
							.map((item) => ({ gx: item.gx, gy: item.gy })),
					];
				}
			}
			return { score: best ?? 0, detail: bestText, blocks: marks };
		},
	},
	{
		no: 9,
		name: "混凝土丛林",
		desc: "每个存在对角工业区的工业区 +1 分",
		image: objectiveImage(9),
		score(analysis) {
			const matched = allCells(analysis).filter(
				(cell) =>
					cell.zone === "I" &&
					neighborsDiagonal(analysis, cell.gx, cell.gy).some(
						(item) => item.zone === "I",
					),
			);
			return {
				score: matched.length,
				detail: `${matched.length} 个工业区有对角工业区`,
				blocks: cells(matched),
			};
		},
	},
	{
		no: 10,
		name: "狭长地带",
		desc: "选择一行或一列，该行/列中每有一个商业区 +1 分",
		image: objectiveImage(10),
		score(analysis) {
			let best = 0;
			let label = "无商业区";
			let marks: { gx: number; gy: number }[] = [];
			for (const line of analysis.rows) {
				if (line.zones.C > best) {
					best = line.zones.C;
					label = `第 ${line.index + 1} 行`;
					marks = lineBlocks(analysis, "row", line.index);
				}
			}
			for (const line of analysis.cols) {
				if (line.zones.C > best) {
					best = line.zones.C;
					label = `第 ${line.index + 1} 列`;
					marks = lineBlocks(analysis, "col", line.index);
				}
			}
			return {
				score: best,
				detail: best ? `最高是${label}，${best} 个商业区` : label,
				blocks: marks,
			};
		},
	},
	{
		no: 11,
		name: "小型市场",
		desc: "同一条道路中，出现住宅-商业-住宅的情况，每次 +2 分",
		image: objectiveImage(11),
		score(analysis) {
			let hits = 0;
			analysis.roads.forEach((road) => {
				hits += countTriple(road.path, "R", "C", "R", road.loop);
			});
			return {
				score: hits * 2,
				detail: `住宅-商业-住宅出现 ${hits} 次`,
				roads: analysis.roads.map((_, index) => index),
			};
		},
	},
	{
		no: 12,
		name: "高速公路",
		desc: "最长的单条道路的长度除以 2，向下取整",
		image: objectiveImage(12),
		score(analysis) {
			const longest = analysis.roads.reduce(
				(max, road) => Math.max(max, road.length),
				0,
			);
			return {
				score: Math.floor(longest / 2),
				detail: `最长道路 ${longest} 格，向下取整得 ${Math.floor(longest / 2)} 分`,
				roads: analysis.roads
					.map((road, index) => ({ road, index }))
					.filter(({ road }) => road.length === longest)
					.map(({ index }) => index),
			};
		},
	},
	{
		no: 13,
		name: "连接公园",
		desc: "每条既以公园为起点、又以公园为终点的道路 +3 分",
		image: objectiveImage(13),
		score(analysis) {
			const matched: number[] = [];
			analysis.roads.forEach((road, index) => {
				if (road.loop || road.ends.length !== 2) return;
				if (road.ends.every((end) => end.zone === "P")) matched.push(index);
			});
			return {
				score: matched.length * 3,
				detail: `${matched.length} 条路两端都贴着公园`,
				roads: matched,
			};
		},
	},
	{
		no: 14,
		name: "环形车道",
		desc: "所有环路中的每段道路均 +1 分",
		image: objectiveImage(14),
		score(analysis) {
			const loops = analysis.roads.filter((road) => road.loop);
			const total = loops.reduce((sum, road) => sum + road.length, 0);
			return {
				score: total,
				detail: `${loops.length} 条环路，共 ${total} 段道路`,
				roads: analysis.roads
					.map((road, index) => ({ road, index }))
					.filter(({ road }) => road.loop)
					.map(({ index }) => index),
			};
		},
	},
	{
		no: 15,
		name: "贫民窟",
		desc: "每个与 2 个或更多工业区相邻的住宅区 +2 分",
		image: objectiveImage(15),
		score(analysis) {
			const matched = allCells(analysis).filter((cell) => {
				if (cell.zone !== "R") return false;
				const industry = neighbors4(analysis, cell.gx, cell.gy).filter(
					(item) => item.zone === "I",
				);
				return industry.length >= 2;
			});
			return {
				score: matched.length * 2,
				detail: `${matched.length} 个住宅区贴着 2 个以上工业区`,
				blocks: cells(matched),
			};
		},
	},
	{
		no: 16,
		name: "早间通勤",
		desc: "同一条道路中，同时通过住宅区和商业区的情况，每次 +2 分",
		image: objectiveImage(16),
		score(analysis) {
			const matched: number[] = [];
			analysis.roads.forEach((road, index) => {
				const hasResidential = road.path.includes("R");
				const hasCommercial = road.path.includes("C");
				if (hasResidential && hasCommercial) matched.push(index);
			});
			return {
				score: matched.length * 2,
				detail: `${matched.length} 条路同时经过住宅区和商业区`,
				roads: matched,
			};
		},
	},
	{
		no: 17,
		name: "旅游陷阱",
		desc: "每个在边缘的商业区 +1 分，如果位于角落则额外 +1 分",
		image: objectiveImage(17),
		score(analysis) {
			const shops = allCells(analysis).filter((cell) => cell.zone === "C");
			let edge = 0;
			let corner = 0;
			for (const cell of shops) {
				if (!isEdgeCell(analysis, cell.gx, cell.gy)) continue;
				edge += 1;
				if (isCornerCell(analysis, cell.gx, cell.gy)) corner += 1;
			}
			return {
				score: edge + corner,
				detail: `边缘商业区 ${edge} 个（+${edge}），其中角落 ${corner} 个（+${corner}）`,
				blocks: cells(shops),
			};
		},
	},
	{
		no: 18,
		name: "无限都市",
		desc: "跳过空隙，最长的行 + 最长的列",
		image: objectiveImage(18),
		score(analysis) {
			let rowLine = analysis.rows[0];
			let colLine = analysis.cols[0];
			for (const line of analysis.rows) {
				if (!rowLine || line.count > rowLine.count) rowLine = line;
			}
			for (const line of analysis.cols) {
				if (!colLine || line.count > colLine.count) colLine = line;
			}
			const row = rowLine?.count ?? 0;
			const col = colLine?.count ?? 0;
			const marks: { gx: number; gy: number }[] = [];
			if (rowLine) marks.push(...lineBlocks(analysis, "row", rowLine.index));
			if (colLine) marks.push(...lineBlocks(analysis, "col", colLine.index));
			return {
				score: row + col,
				detail: `最长行 ${row} 格 + 最长列 ${col} 格`,
				blocks: marks,
			};
		},
	},
];

export const OBJECTIVE_MAP = new Map(OBJECTIVES.map((item) => [item.no, item]));

export function getObjective(no: number): ObjectiveDef {
	const objective = OBJECTIVE_MAP.get(no);
	if (!objective) throw new Error(`未知的目标卡：${no}`);
	return objective;
}

/* ---------- 海滩扩展（Beach）的 4 张目标卡 ---------- */

export interface BeachObjectiveDef {
	/** 1~4，对应 b-t1 ~ b-t4 */
	no: number;
	name: string;
	desc: string;
	image: string;
	score: (analysis: Analysis) => ScoreResult;
}

export const BEACH_OBJECTIVES: BeachObjectiveDef[] = [
	{
		no: 1,
		name: "观光路线",
		desc: "如果海滩旁的所有城区都由同一条道路相连，这条路将不会收到道路税",
		image: beachObjectiveImage(1),
		score(analysis) {
			const adjacent = beachAdjacentCells(analysis);
			if (!adjacent.length) {
				return { score: 0, detail: "海岸线上还没有城区" };
			}
			const roadOf = cellRoadIndex(analysis);
			const indexes = new Set<number>();
			for (const cell of adjacent) {
				const index = roadOf.get(`${cell.gx},${cell.gy}`);
				if (index === undefined) {
					return {
						score: 0,
						detail: `${adjacent.length} 个贴水城区没有全部落在道路上，不豁免道路税`,
						blocks: cells(adjacent),
					};
				}
				indexes.add(index);
			}
			if (indexes.size !== 1) {
				return {
					score: 0,
					detail: `${adjacent.length} 个贴水城区分散在 ${indexes.size} 条路上，不豁免道路税`,
					blocks: cells(adjacent),
				};
			}
			const [index] = [...indexes];
			return {
				score: 1,
				detail: `${adjacent.length} 个贴水城区由同一条道路相连，该路免收 1 点道路税`,
				blocks: cells(adjacent),
				roads: index === undefined ? [] : [index],
			};
		},
	},
	{
		no: 2,
		name: "观星台",
		desc: "如果你最大的公园城区相邻海滩，+5 分",
		image: beachObjectiveImage(2),
		score(analysis) {
			if (!analysis.largest.P) {
				return { score: 0, detail: "城市里还没有公园" };
			}
			const matched: { gx: number; gy: number }[] = [];
			for (const group of analysis.groups.P) {
				if (group.cells.length !== analysis.largest.P) continue;
				if (group.cells.some((cell) => isBeachAdjacent(analysis, cell.gx, cell.gy))) {
					matched.push(...group.cells.map((cell) => ({ gx: cell.gx, gy: cell.gy })));
				}
			}
			if (!matched.length) {
				return {
					score: 0,
					detail: `最大公园组（${analysis.largest.P} 格）没有贴着海滩`,
				};
			}
			return {
				score: 5,
				detail: `最大公园组（${analysis.largest.P} 格）贴着海滩，+5`,
				blocks: matched,
			};
		},
	},
	{
		no: 3,
		name: "半岛",
		desc: "+10 分，但南北两个海滩之间的所有城区每格 -1 分",
		image: beachObjectiveImage(3),
		score(analysis) {
			const north = analysis.beaches.filter((beach) => beach.side === "N");
			const south = analysis.beaches.filter((beach) => beach.side === "S");
			if (!north.length || !south.length) {
				return {
					score: 0,
					detail: "需要南北各有一块海滩才能结算",
				};
			}
			const northRow = Math.max(
				...north.map((beach) => Math.max(...beach.cityCells.map((c) => c.gy))),
			);
			const southRow = Math.min(
				...south.map((beach) => Math.min(...beach.cityCells.map((c) => c.gy))),
			);
			const between = analysis.cells.filter(
				(cell) => cell.gy > northRow && cell.gy < southRow,
			);
			return {
				score: 10 - between.length,
				detail: `半岛 +10，南北海滩之间有 ${between.length} 个城区（-${between.length}）`,
				blocks: cells(between),
			};
		},
	},
	{
		no: 4,
		name: "海滨区",
		desc: "每个相邻海滩的住宅城区 +1 分",
		image: beachObjectiveImage(4),
		score(analysis) {
			const matched = beachAdjacentCells(analysis).filter(
				(cell) => cell.zone === "R",
			);
			return {
				score: matched.length,
				detail: `${matched.length} 个住宅区贴着海滩`,
				blocks: cells(matched),
			};
		},
	},
];

export const BEACH_OBJECTIVE_MAP = new Map(
	BEACH_OBJECTIVES.map((item) => [item.no, item]),
);

export function getBeachObjective(no: number): BeachObjectiveDef {
	const objective = BEACH_OBJECTIVE_MAP.get(no);
	if (!objective) throw new Error(`未知的海滩目标卡：${no}`);
	return objective;
}
