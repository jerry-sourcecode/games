import { defineStore } from "pinia";
import { ref } from "vue";
import type { ScenarioId } from "@/resist/data/scenarios";
import { SCENARIO_BY_ID } from "@/resist/data/scenarios";
import type { GameMode, Outcome, ResistReplay } from "../game/types";

export interface ResistRecord {
	id: string;
	time: number;
	outcome: Outcome;
	label: string;
	vp: number;
	solved: number;
	failed: number;
	civilians: number;
	rounds: number;
	mode: GameMode;
	/** 剧本 / 历史剧本模式：对应剧本 id */
	scenarioId?: ScenarioId | null;
	/** 剧本模式：是否达成胜利条件 */
	win?: boolean;
	totalMissions?: number;
	note?: string;
	/** 结算时保存的逐帧回放 */
	replay?: ResistReplay;
}

const MAX_RECORDS = 60;

export const useResistRecord = defineStore(
	"resistRecord",
	() => {
		const records = ref<ResistRecord[]>([]);

		function add(record: ResistRecord): ResistRecord {
			records.value.push(record);
			if (records.value.length > MAX_RECORDS) {
				records.value.splice(0, records.value.length - MAX_RECORDS);
			}
			return records.value[records.value.length - 1]!;
		}

		function clear() {
			records.value = [];
		}

		return { records, add, clear };
	},
	{ persist: { key: "resist:records" } },
);

/**
 * 历史剧本战役进度（本地持久化）：
 * 历史剧本 1 → 2 → 3 必须按顺序连续通关。
 */
export const useResistCampaign = defineStore(
	"resistCampaign",
	() => {
		const cleared = ref<ScenarioId[]>([]);

		function isCleared(id: ScenarioId): boolean {
			return cleared.value.includes(id);
		}

		/** 前置剧本是否已通关（独立剧本无前置，恒为 true） */
		function canPlay(id: ScenarioId): boolean {
			const def = SCENARIO_BY_ID[id];
			if (!def) return false;
			if (!def.requires) return true;
			return cleared.value.includes(def.requires);
		}

		function markCleared(id: ScenarioId) {
			if (!cleared.value.includes(id)) cleared.value.push(id);
		}

		function resetCampaign() {
			cleared.value = [];
		}

		return { cleared, isCleared, canPlay, markCleared, resetCampaign };
	},
	{ persist: { key: "resist:campaign" } },
);
