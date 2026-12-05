import { defineStore } from "pinia";
import { ref } from "vue";
import { ZONE_ORDER, type ScoreDetail } from "@/sprawl/game/score";
import type { Zone } from "@/sprawl/game/types";

export interface SprawlRecordObjective {
	no: number;
	name: string;
	score: number;
}

export interface SprawlRecord {
	time: number;
	/** 最终得分 */
	total: number;
	/** 本局目标分 */
	target: number;
	win: boolean;
	/** 城市里的卡数 */
	cards: number;
	/** 本局的三个目标卡编号 */
	objectives: number[];
	/** 每种区型最大连通组的格数（老记录没有） */
	zones?: Record<Zone, number>;
	roadCount?: number;
	baseTotal?: number;
	objectiveScores?: SprawlRecordObjective[];
	objectiveTotal?: number;
	/** 海滩扩展的额外目标 */
	beachName?: string;
	beachScore?: number;
	/** 施工区域扩展的罚分 */
	czName?: string;
	czScore?: number;
	czDetail?: string;
	/** 破坏王 */
	monsterScore?: number;
	monsterDetail?: string;
	/** 道路工程未完成的罚分 */
	roadworkScore?: number;
	roadworkDetail?: string;
	/** 名胜 */
	poiScore?: number;
	poiDetail?: string;
}

/** 从存档记录里还原分数明细；老记录缺少明细时返回 null */
export function detailOfRecord(record: SprawlRecord): ScoreDetail | null {
	const zones = record.zones;
	if (
		!zones ||
		record.roadCount === undefined ||
		record.baseTotal === undefined ||
		!record.objectiveScores ||
		record.objectiveTotal === undefined
	) {
		return null;
	}
	return {
		zones: ZONE_ORDER.map((zone) => ({
			zone,
			count: zones[zone],
			score: zones[zone],
		})),
		roadCount: record.roadCount,
		baseTotal: record.baseTotal,
		objectives: record.objectiveScores,
		objectiveTotal: record.objectiveTotal,
		beach:
			record.beachName !== undefined
				? { name: record.beachName, score: record.beachScore ?? 0 }
				: null,
		cz:
			record.czName !== undefined
				? {
						name: record.czName,
						score: record.czScore ?? 0,
						detail: record.czDetail ?? "",
					}
				: null,
		monster:
			record.monsterScore !== undefined
				? {
						name: "破坏王",
						score: record.monsterScore,
						detail: record.monsterDetail ?? "",
					}
				: null,
		roadwork:
			record.roadworkScore !== undefined
				? {
						name: "道路工程",
						score: record.roadworkScore,
						detail: record.roadworkDetail ?? "",
					}
				: null,
		poi:
			record.poiScore !== undefined
				? {
						name: "名胜",
						score: record.poiScore,
						detail: record.poiDetail ?? "",
					}
				: null,
		total: record.total,
		target: record.target,
		win: record.win,
	};
}

const MAX_RECORDS = 50;

export const useSprawlRecord = defineStore(
	"sprawlRecord",
	() => {
		const records = ref<SprawlRecord[]>([]);

		function add(record: SprawlRecord) {
			records.value.push(record);
			if (records.value.length > MAX_RECORDS) {
				records.value.splice(0, records.value.length - MAX_RECORDS);
			}
		}

		function clear() {
			records.value = [];
		}

		return { records, add, clear };
	},
	{ persist: { key: "sprawl:records" } },
);
