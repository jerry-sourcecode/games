<script setup lang="ts">
/**
 * 卡图放大层：点击右上角放大镜后全屏查看大图。
 * 点击任意处或按 Esc 关闭（Esc 由对局根组件统一处理）。
 */
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { aspectFromSrc, closeZoom, zoomAlt, zoomSrc } from "./zoom";

const vw = ref(typeof window !== "undefined" ? window.innerWidth : 1280);
const vh = ref(typeof window !== "undefined" ? window.innerHeight : 720);

function onResize() {
	vw.value = window.innerWidth;
	vh.value = window.innerHeight;
}
onMounted(() => window.addEventListener("resize", onResize));
onBeforeUnmount(() => window.removeEventListener("resize", onResize));

/** 按素材宽高比撑满视口（原图较小，需显式指定尺寸才能放大） */
const boxStyle = computed(() => {
	const src = zoomSrc.value;
	if (!src) return {};
	const aspect = aspectFromSrc(src);
	const maxW = Math.min(vw.value * 0.95, 1600);
	const maxH = vh.value * 0.94;
	let width = maxW;
	let height = width / aspect;
	if (height > maxH) {
		height = maxH;
		width = height * aspect;
	}
	return {
		width: `${Math.round(width)}px`,
		height: `${Math.round(height)}px`,
	};
});
</script>

<template>
	<Teleport to="body">
		<Transition name="resist-zoom">
			<div
				v-if="zoomSrc"
				class="fixed inset-0 z-[95] grid cursor-zoom-out place-items-center bg-black/93 p-3 backdrop-blur-md"
				role="dialog"
				aria-modal="true"
				aria-label="卡图放大"
				@click="closeZoom">
				<img
					:src="zoomSrc"
					:alt="zoomAlt"
					draggable="false"
					class="max-h-[94dvh] max-w-[95vw] rounded-2xl object-contain shadow-[0_40px_120px_-30px_rgba(0,0,0,0.98)] ring-1 ring-white/15"
					:style="boxStyle"
					@click="closeZoom" />
				<span
					class="pointer-events-none absolute right-4 bottom-4 rounded-full border border-white/15 bg-black/55 px-3 py-1 text-[calc(13px*var(--ui-small-fs))] text-white/60">
					点击任意处或按 Esc 关闭
				</span>
			</div>
		</Transition>
	</Teleport>
</template>

<style scoped>
.resist-zoom-enter-active,
.resist-zoom-leave-active {
	transition: opacity 160ms ease;
}
.resist-zoom-enter-active img,
.resist-zoom-leave-active img {
	transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
}
.resist-zoom-enter-from,
.resist-zoom-leave-to {
	opacity: 0;
}
.resist-zoom-enter-from img,
.resist-zoom-leave-to img {
	transform: scale(0.96);
}
@media (prefers-reduced-motion: reduce) {
	.resist-zoom-enter-active,
	.resist-zoom-leave-active,
	.resist-zoom-enter-active img,
	.resist-zoom-leave-active img {
		transition: none;
	}
}
</style>
