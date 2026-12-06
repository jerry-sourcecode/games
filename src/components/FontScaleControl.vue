<script setup lang="ts">
import { ref } from "vue";
import { useFontScale } from "@/utils/fontScale";

const fontScale = useFontScale();
const open = ref(false);
</script>

<template>
	<div
		class="pointer-events-none fixed right-3 bottom-3 z-40 flex flex-col items-end gap-1.5 print:hidden">
		<div
			v-if="open"
			class="pointer-events-auto flex items-center gap-1 rounded-full border border-white/12 bg-[#0b0d12]/90 px-1.5 py-1 shadow-lg backdrop-blur">
			<span class="px-1 text-[calc(11px*var(--ui-fs))] text-white/35">字号</span>
			<button
				type="button"
				class="grid h-5 w-5 place-items-center rounded-full text-[calc(13px*var(--ui-fs))] leading-none text-white/60 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-30"
				:disabled="fontScale.percent.value <= 85"
				title="缩小字号"
				@click="fontScale.decrease()">
				−
			</button>
			<button
				type="button"
				class="min-w-11 text-center text-[calc(11.5px*var(--ui-fs))] text-white/55 tabular-nums transition-colors hover:text-white"
				title="点击恢复 100%"
				@click="fontScale.reset()">
				{{ fontScale.percent.value }}%
			</button>
			<button
				type="button"
				class="grid h-5 w-5 place-items-center rounded-full text-[calc(13px*var(--ui-fs))] leading-none text-white/60 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-30"
				:disabled="fontScale.percent.value >= 150"
				title="放大字号"
				@click="fontScale.increase()">
				＋
			</button>
		</div>
		<button
			type="button"
			class="pointer-events-auto grid h-9 w-9 place-items-center rounded-full border border-white/12 bg-[#0b0d12]/85 text-[calc(13px*var(--ui-fs))] font-semibold text-white/55 shadow-lg backdrop-blur transition-colors hover:border-white/30 hover:text-white"
			:title="`全局字号：${fontScale.percent.value}%（点击调整）`"
			@click="open = !open">
			Aa
		</button>
	</div>
</template>
