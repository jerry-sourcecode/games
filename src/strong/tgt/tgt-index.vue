<script setup lang="ts">
import GameExitDialog from "@/components/GameExitDialog.vue";
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { NSlider, useDialog, useMessage } from "naive-ui";
import { formatDateTime } from "@/utils/utils";
import { DIE_META, dieFaceImage, damageOf } from "../core/dice";
import { diceRolling } from "../data/diceTable";
import type { DieColor, DieState } from "../core/types";
import HeroSummary from "../component/hero-summary.vue";
import DiceTray from "../component/dice-tray.vue";
import DiceTable from "../component/dice-table.vue";
import StrongLogModal from "../component/strong-log-modal.vue";
import ZoomBadge from "../component/zoom-badge.vue";
import { TGT_RANKS, getTgtRank } from "./data/rank";
import { COLOR_CN, SCION_CAMP, useTgtGame, type TgtEnemy } from "./game/store";
import {
	TGT_HEROES,
	TGT_SCIONS,
	TGT_TACTICS,
	conflictImage,
	conflictKindLabel,
	getConflict,
	getTgtHero,
	heroImage,
	primusImage,
	scionImage,
	scionRulesImage,
	tacticImage,
} from "./data/cards";

const game = useTgtGame();

/** 营地顶牌图片（悬浮预览用）；空营地返回 null */
function campTopImage(index: number): string | null {
	const top = game.campTops[index];
	if (top?.conflict) return conflictImage(top.conflict.no);
	if (top?.primusNo) return primusImage(top.primusNo);
	return null;
}
const message = useMessage();
const dialog = useDialog();

const emit = defineEmits<{ playing: [boolean]; exit: [] }>();
const exitShow = ref(false);
/** 移动端战报弹层 */
const logShow = ref(false);
/** 移动端底部抽屉：left 骰池/英雄，right 库存/日志 */
const mobileDrawer = ref<"left" | "right" | null>(null);

watch(
	() => game.notice,
	(value) => {
		if (value) message.warning(value.text, { duration: 3500 });
	},
);

const props = defineProps<{ replayMode?: boolean }>();

/** 维拉戈「矢志不渝」弹窗当前点选项 */
const vigaroPick = ref<string | null>(null);
watch(
	() => [
		game.vigaroSetup?.attrLeft,
		game.vigaroSetup?.diceLeft,
		game.vigaroSetup?.mode,
	],
	() => {
		vigaroPick.value = null;
	},
);
const replayMode = computed(() => Boolean(props.replayMode));
const started = ref(false);

/* ---------- 开局设置 ---------- */
const pickScion = ref(1);
const scionFace = ref<"spectate" | "rules">("spectate");
/** 难度等级 Rank：1 普通，每 +1 级多 1 名竞争者、多抽 1 张英雄卡、多移除顶牌 */
const pickRank = ref(game.rank);
/** Slider 刻度：Rank 数字 → 称号 */
const rankMarks = Object.fromEntries(
	TGT_RANKS.map((item) => [item.rank, item.title]),
) as Record<number, string>;
const rankTooltip = (value: number) =>
	`Rank ${value}「${getTgtRank(value).title}」`;
/** 随机抽到的英雄（第一个当英雄，其余当竞争者），张数随 Rank 变化 */
const heroDraw = ref<number[]>([]);
const pickHero = ref<number | null>(null);
const pickTactic = ref(1);

function drawHeroes() {
	const shuffled = [...TGT_HEROES]
		.map((hero) => hero.no)
		.sort(() => Math.random() - 0.5);
	heroDraw.value = shuffled.slice(0, getTgtRank(pickRank.value).heroDraw);
	pickHero.value = heroDraw.value[0] ?? null;
}

drawHeroes();

watch(pickRank, () => drawHeroes());

const primusOfDraw = computed(() =>
	heroDraw.value.filter((no) => no !== pickHero.value),
);

function start() {
	if (!pickHero.value) {
		message.warning("先选一名英雄");
		return;
	}
	game.newGame({
		hero: pickHero.value,
		scion: pickScion.value,
		primus: primusOfDraw.value,
		tactic: pickTactic.value,
		rank: pickRank.value,
	});
	started.value = true;
}

watch(started, (value) => emit("playing", value));

function resume() {
	if (!game.resumeGame()) {
		message.error("存档已损坏或版本不匹配，已清除");
		game.clearSave();
		return;
	}
	started.value = true;
}

onMounted(() => {
	game.refreshSave();
	window.addEventListener("keydown", onZoomKeydown);
});

onUnmounted(() => {
	window.removeEventListener("keydown", onZoomKeydown);
});

/** 退出弹窗：返回设置页（保留存档） */
function exitToSetup() {
	exitShow.value = false;
	selectedDice.value = [];
	game.refreshSave();
	started.value = false;
}

/** 退出弹窗：返回游戏主页（玩法介绍） */
function exitToHome() {
	exitShow.value = false;
	emit("exit");
}

/* ---------- 通用 ---------- */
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

/** 大图查看：Esc 关闭（阻止冒泡语义：父级回放快捷键会检查 defaultPrevented） */
function onZoomKeydown(event: KeyboardEvent) {
	if (event.key !== "Escape" || !zoom.value) return;
	event.preventDefault();
	zoom.value = null;
}

const selectedDice = ref<string[]>([]);

/** 交战开始的【起始】选择：当前正在处理的那个敌人 */
const startChoiceName = computed(() => game.pendingStartChoice[0]?.name ?? "");

/** 诺克斯「混乱中立」：点骰池骰子削弱换生命 */
const weakenMode = ref(false);

const SETTLE_LABEL: Record<number, string> = {
	1: "承受伤害",
	2: "后续效果",
	3: "耗尽骰子",
	4: "恢复骰子",
	5: "获得物品奖励",
	6: "清理",
};

const phaseText = computed(() => {
	if (game.phase === "activate") {
		if (game.pendingPicks > 0)
			return `激活：还需额外激活 ${game.pendingPicks} 名敌人`;
		if (game.mustMove) return "激活：请移动到相邻营地";
		return "激活：选择激活或观战当前营地顶牌";
	}
	if (game.phase === "strategy")
		return `策略阶段 · 剩余投掷 ${game.throwsLeft}/${game.strategyRate}`;
	if (game.phase === "settle")
		return `结算 · ${SETTLE_LABEL[game.settleStep]}`;
	if (game.phase === "over") return "对局结束";
	return "设置";
});

function dieFaceIcon(die: DieState) {
	return die.face ? dieFaceImage(die.color, die.face) : "";
}

function enemyImage(card: TgtEnemy) {
	if (card.isScion) return scionImage(card.no);
	if (card.isPrimus) return primusImage(card.no);
	return conflictImage(card.no);
}

/**
 * 火山营地的相对位置（数字为营地编号），在 8 列网格里每张牌跨 2 列：
 *
 * ```
 *            10                 ← 山顶（第 1 行，第 4~5 列）
 *        4       3             ← 第 2 行：第 3 / 5 列
 *    9      2        8         ← 第 3 行：第 2 / 4 / 6 列
 * 1     6    5       7         ← 第 4 行：第 1 / 3 / 5 / 7 列
 * ```
 */
const CAMP_IDS = [0, 1, 2, 3, 4, 5, 6, 7, 8];

const CAMP_POS: Record<number, { row: number; col: number }> = {
	0: { row: 4, col: 1 }, // 1
	5: { row: 4, col: 3 }, // 6
	4: { row: 4, col: 5 }, // 5
	6: { row: 4, col: 7 }, // 7
	8: { row: 3, col: 2 }, // 9
	1: { row: 3, col: 4 }, // 2
	7: { row: 3, col: 6 }, // 8
	3: { row: 2, col: 3 }, // 4
	2: { row: 2, col: 5 }, // 3
};

function campStyle(index: number) {
	const pos = CAMP_POS[index];
	if (!pos) return {};
	return { gridRow: pos.row, gridColumn: `${pos.col} / span 2` };
}

const activeEnemies = computed(() =>
	game.active.filter((card) => !card.defeated),
);

function onPoolClick(die: DieState) {
	if (weakenMode.value) {
		weakenMode.value = false;
		game.weakenForHp(die.id);
		return;
	}
	if (game.phase !== "strategy") return;
	game.toggleInvest(die.id);
	selectedDice.value = [];
}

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

function applyTo(card: TgtEnemy) {
	if (!selectedDice.value.length) {
		message.warning("先在投入区点选要应用的骰子");
		return;
	}
	game.applyDice(selectedDice.value, card.uid);
	selectedDice.value = [];
}

const poolBlocked = (die: DieState) =>
	game.combatRules.bannedColors.includes(die.color)
		? `本场不可投入${COLOR_CN[die.color]}色骰子`
		: null;

/** 本场禁投颜色的中文列表 */
const bannedLabels = computed(() => {
	const colors = game.combatRules.bannedColors;
	return colors.map((color) => `${COLOR_CN[color]}色骰子`).join(" / ");
});

/* ---------- 训练场 ---------- */

/* ---------- 卡面要求的营地顶牌操作 ---------- */
const moveFrom = ref(0);
const moveTo = ref(1);

/* ---------- 头目影响牌堆：按牌聚合，显示每张牌的几点影响 ---------- */
const influenceGroups = computed(() => {
	const counts = new Map<number, number>();
	for (const no of game.influence) counts.set(no, (counts.get(no) ?? 0) + 1);
	return [...counts.entries()].map(([no, points]) => ({ no, points }));
});

/* ---------- 火山地图折叠：交战阶段自动收起，回到激活阶段自动展开 ---------- */
const mapOpen = ref(true);
const inCombat = computed(
	() => game.phase === "strategy" || game.phase === "settle",
);
watch(inCombat, (value) => {
	mapOpen.value = !value;
});

/* ---------- 惩罚选择的中文名 ---------- */
const DRAIN_CN: Record<string, string> = {
	hp: "生命",
	strategy: "策略",
	recover: "恢复",
};

/* ---------- 机遇卡：完成前先告诉玩家能拿到什么 ---------- */ function opportunityReward(item: {
	no?: number;
	rewardText?: string;
}) {
	const card = item.no === undefined ? undefined : getConflict(item.no);
	const text = card?.rewardText ?? item.rewardText;
	return text?.trim() || "无奖励";
}

/* ---------- 只能按条件触发的物品 / 战术（在通知面板里询问，不能主动使用） ---------- */
const REACTIVE_NAMES = new Set(["生命力强化", "眩晕", "肾上腺素", "再生"]);
function canUseManually(item: { name: string }) {
	return !REACTIVE_NAMES.has(item.name);
}

/* ---------- 物品 ---------- */
function useItem(uid: string) {
	const item = game.inventory.find((entry) => entry.uid === uid);
	if (!item) return;
	dialog.info({
		title: `使用「${item.name}」`,
		content: item.text,
		positiveText: "确认使用",
		negativeText: "取消",
		onPositiveClick: () => game.useItem(uid),
	});
}
</script>

<template>
	<div
		class="bo-table text-[#f2ead9]"
		:class="[
			started ? 'lg:h-full lg:overflow-hidden' : '',
			replayMode ? 'replay-lock select-none' : '',
		]">
		<div
			class="mx-auto flex max-w-7xl flex-col gap-3 px-3 py-3"
			:class="started ? 'lg:h-full lg:min-h-0' : ''">
			<!-- 开局设置 -->
			<section v-if="!started" class="bo-panel p-5">
				<p class="bo-eyebrow">HOPLOMACHUS · VICTORUM</p>
				<h1
					class="mt-1 font-serif text-[calc(26px*var(--ui-fs))] font-bold tracking-wide text-[#f5c96a]">
					崇高胜利 · 开局设置
				</h1>
				<p class="mt-1 text-[calc(14px*var(--ui-fs))] text-white/40">
					选 1 名恶敌、选等级、抽英雄选 1 名（其余成为竞争者）、选 1
					张起手战术。
				</p>

				<!-- 难度等级 -->
				<p class="mt-4 text-[calc(14.5px*var(--ui-fs))] text-white/40">
					难度等级
				</p>
				<div class="mt-3 max-w-[560px] pb-6">
					<n-slider
						v-model:value="pickRank"
						:min="1"
						:max="5"
						step="mark"
						:marks="rankMarks"
						:format-tooltip="rankTooltip"
						show-tooltip />
				</div>
				<p class="mt-1 text-[calc(14px*var(--ui-fs))] text-white/45">
					等级 {{ pickRank }}「{{ getTgtRank(pickRank).title }}」 ·
					竞争者 {{ getTgtRank(pickRank).primusCount }} 名 · 抽英雄
					{{ getTgtRank(pickRank).heroDraw }} 张 · 移除顶牌
					{{ getTgtRank(pickRank).extraRemoval }} 张
				</p>

				<!-- 头目 -->
				<p class="mt-4 text-[calc(14.5px*var(--ui-fs))] text-white/40">
					头目（山顶第 10 个营地）
				</p>
				<div
					class="mt-1.5 grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
					<div
						v-for="scion in TGT_SCIONS"
						:key="scion.no"
						v-hover-preview="
							scionFace === 'rules'
								? scionRulesImage(scion.no)
								: scionImage(scion.no)
						"
						class="relative">
						<button
							type="button"
							class="w-full overflow-hidden rounded-xl border text-left transition-colors"
							:class="
								pickScion === scion.no
									? 'border-rose-300/70 bg-rose-400/10 ring-2 ring-rose-300/40'
									: 'border-white/10 bg-white/[0.03] hover:border-white/25'
							"
							@click="pickScion = scion.no">
							<img
								:src="
									scionFace === 'rules'
										? scionRulesImage(scion.no)
										: scionImage(scion.no)
								"
								alt=""
								class="block w-full" />
							<p
								class="truncate p-1 text-[calc(13.5px*var(--ui-small-fs))]">
								{{ scion.name }}
							</p>
						</button>
						<ZoomBadge
							@zoom="
								zoom =
									scionFace === 'rules'
										? scionRulesImage(scion.no)
										: scionImage(scion.no)
							" />
					</div>
				</div>
				<div class="mt-1.5 flex items-center gap-2">
					<button
						type="button"
						class="rounded border border-white/15 px-2 py-0.5 text-[calc(13.5px*var(--ui-small-fs))] text-white/60"
						@click="
							scionFace =
								scionFace === 'rules' ? 'spectate' : 'rules'
						">
						显示：{{ scionFace === "rules" ? "规则面" : "观战面" }}
					</button>
				</div>

				<!-- 英雄 -->
				<div class="mt-4 flex flex-wrap items-center gap-2">
					<p class="text-[calc(14.5px*var(--ui-fs))] text-white/40">
						{{
							`英雄（抽 ${getTgtRank(pickRank).heroDraw} 选 1，其余成为竞争者）`
						}}
					</p>
					<button
						type="button"
						class="rounded border border-white/15 px-2 py-0.5 text-[calc(13.5px*var(--ui-small-fs))] text-white/60 hover:border-white/35"
						@click="drawHeroes">
						重新抽 {{ `${getTgtRank(pickRank).heroDraw}` }} 张
					</button>
				</div>
				<div class="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
					<div
						v-for="no in heroDraw"
						:key="no"
						v-hover-preview="heroImage(no)"
						class="relative">
						<button
							type="button"
							class="w-full overflow-hidden rounded-xl border text-left transition-colors"
							:class="
								pickHero === no
									? 'border-amber-300/70 bg-amber-300/10 ring-2 ring-amber-300/40'
									: 'border-white/10 bg-white/[0.03] hover:border-white/25'
							"
							@click="pickHero = no">
							<img
								:src="heroImage(no)"
								alt=""
								class="block w-full" />
							<div class="p-1.5">
								<p
									class="text-[calc(15px*var(--ui-fs))] font-medium">
									{{ getTgtHero(no).name }}
								</p>
								<p
									class="text-[calc(13px*var(--ui-small-fs))] text-white/40">
									♥{{ getTgtHero(no).hp }} · 策略
									{{ getTgtHero(no).strategy }} · 恢复
									{{ getTgtHero(no).recover }}
									·
									{{ pickHero === no ? "英雄" : "竞争者" }}
								</p>
							</div>
						</button>
						<ZoomBadge @zoom="zoom = heroImage(no)" />
					</div>
				</div>

				<!-- 战术 -->
				<p class="mt-4 text-[calc(14.5px*var(--ui-fs))] text-white/40">
					起手战术（其余 3 张留在战术区）
				</p>
				<div class="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
					<div
						v-for="tactic in TGT_TACTICS"
						:key="tactic.no"
						v-hover-preview="tacticImage(tactic.no)"
						class="relative">
						<button
							type="button"
							class="w-full overflow-hidden rounded-xl border transition-colors"
							:class="
								pickTactic === tactic.no
									? 'border-emerald-300/70 bg-emerald-400/10 ring-2 ring-emerald-300/40'
									: 'border-white/10 bg-white/[0.03] hover:border-white/25'
							"
							@click="pickTactic = tactic.no">
							<img
								:src="tacticImage(tactic.no)"
								alt=""
								class="block w-full" />
						</button>
						<ZoomBadge @zoom="zoom = tacticImage(tactic.no)" />
					</div>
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
							{{ game.savedInfo.hp }} ·
							{{ formatDateTime(game.savedInfo.at) }}
						</p>
					</div>
					<div class="ml-auto flex items-center gap-2">
						<button
							type="button"
							class="rounded-full bg-sky-400 px-4 py-1.5 text-[calc(15.5px*var(--ui-fs))] font-semibold text-[#04121c]"
							@click="resume">
							继续上局
						</button>
						<button
							type="button"
							class="rounded-full border border-white/15 px-3 py-1.5 text-[calc(15px*var(--ui-fs))] text-white/45 hover:border-white/35 hover:text-white/75"
							@click="game.clearSave()">
							删除存档
						</button>
					</div>
				</div>

				<button
					type="button"
					class="bo-btn-primary mt-4 px-6 py-2 text-[calc(16px*var(--ui-fs))]"
					:disabled="!pickHero"
					@click="start">
					开始游戏
				</button>
			</section>

			<template v-else>
				<!-- 顶栏 -->
				<div
					class="flex flex-wrap items-center gap-2 text-[calc(15px*var(--ui-fs))] text-white/50">
					<span>
						{{ game.round === 0 ? "准备" : `第 ${game.round} 轮` }}
					</span>
					<span class="text-white/15">|</span>
					<span class="text-emerald-200">
						等级 {{ game.rank }}「{{ game.rankInfo.title }}」
					</span>
					<span class="text-white/15">|</span>
					<span v-if="game.endgameReady" class="text-rose-300"
						>可登顶</span
					>
					<div class="ml-auto flex items-center gap-1.5">
						<button
							type="button"
							class="replay-allow press cursor-pointer rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[calc(15px*var(--ui-fs))] hover:border-white/25 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-amber-300/50 focus-visible:outline-none lg:hidden"
							title="查看本局战报"
							@click="logShow = true">
							战报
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
					class="strong-layout grid gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-[236px_minmax(0,1fr)_262px] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden">
					<!-- 左：英雄 + 骰子 + 训练场 -->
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
							:hp-cap="game.hpCap"
							:strategy="game.strategyRate"
							:recover="game.recoverRate"
							@zoom="zoom = heroImage(game.hero.no)" />

						<DiceTray
							:pool="game.pool"
							:invested="game.invested"
							:selected="selectedDice"
							:rolling="diceRolling"
							:pool-enabled="
								game.phase === 'strategy' || weakenMode
							"
							:pool-blocked="
								weakenMode ? () => null : poolBlocked
							"
							:pool-disabled-colors="
								weakenMode ? [] : game.combatRules.bannedColors
							"
							invested-title="活动区骰子"
							idle-hint="点上方骰池投入骰子"
							show-applied
							@pool-click="onPoolClick"
							@invested-click="onInvestedClick">
							<div class="mt-2 flex flex-col gap-1.5">
								<button
									type="button"
									class="bo-btn-primary px-3 py-1.5 text-[calc(15px*var(--ui-fs))]"
									:disabled="
										game.phase !== 'strategy' ||
										game.throwsLeft <= 0 ||
										diceRolling ||
										!game.invested.some((die) => !die.used)
									"
									@click="game.rollInvested()">
									掷骰（剩 {{ game.throwsLeft }} 次）
								</button>
								<button
									type="button"
									class="bo-btn-secondary px-3 py-1.5 text-[calc(15px*var(--ui-fs))]"
									:disabled="game.phase !== 'strategy'"
									@click="game.toSettlement()">
									进入结算阶段
								</button>
							</div>
						</DiceTray>

						<!-- 训练场 -->
						<div class="bo-panel p-3">
							<p
								class="tracking-wide text-white/45 text-[calc(14px*var(--ui-fs))]">
								训练场 · {{ game.training.length }} 颗
							</p>
							<div class="mt-1.5 flex flex-wrap gap-1">
								<span
									v-for="die in game.training"
									:key="die.id"
									class="bo-die grid h-7 w-7 place-items-center overflow-hidden rounded border"
									:class="DIE_META[die.color].border"
									:style="{
										backgroundColor: DIE_META[die.color].bg,
									}"
									:title="`${COLOR_CN[die.color]}骰 · 普通命中（${DIE_META[die.color].hits} 个命中面）`">
									<img
										:src="dieFaceImage(die.color, 'hit')"
										alt=""
										class="h-7 w-7 object-cover" />
								</span>
								<span
									v-if="!game.training.length"
									class="text-[calc(13px*var(--ui-small-fs))] text-white/25">
									训练场已空
								</span>
							</div>
							<div
								v-if="game.hero.talentKind === 'weakenForHp'"
								class="mt-1.5 flex flex-wrap gap-1">
								<button
									type="button"
									class="rounded border px-1.5 py-0.5 text-[calc(13px*var(--ui-small-fs))]"
									:class="
										weakenMode
											? 'border-sky-300/70 bg-sky-400/15 text-white'
											: 'border-white/15 text-white/45'
									"
									@click="weakenMode = !weakenMode">
									削弱 1 颗骰子 +1 生命
								</button>
							</div>
						</div>
					</section>

					<!-- 中：火山 + 敌人 + 结算 -->
					<section
						class="strong-main replay-scroll flex flex-col gap-2 lg:min-h-0 lg:overflow-y-auto">
						<!-- 阶段提示 -->
						<div class="bo-panel p-2.5">
							<p
								class="text-[calc(15px*var(--ui-fs))] font-medium">
								{{ phaseText }}
							</p>
							<p
								v-if="game.combatRules.noItem"
								class="text-[calc(13.5px*var(--ui-small-fs))] text-rose-300">
								本场不可使用物品
							</p>
							<p
								v-if="game.combatRules.bannedColors.length"
								class="text-[calc(13.5px*var(--ui-small-fs))] text-rose-300">
								不可投入：{{ bannedLabels }}
							</p>
							<p
								v-if="game.combatRules.swapFaces"
								class="text-[calc(13.5px*var(--ui-small-fs))] text-fuchsia-300">
								科莱穆斯：命中视为未命中，未命中视为命中
							</p>
							<p
								v-if="game.combatRules.burnOnly"
								class="text-[calc(13.5px*var(--ui-small-fs))] text-fuchsia-300">
								伊察姆卡拜因：命中不可应用于敌人，只能废除来弃影响堆
							</p>
							<p
								v-if="game.heroDisabled"
								class="text-[calc(13.5px*var(--ui-small-fs))] text-amber-300">
								上帝之酒：英雄技能暂时失效
							</p>
							<div class="mt-1 flex flex-wrap gap-1.5">
								<button
									v-if="game.combatRules.burnOnly"
									type="button"
									class="rounded bg-fuchsia-400 px-2 py-0.5 text-[calc(13.5px*var(--ui-small-fs))] font-semibold text-[#1a0512]"
									@click="game.burnHitForInfluence()">
									废除 1 个命中，弃影响堆顶部
								</button>
								<button
									v-if="
										game.inventory.some(
											(item) => item.name === '流星锤',
										)
									"
									type="button"
									class="rounded border border-white/25 px-2 py-0.5 text-[calc(13.5px*var(--ui-small-fs))] text-white/75"
									@click="game.useFlail()">
									流星锤：1 个未命中 → 命中
								</button>
								<button
									v-if="
										game.phase === 'strategy' &&
										game.inventory.some(
											(item) => item.name === '标枪',
										)
									"
									type="button"
									class="rounded border border-white/25 px-2 py-0.5 text-[calc(13.5px*var(--ui-small-fs))] text-white/75"
									@click="game.useJavelin()">
									标枪：削弱 1 颗骰子换 1 次行动
								</button>
								<button
									v-if="
										game.scionStore.length &&
										game.scionCard?.no === 4
									"
									type="button"
									class="rounded bg-fuchsia-400 px-2 py-0.5 text-[calc(13.5px*var(--ui-small-fs))] font-semibold text-[#1a0512]"
									@click="game.clearCalDice()">
									消耗 {{ game.scionStore.length }}
									个命中，移除卡利俄佩上方骰子
								</button>
								<button
									v-if="
										game.phase === 'activate' &&
										!game.mustMove &&
										!game.pendingPicks &&
										!game.spectateReward &&
										!game.spectateState &&
										game.currentTopConflict
									"
									type="button"
									class="rounded bg-amber-300 px-3 py-1 text-[calc(14.5px*var(--ui-fs))] font-semibold text-[#1a1204]"
									@click="game.activateCamp()">
									激活
								</button>
								<button
									v-if="
										game.phase === 'activate' &&
										!game.mustMove &&
										!game.pendingPicks &&
										!game.spectateReward &&
										!game.spectateState &&
										game.currentPrimus
									"
									type="button"
									class="rounded bg-rose-400 px-3 py-1 text-[calc(14.5px*var(--ui-fs))] font-semibold text-[#1c0208]"
									@click="game.activateCamp()">
									挑战竞争者「{{ game.currentPrimus.name }}」
								</button>
								<button
									v-if="
										game.phase === 'activate' &&
										!game.mustMove &&
										!game.pendingPicks &&
										!game.spectateReward &&
										!game.spectateState &&
										game.currentTopConflict
									"
									type="button"
									class="rounded border border-white/20 px-3 py-1 text-[calc(14.5px*var(--ui-fs))] text-white/70"
									@click="game.spectate()">
									观战
								</button>
								<button
									v-if="
										game.phase === 'settle' &&
										game.settleStep === 4
									"
									type="button"
									class="bo-btn-primary px-3 py-1 text-[calc(14.5px*var(--ui-fs))]"
									@click="game.settleNext()">
									结束恢复阶段
								</button>
								<button
									v-if="
										game.phase === 'settle' &&
										game.settleStep === 3
									"
									type="button"
									class="bo-btn-primary px-3 py-1 text-[calc(14.5px*var(--ui-fs))]"
									@click="game.settleNext()">
									完成消耗环节
								</button>
								<button
									v-if="
										game.phase === 'settle' &&
										game.settleStep === 3 &&
										game.scionCard?.no === 3
									"
									type="button"
									class="rounded border border-white/25 px-2 py-0.5 text-[calc(13.5px*var(--ui-small-fs))] text-white/75"
									@click="game.hydraBulkHeal()">
									九头蛇：废除敌人身上的骰子 → +2【生命】
								</button>
								<button
									v-if="
										game.phase === 'settle' &&
										game.settleStep === 4 &&
										game.scionCard?.no === 4 &&
										game.scionStore.length &&
										!game.calRecruited
									"
									type="button"
									class="rounded border border-white/25 px-2 py-0.5 text-[calc(13.5px*var(--ui-small-fs))] text-white/75"
									@click="game.calRecruit()">
									卡利俄佩：招募她上方 1 颗骰子
								</button>
							</div>
						</div>

						<!-- 「-1 生命 / -1 属性 / -1 骰子」选择 -->
						<div
							v-if="game.drainChoice"
							class="rounded-xl border border-rose-400/40 bg-rose-400/[0.08] p-2.5">
							<p
								class="text-[calc(14.5px*var(--ui-fs))] text-rose-100/85">
								「{{
									game.drainChoice.cardName
								}}」：本环节还打了其他敌人，选择一项
							</p>
							<div class="mt-1 flex flex-wrap gap-1.5">
								<button
									v-for="option in game.drainChoice.options"
									:key="option"
									type="button"
									class="rounded border border-white/25 px-2 py-0.5 text-[calc(14px*var(--ui-fs))] text-white/75 disabled:opacity-35"
									:disabled="!game.canDrain(option)"
									@click="game.resolveDrain(option)">
									-1【{{ DRAIN_CN[option] }}】
								</button>
							</div>
						</div>

						<!-- 反应式物品 / 战术：条件满足时询问 -->
						<div v-if="game.reactionOffer" class="bo-panel p-2.5">
							<p
								class="text-[calc(14.5px*var(--ui-fs))] text-emerald-100/90">
								{{ game.reactionOffer.title }}
							</p>
							<div class="mt-1 flex flex-wrap gap-1.5">
								<button
									type="button"
									class="bo-btn-primary px-2.5 py-0.5 text-[calc(14px*var(--ui-fs))]"
									@click="game.acceptReaction()">
									使用
								</button>
								<button
									type="button"
									class="rounded border border-white/25 px-2 py-0.5 text-[calc(14px*var(--ui-fs))] text-white/70"
									@click="game.declineReaction()">
									不用
								</button>
							</div>
						</div>

						<!-- 交战开始：-1 生命 或 弃置 1 个物品 -->
						<div
							v-if="game.pendingStartChoice.length"
							class="rounded-xl border border-rose-400/40 bg-rose-400/[0.08] p-2.5">
							<p
								class="text-[calc(14.5px*var(--ui-fs))] text-rose-100/85">
								「{{ startChoiceName }}」交战开始：-1【生命】
								或弃置 1 个物品
							</p>
							<div class="mt-1 flex flex-wrap gap-1.5">
								<button
									type="button"
									class="rounded bg-rose-400 px-2 py-0.5 text-[calc(14px*var(--ui-fs))] font-semibold text-[#1c0208]"
									@click="game.resolveStartChoice('hp')">
									-1【生命】
								</button>
								<button
									type="button"
									class="rounded border border-white/25 px-2 py-0.5 text-[calc(14px*var(--ui-fs))] text-white/75 disabled:opacity-40"
									:disabled="
										!game.inventory.some(
											(item) =>
												item.kind !== 'opportunity',
										)
									"
									@click="game.resolveStartChoice('item')">
									弃置 1 个物品
								</button>
							</div>
						</div>

						<!-- 竞技卡奖励替换 -->
						<div
							v-if="game.pendingSport.length"
							class="rounded-xl border border-sky-400/40 bg-sky-400/[0.08] p-2.5">
							<p
								class="text-[calc(14.5px*var(--ui-fs))] text-sky-100/85">
								竞技「{{
									game.pendingSport[0]?.name
								}}」的奖励：可以保留原奖励，或改为招募 1 颗骰子
								/ 获得 1 张战术
							</p>
							<div class="mt-1 flex flex-wrap gap-1.5">
								<button
									type="button"
									class="rounded bg-sky-400 px-2 py-0.5 text-[calc(14px*var(--ui-fs))] font-semibold text-[#04101c]"
									@click="game.resolveSportChoice('reward')">
									原奖励
								</button>
								<button
									type="button"
									class="rounded border border-white/25 px-2 py-0.5 text-[calc(14px*var(--ui-fs))] text-white/75"
									@click="game.resolveSportChoice('recruit')">
									招募 1 颗骰子
								</button>
								<button
									type="button"
									class="rounded border border-white/25 px-2 py-0.5 text-[calc(14px*var(--ui-fs))] text-white/75"
									@click="game.resolveSportChoice('tactic')">
									获得 1 张战术
								</button>
							</div>
						</div>

						<!-- 坎马卓兹：把伤害分摊到属性 -->
						<div
							v-if="game.attrDamage"
							class="rounded-xl border border-rose-400/40 bg-rose-400/[0.08] p-2.5">
							<p
								class="text-[calc(14.5px*var(--ui-fs))] text-rose-100/85">
								坎马卓兹：还剩 {{ game.attrDamage.left }} /
								{{ game.attrDamage.total }} 点伤害待分配
							</p>
							<div class="mt-1 flex flex-wrap gap-1.5">
								<button
									type="button"
									class="rounded bg-rose-400 px-2 py-0.5 text-[calc(14px*var(--ui-fs))] font-semibold text-[#1c0208]"
									@click="game.jiumaAbsorb('hp')">
									-1【生命】
								</button>
								<button
									type="button"
									class="rounded border border-white/25 px-2 py-0.5 text-[calc(14px*var(--ui-fs))] text-white/75"
									@click="game.jiumaAbsorb('strategy')">
									-1【策略】
								</button>
								<button
									type="button"
									class="rounded border border-white/25 px-2 py-0.5 text-[calc(14px*var(--ui-fs))] text-white/75"
									@click="game.jiumaAbsorb('recover')">
									-1【恢复】
								</button>
								<button
									type="button"
									class="rounded border border-white/15 px-2 py-0.5 text-[calc(13.5px*var(--ui-small-fs))] text-white/55"
									@click="game.jiumaAbsorbAll()">
									剩余全部用【生命】承受
								</button>
							</div>
						</div>

						<!-- 观战：判定骰 -->
						<div
							v-if="
								game.spectateState &&
								game.spectateState.step === 'roll' &&
								game.spectateRollColors.length > 1
							"
							class="rounded-xl border border-fuchsia-400/40 bg-fuchsia-400/[0.08] p-2.5">
							<p
								class="text-[calc(14.5px*var(--ui-fs))] text-fuchsia-100/85">
								观战判定：选一颗骰子投掷（只看命中 / 未命中）
							</p>
							<div class="mt-1 flex flex-wrap gap-1">
								<button
									v-for="color in game.spectateRollColors"
									:key="color"
									type="button"
									class="bo-die grid h-7 w-7 place-items-center overflow-hidden rounded border disabled:opacity-40"
									:class="DIE_META[color].border"
									:style="{
										backgroundColor: DIE_META[color].bg,
									}"
									:title="`${COLOR_CN[color]}骰 · ${DIE_META[color].hits} 个命中面`"
									:disabled="game.spectateRolling"
									@click="game.spectateRoll(color)">
									<img
										:src="dieFaceImage(color, 'hit')"
										alt=""
										class="h-7 w-7 object-cover" />
								</button>
							</div>
						</div>

						<!-- 观战：惩罚选择 -->
						<div
							v-if="
								game.spectateState &&
								game.spectateState.step === 'choose' &&
								game.scion.spectate.kind === 'rollChoice' &&
								game.spectateState.hit
							"
							class="rounded-xl border border-rose-400/40 bg-rose-400/[0.08] p-2.5">
							<p
								class="text-[calc(14.5px*var(--ui-fs))] text-rose-100/85">
								命中：选择一个惩罚
							</p>
							<div class="mt-1 flex flex-wrap gap-1.5">
								<button
									type="button"
									class="rounded bg-rose-400 px-2 py-0.5 text-[calc(14px*var(--ui-fs))] font-semibold text-[#1c0208]"
									@click="game.spectatePenalty('hp')">
									-2【生命】
								</button>
								<button
									type="button"
									class="rounded border border-white/25 px-2 py-0.5 text-[calc(14px*var(--ui-fs))] text-white/75 disabled:opacity-35"
									:disabled="!game.canCutStrategy"
									@click="game.spectatePenalty('strategy')">
									-1【策略】
								</button>
								<button
									type="button"
									class="rounded border border-white/25 px-2 py-0.5 text-[calc(14px*var(--ui-fs))] text-white/75 disabled:opacity-35"
									:disabled="!game.canCutRecover"
									@click="game.spectatePenalty('recover')">
									-1【恢复】
								</button>
							</div>
						</div>

						<!-- 观战后的二选一 -->
						<div
							v-if="game.spectateReward"
							class="flex flex-wrap items-center gap-1.5 bo-panel p-2.5">
							<span
								class="text-[calc(14.5px*var(--ui-fs))] text-emerald-100/85">
								观战补给（二选一）
							</span>
							<button
								type="button"
								class="bo-btn-primary px-2.5 py-0.5 text-[calc(14px*var(--ui-fs))]"
								@click="game.takeSpectateReward('recover')">
								恢复 1 颗骰子
							</button>
							<button
								type="button"
								class="rounded border border-white/25 px-2 py-0.5 text-[calc(14px*var(--ui-fs))] text-white/75"
								@click="game.takeSpectateReward('hp')">
								+1【生命】
							</button>
							<button
								type="button"
								class="rounded border border-white/15 px-2 py-0.5 text-[calc(13.5px*var(--ui-small-fs))] text-white/45"
								@click="game.takeSpectateReward('skip')">
								放弃
							</button>
						</div>

						<!-- 火山营地 -->
						<div class="bo-panel p-2.5">
							<button
								type="button"
								class="flex w-full items-center justify-between text-[calc(14px*var(--ui-fs))] text-white/45"
								@click="mapOpen = !mapOpen">
								<span>火山地图</span>
								<span class="text-white/30">{{
									mapOpen ? "收起" : "展开"
								}}</span>
							</button>
							<div
								v-show="mapOpen"
								class="mx-auto mt-1.5 grid w-full max-w-[560px] grid-cols-8 gap-1.5">
								<!-- 山顶：头目（第 1 行，占中间两格，与营地同宽） -->
								<div
									v-hover-preview="
										game.endgameReady
											? scionRulesImage(game.scion.no)
											: scionImage(game.scion.no)
									"
									class="relative col-span-2 col-start-4 row-start-1 min-w-0">
									<button
										type="button"
										class="w-full overflow-hidden rounded-lg border text-left"
										:class="
											game.canMoveTo(SCION_CAMP)
												? 'border-rose-300/80 bg-rose-400/10 ring-2 ring-rose-300/50'
												: 'border-white/10 bg-white/[0.03]'
										"
										:disabled="!game.canMoveTo(SCION_CAMP)"
										@click="game.moveTo(SCION_CAMP)">
										<img
											:src="
												game.endgameReady
													? scionRulesImage(
															game.scion.no,
														)
													: scionImage(game.scion.no)
											"
											alt=""
											class="block w-full" />
										<p
											class="truncate p-1 text-[calc(13px*var(--ui-small-fs))] text-rose-200">
											山顶 · {{ game.scion.name }}（{{
												game.scion.life > 0
													? `生命 ${game.scion.life}`
													: "无生命值"
											}}
											/ 伤害
											{{
												game.scion.damage > 0
													? game.scion.damage
													: "无"
											}}）
										</p>
									</button>
									<ZoomBadge
										@zoom="
											zoom = game.endgameReady
												? scionRulesImage(game.scion.no)
												: scionImage(game.scion.no)
										" />
								</div>
								<div
									v-for="index in CAMP_IDS"
									:key="index"
									v-hover-preview="campTopImage(index)"
									class="relative min-w-0"
									:style="campStyle(index)">
									<button
										type="button"
										class="w-full overflow-hidden rounded-lg border text-left transition-colors"
										:class="[
											game.canMoveTo(index)
												? 'border-amber-300/70 bg-amber-300/[0.10] ring-2 ring-amber-300/50 hover:bg-amber-300/[0.18]'
												: 'border-white/10 bg-white/[0.03]',
											game.pos === index
												? 'outline outline-2 outline-sky-300'
												: '',
										]"
										:disabled="
											!game.canMoveTo(index) &&
											game.pendingPicks === 0
										"
										@click="
											game.pendingPicks > 0
												? game.activateExtra(index)
												: game.moveTo(index)
										">
										<img
											v-if="
												game.campTops[index]?.conflict
											"
											:src="
												conflictImage(
													game.campTops[index]!
														.conflict!.no,
												)
											"
											alt=""
											class="block w-full" />
										<img
											v-else-if="
												game.campTops[index]?.primusNo
											"
											:src="
												primusImage(
													game.campTops[index]!
														.primusNo!,
												)
											"
											alt=""
											class="block w-full" />
										<div
											v-else
											class="grid h-[70px] place-items-center text-[calc(13px*var(--ui-small-fs))] text-white/30">
											空
										</div>
										<p
											class="truncate px-1 pt-0.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/70">
											{{
												game.campTops[index]?.conflict
													?.name ??
												(game.campTops[index]?.primusNo
													? getTgtHero(
															game.campTops[
																index
															]!.primusNo!,
														).name
													: "空")
											}}
										</p>
										<p
											class="px-1 pb-0.5 text-[calc(12px*var(--ui-small-fs))] text-white/35">
											{{
												game.campTops[index]?.conflict
													? conflictKindLabel(
															game.campTops[
																index
															]!.conflict!.kind,
														)
													: ""
											}}
											{{
												game.campTops[index]?.conflict
													? ` · 剩 ${game.camps[index]?.cards.length ?? 0} 张`
													: ""
											}}
										</p>
									</button>
									<span
										v-if="
											(game.camps[index]?.primusNo ??
												null) !== null &&
											(game.camps[index]?.cards.length ??
												0) > 0
										"
										class="pointer-events-none absolute top-1 left-1 rounded bg-amber-300/90 px-1 text-[calc(11px*var(--ui-small-fs))] font-semibold text-[#1a1204]">
										含竞争者
									</span>
									<ZoomBadge
										v-if="game.campTops[index]?.conflict"
										compact
										@zoom="
											zoom = conflictImage(
												game.campTops[index]!.conflict!
													.no,
											)
										" />
									<ZoomBadge
										v-else-if="
											game.campTops[index]?.primusNo
										"
										compact
										@zoom="
											zoom = primusImage(
												game.campTops[index]!.primusNo!,
											)
										" />
								</div>
							</div>
						</div>

						<!-- 场上敌人 -->
						<div
							v-if="activeEnemies.length"
							class="flex flex-wrap gap-2">
							<div
								v-for="card in activeEnemies"
								:key="card.uid"
								class="w-[190px] cursor-pointer rounded-xl border bg-white/[0.04] p-2.5"
								:class="
									card.isScion
										? 'border-rose-400/60 bg-rose-500/10'
										: card.isPrimus
											? 'border-amber-400/60 bg-amber-500/10'
											: 'border-white/12'
								"
								@click="applyTo(card)">
								<div
									v-hover-preview="enemyImage(card)"
									class="relative">
									<img
										:src="enemyImage(card)"
										alt=""
										class="block w-full rounded border border-white/10" />
									<ZoomBadge
										@zoom="zoom = enemyImage(card)" />
								</div>
								<div
									class="mt-1.5 flex items-center justify-between gap-1">
									<p
										class="truncate text-[calc(14.5px*var(--ui-fs))] font-medium">
										{{ card.name }}
									</p>
									<span
										class="text-[calc(14px*var(--ui-fs))] text-white/60">
										{{
											card.isScion && card.no === 1
												? "无生命值"
												: `${card.life}/${card.maxLife}`
										}}
									</span>
								</div>
								<div
									class="mt-1 flex flex-wrap items-center gap-1 text-[calc(12.5px*var(--ui-small-fs))]">
									<span
										class="rounded bg-white/10 px-1 text-rose-200">
										伤害 {{ card.damage }}
									</span>
									<span
										v-if="card.applied"
										class="rounded bg-white/10 px-1 text-white/45">
										已应用 {{ card.applied }}
									</span>
									<span
										v-if="card.influence"
										class="rounded bg-amber-400/20 px-1 text-amber-200">
										影响 ×{{ card.influence }}
									</span>
								</div>
							</div>
						</div>
						<p
							v-else-if="game.phase !== 'activate'"
							class="text-[calc(14px*var(--ui-fs))] text-white/25">
							场上没有敌人
						</p>

						<!-- 恢复阶段：点消耗区的骰子 -->
						<div
							v-if="
								game.phase === 'settle' && game.settleStep === 4
							"
							class="bo-panel p-2.5">
							<p
								class="text-[calc(14px*var(--ui-fs))] text-emerald-100/80">
								恢复：还可恢复
								{{ game.recoverRate - game.recoveredThisStep }}
								颗（点消耗区）
							</p>
							<div class="mt-1 flex flex-wrap gap-1">
								<button
									v-for="die in game.spent"
									:key="die.id"
									type="button"
									class="bo-die grid h-7 w-7 place-items-center overflow-hidden rounded border"
									:class="DIE_META[die.color].border"
									:style="{
										backgroundColor: DIE_META[die.color].bg,
									}"
									:title="`${COLOR_CN[die.color]}骰 · ${DIE_META[die.color].hits} 个命中面`"
									@click="game.recoverPick(die.id)">
									<img
										:src="dieFaceImage(die.color, 'hit')"
										alt=""
										class="h-7 w-7 object-cover" />
								</button>
								<span
									v-if="!game.spent.length"
									class="text-[calc(13px*var(--ui-small-fs))] text-white/25">
									消耗区是空的
								</span>
							</div>
						</div>

						<!-- 卡面要求的营地顶牌操作（只有卡面要求时才出现） -->
						<div
							v-if="
								game.campPick ||
								game.markMoveItem ||
								game.extraMove
							"
							class="bo-panel p-2.5">
							<template v-if="game.campPick">
								<p
									class="text-[calc(13.5px*var(--ui-small-fs))] text-white/55">
									{{ game.campPick.reason }}
								</p>
								<div class="mt-1 flex flex-wrap gap-1">
									<button
										v-for="option in game.campPickOptions"
										:key="option.index"
										type="button"
										class="rounded border border-white/20 px-1.5 py-0.5 text-[calc(13px*var(--ui-small-fs))] text-white/70"
										@click="
											game.resolveCampPick(option.index)
										">
										营地 {{ option.index + 1 }} ·
										{{ option.name }}
									</button>
									<span
										v-if="!game.campPickOptions.length"
										class="text-[calc(13px*var(--ui-small-fs))] text-white/25">
										没有符合条件的营地顶部卡
									</span>
									<button
										v-if="!game.campPickOptions.length"
										type="button"
										class="rounded border border-white/20 px-1.5 py-0.5 text-[calc(13px*var(--ui-small-fs))] text-white/45"
										@click="game.skipCampPick()">
										跳过
									</button>
								</div>
							</template>
							<div
								v-if="game.markMoveItem"
								class="mt-1.5 rounded border border-amber-300/40 bg-amber-400/[0.08] p-1.5">
								<p
									class="text-[calc(13px*var(--ui-small-fs))] text-amber-100/80">
									马克胡特：把来源营地顶部移到目标营地顶部
								</p>
								<div
									class="mt-1 flex flex-wrap items-center gap-1.5">
									<select
										v-model="moveFrom"
										class="rounded border border-white/15 bg-black/40 px-1.5 py-0.5 text-[calc(13px*var(--ui-small-fs))]">
										<option
											v-for="index in 9"
											:key="index"
											:value="index - 1">
											营地 {{ index }}
										</option>
									</select>
									<span class="text-white/35">→</span>
									<select
										v-model="moveTo"
										class="rounded border border-white/15 bg-black/40 px-1.5 py-0.5 text-[calc(13px*var(--ui-small-fs))]">
										<option
											v-for="index in 9"
											:key="index"
											:value="index - 1">
											营地 {{ index }}
										</option>
									</select>
									<button
										type="button"
										class="rounded bg-amber-300 px-2 py-0.5 text-[calc(13px*var(--ui-small-fs))] font-semibold text-[#1a1204]"
										@click="
											game.moveCampTop(moveFrom, moveTo)
										">
										移动
									</button>
								</div>
							</div>
							<p
								v-if="game.extraMove"
								class="mt-1 text-[calc(12.5px*var(--ui-small-fs))] text-amber-200">
								火山泥流：本轮可以移动到任意还有卡的营地
							</p>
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
								class="mt-1 block text-[calc(13px*var(--ui-small-fs))] font-normal text-white/45">
								难度等级 {{ game.rank }}「{{
									game.rankInfo.title
								}}」，下一局按升降级后的等级开局
							</span>
						</div>
					</section>

					<!-- 右：库存 + 战术 + 消耗 + 头目 + 影响 + 日志 -->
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
							<div class="bo-panel p-2.5">
								<p
									class="text-[calc(14px*var(--ui-fs))] tracking-wide text-white/45">
									库存 {{ game.inventory.length }}/{{
										game.inventoryCap
									}}
								</p>
								<ul class="mt-1 flex flex-col gap-1">
									<li
										v-for="item in game.inventory"
										:key="item.uid"
										class="rounded-lg border border-white/10 bg-black/25 px-2 py-1">
										<div
											class="flex items-center justify-between gap-1">
											<span
												class="truncate text-[calc(13.5px*var(--ui-small-fs))] text-white/75">
												{{ item.name }}
											</span>
											<div class="flex shrink-0 gap-1">
												<span
													v-if="
														item.kind ===
														'opportunity'
													"
													class="px-1 text-[calc(12.5px*var(--ui-small-fs))]"
													:class="
														item.done
															? 'text-emerald-300/60'
															: 'text-amber-200/60'
													">
													{{
														item.done
															? "已完成"
															: "进行中"
													}}
												</span>
												<button
													v-else-if="
														canUseManually(item)
													"
													type="button"
													class="rounded border border-sky-300/40 px-1 text-[calc(12.5px*var(--ui-small-fs))] text-sky-200"
													@click="useItem(item.uid)">
													使用
												</button>
												<button
													type="button"
													class="grid place-items-center rounded border border-white/15 px-1 py-0.5 text-white/40 hover:text-rose-200"
													title="弃置"
													aria-label="弃置"
													@click="
														game.discardItem(
															item.uid,
														)
													">
													<svg
														viewBox="0 0 24 24"
														fill="none"
														stroke="currentColor"
														stroke-width="2"
														stroke-linecap="round"
														stroke-linejoin="round"
														class="h-3.5 w-3.5"
														aria-hidden="true">
														<path
															d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />
														<path
															d="M10 11v5M14 11v5" />
													</svg>
												</button>
											</div>
										</div>
										<p
											class="mt-1 text-[calc(12px*var(--ui-small-fs))] leading-[1.6] text-white/35">
											{{ item.text }}
										</p>
										<p
											v-if="item.kind === 'opportunity'"
											class="mt-1 border-t border-white/10 pt-1 text-[calc(12px*var(--ui-small-fs))] leading-[1.6]"
											:class="
												item.done
													? 'text-white/25'
													: 'text-emerald-200/75'
											">
											{{
												item.done
													? "已结算："
													: "完成后获得："
											}}{{ opportunityReward(item) }}
										</p>
									</li>
								</ul>
								<p
									v-if="!game.inventory.length"
									class="mt-1 text-[calc(13px*var(--ui-small-fs))] text-white/25">
									库存是空的
								</p>
							</div>

							<!-- 战术区 -->
							<div
								v-if="game.tacticArea.length"
								class="bo-panel p-2.5">
								<p
									class="text-[calc(14px*var(--ui-fs))] tracking-wide text-emerald-200/70">
									战术区 · {{ game.tacticArea.length }} 张
								</p>
								<ul class="mt-1 flex flex-col gap-1">
									<li
										v-for="no in game.tacticArea"
										:key="no"
										class="rounded-lg border border-white/10 bg-black/25 px-2 py-1">
										<p
											class="truncate text-[calc(13px*var(--ui-small-fs))] text-white/70">
											{{
												TGT_TACTICS.find(
													(t) => t.no === no,
												)?.name
											}}
										</p>
									</li>
								</ul>
							</div>

							<!-- 消耗区 -->
							<div class="bo-panel p-2.5">
								<p
									class="text-[calc(14px*var(--ui-fs))] tracking-wide text-white/45">
									消耗区 · {{ game.spent.length }} 颗
								</p>
								<div class="mt-1 flex flex-wrap gap-1">
									<span
										v-for="die in game.spent"
										:key="die.id"
										class="bo-die grid h-6 w-6 place-items-center overflow-hidden rounded"
										:style="{
											backgroundColor:
												DIE_META[die.color].bg,
										}"
										:title="`${COLOR_CN[die.color]}骰 · ${DIE_META[die.color].hits} 个命中面`">
										<img
											:src="
												dieFaceImage(die.color, 'hit')
											"
											alt=""
											class="h-6 w-6 object-cover" />
									</span>
								</div>
							</div>

							<!-- 头目 -->
							<div
								class="rounded-xl border border-rose-400/40 bg-rose-500/10 p-2.5">
								<p
									class="text-[calc(14px*var(--ui-fs))] tracking-wide text-rose-200/70">
									头目 · {{ game.scion.name }}
								</p>
								<div
									v-hover-preview="
										scionRulesImage(game.scion.no)
									"
									class="relative mt-1 overflow-hidden rounded-lg border border-rose-300/30">
									<img
										:src="scionRulesImage(game.scion.no)"
										alt=""
										class="block w-full" />
									<ZoomBadge
										@zoom="
											zoom = scionRulesImage(
												game.scion.no,
											)
										" />
								</div>
								<p
									v-if="game.scionKeptCards.length"
									class="mt-1 text-[calc(13px*var(--ui-small-fs))] text-amber-200">
									头目旁观战牌：{{
										game.scionKeptCards.length
									}}
									张
								</p>
								<p
									v-if="game.scionStore.length"
									class="mt-1 text-[calc(13px*var(--ui-small-fs))] text-fuchsia-200">
									头目上方骰子：{{ game.scionStore.length }}
									颗
								</p>
							</div>

							<!-- 头目影响牌堆 -->
							<div
								class="rounded-xl border border-amber-400/30 bg-amber-400/[0.07] p-2.5">
								<p
									class="text-[calc(14px*var(--ui-fs))] tracking-wide text-amber-200/70">
									头目影响 · {{ game.influenceCount }} 点
								</p>
								<div class="mt-1 flex flex-wrap gap-1">
									<span
										v-for="entry in influenceGroups"
										:key="entry.no"
										class="rounded bg-black/30 px-1.5 py-0.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/60"
										:title="`${entry.points} 点头目影响`">
										{{
											getConflict(entry.no)?.name ??
											entry.no
										}}
										<span class="text-amber-200/80"
											>×{{ entry.points }}</span
										>
									</span>
									<span
										v-if="!game.influenceCount"
										class="text-[calc(13px*var(--ui-small-fs))] text-white/25">
										还没有卡牌
									</span>
								</div>
							</div>
						</div>

						<!-- 日志 -->
						<div
							class="replay-scroll basis-[30%] shrink-0 overflow-y-auto rounded-xl border border-white/10 bg-black/25 p-2 lg:min-h-0">
							<p
								class="text-[calc(13px*var(--ui-small-fs))] text-white/35">
								战斗日志
							</p>
							<ul class="mt-1 flex flex-col gap-1">
								<li
									v-for="(line, index) in game.log.slice(-80)"
									:key="index"
									class="text-[calc(12.5px*var(--ui-small-fs))] leading-[1.65] text-white/50">
									{{ line }}
								</li>
							</ul>
						</div>
					</section>
				</div>

				<!-- 移动端底部工具栏：主操作区常驻，左右栏按需抽屉展开 -->
				<div class="strong-mobile-bar shrink-0">
					<button
						type="button"
						class="replay-allow bo-btn-secondary flex-1 px-3 py-2 text-[calc(14px*var(--ui-fs))]"
						:class="{ 'is-active': mobileDrawer === 'left' }"
						@click="
							mobileDrawer =
								mobileDrawer === 'left' ? null : 'left'
						">
						🎲 骰池/英雄
					</button>
					<button
						type="button"
						class="replay-allow bo-btn-secondary flex-1 px-3 py-2 text-[calc(14px*var(--ui-fs))]"
						:class="{ 'is-active': mobileDrawer === 'right' }"
						@click="
							mobileDrawer =
								mobileDrawer === 'right' ? null : 'right'
						">
						🎒 库存/日志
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
			:lines="game.log.slice(-80)" />

		<GameExitDialog
			:show="exitShow && !replayMode"
			title="退出游戏"
			subtitle="当前进度会自动保存，可随时从设置页继续。"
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

		<!-- 维拉戈「矢志不渝」：属性 +3 与招募/加强 2 颗骰子，全部由玩家点选 -->
		<div
			v-if="game.vigaroSetup"
			class="fixed inset-0 z-[70] grid place-items-center bg-black/75 px-4 backdrop-blur-[3px]">
			<div class="bo-prompt w-[min(94vw,600px)]">
				<p class="bo-prompt-eyebrow">需要决策</p>
				<template v-if="game.vigaroSetup.attrLeft > 0">
					<h2 class="bo-prompt-title">
						维拉戈「矢志不渝」属性提升
						<span class="bo-prompt-count"
							>({{ 4 - game.vigaroSetup.attrLeft }}/3)</span
						>
					</h2>
					<p class="bo-prompt-sub">游戏开始时将属性值总共 +3。</p>
					<div class="bo-prompt-options bo-prompt-options-3">
						<button
							v-for="opt in game.vigaroAttrOptions()"
							:key="opt.key"
							type="button"
							class="bo-prompt-opt"
							:class="{ 'is-selected': vigaroPick === opt.key }"
							:disabled="opt.disabled || replayMode"
							@click="vigaroPick = opt.key">
							<span class="bo-prompt-opt-label">{{
								opt.label
							}}</span>
							<span class="bo-prompt-opt-sub"
								>当前 {{ opt.value }}/{{ opt.cap }}</span
							>
						</button>
					</div>
					<div class="bo-prompt-actions">
						<button
							type="button"
							class="bo-btn-primary"
							:disabled="!vigaroPick || replayMode"
							@click="
								vigaroPick &&
								game.chooseVigaroAttr(
									vigaroPick as 'hp' | 'strategy' | 'recover',
								)
							">
							提升此属性
						</button>
					</div>
				</template>

				<template v-else-if="!game.vigaroSetup.mode">
					<h2 class="bo-prompt-title">
						维拉戈「矢志不渝」骰子强化
						<span class="bo-prompt-count"
							>({{ 3 - game.vigaroSetup.diceLeft }}/2)</span
						>
					</h2>
					<p class="bo-prompt-sub">
						选择招募 1 颗骰子或加强 1 颗骰子。
					</p>
					<div class="bo-prompt-options">
						<button
							type="button"
							class="bo-prompt-opt"
							:class="{ 'is-selected': vigaroPick === 'recruit' }"
							:disabled="
								!game.vigaroRecruitOptions().length ||
								replayMode
							"
							@click="vigaroPick = 'recruit'">
							<span class="bo-prompt-opt-label"
								>招募 1 颗最弱骰子</span
							>
							<span class="bo-prompt-opt-sub"
								>从训练场移至骰池</span
							>
						</button>
						<button
							type="button"
							class="bo-prompt-opt"
							:class="{ 'is-selected': vigaroPick === 'upgrade' }"
							:disabled="
								!game.vigaroUpgradeOptions().length ||
								replayMode
							"
							@click="vigaroPick = 'upgrade'">
							<span class="bo-prompt-opt-label"
								>加强 1 颗骰子</span
							>
							<span class="bo-prompt-opt-sub"
								>升一级换取训练场更强骰子</span
							>
						</button>
					</div>
					<div class="bo-prompt-actions">
						<button
							type="button"
							class="bo-btn-primary"
							:disabled="!vigaroPick || replayMode"
							@click="
								vigaroPick &&
								game.chooseVigaroDiceMode(
									vigaroPick as 'recruit' | 'upgrade',
								)
							">
							执行操作
						</button>
					</div>
				</template>

				<template v-else-if="game.vigaroSetup.mode === 'upgrade'">
					<h2 class="bo-prompt-title">加强 1 颗骰子</h2>
					<p class="bo-prompt-sub">
						选择 1 颗骰子升级（与训练场高一级骰子交换）。
					</p>
					<div class="bo-prompt-dice">
						<button
							v-for="die in game.vigaroUpgradeOptions()"
							:key="die.id"
							type="button"
							class="bo-prompt-die"
							:class="{ 'is-selected': vigaroPick === die.id }"
							:disabled="replayMode"
							@click="vigaroPick = die.id">
							<img
								:src="dieFaceImage(die.color, 'hit')"
								alt=""
								class="h-10 w-10" />
							<span>{{ COLOR_CN[die.color] }}色</span>
						</button>
					</div>
					<div class="bo-prompt-actions">
						<button
							type="button"
							class="bo-btn-primary"
							:disabled="!vigaroPick || replayMode"
							@click="
								vigaroPick &&
								game.chooseVigaroUpgrade(vigaroPick)
							">
							加强所选
						</button>
					</div>
				</template>

				<template v-else>
					<h2 class="bo-prompt-title">招募 1 颗骰子</h2>
					<p class="bo-prompt-sub">
						从训练场招募最弱的骰子加入骰池。
					</p>
					<div class="bo-prompt-dice">
						<button
							v-for="die in game.vigaroRecruitOptions()"
							:key="die.id"
							type="button"
							class="bo-prompt-die"
							:class="{ 'is-selected': vigaroPick === die.id }"
							:disabled="replayMode"
							@click="vigaroPick = die.id">
							<img
								:src="dieFaceImage(die.color, 'hit')"
								alt=""
								class="h-10 w-10" />
							<span>{{ COLOR_CN[die.color] }}色</span>
						</button>
					</div>
					<div class="bo-prompt-actions">
						<button
							type="button"
							class="bo-btn-primary"
							:disabled="!vigaroPick || replayMode"
							@click="
								vigaroPick &&
								game.chooseVigaroRecruit(vigaroPick)
							">
							招募此骰
						</button>
					</div>
				</template>
			</div>
		</div>
	</div>
</template>

<style scoped>
.strong-drawer-close {
	display: none;
}
@media (min-width: 1024px) {
	.strong-mobile-bar,
	.strong-mobile-mask {
		display: none;
	}
}
@media (max-width: 1023px) {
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
}
</style>
