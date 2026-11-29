import type { Analysis } from "../game/analyze";
import { blockCellOf, roadWouldConnect } from "../game/analyze";
import { czObjectiveImage, getCard, siteBlocks } from "./cards";
import type { PlacedCard } from "../game/types";

/** 一个工地未完工的罚分明细 */
export interface CzPenalty {
	/** ≤ 0 */
	score: number;
	detail: string;
	/** 参与罚分的格位，用于棋盘高亮 */
	blocks?: { gx: number; gy: number }[];
}

/** 候选落子是否需要额外检查 */
export interface CzPlacement {
	analysis: Analysis;
	card: PlacedCard;
}

export interface CzObjectiveDef {
	no: number;
	/** 中文名 */
	name: string;
	/** 英文名，印在卡上 */
	en: string;
	/** 本局的额外放置规则（工作细节） */
	job: string;
	/** 未完工的罚分规则 */
	penaltyRule: string;
	image: string;
	/** 是否强制立刻打出 */
	forced?: boolean;
	/** 放置限制；返回不满足的原因，null 表示可以放 */
	placementIssue?: (ctx: CzPlacement) => string | null;
	/** 全部工地未完工时的罚分 */
	penalty: (analysis: Analysis) => CzPenalty;
}

/** 还没完工的施工区组 */
export function openSites(analysis: Analysis) {
	return analysis.sites.filter((site) => !site.covered);
}

/** 没有未完工工地时的说明文案 */
function doneText(analysis: Analysis) {
	return analysis.sites.length ? "所有工地都已完工" : "场上还没有工地";
}

const NEIGHBORS8 = [
	[-1, -1],
	[0, -1],
	[1, -1],
	[-1, 0],
	[1, 0],
	[-1, 1],
	[0, 1],
	[1, 1],
] as const;

export const CZ_OBJECTIVES: CzObjectiveDef[] = [
	{
		no: 1,
		name: "夷为平地",
		en: "BULLDOZED",
		job: "必须把整张工地卡压在 4 个已经存在的城区上方",
		penaltyRule: "含施工城区的每行、每列各 -1 分",
		image: czObjectiveImage(1),
		placementIssue({ analysis, card }) {
			for (let block = 0; block < 4; block += 1) {
				const cell = blockCellOf(card, block as 0 | 1 | 2 | 3);
				if (!analysis.cellAt(cell.gx, cell.gy)) {
					return "必须整张压在已有的 4 个城区上";
				}
			}
			return null;
		},
		penalty(analysis) {
			const sites = openSites(analysis);
			const rows = new Set(sites.map((site) => site.gy));
			const cols = new Set(sites.map((site) => site.gx));
			const score = -(rows.size + cols.size);
			return {
				score,
				detail:
					sites.length === 0
						? doneText(analysis)
						: `${sites.length} 个工地未完工：${rows.size} 行 + ${cols.size} 列`,
				blocks: sites.map((site) => ({ gx: site.gx, gy: site.gy })),
			};
		},
	},
	{
		no: 2,
		name: "突然拆除",
		en: "SUDDEN DEMOLITION",
		job: "手上有工地卡就必须在本回合打出，不能留在手里",
		penaltyRule: "每个未完工的施工城区 -2 分",
		image: czObjectiveImage(2),
		forced: true,
		penalty(analysis) {
			const sites = openSites(analysis);
			return {
				score: -2 * sites.length,
				detail:
					sites.length === 0
						? doneText(analysis)
						: `${sites.length} 个工地未完工，每个 -2`,
				blocks: sites.map((site) => ({ gx: site.gx, gy: site.gy })),
			};
		},
	},
	{
		no: 3,
		name: "关门歇业",
		en: "BUSINESS IS CLOSED",
		job: "工地卡上的道路不能与任何现有道路相连",
		penaltyRule: "每个未完工工地按最大商业区格数扣分：1 格 -2、2 格 -3、3 格以上 -4",
		image: czObjectiveImage(3),
		placementIssue({ analysis, card }) {
			return roadWouldConnect(analysis, card) ? "道路会与现有道路相连" : null;
		},
		penalty(analysis) {
			const sites = openSites(analysis);
			const commercial = analysis.largest.C;
			const each = commercial >= 3 ? 4 : commercial === 2 ? 3 : 2;
			return {
				score: -each * sites.length,
				detail:
					sites.length === 0
						? doneText(analysis)
						: `最大商业区 ${commercial} 格 → 每个工地 -${each}，共 ${sites.length} 个`,
				blocks: sites.map((site) => ({ gx: site.gx, gy: site.gy })),
			};
		},
	},
	{
		no: 4,
		name: "四邻不宁",
		en: "NOISY NEIGHBORS",
		job: "施工区组必须放在城市边缘（至少一边临空）",
		penaltyRule: "施工城区周围（含对角）每个住宅城区 -2 分",
		image: czObjectiveImage(4),
		placementIssue({ analysis, card }) {
			const site = siteBlocks(getCard(card.cardNo), card.flipped);
			if (site === null) return null;
			const center = blockCellOf(card, site);
			const insideFootprint = (gx: number, gy: number) =>
				gx >= card.bx && gx <= card.bx + 1 && gy >= card.by && gy <= card.by + 1;
			const occupied = (gx: number, gy: number) =>
				insideFootprint(gx, gy) || Boolean(analysis.cellAt(gx, gy));
			const onEdge = [
				[0, -1],
				[0, 1],
				[-1, 0],
				[1, 0],
			].some(([dx, dy]) => !occupied(center.gx + dx!, center.gy + dy!));
			return onEdge ? null : "施工区组必须放在城市边缘";
		},
		penalty(analysis) {
			const sites = openSites(analysis);
			const hit: { gx: number; gy: number }[] = [];
			for (const site of sites) {
				for (const [dx, dy] of NEIGHBORS8) {
					const cell = analysis.cellAt(site.gx + dx, site.gy + dy);
					if (cell?.zone === "R") hit.push({ gx: cell.gx, gy: cell.gy });
				}
			}
			return {
				score: -2 * hit.length,
				detail:
					sites.length === 0
						? doneText(analysis)
						: `${sites.length} 个工地未完工，周围共 ${hit.length} 个住宅区`,
				blocks: [
					...hit,
					...sites.map((site) => ({ gx: site.gx, gy: site.gy })),
				],
			};
		},
	},
];

export const CZ_OBJECTIVE_MAP = new Map(
	CZ_OBJECTIVES.map((item) => [item.no, item]),
);

export function getCzObjective(no: number): CzObjectiveDef {
	const objective = CZ_OBJECTIVE_MAP.get(no);
	if (!objective) throw new Error(`未知的施工区域任务卡：${no}`);
	return objective;
}
