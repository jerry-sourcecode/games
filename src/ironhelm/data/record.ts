import { defineStore } from "pinia";
import { ref } from "vue";
import type { RecordItem } from "../game/types";

/** 最多保留多少条记录 */
const MAX_RECORDS = 50;

export const useIronHelmRecord = defineStore(
    "ironHelmRecord",
    () => {
        const records = ref<RecordItem[]>([]);

        function add(record: RecordItem): RecordItem {
            records.value.push(record);
            if (records.value.length > MAX_RECORDS) {
                records.value.splice(0, records.value.length - MAX_RECORDS);
            }
            // 返回数组里的响应式引用，供结算弹窗「保存本局回放」补写 replayV2
            return records.value[records.value.length - 1]!;
        }

        function clear() {
            records.value = [];
        }

        return { records, add, clear };
    },
    { persist: { key: "ironhelm:records" } },
);
