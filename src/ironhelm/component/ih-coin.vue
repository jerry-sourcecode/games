<script setup lang="ts">
import { computed } from "vue";

/** 金币图标：跟文字同高，基线略微下移，可直接夹在句子里用 */
const props = defineProps<{ size?: number }>();

const style = computed(() => {
	const s = props.size ?? 1;
	return { width: `${s}em`, height: `${s}em` };
});
</script>

<template>
	<img
		src="/ironhelm/coin.png"
		alt="金币"
		aria-hidden="true"
		class="inline-block shrink-0 select-none align-[-0.14em]"
		:style="style"
		draggable="false" />
</template>
