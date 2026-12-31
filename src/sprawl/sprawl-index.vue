<script setup lang="ts">
import {
	computed,
	nextTick,
	onBeforeUnmount,
	onMounted,
	ref,
	shallowRef,
	useTemplateRef,
	watch,
} from "vue";
import GameExitDialog from "@/components/GameExitDialog.vue";
import SprawlBoard from "./component/SprawlBoard.vue";
import SprawlHand from "./component/SprawlHand.vue";
import SprawlObjectivePanel from "./component/SprawlObjectivePanel.vue";
import SprawlScoreDetail from "./component/SprawlScoreDetail.vue";
import { cardImage, isBeachCard, isMonsterCard } from "./data/cards";
import { useSprawlRecord } from "./data/sprawlRecord";
import { useSprawlGame } from "./game/store";
import { scoreDetailOf } from "./game/score";
import { ZONE_NAME, type Zone } from "./game/types";

const emit = defineEmits<{ exit: []; setup: [] }>();
const exitShow = ref(false);

/** 回放模式：局面由回放引擎驱动，锁交互、不写存档、不弹结算 */
const props = withDefaults(defineProps<{ replayMode?: boolean }>(), {
	replayMode: false,
});

const game = useSprawlGame();
const record = useSprawlRecord();

const boardRef = useTemplateRef<InstanceType<typeof SprawlBoard>>("boardRef");

type AssistMode = "off" | "detail";

const ASSIST_MODES: { id: AssistMode; label: string }[] = [
	{ id: "off", label: "隐藏" },
	{ id: "detail", label: "明细" },
];

/** 区组颜色图例（取自卡面实际底色） */
const ZONE_LEGEND: { zone: Zone; color: string }[] = [
	{ zone: "R", color: "#d89863" },
	{ zone: "C", color: "#6db7d9" },
	{ zone: "I", color: "#bcbfc2" },
	{ zone: "P", color: "#91c17f" },
];

const assist = ref<AssistMode>("detail");
const focused = ref<number | null>(null);
/** 每张手牌各自的朝向，key 为卡号 */
const flips = ref<Record<number, boolean>>({});
const resultOpen = ref(false);

function isFlipped(cardNo: number) {
	return flips.value[cardNo] === true;
}

interface DragState {
	cardNo: number;
	x: number;
	y: number;
	startX: number;
	startY: number;
	flipped: boolean;
	moved: boolean;
	pointerType: string;
}

const drag = ref<DragState | null>(null);
const hovered = ref<{ bx: number; by: number } | null>(null);

const highlight = computed(() => {
	if (focused.value === null || assist.value !== "detail") return undefined;
	const beach = game.score.beach;
	const cz = game.score.cz;
	const monster = game.score.monster;
	const roadwork = game.score.roadwork;
	const item =
		game.score.objectives.find(
			(objective) => objective.no === focused.value,
		) ??
		(beach && 100 + beach.no === focused.value ? beach : undefined) ??
		(cz && 200 + cz.no === focused.value ? cz : undefined) ??
		(monster && focused.value === 301 ? monster : undefined) ??
		(roadwork && 400 + roadwork.no === focused.value
			? roadwork
			: undefined) ??
		(game.score.poi && focused.value === 500 ? game.score.poi : undefined);
	if (!item) return undefined;
	const set = new Set<string>();
	const itemBlocks =
		"blocks" in item && Array.isArray(item.blocks) ? item.blocks : [];
	for (const block of itemBlocks) set.add(`${block.gx},${block.gy}`);
	const roads: number[] =
		"roads" in item && Array.isArray(item.roads) ? item.roads : [];
	for (const index of roads) {
		for (const cell of game.analysis.roads[index]?.cells ?? []) {
			set.add(`${cell.gx},${cell.gy}`);
		}
	}
	return set;
});

/** 施工区域任务卡要求的放置限制（用于提示文案） */
const czJob = computed(() => game.score.cz?.job ?? "");

const ghost = computed(() => {
	const current = drag.value;
	if (!current || !hovered.value) return null;
	return {
		cardNo: current.cardNo,
		bx: hovered.value.bx,
		by: hovered.value.by,
		flipped: current.flipped,
		legal: game.legalAt(
			current.cardNo,
			hovered.value.bx,
			hovered.value.by,
			current.flipped,
		),
	};
});

const dragStyle = computed(() => {
	const current = drag.value;
	if (!current || !current.moved) return { display: "none" };
	// 手指会挡住卡片，触摸时把浮动卡抬到手指上方
	const lift = current.pointerType === "touch" ? 84 : 0;
	// 旋转必须写进同一个 transform：独立的 rotate 属性会和 translate 组合成
	// rotate · translate，180° 会把平移量整个取反，导致卡片偏离指针
	return {
		left: `${current.x}px`,
		top: `${current.y - lift}px`,
		transform: current.flipped
			? "translate(-50%, -50%) rotate(180deg)"
			: "translate(-50%, -50%)",
	};
});

/* ---------- 拖动 ---------- */

function pick(cardNo: number, event: PointerEvent) {
	if (game.finished) return;
	drag.value = {
		cardNo,
		x: event.clientX,
		y: event.clientY,
		startX: event.clientX,
		startY: event.clientY,
		flipped: isFlipped(cardNo),
		moved: false,
		pointerType: event.pointerType || "mouse",
	};
	hovered.value = null;
	window.addEventListener("pointermove", onMove);
	window.addEventListener("pointerup", onUp);
	window.addEventListener("pointercancel", onUp);
	event.preventDefault();
}

function slotAt(x: number, y: number): { bx: number; by: number } | null {
	return boardRef.value?.snap(x, y) ?? null;
}

function onMove(event: PointerEvent) {
	const current = drag.value;
	if (!current) return;
	current.x = event.clientX;
	current.y = event.clientY;
	if (
		Math.abs(event.clientX - current.startX) > 6 ||
		Math.abs(event.clientY - current.startY) > 6
	) {
		current.moved = true;
	}
	hovered.value = slotAt(event.clientX, event.clientY);
}

function stopDrag() {
	window.removeEventListener("pointermove", onMove);
	window.removeEventListener("pointerup", onUp);
	window.removeEventListener("pointercancel", onUp);
}

function onUp() {
	const current = drag.value;
	const target = hovered.value;
	stopDrag();
	drag.value = null;
	hovered.value = null;
	if (!current) return;
	// 只有真正拖动过才算落子，避免误触
	if (target && current.moved) {
		placeAt(current.cardNo, target.bx, target.by, current.flipped);
	}
}

function placeAt(cardNo: number, bx: number, by: number, flipped: boolean) {
	if (!game.place(cardNo, bx, by, flipped)) return;
	if (flips.value[cardNo]) {
		const next = { ...flips.value };
		delete flips.value[cardNo];
		flips.value = next;
	}
	// 落子只新增板块：不重算棋盘尺寸、不动视口，其余板块保持在屏幕原处
}

function rotate(cardNo: number) {
	const next = { ...flips.value };
	if (next[cardNo]) delete next[cardNo];
	else next[cardNo] = true;
	flips.value = next;
	if (drag.value && drag.value.cardNo === cardNo) {
		drag.value.flipped = next[cardNo] === true;
	}
}

/* ---------- 快捷键 ---------- */

function onKeydown(event: KeyboardEvent) {
	if (props.replayMode) return;
	if (event.key === "r" || event.key === "R") {
		const current = drag.value;
		if (current) rotate(current.cardNo);
	}
	if (event.key === "Escape") {
		stopDrag();
		drag.value = null;
		hovered.value = null;
	}
	if (event.key === "u" || event.key === "U") game.undo();
}

/* ---------- 结算 ---------- */

const recorded = ref(false);
/** 本局刚写入的记录引用，供「保存回放」按钮补写 replayV2 */
const pendingRecord = shallowRef<ReturnType<typeof record.add> | null>(null);

function ensureRecord() {
	if (recorded.value || !game.finished) return;
	recorded.value = true;
	const score = game.score;
	pendingRecord.value = record.add({
		time: Date.now(),
		total: score.total,
		target: score.target,
		win: score.win,
		cards: game.placed.length,
		objectives: [...game.objectives],
		zones: { ...score.base.blocks },
		roadCount: score.base.roadCount,
		baseTotal: score.base.total,
		objectiveScores: score.objectives.map((item) => ({
			no: item.no,
			name: item.name,
			score: item.score,
		})),
		objectiveTotal: score.objectiveTotal,
		beachName: score.beach?.name,
		beachScore: score.beach?.score,
		czName: score.cz?.name,
		czScore: score.cz?.score,
		czDetail: score.cz?.detail,
		monsterScore: score.monster?.score,
		monsterDetail: score.monster?.detail,
		roadworkScore: score.roadwork?.score,
		roadworkDetail: score.roadwork?.detail,
		poiScore: score.poi?.score,
		poiDetail: score.poi?.detail,
	});
}

/** 结算弹窗里点「保存回放」：战绩已自动记录，这里只补写回放数据 */
function saveReplay() {
	if (pendingRecord.value && game.actions.length) {
		pendingRecord.value.replayV2 = game.exportReplay();
	}
	pendingRecord.value = null;
	saveReplayDone.value = true;
}
const saveReplayDone = ref(false);

/** 回到游戏介绍页：结算弹窗与终局画面共用；终局后清掉存档，避免介绍页还提示「继续上次进度」 */
function goHome() {
	resultOpen.value = false;
	if (game.finished) game.clearSave();
	emit("exit");
}

watch(
	() => game.finished,
	(finished) => {
		// 回放模式只驱动画面，不写战绩、不弹结算
		if (props.replayMode) return;
		if (!finished) {
			recorded.value = false;
			pendingRecord.value = null;
			saveReplayDone.value = false;
			return;
		}
		ensureRecord();
		saveReplayDone.value = false;
		resultOpen.value = true;
	},
);

/** 结算弹窗用的分数明细快照 */
const scoreOfResult = computed(() => scoreDetailOf(game.score));

function restart() {
	resultOpen.value = false;
	recorded.value = false;
	game.newGame();
	flips.value = {};
	focused.value = null;
	void nextTick(() => boardRef.value?.resize());
}

onMounted(() => {
	// 组件常驻：开新局由外层 startNew 显式调用，这里不再 newGame，避免提前覆盖存档
	window.addEventListener("keydown", onKeydown);
	void nextTick(() => boardRef.value?.resize());
});

// 组件常驻后 onMounted 只跑一次，进出回放改由 prop 驱动，切画面后重算棋盘尺寸
watch(
	() => props.replayMode,
	() => {
		void nextTick(() => boardRef.value?.resize());
	},
);

onBeforeUnmount(() => {
	stopDrag();
	window.removeEventListener("keydown", onKeydown);
});
</script>

<template>
	<div
		class="flex h-dvh flex-col overflow-hidden"
		:class="replayMode ? 'pointer-events-none' : ''">
		<header class="flex shrink-0 flex-wrap items-center gap-2 px-2 py-2">
			<button
				type="button"
				class="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/55 transition-colors hover:border-white/25 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
				@click="emit('exit')">
				← 游戏介绍
			</button>

			<div
				class="flex items-center gap-2 text-[calc(12.5px*var(--ui-small-fs))] text-white/45">
				<span>已放 {{ game.turn }} / {{ game.totalCards }}</span>
				<span class="text-white/15">|</span>
				<span>牌库 {{ game.deck.length }}</span>
				<span class="text-white/15">|</span>
				<span>手牌 {{ game.hand.length }}</span>
				<span
					v-if="game.beachObjective"
					class="rounded bg-sky-500/25 px-1.5 py-0.5 text-[calc(10.5px*var(--ui-small-fs))] font-semibold text-sky-100">
					海滩扩展
				</span>
				<span
					v-if="game.czObjective"
					class="rounded bg-amber-500/25 px-1.5 py-0.5 text-[calc(10.5px*var(--ui-small-fs))] font-semibold text-amber-100">
					施工区域
				</span>
				<span
					v-if="game.monsterEnabled"
					class="rounded bg-rose-500/25 px-1.5 py-0.5 text-[calc(10.5px*var(--ui-small-fs))] font-semibold text-rose-100">
					破坏王
				</span>
				<span
					v-if="game.roadworkNo"
					class="rounded bg-amber-500/25 px-1.5 py-0.5 text-[calc(10.5px*var(--ui-small-fs))] font-semibold text-amber-100">
					道路工程
				</span>
				<span
					v-if="game.poiEnabled"
					class="rounded bg-yellow-500/25 px-1.5 py-0.5 text-[calc(10.5px*var(--ui-small-fs))] font-semibold text-yellow-100">
					名胜
				</span>
			</div>

			<div class="ml-auto flex items-center gap-1.5">
				<div
					class="pointer-events-auto flex cursor-default rounded-full border border-white/10 bg-white/[0.03] p-0.5 text-[calc(12px*var(--ui-small-fs))]">
					<button
						v-for="item in ASSIST_MODES"
						:key="item.id"
						type="button"
						class="cursor-pointer rounded-full px-2 py-1 transition-colors"
						:class="
							assist === item.id
								? 'bg-white/12 text-white'
								: 'text-white/40 hover:text-white/70'
						"
						@click="assist = item.id">
						{{ item.label }}
					</button>
				</div>

				<button
					type="button"
					class="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/55 transition-colors hover:border-white/25 hover:text-white disabled:opacity-35 focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
					:disabled="!game.canUndo"
					title="撤回（U）"
					@click="game.undo()">
					撤回
				</button>

				<button
					type="button"
					class="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/55 transition-colors hover:border-rose-300/40 hover:text-rose-100 focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
					@click="exitShow = true">
					退出
				</button>
			</div>
		</header>

		<main
			class="mx-auto flex min-h-0 w-full max-w-[1920px] flex-1 gap-2 px-1 pb-1 sm:gap-3 sm:px-1.5">
			<section class="flex min-h-0 min-w-0 flex-1 flex-col">
				<!-- 目标面板：查看/展开明细是纯展示操作，回放模式也允许点击（父级 pointer-events-none，这里显式放开） -->
				<div class="pointer-events-auto shrink-0 cursor-default lg:hidden">
					<SprawlObjectivePanel
						layout="row"
						:score="game.score"
						:assist="assist"
						:focused="focused"
						@focus="focused = $event" />
				</div>

				<!-- 棋盘：缩放/平移只是视图操作，回放模式也允许交互 -->
				<div class="pointer-events-auto relative mt-2 min-h-0 flex-1 cursor-default">
					<SprawlBoard
						ref="boardRef"
						:placed="game.placed"
						:analysis="game.analysis"
						:highlight="highlight"
						:ghost="ghost"
						:view-epoch="game.viewEpoch" />

					<!-- 区组颜色图例 -->
					<div
						class="pointer-events-none absolute top-0 left-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-lg bg-black/45 px-2 py-1 text-[calc(11px*var(--ui-small-fs))] text-white/60 backdrop-blur-sm">
						<span
							v-for="item in ZONE_LEGEND"
							:key="item.zone"
							class="flex items-center gap-1">
							<span
								class="h-2.5 w-2.5 rounded-[2px] ring-1 ring-black/40"
								:style="{ background: item.color }" />
							{{ ZONE_NAME[item.zone] }}
						</span>
					</div>
				</div>

				<div class="shrink-0 border-t border-white/10 pt-2">
					<div class="flex items-end gap-2">
						<!-- 工程订单：不在手牌里，随时可用一次行动打出 -->
						<div
							v-if="game.roadworkPending"
							class="relative shrink-0">
							<button
								type="button"
								class="relative block w-[22vw] max-w-[130px] min-w-[70px] cursor-grab overflow-hidden rounded-lg border-2 border-dashed border-amber-300/60 shadow-[0_14px_30px_-18px_rgba(0,0,0,0.9)] transition-colors hover:border-amber-300 focus-visible:ring-2 focus-visible:ring-amber-300/70 focus-visible:outline-none active:cursor-grabbing"
								:class="
									drag?.cardNo === game.roadworkPending
										? 'border-emerald-300/80 ring-2 ring-emerald-300/40'
										: ''
								"
								style="touch-action: none"
								:aria-label="`工程订单 ${game.roadworkPending}`"
								@pointerdown="
									(event) => pick(game.roadworkPending, event)
								">
								<img
									:src="cardImage(game.roadworkPending)"
									alt="工程订单"
									class="block h-auto w-full transition-transform duration-300"
									:class="
										isFlipped(game.roadworkPending)
											? 'rotate-180'
											: ''
									"
									draggable="false" />
								<span
									class="pointer-events-none absolute bottom-1 left-1 rounded bg-amber-500/90 px-1.5 py-0.5 text-[calc(10.5px*var(--ui-small-fs))] font-semibold text-white shadow">
									工程订单
								</span>
							</button>
							<button
								type="button"
								class="absolute -top-2.5 -right-2.5 z-10 grid h-7 w-7 place-items-center rounded-full border text-[calc(13px*var(--ui-small-fs))] shadow-lg backdrop-blur transition-colors after:absolute after:-inset-1.5 after:content-[''] focus-visible:ring-2 focus-visible:ring-emerald-300/70 focus-visible:outline-none border-white/15 bg-[#141019]/90 text-white/60 hover:border-white/35 hover:text-white"
								title="旋转 180°（R）"
								aria-label="旋转工程订单"
								@pointerdown.stop.prevent
								@click.stop="rotate(game.roadworkPending)">
								⟳
							</button>
						</div>

						<div class="min-w-0 flex-1">
							<SprawlHand
								:hand="game.hand"
								:flips="flips"
								:dragging="drag?.cardNo ?? null"
								:forced="game.forcedCard"
								:disabled="game.finished"
								@pick="pick"
								@rotate="rotate" />
						</div>
					</div>

					<p
						v-if="game.forcedCard !== null"
						class="mt-1.5 text-center text-[calc(11.5px*var(--ui-small-fs))] font-medium"
						:class="
							isBeachCard(game.forcedCard)
								? 'text-sky-200/80'
								: isMonsterCard(game.forcedCard)
									? 'text-rose-200/85'
									: 'text-amber-200/85'
						">
						{{
							isBeachCard(game.forcedCard)
								? "海滩卡必须立即打出：把海朝向城市外侧，铺到城市边缘"
								: isMonsterCard(game.forcedCard)
									? "破坏王必须立刻整张盖住上一张牌"
									: `工地卡必须立刻打出：${czJob}`
						}}
					</p>
					<p
						v-else-if="game.roadworkPending"
						class="mt-1.5 text-center text-[calc(11.5px*var(--ui-small-fs))] text-amber-200/70">
						工程订单：需要拖到棋盘上打出，不打完结算时扣分
					</p>
					<p
						v-else-if="game.stuck"
						class="mt-1.5 text-center text-[calc(11.5px*var(--ui-small-fs))] font-medium text-amber-200/85">
						手牌已经没有合法位置，本局到此结束
					</p>
				</div>
			</section>

			<aside
				class="pointer-events-auto hidden min-h-0 w-[228px] shrink-0 cursor-default flex-col py-2 lg:flex xl:w-[300px] 2xl:w-[340px]">
				<SprawlObjectivePanel
					class="h-full w-full"
					layout="column"
					:score="game.score"
					:assist="assist"
					:focused="focused"
					@focus="focused = $event" />
			</aside>
		</main>

		<!-- 拖动中的浮动卡；旋转写在 dragStyle 的 transform 里 -->
		<Teleport to="body">
			<img
				v-if="drag && drag.moved"
				:src="cardImage(drag.cardNo)"
				alt=""
				class="pointer-events-none fixed z-[80] rounded-lg shadow-[0_30px_60px_-12px_rgba(0,0,0,0.95)] ring-1 ring-white/25"
				:class="
					drag.pointerType === 'touch' ? 'w-[124px]' : 'w-[150px]'
				"
				:style="dragStyle" />
		</Teleport>

		<!-- 结算 -->
		<Teleport to="body">
			<div
				v-if="resultOpen"
				class="fixed inset-0 z-[90] grid place-items-center overflow-y-auto bg-black/80 px-3 py-6 backdrop-blur-sm"
				role="dialog"
				aria-modal="true"
				@click.self="resultOpen = false">
				<div
					class="w-[min(94vw,520px)] rounded-3xl border border-white/10 bg-[#0b0710] p-5 shadow-[0_40px_100px_-40px_rgba(0,0,0,0.95)]">
					<div class="flex items-baseline justify-between gap-3">
						<h2
							class="text-[calc(16px*var(--ui-fs))] font-semibold text-white">
							城市结算
						</h2>
						<span
							class="rounded-full px-2.5 py-1 text-[calc(12px*var(--ui-small-fs))] font-semibold"
							:class="
								game.score.win
									? 'bg-emerald-400/15 text-emerald-200'
									: 'bg-rose-500/15 text-rose-200'
							">
							{{ game.score.win ? "达成目标" : "未达标" }}
						</span>
					</div>

					<div
						class="mt-3 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-3">
						<SprawlScoreDetail :detail="scoreOfResult" />
					</div>

					<details
						class="mt-2 rounded-xl border border-white/8 bg-white/[0.02] px-3 py-2">
						<summary
							class="cursor-pointer list-none text-[calc(12px*var(--ui-small-fs))] text-white/40 transition-colors hover:text-white/70">
							三条任务的计分说明
						</summary>
						<ul class="mt-1.5 flex flex-col gap-1.5">
							<li
								v-for="item in game.score.objectives"
								:key="item.no">
								<p
									class="text-[calc(11.5px*var(--ui-small-fs))] leading-5 text-white/30">
									<strong class="font-medium text-white/55"
										>{{ item.no }}.
										{{ item.name }}：</strong
									>
									{{ item.detail }}
								</p>
							</li>
						</ul>
					</details>

					<div class="mt-4 flex items-center justify-between gap-2">
						<button
							v-if="game.actions.length && !saveReplayDone"
							type="button"
							class="rounded-full border border-sky-300/30 bg-sky-400/10 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-sky-200 transition-colors hover:bg-sky-400/20"
							@click="saveReplay">
							保存本局回放
						</button>
						<span
							v-else-if="saveReplayDone"
							class="text-[calc(12px*var(--ui-small-fs))] text-sky-300/60">
							回放已保存
						</span>
						<span v-else />
						<div class="flex items-center gap-2">
							<button
								type="button"
								class="rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/60 hover:text-white"
								@click="goHome">
								回到介绍
							</button>
							<button
								type="button"
								class="rounded-full bg-emerald-400 px-4 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] font-semibold text-[#04120c]"
								@click="restart">
								再来一局
							</button>
						</div>
					</div>
				</div>
			</div>
		</Teleport>
		<GameExitDialog
			:show="exitShow"
			title="退出游戏"
			subtitle="当前进度会自动保存，可随时从设置页继续。"
			@cancel="exitShow = false"
			@setup="
				exitShow = false;
				emit('setup');
			"
			@home="
				exitShow = false;
				emit('exit');
			" />
	</div>
</template>
