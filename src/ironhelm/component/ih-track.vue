<script setup lang="ts">
import { computed } from "vue";
import { TURNS_PER_LEVEL } from "../game/engine";

const props = defineProps<{ level: number; turn: number; eyes: number; maxLevel?: number }>();

const maxLevel = computed(() => props.maxLevel ?? 5);
const turns = computed(() => Array.from({ length: TURNS_PER_LEVEL }, (_, i) => i + 1));
const eyesPct = computed(() => Math.min(100, Math.round((props.eyes / 10) * 100)));
</script>

<template>
    <div class="ih-track flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-white/10 bg-white/[0.025] px-3 py-2">
        <div class="flex items-center gap-2">
            <span class="text-[calc(11px*var(--ui-small-fs))] tracking-[0.16em] text-white/30">层</span>
            <div class="flex items-center gap-1">
                <span
                    v-for="n in maxLevel"
                    :key="n"
                    class="grid h-6 w-6 place-items-center rounded-md border text-[calc(11.5px*var(--ui-small-fs))] font-semibold tabular-nums transition-colors"
                    :class="
                        n < props.level
                            ? 'border-emerald-400/25 bg-emerald-400/10 text-emerald-200/70'
                            : n === props.level
                              ? 'border-amber-300/60 bg-amber-300/15 text-amber-200'
                              : 'border-white/10 bg-white/[0.03] text-white/25'
                    ">
                    {{ n }}
                </span>
            </div>
        </div>

        <div class="flex items-center gap-2">
            <span class="text-[calc(11px*var(--ui-small-fs))] tracking-[0.16em] text-white/30">回合</span>
            <div class="ih-track-bar flex items-center gap-1">
                <span
                    v-for="n in turns"
                    :key="n"
                    class="h-1.5 w-4 rounded-full transition-colors"
                    :class="n < props.turn ? 'bg-amber-300/70' : n === props.turn ? 'bg-amber-300' : 'bg-white/12'" />
            </div>
            <span class="text-[calc(11.5px*var(--ui-small-fs))] text-white/40 tabular-nums">
                {{ props.turn }}/{{ TURNS_PER_LEVEL }}
            </span>
        </div>

        <div class="ih-track-eyes ml-auto flex items-center gap-2">
            <span class="text-[calc(11px*var(--ui-small-fs))] tracking-[0.16em] text-white/30">眼睛</span>
            <div class="ih-track-bar relative h-1.5 w-24 overflow-hidden rounded-full bg-white/10">
                <div
                    class="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-violet-400 to-fuchsia-400 transition-all"
                    :style="{ width: `${eyesPct}%` }" />
            </div>
            <span class="text-[calc(11.5px*var(--ui-small-fs))] text-white/45 tabular-nums">
                {{ props.eyes }}/10
            </span>
        </div>
    </div>
</template>

<style scoped>
@media (max-width: 767px) {
    .ih-track {
        flex-wrap: nowrap;
        gap: 0.5rem 0.75rem;
        padding: 0.45rem 0.6rem;
    }
    .ih-track-bar {
        display: none;
    }
    .ih-track-eyes {
        margin-left: 0;
    }
}
</style>
