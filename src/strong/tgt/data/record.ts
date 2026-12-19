import { defineStore } from "pinia";
import { ref } from "vue";
import type { TgtReplayV2 } from "../game/store";

export interface TgtRecord {
	time: number;
	hero: string;
	scion: string;
	/** 完成到第几个营地 / 总轮数 */
	rounds: number;
	hpLeft: number;
	kills: number;
	win: boolean;
	/** 完成的竞争者数 */
	primus: number;
	/** 头目影响牌堆最终张数 */
	influence: number;
	/** 本局的难度等级 Rank */
	rank?: number;
	/** 可逐步回放的对局数据 */
	replayV2?: TgtReplayV2;
}

const MAX_RECORDS = 50;

/** 《崇高胜利》的战绩与另两个模组分开存 */
export const useTgtRecord = defineStore(
	"tgtRecord",
	() => {
		const records = ref<TgtRecord[]>([]);

		function add(record: TgtRecord) {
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
	{ persist: { key: "strong:tgt:records" } },
);
