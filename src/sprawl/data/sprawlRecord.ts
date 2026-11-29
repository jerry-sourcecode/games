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
