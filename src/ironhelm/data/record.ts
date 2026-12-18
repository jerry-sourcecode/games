import { defineStore } from "pinia";
import { ref } from "vue";
import type { RecordItem } from "../game/types";

/** 最多保留多少条记录 */
const MAX_RECORDS = 50;

export const useIronHelmRecord = defineStore(
    "ironHelmRecord",
    () => {
        const records = ref<RecordItem[]>([]);

        function add(record: RecordItem) {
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
    { persist: { key: "ironhelm:records" } },
);
