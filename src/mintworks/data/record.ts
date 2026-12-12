import { defineStore } from "pinia";
import { ref } from "vue";
import type { AiId } from "../data/cards";
import type { GameResult, LogEntry } from "../game/types";

export interface MintRecord {
    id: string;
    time: number;
    ai: AiId;
    aiName: string;
    result: GameResult;
    playerScore: number;
    aiScore: number;
    rounds: number;
    playerBuildings: number;
    aiBuildings: number;
    playerMints: number;
    /** 莫特为 null（无限薄荷） */
    aiMints: number | null;
    reason: string;
    log?: LogEntry[];
}

const MAX_RECORDS = 50;
const MAX_LOGS = 20;

export const useMintRecord = defineStore(
    "mintRecord",
    () => {
        const records = ref<MintRecord[]>([]);

        function add(record: MintRecord) {
            records.value.push(record);
            if (records.value.length > MAX_RECORDS) {
                records.value.splice(
                    0,
                    records.value.length - MAX_RECORDS,
                );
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
    { persist: { key: "mintworks:records" } },
);
