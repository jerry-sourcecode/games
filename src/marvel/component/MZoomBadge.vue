<script setup lang="ts">
/**
 * 卡图右上角的「放大镜」角标（样式与站内其他游戏一致）。
 * 卡图点击已被选牌 / 出牌等操作占用时，用这个角标单独打开大图。
 */
withDefaults(defineProps<{ compact?: boolean }>(), { compact: false });
const emit = defineEmits<{ zoom: [] }>();
</script>

<template>
	<span
		class="replay-allow press pointer-events-auto absolute top-1 right-1 z-10 grid cursor-zoom-in place-items-center rounded-md bg-black/60 text-white/85 backdrop-blur-sm hover:bg-black/85 hover:text-white"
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
