<script setup lang="ts">
import {
	computed,
	nextTick,
	onBeforeUnmount,
	ref,
	useTemplateRef,
	watch,
} from "vue";
import GameExitDialog from "@/components/GameExitDialog.vue";
import Card from "@/habits/component/card.vue";
import StepPanel from "@/habits/component/step-panel.vue";
import DicePanel from "@/habits/component/dice-panel.vue";
import ResultDialog from "@/habits/component/result-dialog.vue";
import SkillPanel from "@/habits/component/skill-panel.vue";
import SkillSelectDialog from "@/habits/component/skill-select-dialog.vue";
import { habitSteps, habitsEffectRanges, useHabits } from "./data/habitData";
import { gameStart, resetGame } from "./game";
import { useHabitsRecord } from "./data/gameRecord";
import { useCloudSave } from "@/cloud/store";
import { HabitsResultRecord } from "./modal/habitModal";

/** 卡面图片原始尺寸（1347×1808），用于按比例换算卡片高度 */
const IMAGE_RATIO = 1347 / 1808;
/** 卡片底部文字块高度，与 card.vue 里的 py-[7px] + leading-5 对齐 */
const CAPTION_HEIGHT = 30;
const GAP = 12;
const MAX_CARD_WIDTH = 188;
const MIN_CARD_WIDTH = 84;

const boardRef = useTemplateRef<HTMLElement>("boardRef");

const cardWidth = ref(160);
const cardHeight = ref(
	Math.round(cardWidth.value / IMAGE_RATIO) + CAPTION_HEIGHT,
);

const habitsStates = useHabits();

habitsStates.states.init();

const cells = ref(
	[1, 2, 3].flatMap((row) =>
		[1, 2, 3].map((col) => habitsStates.states.getCard(row, col)),
	),
);

/** 交换会替换 Map 中的卡牌对象，需要重建格子列表 */
const refreshCells = () => {
	cells.value = [1, 2, 3].flatMap((row) =>
		[1, 2, 3].map((col) => habitsStates.states.getCard(row, col)),
	);
};

const currentStep = ref(0);

const emit = defineEmits<{ exit: [] }>();

/** 对局结束时弹出结算框 */
const resultShow = ref(false);
/** 尚未选取技能时弹出选取框，选定后才开始对局 */
const skillShow = ref(false);
/** 是否已进入对局（false 时显示开局设置页）；从回放进入时直接展示棋盘 */
const inGame = ref(habitsStates.replayMode);
/** 退出确认弹窗 */
const exitShow = ref(false);

const counts = computed(() => {
	let good = 0;
	let bad = 0;
	for (let i = 1; i <= 9; i++) {
		if (habitsStates.states.getCard(i).attu === "Good") good++;
		else bad++;
	}
	return { good, bad };
});

/** 当前悬停的卡牌下标，用于预览影响范围 */
const hoverIdx = ref<number | null>(null);

watch(
	() => habitsStates.result,
	(result) => {
		if (result && !habitsStates.replayMode) {
			// 终局帧先落盘，再写入本局回放快照
			habitsStates.pushReplayFrame();
			const habitsRecord = useHabitsRecord();
			habitsRecord.result.push(
				new HabitsResultRecord(
					Date.now(),
					habitsStates.round,
					habitsStates.result!,
					habitsStates.loadoutSummary(),
					habitsStates.exportReplay() ?? undefined,
				),
			);
			useCloudSave().markDirty();
			resultShow.value = true;
		}
	},
);

/** 回放模式：直接展示棋盘，并随帧刷新九宫格 */
watch(
	() => habitsStates.replayMode,
	(on) => {
		if (!on) return;
		resultShow.value = false;
		skillShow.value = false;
		exitShow.value = false;
		inGame.value = true;
		hoverIdx.value = null;
		refreshCells();
		void nextTick(attachBoard);
	},
	{ immediate: true },
);

watch(
	() => habitsStates.replayIndex,
	() => {
		if (!habitsStates.replayMode) return;
		hoverIdx.value = null;
		refreshCells();
	},
);

/** 下标 → 该牌影响到的其他牌的 TONE */
const affectedTones = computed(() => {
	const map = new Map<number, "good" | "bad">();
	const idx = hoverIdx.value;
	const card = idx === null ? undefined : cells.value[idx];
	if (idx === null || !card) return map;

	const tone = card.attu === "Bad" ? "bad" : "good";
	const [row, col] = habitsStates.states.idxToPos(idx + 1);

	for (const [dr, dc] of habitsEffectRanges[card.toString()]) {
		const r = row + dr;
		const c = col + dc;
		if (r < 1 || r > 3 || c < 1 || c > 3) continue;

		const target = habitsStates.states.getCard(r, c);
		// 只影响对立面的卡牌：坏习惯只作用于好习惯，反之亦然
		if (target.attu === card.attu) continue;

		map.set(habitsStates.states.posToIdx([r, c]) - 1, tone);
	}
	return map;
});

const toneAt = (index: number) => affectedTones.value.get(index) ?? null;

const toggleSelect = (index: number) => {
	const idx = index + 1;

	// 标要：挑选候选卡牌 / III 级选择翻面目标
	if (habitsStates.markPicking) {
		habitsStates.toggleMarkPick(idx);
		return;
	}
	if (habitsStates.resolveMarkFlip(idx)) return;

	// 协防：已保护第一张，点击第二张好习惯完成额外保护
	const coverFrom = habitsStates.coverFrom;
	if (coverFrom != null) {
		const target = habitsStates.states.getCard(idx);
		if (idx === coverFrom || target.attu !== "Good" || target.protected)
			return;
		habitsStates.protectCard(idx);
		habitsStates.clearCover();
		habitsStates.step = 4;
		return;
	}

	const from = habitsStates.swapFrom;

	// 已支付交换的点数：点击第二张牌完成交换（乾坤挪移可纳入坏习惯）
	if (from != null) {
		if (idx === from) {
			habitsStates.cancelSwap();
			return;
		}
		if (!habitsStates.canSwapWith(idx)) return;

		const [r1, c1] = habitsStates.states.idxToPos(from);
		const [r2, c2] = habitsStates.states.idxToPos(idx);
		habitsStates.states.swap(r1, c1, r2, c2);
		habitsStates.swapPaid = null;
		habitsStates.swapFrom = null;
		habitsStates.swapBadLeft = 0;
		// 折冲 III：每回合首次交换的额外减费在本次交换完成后失效
		habitsStates.swapCount++;
		refreshCells();
		return;
	}

	habitsStates.selectedIdx = habitsStates.selectedIdx === idx ? null : idx;
};

const measure = () => {
	const el = boardRef.value;
	if (!el) return;

	const byWidth = (el.clientWidth - GAP * 2) / 3;

	// 桌面端再按视口高度收一次，保证九宫格能完整落在一屏内
	let byHeight = Number.POSITIVE_INFINITY;
	if (window.matchMedia("(min-width: 1024px)").matches) {
		const budget = window.innerHeight - el.getBoundingClientRect().top - 32;
		byHeight = ((budget - GAP * 2) / 3 - CAPTION_HEIGHT) * IMAGE_RATIO;
	}

	const lowerBound = Math.min(MIN_CARD_WIDTH, Math.floor(byWidth));
	const width = Math.max(
		lowerBound,
		Math.floor(Math.min(byWidth, byHeight, MAX_CARD_WIDTH)),
	);
	const height = Math.round(width / IMAGE_RATIO) + CAPTION_HEIGHT;

	if (width !== cardWidth.value) cardWidth.value = width;
	if (height !== cardHeight.value) cardHeight.value = height;
};

let observer: ResizeObserver | undefined;

function attachBoard() {
	measure();
	if (!observer) {
		observer = new ResizeObserver(measure);
		window.addEventListener("resize", measure);
	}
	if (boardRef.value) observer.observe(boardRef.value);
}

function detachBoard() {
	observer?.disconnect();
	observer = undefined;
	window.removeEventListener("resize", measure);
}

/** 设置页：清空上一局，开始选技能并进入对局 */
const startFromSetup = () => {
	exitShow.value = false;
	resultShow.value = false;
	skillShow.value = false;
	inGame.value = true;
	habitsStates.clearLoadout();
	resetGame();
	refreshCells();
	habitsStates.beginSkillSelection(true);
	skillShow.value = true;
	void nextTick(attachBoard);
};

/** 停止对局循环并回到设置页 */
function backToSetup() {
	exitShow.value = false;
	resultShow.value = false;
	skillShow.value = false;
	resetGame();
	refreshCells();
	detachBoard();
	inGame.value = false;
}

/** 退出弹窗：返回游戏主页（玩法介绍） */
function goHome() {
	backToSetup();
	emit("exit");
}

onBeforeUnmount(() => {
	detachBoard();
	// 离开页面时停止后台对局循环
	resetGame();
});

/** 重开一局：清空本局技能、重新洗牌，并重新进行技能选取 */
const onRestart = () => {
	habitsStates.clearLoadout();
	resetGame();
	refreshCells();
	habitsStates.beginSkillSelection(true);
	skillShow.value = true;
};

/** 技能选取完成，正式开局 */
const onSkillsReady = () => {
	skillShow.value = false;
	gameStart();
};
</script>

<template>
	<div :class="habitsStates.replayMode ? 'pointer-events-none select-none' : ''">
		<!-- 开局设置 -->
		<div v-if="!inGame" class="mx-auto max-w-2xl px-1 py-2">
			<div
				class="rounded-3xl border border-white/10 bg-white/[0.03] p-5 sm:p-6">
				<p
					class="text-[calc(12px*var(--ui-small-fs))] tracking-[0.2em] text-emerald-200/60">
					习惯
				</p>
				<h1
					class="mt-1 text-[calc(22px*var(--ui-fs))] font-semibold text-white">
					准备开局
				</h1>
				<p
					class="mt-1.5 text-[calc(13px*var(--ui-small-fs))] leading-6 text-white/45">
					开局后先从随机技能里挑选主技能与副技能，再进入九宫格对局。本游戏不会保存中途进度。
				</p>
				<div class="mt-4 flex flex-wrap items-center gap-2">
					<button
						type="button"
						class="rounded-full bg-emerald-400 px-5 py-2 text-[calc(14px*var(--ui-fs))] font-semibold text-[#04120c] transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
						@click="startFromSetup">
						开始游戏
					</button>
					<button
						type="button"
						class="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-[calc(13px*var(--ui-small-fs))] text-white/55 transition-colors hover:border-white/25 hover:text-white focus-visible:outline-none"
						@click="emit('exit')">
						返回游戏主页
					</button>
				</div>
			</div>
		</div>

		<template v-else>
			<div class="mb-2 flex items-center justify-end">
				<button
					type="button"
					class="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/55 transition-colors hover:border-rose-300/40 hover:text-rose-100 focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
					@click="exitShow = true">
					退出
				</button>
			</div>
			<div
				class="grid items-start gap-4 lg:grid-cols-[232px_minmax(0,1fr)_250px] lg:gap-5">
		<!-- 左栏：移动端拆成独立栅格项（contents），桌面端堆叠为固定列 -->
		<div
			class="contents lg:sticky lg:top-6 lg:col-start-1 lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
			<DicePanel
				v-if="habitsStates.step === 2 || habitsStates.step === 3"
				class="order-1 lg:order-none" />
			<SkillPanel class="order-4 lg:order-none" />
		</div>

		<div
			ref="boardRef"
			class="order-2 min-w-0 lg:order-none lg:col-start-2">
			<div
				class="mx-auto grid w-fit grid-cols-3"
				:style="{ gap: `${GAP}px` }">
				<Card
					v-for="(card, index) in cells"
					:key="index"
					:card="card"
					:width="cardWidth"
					:height="cardHeight"
					:selected="
						habitsStates.selectedIdx === index + 1 ||
						habitsStates.markPicked.includes(index + 1)
					"
					:affected="toneAt(index)"
					@select="toggleSelect(index)"
					@hover="hoverIdx = index"
					@leave="hoverIdx = hoverIdx === index ? null : hoverIdx" />
			</div>
		</div>

		<div
			class="order-3 min-w-0 lg:order-none lg:col-start-3 lg:sticky lg:top-6">
			<StepPanel v-model:active="currentStep" :steps="habitSteps" />
		</div>

		<ResultDialog
			v-model:show="resultShow"
			:result="habitsStates.result"
			:rounds="habitsStates.round"
			:good="counts.good"
			:bad="counts.bad"
			:total="9"
			@restart="onRestart"
			@exit="backToSetup" />

		<SkillSelectDialog v-model:show="skillShow" @done="onSkillsReady" />
				</div>
		</template>

		<GameExitDialog
			:show="exitShow"
			title="退出游戏"
			subtitle="本游戏不会保存中途进度，退出后可到设置页重新开始，或返回游戏主页。"
			@cancel="exitShow = false"
			@setup="backToSetup"
			@home="goHome" />
	</div>
</template>

<style scoped></style>
