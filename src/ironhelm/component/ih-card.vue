<script setup lang="ts">
import { computed } from "vue";
import { cardImage } from "../data/cards";
import IhZoom from "./ih-zoom.vue";

const props = withDefaults(
    defineProps<{
        id: string;
        title?: string;
        subtitle?: string;
        badge?: string;
        tone?: string;
        /** 卡片宽度（px），高度按卡面比例自动推算 */
        width?: number;
        dim?: boolean;
        clickable?: boolean;
        /** 右上角放大镜 */
        zoomable?: boolean;
    }>(),
    { width: 132, dim: false, clickable: true, tone: "#f59e0b", zoomable: true },
);

const emit = defineEmits<{ zoom: [string] }>();

const height = computed(() => Math.round(props.width * 1.399));
</script>

<template>
    <div class="flex flex-col items-center gap-1" :style="{ width: `${props.width}px` }">
        <button
            type="button"
            v-hover-preview="props.zoomable ? cardImage(props.id) : null"
            class="replay-zoom group relative block w-full overflow-hidden rounded-[10px] border border-white/12 bg-black/40 transition-transform duration-200 focus-visible:ring-2 focus-visible:ring-white/50 focus-visible:outline-none"
            :class="[props.dim ? 'opacity-45 saturate-50' : '', props.clickable ? 'cursor-pointer hover:-translate-y-0.5 hover:border-white/30' : 'cursor-default']"
            :style="{ height: `${height}px` }"
            @click="props.clickable && emit('zoom', props.id)">
            <img
                :src="cardImage(props.id)"
                :alt="props.title ?? props.id"
                class="h-full w-full object-cover"
                draggable="false" />
            <span
                v-if="props.badge"
                class="absolute top-1 left-1 rounded-[4px] px-1.5 py-0.5 text-[calc(9.5px*var(--ui-small-fs))] font-semibold text-black/85"
                :style="{ background: props.tone }">
                {{ props.badge }}
            </span>
            <IhZoom v-if="props.zoomable" :compact="props.width < 120" @zoom="emit('zoom', props.id)" />
            <span
                v-if="props.subtitle"
                class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-1.5 pt-3 pb-1 text-[calc(10px*var(--ui-small-fs))] leading-3 text-white/70">
                {{ props.subtitle }}
            </span>
        </button>
        <p
            v-if="props.title"
            class="w-full truncate text-center text-[calc(11.5px*var(--ui-small-fs))] leading-4 text-white/60">
            {{ props.title }}
        </p>
    </div>
</template>
