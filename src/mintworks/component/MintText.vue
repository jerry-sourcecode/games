<script setup lang="ts">
import { computed } from "vue";
import MintToken from "./MintToken.vue";

const props = withDefaults(defineProps<{ text: string; size?: number }>(), {
	size: 14,
});

/** 「薄荷」这个词在界面上统一用薄荷指示物图标呈现 */
const parts = computed(() => props.text.split("薄荷"));
</script>

<template>
	<span
		><template v-for="(part, index) in parts" :key="index"
			><span v-if="part">{{ part }}</span
			><MintToken v-if="index < parts.length - 1" :size="size" /></template
	></span>
</template>
