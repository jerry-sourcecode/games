import { getBeachObjective, getObjective, OBJECTIVES } from "../data/objectives";
import { getCzObjective } from "../data/czObjectives";
import {
	cardBlocks,
	getCard,
	isPoiCard,
	poiBlocks,
	roadworkPenalty,
} from "../data/cards";
import { analyze, blockCellOf, type Analysis } from "./analyze";
import { ZONE_NAME, type BlockIndex, type PlacedCard, type Zone } from "./types";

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

export interface MonsterScore {
	name: string;
	score: number;
	detail: string;
	/** 参与统计的商业城区 + 破坏王自己那格 */
	blocks?: { gx: number; gy: number }[];
}

export interface RoadworkScore {
	no: number;
	/** 未完成的罚分（≤ 0） */
	score: number;
	detail: string;
}

export interface PoiScore {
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
	/** 破坏王（场上没有破坏王时为空） */
	monster: MonsterScore | null;
	/** 道路工程订单未完成时的罚分（已完成或未启用时为空） */
	roadwork: RoadworkScore | null;
	/** 名胜（场上没有名胜时为空） */
	poi: PoiScore | null;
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
	/** 破坏王 */
	monster?: { name: string; score: number; detail: string } | null;
	/** 道路工程 */
	roadwork?: { name: string; score: number; detail: string } | null;
	/** 名胜 */
	poi?: { name: string; score: number; detail: string } | null;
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
		monster: score.monster
			? {
					name: score.monster.name,
					score: score.monster.score,
					detail: score.monster.detail,
				}
			: null,
		roadwork: score.roadwork
			? {
					name: "道路工程",
					score: score.roadwork.score,
					detail: score.roadwork.detail,
				}
			: null,
		poi: score.poi
			? {
					name: "名胜",
					score: score.poi.score,
					detail: score.poi.detail,
				}
			: null,
		total: score.total,
		target: score.target,
		win: score.win,
	};
}

	/** 计算一座城市的完整得分；beach/cz 为扩展目标卡编号，roadworkNo 为还没打出的工程订单编号 */
export function scoreCity(
	placed: PlacedCard[],
	objectives: number[],
	analysis: Analysis = analyze(placed),
	beachObjective: number | null = null,
	czObjective: number | null = null,
	roadworkNo = 0,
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

	let monster: MonsterScore | null = null;
	const beast = analysis.monsters[0];
	if (beast) {
		// 破坏王所在行、列的商业城区（不含它自己那格）
		const counted = analysis.cells.filter(
			(cell) =>
				cell.zone === "C" &&
				!(
					cell.gx === beast.gx &&
					cell.gy === beast.gy
				) &&
				(cell.gx === beast.gx || cell.gy === beast.gy),
		);
		monster = {
			name: "破坏王",
			score: counted.length === 0 ? 3 : -2 * counted.length,
			detail:
				counted.length === 0
					? "所在行、列没有商业城区，威胁解除 +3"
					: `所在行、列有 ${counted.length} 个商业城区，每个 -2`,
			blocks: [
				...counted.map((cell) => ({ gx: cell.gx, gy: cell.gy })),
				{ gx: beast.gx, gy: beast.gy },
			],
		};
	}

	let roadwork: RoadworkScore | null = null;
	if (roadworkNo) {
		const penalty = roadworkPenalty(roadworkNo);
		roadwork = {
			no: roadworkNo,
			score: -penalty,
			detail: `工程订单未完成，-${penalty}`,
		};
	}

	let poi: PoiScore | null = null;
	const poiIndex = placed.findIndex((card) => isPoiCard(card.cardNo));
	const poiCard = poiIndex >= 0 ? placed[poiIndex] : undefined;
	if (poiCard) {
		const footprint = [0, 1, 2, 3].map((index) =>
			blockCellOf(poiCard, index as BlockIndex),
		);
		const zones = cardBlocks(poiCard);
		const hitBlocks: { gx: number; gy: number }[] = [];
		const parts: string[] = [];
		let sum = 0;

		for (const block of poiBlocks(getCard(poiCard.cardNo), poiCard.flipped)) {
			const cell = blockCellOf(poiCard, block);
			const zone = zones[block]!;
			// 金边街区被别的卡盖住后，这处名胜不再计分
			if (analysis.cellAt(cell.gx, cell.gy)?.cardIndex !== poiIndex) continue;
			hitBlocks.push({ gx: cell.gx, gy: cell.gy });
			// 与名胜卡正交相邻（含重叠）且含同型街区的卡
			const hits = new Set<number>();
			placed.forEach((other, otherIndex) => {
				if (otherIndex === poiIndex) return;
				if (!cardBlocks(other).includes(zone)) return;
				const touching = [0, 1, 2, 3].some((index) => {
					const own = blockCellOf(other, index as BlockIndex);
					return footprint.some(
						(spot) =>
							Math.abs(spot.gx - own.gx) + Math.abs(spot.gy - own.gy) <=
							1,
					);
				});
				if (touching) hits.add(otherIndex);
			});
			sum += hits.size;
			parts.push(`${ZONE_NAME[zone]} ${hits.size}`);
		}

		poi = {
			score: sum,
			detail:
				parts.length === 0
					? "金边街区已被覆盖，不再计分"
					: `相邻同型卡：${parts.join("、")}`,
			blocks: hitBlocks,
		};
	}

	const total =
		base.total +
		objectiveTotal +
		(beach?.score ?? 0) +
		(cz?.score ?? 0) +
		(monster?.score ?? 0) +
		(roadwork?.score ?? 0) +
		(poi?.score ?? 0);
	const target = objectives.reduce((sum, no) => sum + no, 0);

	return {
		analysis,
		base,
		objectives: objectiveScores,
		objectiveTotal,
		beach,
		cz,
		monster,
		roadwork,
		poi,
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
