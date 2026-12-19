import { defineStore } from "pinia";
import { ref } from "vue";
import type { AiId } from "../data/cards";
import type { MintReplayV2 } from "../game/store";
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
    /** 旧版行动记录；新记录不再写入，老记录只读兼容 */
    log?: LogEntry[];
    /** 新版可交互回放；旧记录没有这个字段 */
    replayV2?: MintReplayV2;
}

const MAX_RECORDS = 50;
const MAX_LOGS = 20;

export const useMintRecord = defineStore(
    "mintRecord",
    () => {
        const records = ref<MintRecord[]>([]);

        function add(record: MintRecord): MintRecord {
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
            // 返回数组里的响应式引用，供结算弹窗「保存本局回放」补写 replayV2
            return records.value[records.value.length - 1]!;
        }

        function clear() {
            records.value = [];
        }

        return { records, add, clear };
    },
    { persist: { key: "mintworks:records" } },
);
