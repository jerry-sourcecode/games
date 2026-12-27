<script setup lang="ts">
/**
 * PC 端悬浮大图：鼠标悬浮在任意卡牌上时，在屏幕对侧中间显示放大后的卡图。
 * 纯展示层，不拦截鼠标事件；移动端不渲染。
 * 主线 / 支线密谋为横向卡（原图侧放需旋转转正），状态卡原图即为横版。
 */
import { computed, onBeforeUnmount, onMounted, watch } from "vue";
import { cardImage } from "../data/cards";
import { cardOf, useMarvelGame } from "../game/store";
import { isSidewaysScheme } from "./orientation";
import { hoverCardId, hoverSide } from "./preview";

const game = useMarvelGame();
const cardId = computed(() => hoverCardId.value ?? "");
const card = computed(() => (cardId.value ? cardOf(cardId.value) : null));
/** 有指示物的牌（盟友 / 升级 / 支援）：右上角显示角标 */
const useCount = computed(() =>
	cardId.value ? game.uses[cardId.value] : undefined,
);
const visible = computed(
	() =>
		!!cardId.value &&
		!!card.value &&
		!cardId.value.startsWith("token-"),
);
/** 状态卡原图即横版（不旋转） */
const isLandscape = computed(() => cardId.value.startsWith("status-"));
/** 主线 / 支线密谋原图侧放，预览时旋转 -90° 转正 */
const isRotated = computed(() => isSidewaysScheme(cardId.value));
const sideClass = computed(() =>
	hoverSide.value === "right"
		? "right-[clamp(12px,2.5vw,48px)] left-auto"
		: "left-[clamp(12px,2.5vw,48px)]",
);

function onResize() {
	if (window.innerWidth < 1024) hoverCardId.value = null;
}

onMounted(() => window.addEventListener("resize", onResize));
onBeforeUnmount(() => window.removeEventListener("resize", onResize));

watch(
	() => card.value,
	(value) => {
		if (!value) hoverCardId.value = null;
	},
);
</script>

<template>
	<Teleport to="body">
		<Transition name="hover-peek">
			<div
				v-if="visible"
				class="pointer-events-none fixed top-1/2 z-[80] -translate-y-1/2"
				:class="sideClass">
				<!-- 状态卡：横版 -->
				<div
					v-if="isLandscape"
					class="w-[min(46vw,720px)] overflow-hidden rounded-2xl shadow-[0_30px_70px_-20px_rgba(0,0,0,0.95)] ring-1 ring-white/15"
					style="aspect-ratio: 760 / 487">
					<img
						:src="cardImage(cardId)"
						:alt="card?.name"
						class="h-full w-full object-cover" />
				</div>

				<!-- 主线 / 支线密谋：原图侧放，旋转转正 -->
				<div
					v-else-if="isRotated"
					class="relative w-[min(46vw,calc(88dvh*1.3995),1100px)]"
					style="aspect-ratio: 1030 / 736">
					<img
						:src="cardImage(cardId)"
						:alt="card?.name"
						class="absolute top-1/2 left-1/2 max-w-none rounded-2xl shadow-[0_30px_70px_-20px_rgba(0,0,0,0.95)] ring-1 ring-white/15"
						style="
							width: 100%;
							transform: translate(-50%, -50%) rotate(-90deg)
								scale(0.7143);
						" />
				</div>

				<!-- 竖向卡图（有指示物时右上角显示角标） -->
				<div v-else class="relative">
					<img
						:src="cardImage(cardId)"
						:alt="card?.name"
						class="max-h-[min(88dvh,920px)] w-auto max-w-[min(46vw,700px)] rounded-2xl object-contain shadow-[0_30px_70px_-20px_rgba(0,0,0,0.95)] ring-1 ring-white/15" />
					<span
						v-if="useCount !== undefined"
						class="absolute -top-3 -right-3 rounded-full border border-brass-300/60 bg-ink-950/95 px-3 py-1 text-[calc(18px*var(--ui-fs))] font-semibold text-brass-200 shadow-[0_6px_18px_rgba(0,0,0,0.7)]"
						title="指示物数量">
						{{ useCount }}
					</span>
				</div>
			</div>
		</Transition>
	</Teleport>
</template>

<style scoped>
.hover-peek-enter-active,
.hover-peek-leave-active {
	transition: opacity 0.14s ease;
}
.hover-peek-enter-from,
.hover-peek-leave-to {
	opacity: 0;
}
</style>
