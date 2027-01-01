<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useDialog, useMessage } from "naive-ui";
import { formatDateTime } from "@/utils/utils";
import {
	DIE_META,
	HEROES,
	bossImage,
	dieFaceImage,
	enemyImage,
	heroImage,
	type DieColor,
	type DieState,
} from "./data/cards";
import { ENEMY_RULES } from "./data/rules";
import { STRONG_LEVELS } from "./data/levels";
import { TASKS } from "./data/cards";
import { damageOf } from "./game/engine";
import { diceRolling } from "./data/diceTable";
import DiceTable from "./component/dice-table.vue";
import StrongLogModal from "./component/strong-log-modal.vue";
import HeroSummary from "./component/hero-summary.vue";
import DiceTray from "./component/dice-tray.vue";
import ZoomBadge from "./component/zoom-badge.vue";
import { NSlider } from "naive-ui";
import InventoryPanel, {
	type PanelItem,
} from "./component/inventory-panel.vue";
import GameExitDialog from "@/components/GameExitDialog.vue";
import { useStrongGame, type ActiveCard, type TaskState } from "./game/store";
import { STRONG_ICON_CHART } from "./data/strongGame";

const game = useStrongGame();
const message = useMessage();
const dialog = useDialog();

const emit = defineEmits<{ playing: [boolean]; exit: [] }>();
const exitShow = ref(false);
/** 移动端战报弹层 */
const logShow = ref(false);
/** 移动端抽屉：左栏（骰池/英雄）或右栏（物品/任务/战报） */
const mobileDrawer = ref<"left" | "right" | null>(null);

// 需要额外激活随从 / 仆从时弹一条提醒
watch(
	() => game.notice,
	(value) => {
		if (value) message.warning(value.text, { duration: 4000 });
	},
);

const props = defineProps<{ replayMode?: boolean }>();
const replayMode = computed(() => Boolean(props.replayMode));
const started = ref(false);

const pickHero = ref(HEROES[0]!.no);
/** 开局选择的难度等级（默认沿用上一局的等级） */
const pickLevel = ref(game.level);
/** Slider 刻度：等级 → 称号（1~6） */
const levelMarks = Object.fromEntries(
	STRONG_LEVELS.map((item) => [item.level, item.title]),
) as Record<number, string>;
const levelTooltip = (value: number) =>
	`等级 ${value}「${STRONG_LEVELS[value - 1]?.title}」`;
/** 已选中、待一次性应用的骰子 */
const selectedDice = ref<string[]>([]);
/** 盖尔「自动标枪」：已勾选的暴击骰 */
const critPicked = ref<string[]>([]);
/** 任务 6「建立月球基地」：投入区里可被消耗的暴击骰 */
const critCandidates = computed(() =>
	game.invested.filter((die) => !die.used && die.face === "crit"),
);
/** 任务 6：当前选中里属于暴击的部分 */
const critSelected = computed(() =>
	selectedDice.value.filter((id) =>
		critCandidates.value.some((die) => die.id === id),
	),
);

function consumeSelectedCrit() {
	const ids = critSelected.value;
	if (!ids.length) return;
	game.consumeCrit(ids);
	selectedDice.value = selectedDice.value.filter((id) => !ids.includes(id));
}

/** 背包条目：key 是物品在库存里的下标 */
const bagItems = computed<PanelItem[]>(() =>
	game.inventory.map((item, index) => ({
		key: String(index),
		name: item.name,
		text: item.text,
		tag: item.once ? "一次性" : "持续",
	})),
);
/** 太阳镭射的选取阶段：选骰 → 选目标 */
const laserStage = ref<"die" | "target" | null>(null);
const laserDieId = ref<string | null>(null);
const zoom = ref<string | null>(null);
// 回放：不需要点开局，直接展示对局画面并锁定交互
watch(
	replayMode,
	(value) => {
		if (!value) return;
		zoom.value = null;
		exitShow.value = false;
		started.value = true;
	},
	{ immediate: true },
);
const blockedHint = ref<string | null>(null);

/** 大图查看：Esc 关闭（阻止冒泡语义：父级回放快捷键会检查 defaultPrevented） */
function onZoomKeydown(event: KeyboardEvent) {
	if (event.key !== "Escape" || !zoom.value) return;
	event.preventDefault();
	zoom.value = null;
}

/** 三叠冲突卡牌是否展开：交战（策略/结算）时默认折叠，省出纵向空间 */
const pilesOpen = ref(true);
const canFoldPiles = computed(
	() => game.phase === "strategy" || game.phase === "settle",
);
const pileTotal = computed(() =>
	game.piles.reduce((sum, pile) => sum + pile.length, 0),
);

// 激活阶段必须看着牌堆选卡，进入交战后自动收起，回到激活再自动铺开
watch(
	() => game.phase,
	(phase) => {
		if (phase === "activate") pilesOpen.value = true;
		else if (phase === "strategy") pilesOpen.value = false;
	},
);

// 清理环节要从三叠牌堆里挑一张弃置，这里强制展开
watch(
	() => game.cleanupPending,
	(pending) => {
		if (pending) pilesOpen.value = true;
	},
);

// 盖尔「自动标枪」面板每次弹出时，清空上一次的勾选
watch(
	() => game.pendingReturnCrit,
	(value) => {
		if (value) critPicked.value = [];
	},
);

function toggleCrit(dieId: string) {
	if (critPicked.value.includes(dieId)) {
		critPicked.value = critPicked.value.filter((id) => id !== dieId);
	} else if (critPicked.value.length < 2) {
		critPicked.value = [...critPicked.value, dieId];
	}
}

const SETTLE_LABEL: Record<number, string> = {
	1: "承受伤害",
	2: "后续效果",
	3: "消耗骰子",
	4: "恢复骰子",
	5: "获得物品奖励",
	6: "清理",
};

function start() {
	game.newGame({ hero: pickHero.value, level: pickLevel.value });
	started.value = true;
}

watch(started, (value) => emit("playing", value));

/** 读取存档继续上局 */
function resume() {
	if (!game.resumeGame()) {
		message.error("存档已损坏或版本不匹配，已清除");
		game.clearSave();
		return;
	}
	pickHero.value = game.hero.no;
	pickLevel.value = game.level;
	selectedDice.value = [];
	blockedHint.value = null;
	started.value = true;
}

onMounted(() => {
	game.refreshSave();
	window.addEventListener("keydown", onZoomKeydown);
});

onUnmounted(() => {
	window.removeEventListener("keydown", onZoomKeydown);
});

function restart() {
	// 用「当前等级」重开：赢/输一局后 store 里的等级已经升降过，接着挑战才符合连续难度
	game.newGame({ hero: pickHero.value, level: game.level });
	selectedDice.value = [];
	blockedHint.value = null;
}

/** 退出弹窗：返回设置页（保留存档） */
function exitToSetup() {
	exitShow.value = false;
	selectedDice.value = [];
	blockedHint.value = null;
	game.refreshSave();
	started.value = false;
}

/** 退出弹窗：返回游戏主页（玩法介绍） */
function exitToHome() {
	exitShow.value = false;
	emit("exit");
}

const hasUnapplied = computed(() => game.invested.some((die) => !die.used));
/** 投掷完成后可直接用于攻击的骰子：命中/暴击且尚未应用 */
const usableDice = computed(() =>
	game.invested.filter((die) => !die.used && damageOf(die.face) > 0),
);
const selectedInfo = computed(() => {
	const dice = game.invested.filter(
		(die) =>
			selectedDice.value.includes(die.id) &&
			!die.used &&
			damageOf(die.face) > 0,
	);
	return {
		count: dice.length,
		damage: dice.reduce((sum, die) => sum + damageOf(die.face), 0),
	};
});

function onPoolClick(die: DieState) {
	// 太阳镭射：先选要废除的骰子
	if (laserStage.value === "die") {
		laserDieId.value = die.id;
		laserStage.value = "target";
		message.info(
			`太阳镭射：已选中${DIE_META[die.color].label}骰（${DIE_META[die.color].hits} 点），请点击目标敌人`,
		);
		return;
	}
	if (game.phase !== "strategy") return;
	game.toggleInvest(die.id);
	selectedDice.value = [];
}

/** 掷出的骰子可以多选，再点敌人一次性应用；未掷出的则用于撤回 */
function onInvestedClick(die: DieState) {
	if (game.phase !== "strategy") return;
	if (die.face && !die.used) {
		selectedDice.value = selectedDice.value.includes(die.id)
			? selectedDice.value.filter((id) => id !== die.id)
			: [...selectedDice.value, die.id];
		return;
	}
	game.toggleInvest(die.id);
}

function onCardClick(card: ActiveCard) {
	// 太阳镭射：选好骰子后点目标结算
	if (laserStage.value === "target" && laserDieId.value) {
		game.fireLaser(laserDieId.value, card.uid);
		laserStage.value = null;
		laserDieId.value = null;
		return;
	}
	const ids = selectedDice.value;
	if (!ids.length) return;
	const first = game.invested.find((item) => item.id === ids[0]);
	const reason = first ? game.applyBlocked(first, card) : null;
	if (reason) {
		blockedHint.value = reason;
		return;
	}
	blockedHint.value = null;
	const applied = game.applyDice(ids, card.uid);
	if (applied < ids.length) {
		blockedHint.value = `有 ${ids.length - applied} 颗骰子因规则或已失效未能应用`;
	}
	selectedDice.value = [];
}

function onPileClick(index: number) {
	if (game.cleanupPending) {
		game.cleanupDiscard(index);
		return;
	}
	if (game.phase === "activate" && game.canActivatePile(index)) {
		game.activateFrom(index);
	}
}

function roll() {
	selectedDice.value = [];
	blockedHint.value = null;
	void game.rollInvested();
}

function cancelLaser() {
	laserStage.value = null;
	laserDieId.value = null;
}

function colorLabels(colors: DieColor[]) {
	return colors.map((color) => DIE_META[color].label).join(" / ");
}

function faceIcon(die: DieState) {
	return die.face ? dieFaceImage(die.color, die.face) : "";
}

function hpPercent(card: ActiveCard) {
	return Math.max(0, Math.min(100, (card.power / card.maxPower) * 100));
}

/** 当前任务 = 最左侧那张还没完成的任务 */
function isCurrentTask(task: TaskState) {
	return game.currentTask === task;
}

/** 设置阶段：抽到的任务卡名字 / 说明 */
function taskNameOf(no: number) {
	return TASKS.find((task) => task.no === no)?.name ?? `任务 ${no}`;
}

function taskTextOf(no: number) {
	return TASKS.find((task) => task.no === no)?.text ?? "";
}

function pileEnabled(index: number) {
	if (game.cleanupPending) {
		const top = game.pileTops[index];
		if (!top || top.forced) return false;
		if (game.markedPile === index) return false;
		return !game.cleanupPicked.includes(index);
	}
	return game.phase === "activate" && game.canActivatePile(index);
}

/** 点击库存里的物品：先弹确认，再结算效果 */
function confirmUseItem(index: number) {
	const item = game.inventory[index];
	if (!item) return;

	// 太阳镭射：先选骰池里的骰子废除，再选目标敌人
	if (item.effect?.kind === "laser") {
		laserStage.value = "die";
		message.info("太阳镭射：先点击骰池里要废除的骰子");
		return;
	}

	dialog.warning({
		title: `使用「${item.name}」`,
		content: `${item.once ? "一次性物品，使用后弃置。" : "持续物品，使用后继续保留（也可在这里弃置）。"}\n${item.text}`,
		positiveText: "使用",
		negativeText: item.once ? "取消" : "弃置",
		onPositiveClick: () => {
			game.useItem(index);
		},
		onNegativeClick: item.once
			? undefined
			: () => {
					game.discardItem(index);
				},
	});
}
</script>

<template>
	<div
		class="bo-table text-[#f2ead9]"
		:class="[
			started ? 'h-full min-h-0 overflow-hidden' : '',
			replayMode ? 'replay-lock select-none' : '',
		]">
		<div
			class="mx-auto flex max-w-7xl flex-col gap-3 px-3 py-3"
			:class="started ? 'h-full min-h-0' : ''">
			<!-- 开局设置 -->
			<section v-if="!started" class="bo-panel p-5">
				<h1
					class="font-serif text-[calc(24px*var(--ui-fs))] font-bold tracking-wide text-[#f5c96a]">
					选择英雄
				</h1>
				<div
					class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
					<button
						v-for="hero in HEROES"
						:key="hero.no"
						type="button"
						class="group overflow-hidden rounded-xl border text-left transition-colors"
						:class="
							pickHero === hero.no
								? 'border-amber-300/70 bg-amber-300/10 ring-2 ring-amber-300/40'
								: 'border-white/10 bg-white/[0.03] hover:border-amber-300/45'
						"
						@click="pickHero = hero.no">
						<div
							v-hover-preview="heroImage(hero.no)"
							class="relative">
							<img
								:src="heroImage(hero.no)"
								alt=""
								class="block w-full" />
							<ZoomBadge @zoom="zoom = heroImage(hero.no)" />
						</div>
						<div class="p-1.5">
							<p
								class="truncate text-[calc(15px*var(--ui-fs))] font-medium">
								{{ hero.name }}
							</p>
						</div>
					</button>
				</div>

				<div class="mt-4">
					<p class="text-[calc(14.5px*var(--ui-fs))] text-white/40">
						难度等级
					</p>
					<div class="mt-3 max-w-[560px] pb-6">
						<n-slider
							v-model:value="pickLevel"
							:min="1"
							:max="6"
							step="mark"
							:marks="levelMarks"
							:format-tooltip="levelTooltip"
							show-tooltip />
					</div>
					<p
						class="mt-1 text-[calc(13.5px*var(--ui-small-fs))] text-white/45">
						等级 {{ pickLevel }}「{{
							STRONG_LEVELS[pickLevel - 1]?.title
						}}」 · 抽
						{{ STRONG_LEVELS[pickLevel - 1]?.draw }} 张任务 · 完成
						{{ STRONG_LEVELS[pickLevel - 1]?.complete }} 张
						<span class="text-rose-300/80">
							· 设置时削减骰子 {{ pickLevel - 1 }} 次
						</span>
					</p>
					<p
						class="mt-1.5 text-[calc(13.5px*var(--ui-small-fs))] text-white/30">
						削减骰子：每次在「废除 1 颗骰子」与「消耗 3
						颗骰子」之间二选一。
					</p>
				</div>

				<div
					v-if="game.savedInfo"
					class="mt-4 flex flex-wrap items-center gap-3 bo-panel px-3 py-2">
					<div>
						<p
							class="text-[calc(15px*var(--ui-fs))] font-medium text-sky-100">
							有一局未完成的存档
						</p>
						<p
							class="mt-0.5 text-[calc(14px*var(--ui-fs))] text-white/45">
							{{ game.savedInfo.hero }} · 第
							{{ game.savedInfo.round }} 轮 · ♥
							{{ game.savedInfo.hp }}
							<span v-if="game.savedInfo.boss"
								>· 头目 {{ game.savedInfo.boss }}</span
							>
							· {{ formatDateTime(game.savedInfo.at) }}
						</p>
					</div>
					<div class="ml-auto flex items-center gap-2">
						<button
							type="button"
							class="bo-btn-primary px-4 py-1.5 text-[calc(15.5px*var(--ui-fs))]"
							@click="resume">
							继续上局
						</button>
						<button
							type="button"
							class="rounded-full border border-white/15 px-3 py-1.5 text-[calc(15px*var(--ui-fs))] text-white/45 transition-colors hover:border-white/35 hover:text-white/75"
							@click="game.clearSave()">
							删除存档
						</button>
					</div>
				</div>

				<button
					type="button"
					class="mt-4 bo-btn-primary px-6 py-2 text-[calc(16px*var(--ui-fs))]"
					@click="start">
					开始游戏
				</button>
				<p class="mt-2 text-[calc(14px*var(--ui-fs))] text-white/30">
					<button
						type="button"
						class="underline decoration-white/20 underline-offset-2 hover:text-white/60"
						@click="zoom = STRONG_ICON_CHART">
						查看卡面图标对照表
					</button>
				</p>
			</section>

			<template v-else>
				<div
					class="strong-status-bar flex flex-wrap items-center gap-2 text-[calc(15px*var(--ui-fs))] text-white/50">
					<span class="strong-status-round">
						{{
							game.phase === "setup"
								? "准备中"
								: `第 ${game.round} 轮`
						}}
					</span>
					<span class="strong-status-round text-white/15">|</span>
					<span class="strong-status-redundant">
						{{
							game.phase === "setup"
								? `设置 · 等级 ${game.levelInfo.level}`
								: game.phase === "activate"
									? "激活"
									: game.phase === "strategy"
										? `策略阶段 · 剩余投掷 ${game.throwsLeft}/${game.strategyRate}`
										: game.phase === "settle"
											? `结算 · ${SETTLE_LABEL[game.settleStep]}`
											: "结束"
						}}
					</span>
					<span class="strong-status-redundant text-white/15">|</span>
					<span class="strong-status-redundant text-rose-300"
						>♥ {{ game.hp }}</span
					>
					<span class="strong-status-redundant text-white/15">|</span>
					<span class="strong-status-redundant"
						>骰池 {{ game.pool.length }} · 投入区
						{{ game.invested.length }} · 消耗区
						{{ game.spent.length }}</span
					>
					<span v-if="game.endgame" class="text-amber-300">终局</span>
					<div
						class="strong-status-tools ml-auto flex items-center gap-1.5">
						<button
							type="button"
							class="replay-allow press cursor-pointer rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[calc(15px*var(--ui-fs))] hover:border-white/25 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-amber-300/50 focus-visible:outline-none lg:hidden"
							title="查看本局战报"
							@click="logShow = true">
							战报
						</button>
						<button
							type="button"
							class="replay-allow press cursor-pointer rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[calc(15px*var(--ui-fs))] hover:border-white/25 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-amber-300/50 focus-visible:outline-none"
							title="查看卡面图标对照表"
							@click="zoom = STRONG_ICON_CHART">
							图标
						</button>
						<button
							v-if="!replayMode"
							type="button"
							class="press rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[calc(15px*var(--ui-fs))] hover:border-white/25 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none disabled:opacity-40"
							:disabled="!game.canUndo"
							@click="game.undo()">
							撤回
						</button>
						<button
							v-if="!replayMode"
							type="button"
							class="press rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[calc(15px*var(--ui-fs))] hover:border-white/25 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
							@click="exitShow = true">
							退出
						</button>
					</div>
				</div>

				<div
					class="strong-layout grid gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-[250px_minmax(0,1fr)_260px] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden">
					<!-- 左：英雄 + 骰子 -->
					<section
						class="strong-drawer strong-drawer-left replay-scroll flex flex-col gap-2 lg:min-h-0 lg:overflow-y-auto"
						:class="{ 'is-open': mobileDrawer === 'left' }">
						<button
							type="button"
							class="strong-drawer-close replay-allow"
							@click="mobileDrawer = null">
							收起 ✕
						</button>
						<HeroSummary
							:image="heroImage(game.hero.no)"
							:name="game.hero.name"
							:hp="game.hp"
							:hp-cap="6"
							:strategy="game.strategyRate"
							:recover="game.recoverRate"
							@zoom="zoom = heroImage(game.hero.no)" />

						<DiceTray
							:pool="game.pool"
							:invested="game.invested"
							:selected="selectedDice"
							:rolling="diceRolling"
							:pool-enabled="game.phase === 'strategy'"
							:pool-blocked="(die) => game.commitBlocked(die)"
							show-applied
							@pool-click="onPoolClick"
							@invested-click="onInvestedClick">
							<button
								v-if="
									game.phase !== 'setup' &&
									game.currentTask?.no === 6
								"
								type="button"
								class="mt-2 w-full truncate whitespace-nowrap rounded-lg border px-2 py-1.5 text-[calc(13.5px*var(--ui-small-fs))] font-medium transition-colors"
								:class="
									critSelected.length
										? 'border-sky-300/60 bg-sky-400/25 text-white hover:bg-sky-400/35'
										: 'border-white/10 bg-white/[0.04] text-white/35'
								"
								:disabled="!critSelected.length"
								:title="
									critCandidates.length
										? '先在投入区点选未应用的暴击骰，再点这里消耗'
										: '投入区没有未应用的暴击骰'
								"
								@click="consumeSelectedCrit()">
								{{
									critSelected.length
										? `建立月球基地 · 消耗 ×${critSelected.length}`
										: "建立月球基地"
								}}
							</button>

							<div class="mt-2 flex flex-col gap-1.5">
								<button
									type="button"
									class="bo-btn-primary px-3 py-1.5 text-[calc(15px*var(--ui-fs))]"
									:disabled="
										game.phase !== 'strategy' ||
										!hasUnapplied ||
										game.throwsLeft <= 0 ||
										diceRolling
									"
									@click="roll">
									掷骰（剩 {{ game.throwsLeft }} 次）
								</button>
								<button
									type="button"
									class="rounded-lg border border-amber-300/40 px-3 py-1.5 text-[calc(15px*var(--ui-fs))] text-amber-100 disabled:opacity-35"
									:disabled="game.phase !== 'strategy'"
									@click="game.toSettlement()">
									进入结算阶段
								</button>
							</div>
							<p
								v-if="blockedHint"
								class="mt-1.5 text-[calc(14px*var(--ui-fs))] text-rose-300">
								⚠ {{ blockedHint }}
							</p>
						</DiceTray>
					</section>

					<!-- 中：牌堆 + 激活区 + 结算 -->
					<section
						class="strong-main replay-scroll flex flex-col gap-2 lg:min-h-0 lg:overflow-y-auto">
						<!-- 移动端：投掷完成后悬浮的可用骰子，点选后可多选，再点敌人攻击 -->
						<div
							v-if="
								game.phase === 'strategy' &&
								!diceRolling &&
								usableDice.length
							"
							class="strong-dice-float">
							<div
								class="flex items-center justify-between gap-2">
								<p
									class="text-[calc(13px*var(--ui-small-fs))] text-amber-100/75">
									{{
										selectedInfo.count
											? `已选 ${selectedInfo.count} 颗共 ${selectedInfo.damage} 伤，点敌人攻击`
											: "可用骰子"
									}}
								</p>
								<button
									v-if="selectedInfo.count"
									type="button"
									class="shrink-0 rounded border border-white/15 px-1.5 py-0.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/55"
									@click="selectedDice = []">
									清空
								</button>
							</div>
							<div class="mt-1.5 flex flex-wrap gap-1.5">
								<button
									v-for="die in usableDice"
									:key="die.id"
									type="button"
									class="bo-die relative grid h-9 w-9 place-items-center overflow-hidden rounded-lg border transition-transform"
									:class="
										selectedDice.includes(die.id)
											? 'ring-2 ring-amber-300 scale-105'
											: DIE_META[die.color].border
									"
									:style="{
										backgroundColor: DIE_META[die.color].bg,
									}"
									:title="`${DIE_META[die.color].label}骰 · ${die.face === 'crit' ? '暴击 2 伤' : '命中 1 伤'}`"
									@click="onInvestedClick(die)">
									<img
										:src="faceIcon(die)"
										alt=""
										class="h-9 w-9 object-cover" />
								</button>
							</div>
							<p
								v-if="blockedHint"
								class="mt-1 text-[calc(13px*var(--ui-small-fs))] text-rose-300">
								⚠ {{ blockedHint }}
							</p>
						</div>

						<!-- 设置阶段：难度等级带来的两项代价 -->
						<div
							v-if="game.phase === 'setup'"
							class="bo-panel p-2.5">
							<p
								class="text-[calc(15.5px*var(--ui-fs))] font-semibold">
								设置阶段 · 等级 {{ game.levelInfo.level }}「{{
									game.levelInfo.title
								}}」
							</p>
							<p
								class="mt-0.5 text-[calc(14px*var(--ui-fs))] text-white/45">
								抽 {{ game.levelInfo.draw }} 张任务，完成
								{{ game.levelInfo.complete }} 张；削减骰子
								{{ game.setupDone }}/{{ game.setupCostNeeded }}
							</p>

							<!-- 1. 挑选要完成的任务 -->
							<div class="mt-2">
								<p
									class="text-[calc(14.5px*var(--ui-fs))] text-fuchsia-100/85">
									选择要完成的任务（{{
										game.draftKeep.length
									}}/{{
										game.levelInfo.complete
									}}，点一下切换；按牌阶从左到右完成）
								</p>
								<div class="mt-1 flex flex-wrap gap-1.5">
									<button
										v-for="no in game.draftTasks"
										:key="no"
										type="button"
										class="rounded border px-2 py-0.5 text-[calc(13.5px*var(--ui-small-fs))]"
										:class="
											game.draftKeep.includes(no)
												? 'border-fuchsia-300/80 bg-fuchsia-400/20 text-white'
												: 'border-white/15 text-white/45 hover:border-white/35'
										"
										:title="taskTextOf(no)"
										@click="game.toggleSetupTask(no)">
										{{ taskNameOf(no) }}
									</button>
								</div>
							</div>

							<!-- 2. 削减骰子 -->
							<div
								v-if="game.setupCostNeeded > 0"
								class="mt-2 rounded-lg border border-white/10 bg-black/25 p-2">
								<p
									class="text-[calc(14.5px*var(--ui-fs))] text-fuchsia-100/85">
									削减骰子：还剩 {{ game.setupCostLeft }} 次
								</p>
								<div
									class="mt-1 flex flex-wrap items-center gap-1.5">
									<button
										type="button"
										class="rounded border px-2 py-0.5 text-[calc(13.5px*var(--ui-small-fs))]"
										:class="
											game.setupMode === 'abolish'
												? 'border-rose-300/70 bg-rose-400/15 text-white'
												: 'border-white/15 text-white/45'
										"
										@click="game.setSetupMode('abolish')">
										废除 1 颗骰子
									</button>
									<button
										type="button"
										class="rounded border px-2 py-0.5 text-[calc(13.5px*var(--ui-small-fs))]"
										:class="
											game.setupMode === 'spend'
												? 'border-amber-300/70 bg-amber-400/15 text-white'
												: 'border-white/15 text-white/45'
										"
										@click="game.setSetupMode('spend')">
										消耗 3 颗骰子
									</button>
									<span
										class="text-[calc(13px*var(--ui-small-fs))] text-white/35">
										已选 {{ game.setupPicked.length }}/{{
											game.setupPickSize
										}}
									</span>
								</div>
								<div class="mt-1 flex flex-wrap gap-1">
									<button
										v-for="die in game.pool"
										:key="die.id"
										type="button"
										class="grid h-7 w-7 place-items-center rounded border text-[calc(13px*var(--ui-small-fs))] font-bold"
										:class="[
											game.setupPicked.includes(die.id)
												? 'ring-2 ring-fuchsia-300'
												: DIE_META[die.color].border,
										]"
										:style="{
											backgroundColor:
												DIE_META[die.color].bg,
										}"
										:title="`${DIE_META[die.color].label}色骰 · ${DIE_META[die.color].hits} 个命中面`"
										@click="game.toggleSetupDie(die.id)">
										<img
											:src="
												dieFaceImage(die.color, 'hit')
											"
											alt=""
											class="h-7 w-7 object-cover" />
									</button>
								</div>
								<button
									type="button"
									class="mt-1.5 bo-btn-primary px-2.5 py-1 text-[calc(14px*var(--ui-fs))]"
									:disabled="
										game.setupCostLeft <= 0 ||
										game.setupPicked.length !==
											game.setupPickSize
									"
									@click="game.confirmSetupCost()">
									确认这一次削减
								</button>
								<p
									class="mt-1 text-[calc(13px*var(--ui-small-fs))] text-white/30">
									废除：永久移出本局；消耗：进入消耗区，恢复环节可以拿回。
								</p>
							</div>

							<button
								type="button"
								class="mt-2 bo-btn-primary px-3 py-1.5 text-[calc(15px*var(--ui-fs))]"
								:disabled="!game.setupReady"
								@click="game.beginGame()">
								开始第 1 轮
							</button>
						</div>

						<!-- 阶段提示 -->
						<div
							class="rounded-xl border p-2.5"
							:class="
								game.phase === 'activate'
									? 'border-sky-400/30 bg-sky-400/[0.07]'
									: game.phase === 'strategy'
										? 'border-emerald-400/30 bg-emerald-400/[0.07]'
										: 'border-amber-400/30 bg-amber-400/[0.07]'
							">
							<p
								class="text-[calc(15px*var(--ui-fs))] font-medium">
								<template v-if="game.phase === 'setup'">
									设置阶段：等级
									{{ game.levelInfo.level }}「{{
										game.levelInfo.title
									}}」——完成上方面板后开始第 1 轮
								</template>
								<template v-else-if="game.phase === 'activate'">
									激活：请从下方牌堆顶部激活
									{{ game.pendingPicks }} 张卡
									<span
										v-if="game.forcedTops.length"
										class="text-orange-200">
										（有强制敌人在顶部）
									</span>
								</template>
								<template v-else-if="game.phase === 'strategy'">
									策略阶段：剩余决策机会
									{{ game.throwsLeft }}/{{
										game.strategyRate
									}}
								</template>
								<template v-else-if="game.phase === 'settle'">
									{{ SETTLE_LABEL[game.settleStep] }}
								</template>
								<template v-else>对局结束</template>
							</p>
							<div class="flex flex-wrap gap-1.5">
								<button
									v-if="
										game.phase === 'settle' &&
										game.settleStep === 4
									"
									type="button"
									class="mt-1.5 bo-btn-primary px-3 py-1 text-[calc(15px*var(--ui-fs))]"
									@click="game.settleNext()">
									结束恢复阶段
								</button>
								<button
									v-if="laserStage"
									type="button"
									class="rounded border border-amber-300/50 px-2 py-0.5 text-[calc(14px*var(--ui-fs))] text-amber-100"
									@click="cancelLaser()">
									太阳镭射：{{
										laserStage === "die"
											? "请点骰池里的骰子"
											: "请点目标敌人"
									}}（点击取消）
								</button>
							</div>

							<!-- 第 4 步：选择恢复哪些骰子 -->
							<div
								v-if="
									game.phase === 'settle' &&
									game.settleStep === 4
								"
								class="mt-2">
								<p
									class="text-[calc(14px*var(--ui-fs))] text-white/40 mb-3">
									点击消耗区的骰子放回骰池（已恢复
									{{ game.recoveredThisStep }}/{{
										game.recoverRate
									}}）
								</p>
								<div class="mt-1 flex flex-wrap gap-1">
									<button
										v-for="die in game.spent"
										:key="die.id"
										type="button"
										class="grid h-7 w-7 place-items-center overflow-hidden rounded border border-white/20"
										:class="
											game.recoveredThisStep >=
											game.recoverRate
												? 'opacity-35'
												: 'hover:ring-2 hover:ring-emerald-300/70'
										"
										:style="{
											backgroundColor:
												DIE_META[die.color].bg,
										}"
										:disabled="
											game.recoveredThisStep >=
											game.recoverRate
										"
										@click="game.recoverPick(die.id)">
										<img
											v-if="die.face"
											:src="faceIcon(die)"
											alt=""
											class="h-7 w-7 object-cover" />
										<span
											v-else
											class="text-[calc(13.5px*var(--ui-small-fs))] text-white/70">
											{{ DIE_META[die.color].label }}
										</span>
									</button>
									<span
										v-if="!game.spent.length"
										class="text-[calc(14px*var(--ui-fs))] text-white/25">
										消耗区没有骰子
									</span>
								</div>
							</div>

							<!-- 第 3 步：伊索德「绿色能源」选色 -->
							<div
								v-if="game.pendingReturnColor"
								class="mt-2 rounded-lg border border-emerald-300/30 bg-emerald-300/[0.07] px-2 py-1.5">
								<p
									class="text-[calc(14px*var(--ui-fs))] text-emerald-200/80">
									绿色能源：选择 1
									种绿色以外的颜色，按其投入骰数归还等量绿色骰子
								</p>
								<div class="mt-1 flex flex-wrap gap-1.5">
									<button
										v-for="option in game.pendingReturnColor"
										:key="option.color"
										type="button"
										class="rounded border border-white/15 px-2 py-1 text-[calc(14px*var(--ui-fs))] text-white/75 transition-colors hover:border-emerald-300/60 hover:text-white"
										@click="
											game.chooseReturnColor(option.color)
										">
										{{ DIE_META[option.color].label }}骰 ×{{
											option.count
										}}
										→ 归还 {{ option.returned }} 绿
									</button>
								</div>
							</div>

							<!-- 第 3 步：盖尔「自动标枪」选骰 -->
							<div
								v-if="game.pendingReturnCrit"
								class="mt-2 rounded-lg border border-amber-300/30 bg-amber-300/[0.07] px-2 py-1.5">
								<p
									class="text-[calc(14px*var(--ui-fs))] text-amber-100/80">
									自动标枪：勾选至多 2
									颗结果为暴击的已投入骰子归还骰池（已选
									{{ critPicked.length }}/2）
								</p>
								<div class="mt-1 flex flex-wrap gap-1">
									<button
										v-for="die in game.pendingReturnCrit"
										:key="die.id"
										type="button"
										class="grid h-7 w-7 place-items-center overflow-hidden rounded border"
										:class="[
											DIE_META[die.color].border,
											critPicked.includes(die.id)
												? 'ring-2 ring-amber-300'
												: 'opacity-75 hover:opacity-100',
										]"
										:style="{
											backgroundColor:
												DIE_META[die.color].bg,
										}"
										@click="toggleCrit(die.id)">
										<img
											v-if="die.face"
											:src="faceIcon(die)"
											alt=""
											class="h-7 w-7 object-cover" />
										<span
											v-else
											class="text-[calc(13.5px*var(--ui-small-fs))] text-white/70">
											{{ DIE_META[die.color].label }}
										</span>
									</button>
								</div>
								<div class="mt-1.5 flex flex-wrap gap-1.5">
									<button
										type="button"
										class="rounded bg-amber-300 px-2 py-1 text-[calc(14px*var(--ui-fs))] font-semibold text-[#1a1204] disabled:opacity-40"
										:disabled="!critPicked.length"
										@click="
											game.confirmReturnCrit(critPicked)
										">
										归还 {{ critPicked.length }} 颗
									</button>
									<button
										type="button"
										class="rounded border border-white/15 px-2 py-1 text-[calc(14px*var(--ui-fs))] text-white/55 transition-colors hover:border-white/35 hover:text-white/85"
										@click="game.confirmReturnCrit([])">
										不归还
									</button>
								</div>
							</div>

							<!-- 第 5 步：物品奖励（可自由取舍） -->
							<div
								v-if="
									game.phase === 'settle' &&
									game.settleStep === 5
								"
								class="mt-2">
								<p
									class="text-[calc(14px*var(--ui-fs))] text-white/45">
									获得物品奖励（可以收下，也可以放弃）· 库存
									{{ game.inventory.length }}/{{
										game.inventoryCap
									}}
								</p>
								<ul class="mt-1 flex flex-col gap-1">
									<li
										v-for="(
											item, index
										) in game.pendingItems"
										:key="`${item.name}-${index}`"
										class="rounded-lg border border-amber-300/25 bg-amber-300/[0.06] px-2 py-1">
										<div
											class="flex items-center justify-between gap-1">
											<span
												class="text-[calc(14px*var(--ui-fs))] text-white/70">
												{{ item.name }}
												<span
													class="text-[calc(12.5px*var(--ui-small-fs))] text-white/35">
													{{
														item.once
															? "一次性"
															: "持续"
													}}
												</span>
											</span>
											<span
												class="flex shrink-0 items-center gap-1">
												<button
													type="button"
													class="rounded border border-emerald-300/40 px-1.5 py-0.5 text-[calc(12.5px*var(--ui-small-fs))] text-emerald-200 hover:border-emerald-300/80 hover:text-emerald-100 disabled:opacity-35"
													:disabled="
														game.inventory.length >=
														game.inventoryCap
													"
													:title="
														game.inventory.length >=
														game.inventoryCap
															? '库存已满，先使用或丢弃一件物品'
															: '收进库存'
													"
													@click.stop="
														game.takePendingItem(
															index,
														)
													">
													收下
												</button>
												<button
													type="button"
													class="rounded border border-white/15 px-1.5 py-0.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/45 hover:border-rose-300/50 hover:text-rose-200"
													title="放弃这个物品"
													@click.stop="
														game.discardPendingItem(
															index,
														)
													">
													放弃
												</button>
											</span>
										</div>
										<p
											class="mt-0.5 text-[calc(12.5px*var(--ui-small-fs))] leading-5 text-white/35">
											{{ item.text }}
										</p>
									</li>
								</ul>
								<div class="mt-1.5 flex flex-wrap gap-1.5">
									<button
										type="button"
										class="bo-btn-primary px-2.5 py-1 text-[calc(14px*var(--ui-fs))]"
										:disabled="
											!game.pendingItems.length ||
											game.inventory.length +
												game.pendingItems.length >
												game.inventoryCap
										"
										@click="game.takeAllPendingItems()">
										全部收下
									</button>
									<button
										type="button"
										class="rounded border border-white/15 px-2.5 py-1 text-[calc(14px*var(--ui-fs))] text-white/55 transition-colors hover:border-white/35 hover:text-white/85"
										@click="game.discardAllPendingItems()">
										全部放弃
									</button>
								</div>
							</div>

							<p
								v-if="game.cleanupPending"
								class="mt-1.5 text-[calc(14px*var(--ui-fs))] text-amber-200">
								点击下方一个牌堆，弃置其顶部非强制卡<template
									v-if="game.cleanupQuota > 1">
									（已弃
									{{
										game.cleanupPicked.length
									}}/2）</template
								>
							</p>
							<button
								v-if="
									game.cleanupPending &&
									game.cleanupPicked.length &&
									game.cleanupQuota > 1
								"
								type="button"
								class="mt-1.5 rounded border border-white/20 px-2 py-0.5 text-[calc(13.5px*var(--ui-small-fs))] text-white/60 transition-colors hover:border-white/40 hover:text-white/90"
								@click="game.endCleanupEarly()">
								结束清理
							</button>
						</div>

						<!-- 任务 1「炫耀罢了」：待处理的即时奖励 -->
						<div
							v-if="game.pendingInstants.length"
							class="rounded-xl border border-fuchsia-300/30 bg-fuchsia-300/[0.07] p-2.5">
							<p
								class="text-[calc(14px*var(--ui-fs))] text-fuchsia-100/80">
								即时奖励待处理 · 已忽略
								{{ game.ignoredInstantCards.length }}/2
							</p>
							<ul class="mt-1 flex flex-col gap-1">
								<li
									v-for="entry in game.pendingInstants"
									:key="entry.uid"
									class="rounded-lg border border-white/10 bg-black/25 px-2 py-1">
									<div
										class="flex items-center justify-between gap-1">
										<span
											class="min-w-0 truncate text-[calc(14px*var(--ui-fs))] text-white/75">
											{{ entry.text || "即时奖励" }}
											<span
												class="text-[calc(12.5px*var(--ui-small-fs))] text-white/35">
												来自 {{ entry.source }}
											</span>
										</span>
										<span
											class="flex shrink-0 items-center gap-1">
											<button
												type="button"
												class="rounded border border-emerald-300/40 px-1.5 py-0.5 text-[calc(12.5px*var(--ui-small-fs))] text-emerald-200 hover:border-emerald-300/80 hover:text-emerald-100"
												@click.stop="
													game.takeInstant(entry.uid)
												">
												获得
											</button>
											<button
												type="button"
												class="rounded border border-white/15 px-1.5 py-0.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/45 hover:border-fuchsia-300/60 hover:text-fuchsia-200"
												@click.stop="
													game.ignoreInstant(
														entry.uid,
													)
												">
												忽略
											</button>
										</span>
									</div>
								</li>
							</ul>
						</div>

						<!-- 三个牌堆 -->
						<div class="flex items-center gap-2">
							<p
								class="text-[calc(13.5px*var(--ui-small-fs))] tracking-wide text-white/30">
								冲突牌堆，共 {{ pileTotal }} 张
								<span
									v-if="
										game.markedPile !== null &&
										game.currentTask?.no === 10
									"
									class="ml-1 text-orange-200">
									（牌堆 {{ game.markedPile + 1 }} 视为强制）
								</span>
							</p>
							<button
								v-if="canFoldPiles"
								type="button"
								class="ml-auto shrink-0 rounded border border-white/15 px-2 py-0.5 text-[calc(13.5px*var(--ui-small-fs))] text-white/45 transition-colors hover:border-white/35 hover:text-white/80"
								@click="pilesOpen = !pilesOpen">
								{{ pilesOpen ? "折叠牌堆 ▴" : "展开牌堆 ▾" }}
							</button>
						</div>

						<!-- 折叠态：桌面端一行看全三堆顶部；移动端不显示任何牌 -->
						<div
							v-if="!pilesOpen"
							class="hidden gap-1.5 lg:grid sm:grid-cols-3">
							<button
								v-for="(top, index) in game.pileTops"
								:key="index"
								type="button"
								class="flex min-w-0 items-center gap-1 rounded-lg border px-1.5 py-1 text-left text-[calc(13.5px*var(--ui-small-fs))] transition-colors"
								:class="
									pileEnabled(index)
										? 'border-amber-300/50 bg-amber-300/[0.08] hover:bg-amber-300/[0.14]'
										: 'border-white/10 bg-white/[0.03]'
								"
								:disabled="!pileEnabled(index)"
								@click="onPileClick(index)">
								<span class="shrink-0 text-white/30">
									#{{ index + 1 }}
								</span>
								<template v-if="top">
									<span
										class="min-w-0 flex-1 truncate"
										:class="
											top.forced
												? 'text-orange-200'
												: 'text-white/75'
										">
										{{ top.name }}
									</span>
								</template>
								<span v-else class="flex-1 text-white/25">
									已清空
								</span>
								<span class="shrink-0 text-white/25">
									{{ game.piles[index]?.length ?? 0 }} 张
								</span>
							</button>
						</div>

						<div
							v-else
							class="grid grid-cols-3 gap-2 max-sm:grid-cols-1">
							<div
								v-for="(top, index) in game.pileTops"
								:key="index"
								class="flex flex-col gap-1">
								<p
									class="text-[calc(13.5px*var(--ui-small-fs))] text-white/35">
									牌堆 {{ index + 1 }} ·
									{{ game.piles[index]?.length ?? 0 }} 张
								</p>
								<div
									v-if="top"
									v-hover-preview="enemyImage(top.no)"
									class="relative cursor-pointer rounded-lg border p-1.5 transition-colors"
									:class="
										pileEnabled(index)
											? 'border-amber-300/50 bg-amber-300/[0.08] hover:bg-amber-300/[0.14]'
											: 'border-white/10 bg-white/[0.03]'
									"
									@click="onPileClick(index)">
									<img
										:src="enemyImage(top.no)"
										alt=""
										class="block w-full rounded border border-white/10" />
									<ZoomBadge
										@zoom="zoom = enemyImage(top.no)" />
									<p
										class="mt-1.5 truncate text-[calc(13.5px*var(--ui-small-fs))] text-white/70">
										{{ top.name }}
									</p>
									<div
										v-if="top.forced"
										class="mt-1.5 flex flex-wrap gap-1 text-[calc(12.5px*var(--ui-small-fs))]">
										<span
											class="rounded bg-orange-400/20 px-1 text-orange-200">
											强制
										</span>
									</div>
								</div>
								<div
									v-else
									class="rounded-lg border border-dashed border-white/10 px-1.5 py-4 text-center text-[calc(13.5px*var(--ui-small-fs))] text-white/25">
									已清空
								</div>
							</div>
						</div>

						<!-- 激活区 -->
						<div class="flex flex-wrap gap-2">
							<div
								v-for="card in game.active"
								:key="card.uid"
								class="w-[190px] max-sm:w-full cursor-pointer rounded-xl border bg-white/[0.04] p-2.5 transition-colors"
								:class="[
									card.defeated
										? 'border-white/10 opacity-45'
										: card.forced
											? 'border-orange-400/50'
											: 'border-white/12',
									card.isBoss
										? 'border-rose-400/60 bg-rose-500/10'
										: '',
								]"
								@click="onCardClick(card)">
								<div
									v-hover-preview="
										card.isBoss
											? bossImage(card.no)
											: enemyImage(card.no)
									"
									class="relative">
									<img
										:src="
											card.isBoss
												? bossImage(card.no)
												: enemyImage(card.no)
										"
										alt=""
										class="block w-full rounded-md border border-white/10" />
									<ZoomBadge
										@zoom="
											zoom = card.isBoss
												? bossImage(card.no)
												: enemyImage(card.no)
										" />
								</div>
								<div
									class="mt-2 flex items-baseline justify-between gap-1">
									<p
										class="truncate text-[calc(15px*var(--ui-fs))] font-medium">
										{{ card.name }}
										<span
											v-if="card.defeated"
											class="text-[calc(13px*var(--ui-small-fs))] text-white/40">
											已击败
										</span>
									</p>
									<span
										class="text-[calc(14.5px*var(--ui-fs))] text-rose-300 tabular-nums">
										{{ card.power }}/{{ card.maxPower }}
									</span>
								</div>
								<div
									v-if="
										card.isMinion ||
										card.isBoss ||
										ENEMY_RULES[card.no]
											?.minColorsToDefeat ||
										ENEMY_RULES[card.no]?.applyCapPerTarget
									"
									class="mt-2 flex flex-wrap items-center gap-1 text-[calc(12.5px*var(--ui-small-fs))]">
									<span
										v-if="card.isMinion"
										class="rounded bg-white/10 px-1 py-px text-white/40">
										随从
									</span>
									<span
										v-if="card.isBoss"
										class="rounded bg-rose-400/20 px-1 py-px text-rose-200">
										头目
									</span>
									<span
										v-if="
											ENEMY_RULES[card.no]
												?.minColorsToDefeat
										"
										class="rounded bg-amber-400/20 px-1 py-px text-amber-200">
										需
										{{
											ENEMY_RULES[card.no]
												?.minColorsToDefeat
										}}
										色
									</span>
									<span
										v-if="
											ENEMY_RULES[card.no]
												?.applyCapPerTarget
										"
										class="rounded bg-amber-400/20 px-1 py-px text-amber-200">
										≤{{
											ENEMY_RULES[card.no]
												?.applyCapPerTarget
										}}
										颗
									</span>
								</div>
								<div
									class="mt-1 h-1 overflow-hidden rounded bg-white/10">
									<div
										class="h-full bg-rose-400"
										:style="{
											width: `${hpPercent(card)}%`,
										}" />
								</div>
								<p
									v-if="card.item"
									class="mt-0.5 truncate text-[calc(12.5px*var(--ui-small-fs))] leading-5 text-emerald-200/60">
									⭐ {{ card.item.name }}
								</p>
								<p
									v-if="card.colors.length"
									class="mt-0.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/30">
									已应用：{{ colorLabels(card.colors) }}
								</p>
							</div>

							<p
								v-if="!game.active.length"
								class="text-[calc(14.5px*var(--ui-fs))] text-white/25">
								激活区没有卡牌
							</p>
						</div>
					</section>

					<!-- 右：上（物品 + 任务 + 头目）/ 下（战斗日志，固定 30% 高） -->

					<section
						class="strong-drawer strong-drawer-right flex flex-col gap-2 lg:min-h-0 lg:overflow-hidden"
						:class="{ 'is-open': mobileDrawer === 'right' }">
						<button
							type="button"
							class="strong-drawer-close replay-allow"
							@click="mobileDrawer = null">
							收起 ✕
						</button>
						<div
							class="replay-scroll flex flex-col gap-2 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
							<!-- 库存 -->
							<InventoryPanel
								:items="bagItems"
								:count="game.inventory.length"
								:cap="game.inventoryCap"
								empty="击败敌人后可在结算的物品环节取得"
								@use="(key) => confirmUseItem(Number(key))"
								@discard="
									(key) => game.discardItem(Number(key))
								" />
							<div
								v-if="game.tasks.length"
								class="shrink-0 rounded-xl border border-sky-400/25 bg-sky-400/[0.07] p-3">
								<p
									class="text-[calc(14.5px*var(--ui-fs))] tracking-wide text-sky-200/70">
									任务
								</p>
								<ul class="mt-1 flex flex-col gap-1.5">
									<li
										v-for="task in game.tasks"
										:key="task.no"
										class="rounded-lg border border-white/10 bg-black/25 px-2 py-1"
										:class="
											isCurrentTask(task)
												? 'border-sky-300/40 bg-sky-400/[0.06]'
												: task.status !== 'todo'
													? 'opacity-55'
													: ''
										">
										<div
											class="flex items-center justify-between gap-1">
											<span
												class="truncate text-[calc(14px*var(--ui-fs))] text-white/75">
												{{ task.name }}
											</span>
											<span
												v-if="
													task.status === 'todo' &&
													task.goal
												"
												class="shrink-0 rounded bg-sky-400/15 px-1 text-[calc(12.5px*var(--ui-small-fs))] text-sky-200">
												{{
													game.taskProgressText(task)
												}}
											</span>
											<span
												v-else-if="
													task.status !== 'todo'
												"
												class="shrink-0 text-[calc(12.5px*var(--ui-small-fs))] text-white/35">
												{{
													task.status === "done"
														? "已完成"
														: "已放弃"
												}}
											</span>
										</div>
										<p
											class="mt-0.5 text-[calc(13px*var(--ui-small-fs))] leading-5 text-white/45">
											{{ task.text }}
										</p>
										<p
											v-if="task.quote"
											class="mt-0.5 border-l border-white/10 pl-1.5 text-[calc(12.5px*var(--ui-small-fs))] leading-5 text-white/25 italic">
											{{ task.quote }}
										</p>
										<p
											v-if="
												isCurrentTask(task) &&
												!task.goal
											"
											class="mt-0.5 text-[calc(12.5px*var(--ui-small-fs))] text-amber-200/60">
											这张需要你自行判定
										</p>
									</li>
								</ul>
								<div class="mt-1.5 flex flex-wrap gap-1.5">
									<template
										v-if="
											game.currentTask?.no === 10 &&
											game.markedPile === null
										">
										<span
											class="text-[calc(13px*var(--ui-small-fs))] text-white/40">
											标记整叠为强制：
										</span>
										<button
											v-for="(pile, index) in game.piles"
											:key="`mark-${index}`"
											type="button"
											class="rounded border border-sky-300/40 px-1.5 py-0.5 text-[calc(13px*var(--ui-small-fs))] text-sky-100 disabled:opacity-30"
											:disabled="!pile.length"
											@click="game.markPile(index)">
											牌堆 {{ index + 1 }}
										</button>
									</template>
									<button
										v-if="
											game.currentTask &&
											!game.currentTask.goal
										"
										type="button"
										class="rounded border border-sky-300/40 px-1.5 py-0.5 text-[calc(13px*var(--ui-small-fs))] text-sky-100"
										@click="game.completeTask()">
										标记完成
									</button>
									<button
										type="button"
										class="rounded border border-white/15 px-1.5 py-0.5 text-[calc(13px*var(--ui-small-fs))] text-white/50"
										@click="game.abandonTask()">
										放弃当前任务
									</button>
								</div>
								<p
									class="mt-1 text-[calc(12.5px*var(--ui-small-fs))] text-white/30">
									未完成 {{ game.unfinishedTasks }} 张 →
									终局额外激活敌人
								</p>
							</div>

							<div
								v-if="game.boss"
								class="shrink-0 rounded-xl border border-rose-400/40 bg-rose-500/10 p-3">
								<p
									class="text-[calc(14.5px*var(--ui-fs))] tracking-wide text-rose-200/70">
									头目
								</p>
								<div
									v-hover-preview="bossImage(game.boss.no)"
									class="relative mt-1 overflow-hidden rounded-lg border border-rose-300/30">
									<img
										:src="bossImage(game.boss.no)"
										alt=""
										class="block w-full" />
									<ZoomBadge
										@zoom="
											zoom = bossImage(game.boss.no)
										" />
								</div>
								<p
									class="mt-1 text-[calc(15.5px*var(--ui-fs))]">
									{{ game.boss.name }}
								</p>
								<p
									class="text-[calc(13.5px*var(--ui-small-fs))] text-white/40">
									力量 {{ game.boss.power }} · 承受
									{{ game.boss.counter }} · 仆从
									{{ game.boss.skulls }}
								</p>
							</div>
						</div>

						<div
							class="replay-scroll min-h-[96px] shrink-0 rounded-xl border border-white/10 bg-black/30 p-2 lg:min-h-0 lg:basis-[30%] lg:overflow-y-auto">
							<p
								class="text-[calc(14px*var(--ui-fs))] tracking-wide text-white/35">
								战斗日志
							</p>
							<ul class="mt-1 flex flex-col gap-1">
								<li
									v-for="(line, index) in [
										...game.log,
									].reverse()"
									:key="index"
									class="text-[calc(13.5px*var(--ui-small-fs))] leading-[1.6] text-white/45">
									{{ line }}
								</li>
							</ul>
						</div>
					</section>
				</div>

				<div
					v-if="game.result && !replayMode"
					class="rounded-xl border p-3 text-center text-[calc(16px*var(--ui-fs))] font-semibold"
					:class="
						game.result === 'win'
							? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-200'
							: 'border-rose-400/40 bg-rose-500/10 text-rose-200'
					">
					{{
						game.result === "win"
							? "击败头目，胜利！"
							: "生命低于 1，失败"
					}}
					<span
						class="ml-2 text-[calc(14.5px*var(--ui-fs))] font-normal text-white/55">
						难度等级 {{ game.level }}「{{ game.levelInfo.title }}」
						（下一局按此等级设置）
					</span>
					<button
						type="button"
						class="ml-3 rounded-full border border-white/20 px-3 py-0.5 text-[calc(15px*var(--ui-fs))] text-white/70"
						@click="restart">
						再来一局
					</button>
				</div>

				<!-- 移动端底部工具栏：主操作区常驻，左右栏按需以抽屉展开 -->
				<div class="strong-mobile-bar shrink-0">
					<button
						type="button"
						class="replay-allow bo-btn-secondary flex-1 px-3 py-2 text-[calc(14px*var(--ui-fs))]"
						:class="{ 'is-active': mobileDrawer === 'left' }"
						@click="
							mobileDrawer =
								mobileDrawer === 'left' ? null : 'left'
						">
						🎲 骰池
					</button>
					<button
						type="button"
						class="replay-allow bo-btn-secondary flex-1 px-3 py-2 text-[calc(14px*var(--ui-fs))]"
						:class="{ 'is-active': mobileDrawer === 'right' }"
						@click="
							mobileDrawer =
								mobileDrawer === 'right' ? null : 'right'
						">
						🎒 任务/物品
					</button>
				</div>
				<div
					v-if="mobileDrawer"
					class="strong-mobile-mask replay-allow"
					@click="mobileDrawer = null" />
			</template>
		</div>

		<DiceTable v-if="started" />
		<StrongLogModal
			v-model:show="logShow"
			title="战报"
			:lines="game.log"
			reversed />

		<GameExitDialog
			:show="exitShow && !replayMode"
			title="退出游戏"
			subtitle="当前进度会自动保存，可随时在设置页继续。"
			@cancel="exitShow = false"
			@setup="exitToSetup"
			@home="exitToHome" />

		<Transition name="quicklook">
			<div
				v-if="zoom"
				data-zoom-overlay
				class="replay-allow fixed inset-0 z-50 grid cursor-zoom-out place-items-center bg-black/80 p-4 backdrop-blur-md sm:p-8"
				@click.self="zoom = null">
				<img
					:src="zoom"
					alt=""
					class="max-h-[86vh] w-auto max-w-full cursor-default rounded-2xl border border-white/15 shadow-[0_32px_90px_-24px_rgba(0,0,0,0.95)]" />
				<button
					type="button"
					class="press absolute top-4 right-4 grid h-10 w-10 cursor-pointer place-items-center rounded-full border border-white/15 bg-white/10 text-white/80 backdrop-blur-md hover:bg-white/20 hover:text-white focus-visible:ring-2 focus-visible:ring-white/50 focus-visible:outline-none"
					aria-label="关闭大图"
					@click="zoom = null">
					<svg
						viewBox="0 0 24 24"
						class="h-[18px] w-[18px]"
						fill="none"
						stroke="currentColor"
						stroke-width="2.2"
						stroke-linecap="round"
						aria-hidden="true">
						<path d="M6 6l12 12M18 6L6 18" />
					</svg>
				</button>
			</div>
		</Transition>
	</div>
</template>

<style scoped>
.strong-drawer-close,
.strong-dice-float {
	display: none;
}
@media (min-width: 1024px) {
	.strong-mobile-bar,
	.strong-mobile-mask {
		display: none;
	}
}
@media (max-width: 1023px) {
	.strong-status-bar {
		flex-wrap: wrap;
		gap: 0.15rem 0.45rem;
		white-space: normal;
	}
	.strong-status-redundant {
		display: none;
	}
	.strong-status-tools {
		margin-left: auto;
		gap: 0.35rem;
	}
	.strong-status-tools button {
		padding: 0.2rem 0.6rem;
	}
	.strong-layout {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
	}
	.strong-main {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
	}
	.strong-dice-float {
		position: sticky;
		top: 0;
		z-index: 30;
		display: block;
		flex: none;
		border: 1px solid rgb(232 178 82 / 0.38);
		border-radius: 14px;
		background: rgb(23 18 13 / 0.94);
		backdrop-filter: blur(8px);
		padding: 0.55rem 0.65rem;
		box-shadow: 0 12px 30px -14px rgb(0 0 0 / 0.9);
	}
	.strong-drawer {
		position: fixed;
		left: 0;
		right: 0;
		bottom: 0;
		z-index: 70;
		height: min(76dvh, 680px);
		padding: 0.85rem 0.75rem 1rem;
		border: 1px solid rgb(232 178 82 / 0.28);
		border-bottom: 0;
		border-radius: 18px 18px 0 0;
		background: #17120d;
		box-shadow: 0 -20px 60px -20px rgb(0 0 0 / 0.9);
		overflow-y: auto;
		visibility: hidden;
		pointer-events: none;
		transform: translateY(105%);
		transition: transform 240ms cubic-bezier(0.32, 0.72, 0, 1);
	}
	.strong-drawer.is-open {
		visibility: visible;
		pointer-events: auto;
		transform: translateY(0);
	}
	.strong-mobile-mask {
		position: fixed;
		inset: 0;
		z-index: 60;
		background: rgb(0 0 0 / 0.62);
		backdrop-filter: blur(2px);
	}
	.strong-mobile-bar {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding-top: 0.5rem;
		border-top: 1px solid rgb(232 178 82 / 0.18);
	}
	.strong-mobile-bar .is-active {
		border-color: var(--bo-gold);
		background: rgb(232 168 60 / 0.16);
	}
	.strong-drawer-close {
		position: sticky;
		top: 0;
		z-index: 5;
		display: inline-flex;
		align-self: flex-end;
		flex: none;
		border: 1px solid rgb(232 178 82 / 0.35);
		border-radius: 999px;
		background: rgb(23 18 13 / 0.95);
		padding: 0.25rem 0.75rem;
		color: var(--bo-gold-hi);
		font-size: calc(13px * var(--ui-small-fs));
		cursor: pointer;
	}
}
</style>
