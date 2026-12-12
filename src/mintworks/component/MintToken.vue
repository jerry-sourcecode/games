<script setup lang="ts">
import { computed } from "vue";

const props = withDefaults(defineProps<{ size?: number }>(), { size: 14 });

const style = computed(() => {
	const px = `calc(${props.size}px*var(--ui-fs))`;
	return { width: px, height: px };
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
