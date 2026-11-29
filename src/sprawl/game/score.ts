import { getBeachObjective, getObjective, OBJECTIVES } from "../data/objectives";
import { getCzObjective } from "../data/czObjectives";
import { analyze, type Analysis } from "./analyze";
import type { PlacedCard, Zone } from "./types";

export interface ObjectiveScore {
	no: number;
	name: string;
	desc: string;
	/** 这张目标卡自带的分值，也用于累加目标分 */
	target: number;
	score: number;
	detail: string;
	blocks?: { gx: number; gy: number }[];
	roads?: number[];
}

export interface BeachObjectiveScore {
	no: number;
	name: string;
	desc: string;
	score: number;
	detail: string;
	blocks?: { gx: number; gy: number }[];
	roads?: number[];
}

export interface CzObjectiveScore {
	no: number;
	name: string;
	/** 本局的额外放置规则 */
	job: string;
	/** 未完工的罚分规则 */
	penaltyRule: string;
	/** ≤ 0 */
	score: number;
	detail: string;
	blocks?: { gx: number; gy: number }[];
}

export interface CityScore {
	analysis: Analysis;
	base: {
		/** 每种区型最大连通组的格数 */
		blocks: Record<Zone, number>;
		blockTotal: number;
		/** 道路条数（每条 -1 分） */
		roadCount: number;
		total: number;
	};
	objectives: ObjectiveScore[];
	objectiveTotal: number;
	/** 海滩扩展的第 4 个目标（未启用时为空） */
	beach: BeachObjectiveScore | null;
	/** 施工区域扩展的罚分（未启用时为空） */
	cz: CzObjectiveScore | null;
	total: number;
	target: number;
	win: boolean;
}

/** 区组的固定展示顺序 */
export const ZONE_ORDER: Zone[] = ["R", "C", "I", "P"];

/** 一组可独立展示/存档的分数明细 */
export interface ScoreDetail {
	/** 每种区型最大连通组：格数即得分 */
	zones: { zone: Zone; count: number; score: number }[];
	roadCount: number;
	baseTotal: number;
	objectives: { no: number; name: string; score: number }[];
	objectiveTotal: number;
	/** 海滩扩展的额外目标 */
	beach?: { name: string; score: number } | null;
	/** 施工区域扩展的罚分 */
	cz?: { name: string; score: number; detail: string } | null;
	total: number;
	target: number;
	win: boolean;
}

/** 从实时分数里抽出明细 */
export function scoreDetailOf(score: CityScore): ScoreDetail {
	return {
		zones: ZONE_ORDER.map((zone) => ({
			zone,
			count: score.base.blocks[zone],
			score: score.base.blocks[zone],
		})),
		roadCount: score.base.roadCount,
		baseTotal: score.base.total,
		objectives: score.objectives.map((item) => ({
			no: item.no,
			name: item.name,
			score: item.score,
		})),
		objectiveTotal: score.objectiveTotal,
		beach: score.beach
			? { name: score.beach.name, score: score.beach.score }
			: null,
		cz: score.cz
			? {
					name: score.cz.name,
					score: score.cz.score,
					detail: score.cz.detail,
				}
			: null,
		total: score.total,
		target: score.target,
		win: score.win,
	};
}

/** 计算一座城市的完整得分；beach/cz 为扩展目标卡编号（1~4），null 表示没启用 */
export function scoreCity(
	placed: PlacedCard[],
	objectives: number[],
	analysis: Analysis = analyze(placed),
	beachObjective: number | null = null,
	czObjective: number | null = null,
): CityScore {
	const blockScores: Record<Zone, number> = {
		R: analysis.largest.R,
		C: analysis.largest.C,
		I: analysis.largest.I,
		P: analysis.largest.P,
	};
	const blockTotal =
		blockScores.R + blockScores.C + blockScores.I + blockScores.P;
	const roadCount = analysis.roads.length;

	const objectiveScores: ObjectiveScore[] = objectives.map((no) => {
		const definition = getObjective(no);
		const result = definition.score(analysis);
		return {
			no: definition.no,
			name: definition.name,
			desc: definition.desc,
			target: definition.no,
			score: result.score,
			detail: result.detail,
			blocks: result.blocks,
			roads: result.roads,
		};
	});

	const objectiveTotal = objectiveScores.reduce(
		(sum, item) => sum + item.score,
		0,
	);
	const base = {
		blocks: blockScores,
		blockTotal,
		roadCount,
		total: blockTotal - roadCount,
	};

	let beach: BeachObjectiveScore | null = null;
	if (beachObjective !== null) {
		const definition = getBeachObjective(beachObjective);
		const result = definition.score(analysis);
		beach = {
			no: definition.no,
			name: definition.name,
			desc: definition.desc,
			score: result.score,
			detail: result.detail,
			blocks: result.blocks,
			roads: result.roads,
		};
	}

	let cz: CzObjectiveScore | null = null;
	if (czObjective !== null) {
		const definition = getCzObjective(czObjective);
		const result = definition.penalty(analysis);
		cz = {
			no: definition.no,
			name: definition.name,
			job: definition.job,
			penaltyRule: definition.penaltyRule,
			score: result.score,
			detail: result.detail,
			blocks: result.blocks,
		};
	}

	const total =
		base.total + objectiveTotal + (beach?.score ?? 0) + (cz?.score ?? 0);
	const target = objectives.reduce((sum, no) => sum + no, 0);

	return {
		analysis,
		base,
		objectives: objectiveScores,
		objectiveTotal,
		beach,
		cz,
		total,
		target,
		win: total >= target,
	};
}

/** 单独算一张目标卡，用于详情面板 */
export function evaluateObjective(no: number, analysis: Analysis): ObjectiveScore {
	const definition = getObjective(no);
	const result = definition.score(analysis);
	return {
		no: definition.no,
		name: definition.name,
		desc: definition.desc,
		target: definition.no,
		score: result.score,
		detail: result.detail,
		blocks: result.blocks,
		roads: result.roads,
	};
}

export { OBJECTIVES };
