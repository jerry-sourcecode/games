<script setup lang="ts">
import { nextTick, ref, watch } from "vue";
import type { LogEntry } from "../game/types";

const props = defineProps<{ entries: LogEntry[] }>();

const box = ref<HTMLElement | null>(null);

watch(
    () => props.entries.length,
    async () => {
        await nextTick();
        if (box.value) box.value.scrollTop = box.value.scrollHeight;
    },
);

const TONE: Record<LogEntry["tone"], string> = {
    info: "text-white/45",
    good: "text-emerald-200/85",
    bad: "text-rose-300/85",
    hurt: "text-orange-300/85",
    story: "text-amber-200/85",
};
</script>

<template>
    <section
        class="flex min-h-0 flex-col rounded-2xl border border-white/10 bg-white/[0.025]">
        <header class="flex items-center justify-between border-b border-white/8 px-3 py-2">
            <p class="text-[calc(11.5px*var(--ui-small-fs))] tracking-[0.16em] text-white/35">
                战报
            </p>
            <span class="text-[calc(11px*var(--ui-small-fs))] text-white/25">
                {{ props.entries.length }}
            </span>
        </header>
        <div
            ref="box"
            class="replay-scroll ih-scroll min-h-0 flex-1 space-y-1.5 overflow-y-auto overscroll-contain px-3 py-2">
            <p
                v-if="!props.entries.length"
                class="text-[calc(12px*var(--ui-small-fs))] text-white/25">
                还没发生什么。
            </p>
            <p
                v-for="entry in props.entries"
                :key="entry.id"
                class="text-[calc(11.5px*var(--ui-small-fs))] leading-5"
                :class="TONE[entry.tone]">
                <span class="mr-1 text-white/20 tabular-nums">{{ entry.level }}-{{ entry.turn }}</span>
                {{ entry.text }}
            </p>
        </div>
    </section>
</template>
