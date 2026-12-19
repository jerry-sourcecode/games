import { defineStore } from "pinia";
import { ref } from "vue";
import type { TmbReplayV2 } from "../game/store";

export interface TmbRecord {
	time: number;
	hero: string;
	dictator: string;
	/** 结束时的天数 */
	days: number;
	/** 击败的敌人数 */
	kills: number;
	win: boolean;
	/** 完成的独裁者遭遇数 */
	dictatorEncounters: number;
	/** 本局使用的难度等级 */
	level?: number;
	/** 可逐步回放的对局数据 */
	replayV2?: TmbReplayV2;
}

const MAX_RECORDS = 50;

/** 《骸骨险境》的战绩与太阳哨兵分开存 */
export const useTmbRecord = defineStore(
	"tmbRecord",
	() => {
		const records = ref<TmbRecord[]>([]);

		function add(record: TmbRecord) {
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
	{ persist: { key: "strong:tmb:records" } },
);
