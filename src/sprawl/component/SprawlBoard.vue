<script setup lang="ts">
import {
	computed,
	nextTick,
	onBeforeUnmount,
	onMounted,
	ref,
	useTemplateRef,
	watch,
} from "vue";
import { cardImage } from "@/sprawl/data/cards";
import type { Analysis } from "@/sprawl/game/analyze";
import type { PlacedCard } from "@/sprawl/game/types";

const props = defineProps<{
	placed: PlacedCard[];
	analysis: Analysis;
	/** 需要高亮的区组格，key 为 `${gx},${gy}`，使用绝对格位坐标 */
	highlight?: Set<string>;
	/** 拖动中的幽灵卡 */
	ghost?: {
		cardNo: number;
		bx: number;
		by: number;
		flipped: boolean;
		legal: boolean;
	} | null;
}>();

/** 棋盘留白的基准区组数（100% 缩放时） */
const PAD_BLOCKS = 2;
const CARD_RATIO = 647 / 900;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 10;

const wrapperRef = useTemplateRef<HTMLElement>("wrapperRef");
const canvasRef = useTemplateRef<HTMLElement>("canvasRef");

/** 自适应得到的区组边长 */
const fitted = ref(80);
/** 玩家手动缩放倍数，1 = 正好铺满 */
const zoom = ref(1);

const blockWidth = computed(() =>
	Math.max(8, Math.round(fitted.value * zoom.value)),
);

const bounds = computed(() => {
	if (!props.placed.length) return { minBx: 0, maxBx: 1, minBy: 0, maxBy: 1 };
	const bx = props.placed.flatMap((card) => [card.bx, card.bx + 1]);
	const by = props.placed.flatMap((card) => [card.by, card.by + 1]);
	return {
		minBx: Math.min(...bx),
		maxBx: Math.max(...bx),
		minBy: Math.min(...by),
		maxBy: Math.max(...by),
	};
});

const canvasCols = computed(
	() => bounds.value.maxBx - bounds.value.minBx + 1,
);
const canvasRows = computed(
	() => bounds.value.maxBy - bounds.value.minBy + 1,
);

const blockHeight = computed(() => blockWidth.value * CARD_RATIO);

/**
 * 画布留白：100% 时是 2 个区组，放大后逐渐收敛到 1.2 个区组，
 * 免得放大到 500% 时满屏都是空白边距。
 */
const padX = computed(() =>
	Math.max(PAD_BLOCKS * fitted.value, blockWidth.value * 1.2),
);
const padY = computed(() => padX.value * CARD_RATIO);

const canvasWidth = computed(
	() => canvasCols.value * blockWidth.value + padX.value * 2,
);
const canvasHeight = computed(
	() => canvasRows.value * blockHeight.value + padY.value * 2,
);

function originX(gx: number) {
	return (gx - bounds.value.minBx) * blockWidth.value + padX.value;
}
function originY(gy: number) {
	return (gy - bounds.value.minBy) * blockHeight.value + padY.value;
}

const cardStyle = (card: PlacedCard, index: number) => ({
	left: `${originX(card.bx)}px`,
	top: `${originY(card.by)}px`,
	width: `${blockWidth.value * 2}px`,
	height: `${blockHeight.value * 2}px`,
	zIndex: index + 1,
});

const ghostStyle = computed(() => {
	const ghost = props.ghost;
	if (!ghost) return null;
	return {
		left: `${originX(ghost.bx)}px`,
		top: `${originY(ghost.by)}px`,
		width: `${blockWidth.value * 2}px`,
		height: `${blockHeight.value * 2}px`,
		// 已放置的卡各自 zIndex = index + 1，幽灵卡必须压在全部它们之上，
		// 否则它的投影会落到已有卡片下面
		zIndex: props.placed.length + 10,
	};
});

/** 高亮的区组格 */
const markedCells = computed(() => {
	if (!props.highlight?.size) return [];
	const out: { key: string; style: Record<string, string> }[] = [];
	for (const key of props.highlight) {
		const [gx, gy] = key.split(",").map(Number);
		if (gx === undefined || gy === undefined) continue;
		if (!Number.isFinite(gx) || !Number.isFinite(gy)) continue;
		out.push({
			key,
			style: {
				left: `${originX(gx)}px`,
				top: `${originY(gy)}px`,
				width: `${blockWidth.value}px`,
				height: `${blockHeight.value}px`,
			},
		});
	}
	return out;
});

/** 还没完工的施工区组（画一圈警示框） */
const siteCells = computed(() => {
	const out: { key: string; style: Record<string, string> }[] = [];
	for (const site of props.analysis.sites) {
		if (site.covered) continue;
		out.push({
			key: `${site.gx},${site.gy}`,
			style: {
				left: `${originX(site.gx)}px`,
				top: `${originY(site.gy)}px`,
				width: `${blockWidth.value}px`,
				height: `${blockHeight.value}px`,
			},
		});
	}
	return out;
});

/** 破坏王的整张卡（画一圈红框，表示不可覆盖） */
const monsterCells = computed(() => {
	const out: { key: string; style: Record<string, string> }[] = [];
	for (const beast of props.analysis.monsters) {
		const gxs = beast.cells.map((cell) => cell.gx);
		const gys = beast.cells.map((cell) => cell.gy);
		const left = Math.min(...gxs);
		const top = Math.min(...gys);
		out.push({
			key: `monster-${beast.cardIndex}`,
			style: {
				left: `${originX(left)}px`,
				top: `${originY(top)}px`,
				width: `${blockWidth.value * 2}px`,
				height: `${blockHeight.value * 2}px`,
			},
		});
	}
	return out;
});

/* ---------- 尺寸 ---------- */

function resize() {
	const el = wrapperRef.value;
	if (!el) return;
	const byWidth = el.clientWidth / (canvasCols.value + PAD_BLOCKS * 2);
	const byHeight =
		el.clientHeight / ((canvasRows.value + PAD_BLOCKS * 2) * CARD_RATIO);
	fitted.value = Math.max(
		6,
		Math.min(140, Math.floor(Math.min(byWidth, byHeight))),
	);
}

/** 指针位置 → 吸附后的卡位（以指针为卡片中心） */
function snap(
	clientX: number,
	clientY: number,
): { bx: number; by: number } | null {
	const el = canvasRef.value;
	if (!el) return null;
	const rect = el.getBoundingClientRect();
	const u =
		(clientX - rect.left - padX.value) / blockWidth.value + bounds.value.minBx;
	const v =
		(clientY - rect.top - padY.value) / blockHeight.value + bounds.value.minBy;
	return { bx: Math.round(u - 1), by: Math.round(v - 1) };
}

/* ---------- 缩放 ---------- */

const zooming = ref(false);

/** 以某个锚点为中心缩放，让光标/手指下的内容保持不动 */
function setZoom(next: number, anchorX?: number, anchorY?: number) {
	const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next));
	const el = wrapperRef.value;
	if (!el || Math.abs(clamped - zoom.value) < 0.001) {
		zoom.value = clamped;
		return;
	}
	const ax = anchorX ?? el.clientWidth / 2;
	const ay = anchorY ?? el.clientHeight / 2;
	const prevW = blockWidth.value;
	const prevH = blockHeight.value;
	const contentX = (el.scrollLeft + ax) / prevW;
	const contentY = (el.scrollTop + ay) / prevH;

	zoom.value = clamped;
	zooming.value = true;
	void nextTick(() => {
		const width = blockWidth.value;
		const height = blockHeight.value;
		el.scrollLeft = contentX * width - ax;
		el.scrollTop = contentY * height - ay;
		window.setTimeout(() => {
			zooming.value = false;
		}, 160);
	});
}

function resetZoom() {
	setZoom(1);
}

const zoomLabel = computed(() => `${Math.round(zoom.value * 100)}%`);

function onWheel(event: WheelEvent) {
	const el = wrapperRef.value;
	if (!el) return;
	event.preventDefault();
	const rect = el.getBoundingClientRect();
	// 像素模式与行模式给不同的灵敏度；单次事件最多放大/缩小 2 倍，避免跳变
	const unit = event.deltaMode === 1 ? 0.05 : 0.0018;
	const factor = Math.min(2, Math.max(0.5, Math.exp(-event.deltaY * unit)));
	setZoom(
		zoom.value * factor,
		event.clientX - rect.left,
		event.clientY - rect.top,
	);
}

/* ---------- 拖动平移 / 双指缩放 ---------- */

const pointers = new Map<number, { x: number; y: number }>();
let panStart: { x: number; y: number; left: number; top: number } | null = null;
let pinchStart: { dist: number; zoom: number; cx: number; cy: number } | null =
	null;

function onPointerDown(event: PointerEvent) {
	if (event.pointerType === "mouse" && event.button !== 0) return;
	pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

	if (pointers.size >= 2) {
		const [first, second] = [...pointers.values()];
		if (first && second) {
			pinchStart = {
				dist: Math.hypot(first.x - second.x, first.y - second.y) || 1,
				zoom: zoom.value,
				cx: (first.x + second.x) / 2,
				cy: (first.y + second.y) / 2,
			};
		}
		panStart = null;
		return;
	}

	const el = wrapperRef.value;
	if (!el) return;
	panStart = {
		x: event.clientX,
		y: event.clientY,
		left: el.scrollLeft,
		top: el.scrollTop,
	};
}

function onPointerMove(event: PointerEvent) {
	if (!pointers.has(event.pointerId)) return;
	pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

	if (pinchStart && pointers.size >= 2) {
		const [first, second] = [...pointers.values()];
		const el = wrapperRef.value;
		if (!first || !second || !el) return;
		const dist = Math.hypot(first.x - second.x, first.y - second.y) || 1;
		const rect = el.getBoundingClientRect();
		setZoom(
			pinchStart.zoom * (dist / pinchStart.dist),
			pinchStart.cx - rect.left,
			pinchStart.cy - rect.top,
		);
		return;
	}

	const el = wrapperRef.value;
	if (!panStart || !el) return;
	const dx = event.clientX - panStart.x;
	const dy = event.clientY - panStart.y;
	el.scrollLeft = panStart.left - dx;
	el.scrollTop = panStart.top - dy;
}

function onPointerUp(event: PointerEvent) {
	pointers.delete(event.pointerId);
	if (pointers.size < 2) pinchStart = null;
	if (pointers.size === 0) panStart = null;
}

let observer: ResizeObserver | undefined;
let rafId = 0;

/** 布局稳定后再算一次，避免首次挂载时拿到中间态尺寸 */
function resizeSoon() {
	cancelAnimationFrame(rafId);
	rafId = requestAnimationFrame(() => {
		resize();
		rafId = requestAnimationFrame(resize);
	});
}

watch(
	() => [props.placed.length, canvasCols.value, canvasRows.value],
	() => void nextTick(resizeSoon),
);

onMounted(() => {
	resize();
	resizeSoon();
	observer = new ResizeObserver(resize);
	if (wrapperRef.value) {
		observer.observe(wrapperRef.value);
		wrapperRef.value.addEventListener("wheel", onWheel, { passive: false });
	}
	window.addEventListener("pointerup", onPointerUp);
	window.addEventListener("pointercancel", onPointerUp);
});

onBeforeUnmount(() => {
	cancelAnimationFrame(rafId);
	observer?.disconnect();
	observer = undefined;
	wrapperRef.value?.removeEventListener("wheel", onWheel);
	window.removeEventListener("pointerup", onPointerUp);
	window.removeEventListener("pointercancel", onPointerUp);
});

defineExpose({ snap, resize, setZoom, resetZoom });
</script>

<template>
	<div class="relative h-full w-full">
		<div
			ref="wrapperRef"
			class="no-scrollbar absolute inset-0 flex touch-none select-none overflow-auto rounded-xl"
			@pointerdown="onPointerDown"
			@pointermove="onPointerMove">
			<div
				ref="canvasRef"
				class="relative m-auto shrink-0"
				:class="zooming ? '' : 'transition-[width,height] duration-150'"
				:style="{ width: `${canvasWidth}px`, height: `${canvasHeight}px` }">
				<!-- 城市：后放的卡在上层，自然形成覆盖 -->
				<img
					v-for="(card, index) in placed"
					:key="`${card.bx},${card.by},${index}`"
					:src="cardImage(card.cardNo)"
					:alt="`城市卡 ${card.cardNo}`"
					class="pointer-events-none absolute rounded-[5px] object-cover shadow-[0_18px_32px_-14px_rgba(0,0,0,0.95)] ring-1 ring-black/40"
					:class="card.flipped ? 'rotate-180' : ''"
					:style="cardStyle(card, index)"
					draggable="false" />

				<!-- 计分高亮 -->
				<div
					v-for="cell in markedCells"
					:key="cell.key"
					class="pointer-events-none absolute bg-amber-300/20 ring-2 ring-amber-300/80 ring-inset"
					:style="cell.style" />

				<!-- 未完工的工地 -->
				<div
					v-for="cell in siteCells"
					:key="`site-${cell.key}`"
					class="pointer-events-none absolute rounded-[3px] border-2 border-dashed border-rose-400/80 bg-rose-500/10"
					:style="cell.style" />

				<!-- 破坏王：整张卡不可覆盖 -->
				<div
					v-for="cell in monsterCells"
					:key="cell.key"
					class="pointer-events-none absolute rounded-[5px] ring-2 ring-rose-500/80"
					:style="cell.style" />

				<!-- 幽灵预览 -->
				<img
					v-if="ghost && ghostStyle"
					:src="cardImage(ghost.cardNo)"
					alt=""
					class="pointer-events-none absolute rounded-[5px] object-cover opacity-75 shadow-[0_22px_40px_-14px_rgba(0,0,0,0.95)]"
					:class="[
						ghost.flipped ? 'rotate-180' : '',
						ghost.legal
							? 'ring-2 ring-emerald-300/90'
							: 'ring-2 ring-rose-400/90',
					]"
					:style="ghostStyle"
					draggable="false" />

				<p
					v-if="!placed.length"
					class="absolute inset-0 grid place-items-center text-[calc(13px*var(--ui-fs))] text-white/30">
					还没有城市
				</p>
			</div>
		</div>

		<!-- 缩放控件 -->
		<div
			class="absolute top-1.5 right-1.5 z-20 flex items-center gap-0.5 rounded-full border border-white/10 bg-black/60 p-0.5 backdrop-blur">
			<button
				type="button"
				class="grid h-7 w-7 cursor-pointer place-items-center rounded-full text-[calc(14px*var(--ui-fs))] text-white/60 transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
				title="缩小"
				aria-label="缩小"
				@click="setZoom(zoom / 1.2)">
				−
			</button>
			<button
				type="button"
				class="min-w-12 cursor-pointer rounded-full px-1 py-1 text-[calc(11.5px*var(--ui-fs))] font-medium text-white/55 tabular-nums transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
				title="恢复铺满"
				@click="resetZoom">
				{{ zoomLabel }}
			</button>
			<button
				type="button"
				class="grid h-7 w-7 cursor-pointer place-items-center rounded-full text-[calc(14px*var(--ui-fs))] text-white/60 transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
				title="放大"
				aria-label="放大"
				@click="setZoom(zoom * 1.2)">
				+
			</button>
		</div>
	</div>
</template>
