<script setup lang="ts">
/**
 * 卡图右上角的「放大镜」角标。
 * 卡牌本身的点击通常被游戏操作占用（选任务 / 出牌 / 选牌），
 * 用这个角标单独打开全屏大图，点击不会冒泡触发卡牌操作。
 */
withDefaults(defineProps<{ compact?: boolean }>(), { compact: false });
const emit = defineEmits<{ zoom: [] }>();

function onKeydown(e: KeyboardEvent) {
	if (e.key === "Enter" || e.key === " ") {
		e.preventDefault();
		e.stopPropagation();
		emit("zoom");
	}
}
</script>

<template>
	<span
		role="button"
		tabindex="0"
		class="replay-allow absolute top-1 right-1 z-20 grid cursor-zoom-in place-items-center rounded-md bg-black/65 text-white/85 backdrop-blur-sm transition-colors hover:bg-black/90 hover:text-white focus-visible:ring-2 focus-visible:ring-[#ffd9b8]/80 focus-visible:outline-none"
		:class="compact ? 'h-5 w-5' : 'h-6 w-6'"
		title="放大查看"
		aria-label="放大查看"
		@click.stop="emit('zoom')"
		@keydown.stop="onKeydown">
		<svg
			:class="compact ? 'h-3.5 w-3.5' : 'h-[17px] w-[17px]'"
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
