<script setup lang="ts">
/**
 * 桌面端悬浮大图预览（全站统一）：
 * 悬浮在任意带放大镜的图片上时，在屏幕左侧中间显示放大后的图片。
 * 纯展示层，不拦截鼠标事件；移动端 / 窄屏不显示；可在「我的」里关闭。
 */
import { onBeforeUnmount, onMounted } from "vue";
import { clearHoverPreview, hoverPreviewSrc } from "@/utils/hoverPreview";

function onResize() {
	if (window.innerWidth < 1024) clearHoverPreview();
}

/** 点下鼠标（如点放大镜打开全屏大图）立即收起悬浮预览，避免盖在弹层上 */
function onPointerDown() {
	clearHoverPreview();
}

onMounted(() => {
	window.addEventListener("resize", onResize);
	window.addEventListener("pointerdown", onPointerDown, true);
});

onBeforeUnmount(() => {
	window.removeEventListener("resize", onResize);
	window.removeEventListener("pointerdown", onPointerDown, true);
});
</script>

<template>
	<Teleport to="body">
		<Transition name="hover-preview">
			<div
				v-if="hoverPreviewSrc"
				data-hover-preview
				class="pointer-events-none fixed top-1/2 left-[clamp(10px,2vw,34px)] z-[80] -translate-y-1/2"
				aria-hidden="true">
				<img
					:src="hoverPreviewSrc"
					alt=""
					class="hover-preview-card block max-h-[min(76dvh,700px)] w-auto max-w-[min(40vw,500px)] rounded-2xl object-contain ring-1 ring-white/15"
					draggable="false" />
			</div>
		</Transition>
	</Teleport>
</template>

<style scoped>
/* 悬浮大图是浮在页面之上的图层，保留投影 */
.hover-preview-card {
	box-shadow: 0 30px 70px -20px rgb(0 0 0 / 0.95); /* taste-skill-ignore: floating overlay */
}

.hover-preview-enter-active,
.hover-preview-leave-active {
	transition: opacity 0.14s ease;
}
.hover-preview-enter-from,
.hover-preview-leave-to {
	opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
	.hover-preview-enter-active,
	.hover-preview-leave-active {
		transition: none;
	}
}
</style>
