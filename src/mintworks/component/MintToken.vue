<script setup lang="ts">
import { computed } from "vue";

const props = withDefaults(defineProps<{ size?: number }>(), { size: 14 });

const style = computed(() => {
	const px = (n: number) => `calc(${n}px*var(--ui-fs))`;
	// 图标左右留一点空隙，避免和数字/文字紧贴
	const gap = Math.max(1.5, props.size * 0.16);
	return {
		width: px(props.size),
		height: px(props.size),
		marginLeft: px(gap),
		marginRight: px(gap),
	};
});
</script>

<template>
	<img
		src="/MintWorks/token.png"
		alt="薄荷"
		class="inline-block shrink-0 rounded-full align-[-0.2em]"
		:style="style"
		loading="lazy"
		draggable="false" />
</template>
