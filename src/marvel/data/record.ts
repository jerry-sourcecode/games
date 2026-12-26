import { defineStore } from "pinia";
import { ref } from "vue";
import type { MarvelRecord } from "../game/snapshot";

/** 最多保留多少条对局记录 */
const MAX_RECORDS = 40;

/** 《漫威群英传》对局记录（胜 / 负、配置，以及手动保存的回放） */
export const useMarvelRecord = defineStore(
    "marvelRecord",
    () => {
        const records = ref<MarvelRecord[]>([]);

        function add(record: MarvelRecord): MarvelRecord {
            records.value.push(record);
            if (records.value.length > MAX_RECORDS) {
                records.value.splice(0, records.value.length - MAX_RECORDS);
            }
            // 返回数组里的响应式引用，供结算弹窗「保存本局回放」补写 replay
            return records.value[records.value.length - 1]!;
        }

        function clear() {
            records.value = [];
        }

        return { records, add, clear };
    },
    { persist: { key: "marvel:records" } },
);
