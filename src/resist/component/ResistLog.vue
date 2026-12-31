<script setup lang="ts">
import { computed } from "vue";
import type { LogEntry } from "../game/types";

const props = defineProps<{ entries: LogEntry[] }>();

/** 最新一条排在最上面 */
const list = computed(() => [...props.entries].reverse());

const TONE_CLS = {
	info: "text-white/60",
	good: "text-emerald-200/90",
	bad: "text-rose-200/90",
	warn: "text-amber-200/90",
} as const;

const DOT_CLS = {
	info: "bg-white/30",
	good: "bg-emerald-300/80",
	bad: "bg-rose-300/80",
	warn: "bg-amber-300/80",
} as const;
</script>

<template>
	<ol class="flex flex-col gap-1 overflow-y-auto pr-1">
		<li
			v-for="(entry, i) in list"
			:key="`${entries.length - i}-${entry.text}`"
			class="flex items-start gap-2 rounded-lg px-1.5 py-1 text-[calc(13.5px*var(--ui-small-fs))] leading-5"
			:class="i === 0 ? 'bg-white/[0.04]' : ''">
			<span
				class="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full"
				:class="DOT_CLS[entry.tone]" />
			<span class="min-w-0 break-words" :class="TONE_CLS[entry.tone]">
				{{ entry.text }}
			</span>
		</li>
		<li
			v-if="!entries.length"
			class="py-4 text-center text-[calc(13.5px*var(--ui-small-fs))] text-white/30">
			还没有行动记录。
		</li>
	</ol>
</template>
