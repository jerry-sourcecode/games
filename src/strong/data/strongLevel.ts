import { defineStore } from "pinia";
import { ref } from "vue";
import { MAX_STRONG_LEVEL } from "./levels";

/**
 * 难度等级跨对局保留（规则里的「连续挑战」）：赢一局升一级、输一局降一级。
 * 存在本地，刷新页面也不会掉级。
 */
export const useStrongLevel = defineStore(
	"strongLevel",
	() => {
		const level = ref(1);

		function set(next: number) {
			level.value = Math.max(1, Math.min(MAX_STRONG_LEVEL, Math.round(next)));
		}

		return { level, set };
	},
	{ persist: { key: "strong:level" } },
);
