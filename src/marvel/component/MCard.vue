<script setup lang="ts">
/**
 * 卡牌缩略图：统一处理 webp 卡图、横置的主线密谋（原图旋转 90°）与虚拟爪牙。
 * 右上角提供放大镜，点击全屏查看大图（尺寸过小的牌不显示）。
 */
import { computed, onBeforeUnmount } from "vue";
import { cardOf } from "../game/store";
import MZoomBadge from "./MZoomBadge.vue";
import { isSidewaysScheme } from "./orientation";
import { clearHoverCard, setHoverCard } from "./preview";
import { openZoom } from "./zoom";

const props = withDefaults(
	defineProps<{
		cardId: string;
		/** 卡牌宽度（px）；高度按卡图比例自适应 */
		width?: number;
		/** 主线密谋原图是横向印刷，展示时需转正 */
		rotated?: boolean;
		/** 置灰（不可用 / 已横置） */
		dim?: boolean;
		/** 选中高亮 */
		selected?: boolean;
		/** 可点击（按钮语义 + hover 反馈） */
		interactable?: boolean;
		/** 桌面端悬浮时在左侧中间显示放大卡图（弹窗内的选牌关闭） */
		hoverPreview?: boolean;
		glow?: "none" | "gold" | "red" | "green" | "sky";
	}>(),
	{
		width: 96,
		rotated: false,
		dim: false,
		selected: false,
		interactable: false,
		hoverPreview: true,
		glow: "none",
	},
);

const emit = defineEmits<{ click: [] }>();

const card = computed(() => cardOf(props.cardId));
const isToken = computed(() => props.cardId.startsWith("token-"));
const src = computed(() => `/marvel/cards/${props.cardId}.webp`);
/** 状态卡原图即为横向卡（不旋转，直接按横版比例展示） */
const landscape = computed(() => props.cardId.startsWith("status-"));
/** 主线 / 支线密谋原图是侧放的横版卡，展示时统一转正 */
const rotated = computed(
	() =>
		!landscape.value &&
		(props.rotated || isSidewaysScheme(props.cardId)),
);

/** 过小的牌（升级 / 支援 48px）不显示放大镜，避免遮住卡面 */
const showZoom = computed(() => !isToken.value && props.width >= 60);
const compactZoom = computed(() => props.width < 80);

const ringClass = computed(() => {
	if (props.selected) {
		return "ring-2 ring-brass-300 ring-offset-2 ring-offset-ink-950 shadow-[0_14px_34px_-14px_rgba(238,208,143,0.65)]";
	}
	switch (props.glow) {
		case "gold":
			return "ring-2 ring-brass-400/80";
		case "red":
			return "ring-2 ring-rose-400/80";
		case "green":
			return "ring-2 ring-emerald-400/70";
		case "sky":
			return "ring-2 ring-sky-400/70";
		default:
			return "ring-1 ring-white/10";
	}
});

function onClick() {
	if (props.interactable) emit("click");
}

function onEnter(e: MouseEvent) {
	if (props.hoverPreview)
		setHoverCard(props.cardId, e.currentTarget as HTMLElement | null);
}

function onLeave() {
	clearHoverCard(props.cardId);
}

onBeforeUnmount(() => clearHoverCard(props.cardId));
</script>

<template>
	<div
		class="group relative shrink-0"
		:style="{ width: `${width}px` }"
		@mouseenter="onEnter"
		@mouseleave="onLeave">
		<component
			:is="interactable ? 'button' : 'div'"
			:type="interactable ? 'button' : undefined"
			class="relative block w-full rounded-[10px] text-left outline-none transition duration-200"
			:class="
				interactable
					? 'cursor-pointer hover:-translate-y-0.5 hover:brightness-110 focus-visible:ring-2 focus-visible:ring-brass-300/70'
					: ''
			"
			:title="card?.name"
			@click="onClick">
			<!-- 虚拟爪牙（奥创无人机）没有卡图 -->
			<div
				v-if="isToken"
				class="flex flex-col items-center justify-center gap-1 rounded-[10px] border border-rose-400/35 bg-gradient-to-b from-rose-950/90 to-ink-950 text-center shadow-[0_10px_24px_-16px_rgba(0,0,0,0.9)]"
				:class="ringClass"
				:style="{ aspectRatio: '5 / 7' }">
				<span
					class="text-[calc(10px*var(--ui-small-fs))] tracking-[0.2em] text-rose-300/60"
					>ULTRON</span
				>
				<span
					class="text-[calc(12px*var(--ui-small-fs))] leading-tight font-semibold text-rose-100"
					>无人机</span
				>
				<span
					class="text-[calc(11px*var(--ui-small-fs))] text-rose-200/70">
					⚔ {{ card?.attack ?? 1 }} ♥ {{ card?.hp ?? 1 }}
				</span>
			</div>

			<!-- 横向状态卡（原图即为横版、文字正向） -->
			<div
				v-else-if="landscape"
				class="relative overflow-hidden rounded-[10px] bg-ink-900 shadow-[0_12px_26px_-18px_rgba(0,0,0,0.95)]"
				:class="ringClass"
				:style="{ aspectRatio: '760 / 487' }">
				<img
					:src="src"
					:alt="card?.name ?? cardId"
					loading="lazy"
					class="h-full w-full object-cover transition duration-300"
					:class="dim ? 'opacity-35 saturate-50' : 'opacity-100'" />
				<div v-if="dim" class="absolute inset-0 bg-ink-950/45" />
			</div>

			<!-- 竖向卡图 -->
			<div
				v-else-if="!rotated"
				class="relative overflow-hidden rounded-[10px] bg-ink-900 shadow-[0_12px_26px_-18px_rgba(0,0,0,0.95)]"
				:class="ringClass"
				:style="{ aspectRatio: '736 / 1030' }">
				<img
					:src="src"
					:alt="card?.name ?? cardId"
					loading="lazy"
					class="h-full w-full object-cover transition duration-300"
					:class="dim ? 'opacity-35 saturate-50' : 'opacity-100'" />
				<div v-if="dim" class="absolute inset-0 bg-ink-950/45" />
			</div>

			<!-- 横向主线密谋（原图侧放，旋转 -90° 转正） -->
			<div
				v-else
				class="relative overflow-hidden rounded-[10px] bg-ink-900 shadow-[0_12px_26px_-18px_rgba(0,0,0,0.95)]"
				:class="ringClass"
				:style="{ aspectRatio: '1030 / 736' }">
				<img
					:src="src"
					:alt="card?.name ?? cardId"
					loading="lazy"
					class="absolute top-1/2 left-1/2 max-w-none object-cover transition duration-300"
					:class="dim ? 'opacity-35 saturate-50' : 'opacity-100'"
					:style="{
						width: `${width}px`,
						transform:
							'translate(-50%, -50%) rotate(-90deg) scale(0.7143)',
					}" />
			</div>
		</component>

		<!-- 右上角放大镜（与其他游戏一致的样式） -->
		<MZoomBadge
			v-if="showZoom"
			:compact="compactZoom"
			@zoom="openZoom(cardId)" />
	</div>
</template>
