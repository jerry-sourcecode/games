<script setup lang="ts">
import { computed } from "vue";
import { useMintGame } from "../game/store";
import MintToken from "./MintToken.vue";

const props = withDefaults(
	defineProps<{
		/** 费用数字；当前薄荷足够时数字更亮，不足时变暗 */
		value: number;
		size?: number;
	}>(),
	{
		size: 12,
	},
);

const game = useMintGame();
const enough = computed(() => game.state.player.mints >= props.value);
</script>

<template>
	<span
		class="inline-flex items-center tabular-nums"
		:class="enough ? 'text-white/95' : 'text-white/25'"
		>{{ value }}<MintToken :size="size" /></span
	>
</template>
