import { defineStore } from "pinia";
import { ref } from "vue";
import type { Grade, LogEntry } from "../game/types";

export interface RegicideRecord {
	id: string;
	time: number;
	result: "won" | "lost";
	/** 打了多少回合 */
	turns: number;
	/** 击败（含感化）的皇室成员数 */
	defeated: number;
	/** 感化数量 */
	converted: number;
	/** 剩余可用的小丑 */
	flips: number;
	/** 胜利时的小丑评价 */
	grade: Grade;
	/** 结束时面对（或最后击败）的皇室成员 */
	boss: string;
	/** 整局战报；老记录可能没有 */
	log?: LogEntry[];
}

/** 最多保留多少条记录 */
const MAX_RECORDS = 50;
/** 只给最近这么多局保留战报，避免 localStorage 过大 */
const MAX_LOGS = 20;

export const useRegicideRecord = defineStore(
	"regicideRecord",
	() => {
		const records = ref<RegicideRecord[]>([]);

		function add(record: RegicideRecord) {
			records.value.push(record);
			if (records.value.length > MAX_RECORDS) {
				records.value.splice(0, records.value.length - MAX_RECORDS);
			}
			const withLog = records.value.filter(
				(item) => item.log && item.log.length > 0,
			);
			if (withLog.length > MAX_LOGS) {
				for (const old of withLog.slice(
					0,
					withLog.length - MAX_LOGS,
				)) {
					old.log = undefined;
				}
			}
		}

		function clear() {
			records.value = [];
		}

		return { records, add, clear };
	},
	{ persist: { key: "regicide:records" } },
);
