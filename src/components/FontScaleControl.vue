<script setup lang="ts">
import { ref } from "vue";
import { useFontScale } from "@/utils/fontScale";

const fontScale = useFontScale();
const open = ref(false);
</script>

<template>
	<div
		class="pointer-events-none fixed right-3 bottom-3 z-40 flex flex-col items-end gap-1.5 print:hidden">
		<Transition name="replay-bar">
			<div
				v-if="open"
				class="pointer-events-auto flex items-center gap-1 rounded-full border border-line bg-ink-900/92 px-2 py-1 shadow-[0_18px_40px_-20px_rgba(0,0,0,0.9)] backdrop-blur-md">
				<span class="eyebrow px-1.5 text-bone/35">字号</span>
				<button
					type="button"
					class="press grid h-6 w-6 cursor-pointer place-items-center rounded-full text-[calc(13px*var(--ui-small-fs))] leading-none text-bone/60 hover:bg-white/[0.08] hover:text-bone focus-visible:ring-2 focus-visible:ring-brass-300/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-30"
					:disabled="fontScale.percent.value <= 85"
					title="缩小字号"
					@click="fontScale.decrease()">
					−
				</button>
				<button
					type="button"
					class="press min-w-11 cursor-pointer text-center text-[calc(11.5px*var(--ui-small-fs))] font-medium text-brass-200/80 tabular-nums hover:text-brass-100 focus-visible:ring-2 focus-visible:ring-brass-300/50 focus-visible:outline-none"
					title="点击恢复 120%"
					@click="fontScale.reset()">
					{{ fontScale.percent.value }}%
				</button>
				<button
					type="button"
					class="press grid h-6 w-6 cursor-pointer place-items-center rounded-full text-[calc(13px*var(--ui-small-fs))] leading-none text-bone/60 hover:bg-white/[0.08] hover:text-bone focus-visible:ring-2 focus-visible:ring-brass-300/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-30"
					:disabled="fontScale.percent.value >= 150"
					title="放大字号"
					@click="fontScale.increase()">
					＋
				</button>
			</div>
		</Transition>
		<button
			type="button"
			class="press pointer-events-auto grid h-9 w-9 cursor-pointer place-items-center rounded-full border bg-ink-900/85 text-[calc(12px*var(--ui-small-fs))] font-semibold tracking-[0.01em] backdrop-blur hover:border-brass-300/45 hover:text-brass-200 focus-visible:ring-2 focus-visible:ring-brass-300/50 focus-visible:outline-none"
			:class="
				open
					? 'border-brass-300/45 text-brass-200'
					: 'border-line text-bone/55'
			"
			:title="`全局字号：${fontScale.percent.value}%（点击调整）`"
			@click="open = !open">
			Aa
		</button>
	</div>
</template>
