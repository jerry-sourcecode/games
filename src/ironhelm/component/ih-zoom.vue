<script setup lang="ts">
/**
 * 卡图右上角的「放大镜」角标（与《20 强》一致）。
 * 卡图本身的点击可能已被游戏操作占用（选英雄 / 翻这张 / 处理牌），
 * 用这个角标单独打开大图，避免抢走原操作的点击。
 */
withDefaults(defineProps<{ compact?: boolean }>(), { compact: false });
const emit = defineEmits<{ zoom: [] }>();
</script>

<template>
    <span
        class="absolute top-1 right-1 z-10 grid cursor-zoom-in place-items-center rounded bg-black/65 text-white/80 transition-colors hover:bg-black/90 hover:text-white"
        :class="compact ? 'h-5 w-5' : 'h-6 w-6'"
        title="放大图片"
        @click.stop="emit('zoom')">
        <svg
            :class="compact ? 'h-3.5 w-3.5' : 'h-[18px] w-[18px]'"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
            aria-hidden="true">
            <circle cx="10.5" cy="10.5" r="6.5" />
            <path d="M15.5 15.5 21 21" />
        </svg>
    </span>
</template>
