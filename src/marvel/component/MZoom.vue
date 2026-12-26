<script setup lang="ts">
/**
 * 卡图放大弹层：点击卡牌右上角放大镜后全屏查看大图。
 * 点击任意处或按 Esc 关闭（不另设关闭按钮，把空间都留给卡图）。
 * 主线 / 支线密谋为横向卡（原图侧放需旋转转正）。
 */
import { computed, onBeforeUnmount, onMounted } from "vue";
import { cardImage } from "../data/cards";
import { cardOf } from "../game/store";
import { closeZoom, zoomCardId } from "./zoom";

const card = computed(() => (zoomCardId.value ? cardOf(zoomCardId.value) : null));
const isRotated = computed(() => {
	const id = zoomCardId.value ?? "";
	return id.includes("main_scheme") || id.includes("side_scheme");
});
const isToken = computed(() => (zoomCardId.value ?? "").startsWith("token-"));
const visible = computed(() => !!zoomCardId.value && !!card.value && !isToken.value);

function onKeydown(event: KeyboardEvent) {
	if (event.key === "Escape" && zoomCardId.value) closeZoom();
}

onMounted(() => window.addEventListener("keydown", onKeydown));
onBeforeUnmount(() => window.removeEventListener("keydown", onKeydown));
</script>

<template>
	<Teleport to="body">
		<div
			v-if="zoomCardId"
			class="fixed inset-0 z-[90] grid cursor-zoom-out place-items-center bg-ink-950/95 p-1 backdrop-blur-md"
			@click.self="closeZoom">
			<!-- 横向密谋（主线 / 支线）：按高度上限 94dvh 换算宽度 -->
			<div
				v-if="visible && isRotated"
				class="relative w-[min(98vw,calc(94dvh*1.3995))]"
				style="aspect-ratio: 1030 / 736"
				@click="closeZoom">
				<img
					:src="cardImage(zoomCardId ?? '')"
					:alt="card?.name"
					class="absolute top-1/2 left-1/2 max-w-none rounded-2xl shadow-2xl ring-1 ring-white/15"
					style="width: 100%; transform: translate(-50%, -50%) rotate(-90deg) scale(0.7143)" />
			</div>

			<!-- 竖向卡图 -->
			<img
				v-else-if="visible"
				:src="cardImage(zoomCardId ?? '')"
				:alt="card?.name"
				class="max-h-[96dvh] max-w-[98vw] rounded-2xl shadow-2xl ring-1 ring-white/15"
				@click="closeZoom" />
		</div>
	</Teleport>
</template>
