import { defineStore } from "pinia";
import { ref } from "vue";
import type { StrongReplayV2 } from "../game/store";

export interface StrongRecord {
	time: number;
	hero: string;
	boss: string;
	/** 结束时的轮数 */
	rounds: number;
	/** 结束时剩余生命 */
	hpLeft: number;
	win: boolean;
	/** 本局任务卡名字，未使用时为空 */
	task?: string;
	/** 击败的敌人数量 */
	kills: number;
	/** 本局使用的难度等级 */
	level?: number;
	/** 可逐步回放的对局数据 */
	replayV2?: StrongReplayV2;
}

const MAX_RECORDS = 50;

export const useStrongRecord = defineStore(
	"strongRecord",
	() => {
		const records = ref<StrongRecord[]>([]);

		function add(record: StrongRecord) {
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
	{ persist: { key: "strong:records" } },
);
