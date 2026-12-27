<script setup lang="ts">
/**
 * PC 端悬浮预览：鼠标停在牌桌任意卡牌上时，在屏幕另一侧显示放大卡图。
 * 纯展示层（pointer-events-none），不拦截任何点击；移动端不显示。
 */
import { computed } from "vue";
import { hoverPreview } from "./zoom";

const req = computed(() => hoverPreview.value);

const boxStyle = computed(() => {
	const r = req.value;
	if (!r) return {};
	return {
		width: `${r.width}px`,
		aspectRatio: String(r.aspect),
	};
});
</script>

<template>
	<Teleport to="body">
		<Transition name="resist-hover">
			<div
				v-if="req"
				class="pointer-events-none fixed top-1/2 z-[85] -translate-y-1/2"
				:class="req.side === 'right' ? 'right-[clamp(12px,2.5vw,44px)]' : 'left-[clamp(12px,2.5vw,44px)]'"
				aria-hidden="true">
				<img
					:src="req.src"
					:alt="req.alt"
					draggable="false"
					class="block rounded-2xl border border-white/15 object-cover shadow-[0_34px_80px_-24px_rgba(0,0,0,0.98)] ring-1 ring-black/40"
					:style="boxStyle" />
			</div>
		</Transition>
	</Teleport>
</template>

<style scoped>
.resist-hover-enter-active,
.resist-hover-leave-active {
	transition:
		opacity 140ms ease,
		transform 160ms ease;
}
.resist-hover-enter-from,
.resist-hover-leave-to {
	opacity: 0;
	transform: translateY(-46%) scale(0.97);
}
@media (prefers-reduced-motion: reduce) {
	.resist-hover-enter-active,
	.resist-hover-leave-active {
		transition: none;
	}
}
</style>
