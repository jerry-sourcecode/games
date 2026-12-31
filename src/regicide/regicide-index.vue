<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import BackHome from "@/components/BackHome.vue";
import GameExitDialog from "@/components/GameExitDialog.vue";
import { ENEMY_TOTAL, HAND_LIMIT, JESTER_ART, SUIT_META } from "./data/rules";
import { buildCardHint, type CardHint } from "./data/cardHint";
import BattleLog from "./component/BattleLog.vue";
import CardTooltip from "./component/CardTooltip.vue";
import EnemyPanel from "./component/EnemyPanel.vue";
import GameModal from "./component/GameModal.vue";
import HandArea from "./component/HandArea.vue";
import RegicideCard from "./component/RegicideCard.vue";
import type { Card } from "./game/types";
import { useRegicideGame } from "./game/regicideStore";

const emit = defineEmits<{ exit: [] }>();

/** 回放模式：局面由回放引擎驱动，锁交互、不写存档、不弹结算 */
const props = withDefaults(defineProps<{ replayMode?: boolean }>(), {
	replayMode: false,
});

const game = useRegicideGame();

const discardShow = ref(false);
const logShow = ref(false);
/** 开局设置页：先选继续存档或开新局 */
const setupMode = ref(true);
const resumable = ref(false);
const exitShow = ref(false);
/** 结算弹窗里是否已点过「保存本局回放」 */
const saveReplayDone = ref(false);

function refreshResume() {
	resumable.value = game.hasSave();
}

onMounted(refreshResume);

function startNewGame() {
	saveReplayDone.value = false;
	game.newGame();
	setupMode.value = false;
}

function continueGame() {
	if (!game.load()) {
		refreshResume();
		return;
	}
	setupMode.value = false;
}

/** 退出弹窗：返回设置页（保留存档） */
function backToSetup() {
	exitShow.value = false;
	refreshResume();
	tip.value = null;
	setupMode.value = true;
}

/** 退出弹窗：返回游戏主页（玩法介绍） */
function goHome() {
	exitShow.value = false;
	emit("exit");
}

/** 结算 / 设置页：返回游戏主页（先收浮层并复位局面，避免常驻组件的弹窗残留） */
function leaveToHome() {
	tip.value = null;
	discardShow.value = false;
	logShow.value = false;
	exitShow.value = false;
	saveReplayDone.value = false;
	game.resetToSetup();
	refreshResume();
	setupMode.value = true;
	emit("exit");
}

/** 供外层在组件常驻复用时复位到开局设置页 */
function resetToSetup() {
	exitShow.value = false;
	discardShow.value = false;
	logShow.value = false;
	tip.value = null;
	refreshResume();
	setupMode.value = true;
}

/** 结算弹窗里点「保存本局回放」：战绩已自动记录，这里只补写回放数据 */
function saveReplay() {
	if (game.saveReplayToLastRecord()) saveReplayDone.value = true;
}

interface TipAnchor {
	left: number;
	top: number;
	bottom: number;
	width: number;
}
const tip = ref<{ hint: CardHint; anchor: TipAnchor } | null>(null);

function toAnchor(rect: DOMRect): TipAnchor {
	return {
		left: rect.left,
		top: rect.top,
		bottom: rect.bottom,
		width: rect.width,
	};
}

/** 手牌：带上当前敌人与手牌组合信息 */
function onCardHint(card: Card, rect: DOMRect) {
	tip.value = {
		hint: buildCardHint(card, { enemy: game.enemy, hand: game.hand }),
		anchor: toAnchor(rect),
	};
}

/** 弃牌堆：只介绍牌本身 */
function onDiscardHint(card: Card, rect: DOMRect) {
	tip.value = { hint: buildCardHint(card), anchor: toAnchor(rect) };
}

// 出牌/换阶段后，卡牌可能已经不在指针下方，收起气泡
watch(
	() => [game.phase, game.hand.length, game.enemy?.card.id],
	() => {
		tip.value = null;
	},
);

const resultShow = computed(
	() => !props.replayMode && (game.phase === "won" || game.phase === "lost"),
);
const isDefend = computed(() => game.phase === "defend");

// 组件常驻（v-show）后 onMounted 只跑一次：进出回放改由 prop 驱动
watch(
	() => props.replayMode,
	(active) => {
		tip.value = null;
		discardShow.value = false;
		logShow.value = false;
		exitShow.value = false;
		if (active) {
			setupMode.value = false;
		} else {
			// 退出回放：复位到设置页，避免残留的终局局面影响下一局
			refreshResume();
			setupMode.value = true;
		}
	},
);

defineExpose({ resetToSetup });

const handSelected = computed(() =>
	isDefend.value ? game.defenseSelected : game.selected,
);
const handTone = computed(() => (isDefend.value ? "defend" : "attack"));
const handInteractive = computed(() => game.phase === "play" || isDefend.value);

function onPick(id: string) {
	if (game.phase === "play") game.toggleCard(id);
	else if (isDefend.value) game.toggleDefenseCard(id);
}

/* ---------- 预览 ---------- */

const blockedText = computed(() =>
	game.preview.blocked
		.map((suit) => `${SUIT_META[suit].symbol} ${SUIT_META[suit].power}`)
		.join("、"),
);

const hint = computed(() => {
	const preview = game.preview;
	if (!preview.cards.length) {
		return "";
	}
	if (!preview.legal) return preview.reason ?? "";
	const parts: string[] = [];
	if (preview.doubled) parts.push(`♣ 暴击 → ${preview.damage}`);
	if (preview.draw > 0) parts.push(`♦ 招募 ${preview.draw} 张`);
	if (preview.recycle > 0) parts.push(`♥ 治疗 ${preview.recycle} 张`);
	if (preview.shield > 0) parts.push(`♠ 防御 ${preview.shield} 点攻击`);
	if (preview.blocked.length > 0)
		parts.push(`${blockedText.value} 效果被压制`);
	return parts.length > 0 ? parts.join("；") : "这手牌不会触发任何花色效果";
});

const killKind = computed(() => {
	const hp = game.enemy?.hp ?? 0;
	const damage = game.preview.damage;
	if (damage <= 0) return null;
	if (damage === hp) return "convert";
	if (damage > hp) return "kill";
	return null;
});

/* ---------- 弃牌堆 ---------- */

const SUIT_ORDER = ["spade", "heart", "diamond", "club"];

const sortedDiscard = computed(() =>
	[...game.discard].sort(
		(a, b) =>
			SUIT_ORDER.indexOf(a.suit) - SUIT_ORDER.indexOf(b.suit) ||
			b.value - a.value,
	),
);

/* ---------- 操作 ---------- */

function restart() {
	saveReplayDone.value = false;
	game.newGame();
}

const GRADE_META = {
	gold: { label: "金牌胜利", color: "#fbbf24", text: "整局未翻小丑" },
	silver: { label: "银牌胜利", color: "#cbd5e1", text: "翻过 1 张小丑" },
	bronze: { label: "铜牌胜利", color: "#d97706", text: "两张小丑都用掉了" },
} as const;
</script>

<template>
	<div
		class="relative flex min-h-dvh flex-col overflow-hidden lg:h-dvh"
		:class="replayMode ? 'pointer-events-none' : ''">
		<div class="pointer-events-none absolute inset-0">
			<div
				class="absolute -top-40 left-1/2 h-[520px] w-[820px] -translate-x-1/2 rounded-full bg-violet-600/12 blur-[130px]" />
			<div class="absolute inset-0 bg-grid-fade" />
		</div>

		<!-- 开局设置 -->
		<div
			v-if="setupMode && !replayMode"
			class="relative mx-auto flex w-full max-w-[720px] flex-1 flex-col justify-center px-4 py-8 sm:px-6">
			<div
				class="rounded-3xl border border-white/10 bg-white/[0.03] p-5 sm:p-6">
				<p
					class="text-[calc(12px*var(--ui-small-fs))] tracking-[0.2em] text-violet-200/60">
					弑君者
				</p>
				<h1
					class="mt-1 text-[calc(22px*var(--ui-fs))] font-semibold text-white">
					准备开局
				</h1>
				<p
					class="mt-1.5 text-[calc(13px*var(--ui-small-fs))] leading-6 text-white/45">
					单人挑战十二名王室成员：用花色效果削减他们的生命，撑到王座倒下。
				</p>

				<div
					v-if="resumable"
					class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/30 bg-amber-300/[0.07] px-3.5 py-2.5">
					<div>
						<p
							class="text-[calc(13.5px*var(--ui-small-fs))] font-medium text-amber-100">
							有一局未完成的存档
						</p>
						<p
							class="mt-0.5 text-[calc(11.5px*var(--ui-small-fs))] text-white/40">
							可以继续上次的挑战，或直接开始新的一局。
						</p>
					</div>
					<button
						type="button"
						class="rounded-full bg-amber-300 px-4 py-1.5 text-[calc(13px*var(--ui-small-fs))] font-semibold text-[#14060f] transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
						@click="continueGame">
						继续游戏
					</button>
				</div>

				<div class="mt-4 flex flex-wrap items-center gap-2">
					<button
						type="button"
						class="rounded-full bg-violet-400 px-5 py-2 text-[calc(14px*var(--ui-fs))] font-semibold text-[#10051c] transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
						@click="startNewGame">
						开始游戏
					</button>
					<button
						type="button"
						class="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-[calc(13px*var(--ui-small-fs))] text-white/55 transition-colors hover:border-white/25 hover:text-white focus-visible:outline-none"
						@click="leaveToHome">
						返回游戏主页
					</button>
				</div>
			</div>
		</div>

		<div
			v-else
			class="relative mx-auto flex w-full max-w-[1180px] min-h-0 flex-1 flex-col gap-2.5 px-3 py-3 sm:px-5 sm:py-4">
			<header class="flex items-center justify-between gap-2">
				<BackHome />

				<div class="flex items-center gap-1.5">
					<button
						type="button"
						class="pointer-events-auto cursor-pointer rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[calc(12px*var(--ui-small-fs))] text-white/45 transition-colors tabular-nums hover:border-white/25 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
						title="查看弃牌堆（只读，不影响回放进度）"
						@click="discardShow = true">
						弃牌 {{ game.discard.length }}
					</button>
					<button
						type="button"
						class="pointer-events-auto cursor-pointer rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[calc(12px*var(--ui-small-fs))] text-white/45 transition-colors hover:border-white/25 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none lg:hidden"
						@click="logShow = true">
						战报
					</button>
					<button
						type="button"
						class="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[calc(12px*var(--ui-small-fs))] text-white/45 transition-colors hover:border-rose-400/40 hover:text-rose-200 focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
						@click="exitShow = true">
						退出
					</button>
				</div>
			</header>

			<div
				class="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,1fr)_300px] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden">
				<section class="flex min-h-0 flex-col gap-2.5">
					<EnemyPanel
						v-if="game.enemy"
						:enemy="game.enemy"
						:shield="game.shield"
						:defeated="game.defeated.length" />

					<!-- 小丑 -->
					<div
						class="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.025] px-2.5 py-2">
						<div class="flex shrink-0 gap-1.5">
							<div
								v-for="(art, index) in JESTER_ART"
								:key="art"
								class="jester relative w-[34px] overflow-hidden rounded-[6px] border transition-all duration-300 sm:w-[40px]"
								:class="
									index < game.flips
										? 'border-amber-300/40 opacity-100'
										: 'rotate-180 border-white/10 opacity-25 grayscale'
								"
								:title="
									index < game.flips
										? '可用的小丑'
										: '已翻出的小丑'
								">
								<img
									:src="art"
									alt="小丑"
									class="block aspect-[410/574] w-full object-cover"
									draggable="false" />
							</div>
						</div>

						<p
							class="min-w-0 flex-1 text-[calc(11.5px*var(--ui-small-fs))] leading-5 text-white/35">
							<b class="font-medium text-amber-200/80"
								>弃掉手牌重抽 {{ HAND_LIMIT }} 张</b
							>
						</p>

						<button
							type="button"
							class="shrink-0 rounded-full px-3 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] font-semibold transition-transform duration-200 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
							:class="
								game.canFlip
									? 'bg-amber-300 text-[#14060f] hover:-translate-y-0.5'
									: 'cursor-not-allowed bg-white/10 text-white/30'
							"
							:disabled="!game.canFlip"
							@click="game.flipJester()">
							使用小丑
						</button>
					</div>

					<div class="mt-auto flex flex-col gap-2">
						<!-- 出牌 / 抵挡操作栏 -->
						<div
							class="rounded-2xl border px-3 py-2.5 transition-colors"
							:class="
								isDefend
									? 'border-rose-400/30 bg-rose-500/[0.07]'
									: 'border-white/10 bg-white/[0.025]'
							">
							<div
								v-if="!isDefend"
								class="flex items-center justify-between gap-3">
								<div class="min-w-0">
									<div
										class="flex flex-wrap items-center gap-1.5">
										<span
											class="rounded-md bg-white/10 px-2 py-0.5 text-[calc(12.5px*var(--ui-small-fs))] font-semibold text-white/85 tabular-nums">
											攻击 {{ game.preview.total }}
										</span>
										<span
											v-if="game.preview.cards.length"
											class="rounded-md bg-white/[0.06] px-2 py-0.5 text-[calc(12.5px*var(--ui-small-fs))] font-semibold tabular-nums"
											:class="
												game.preview.doubled
													? 'text-emerald-300'
													: 'text-white/70'
											">
											伤害 {{ game.preview.damage }}
										</span>
										<span
											v-if="game.preview.draw > 0"
											class="rounded-md border border-amber-400/30 bg-amber-500/10 px-2 py-0.5 text-[calc(12px*var(--ui-small-fs))] text-amber-200/85 tabular-nums">
											♦ 招募 {{ game.preview.draw }}
										</span>
										<span
											v-if="game.preview.recycle > 0"
											class="rounded-md border border-rose-400/30 bg-rose-500/10 px-2 py-0.5 text-[calc(12px*var(--ui-small-fs))] text-rose-200/85 tabular-nums">
											♥ 治疗 {{ game.preview.recycle }}
										</span>
										<span
											v-if="game.preview.shield > 0"
											class="rounded-md border border-indigo-400/30 bg-indigo-500/10 px-2 py-0.5 text-[calc(12px*var(--ui-small-fs))] text-indigo-200/85 tabular-nums">
											♠ 防御 {{ game.preview.shield }}
										</span>
										<span
											v-if="killKind === 'convert'"
											class="rounded-md border border-amber-300/40 bg-amber-400/15 px-2 py-0.5 text-[calc(12px*var(--ui-small-fs))] font-medium text-amber-200">
											刚好击溃 · 感化
										</span>
										<span
											v-else-if="killKind === 'kill'"
											class="rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[calc(12px*var(--ui-small-fs))] font-medium text-emerald-200">
											可击破
										</span>
									</div>
									<p
										class="mt-1.5 text-[calc(12px*var(--ui-small-fs))] leading-6 text-white/35">
										{{ hint }}
									</p>
								</div>

								<div class="flex shrink-0 items-center gap-1.5">
									<button
										v-if="game.selected.length"
										type="button"
										class="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/50 transition-colors hover:border-white/25 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
										@click="game.clearSelection()">
										清空
									</button>
									<button
										type="button"
										class="rounded-full px-4 py-1.5 text-[calc(13.5px*var(--ui-small-fs))] font-semibold text-[#14060f] transition-transform duration-200 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
										:class="
											game.preview.legal
												? 'bg-amber-300 hover:-translate-y-0.5'
												: 'cursor-not-allowed bg-white/15 text-white/40'
										"
										:disabled="!game.preview.legal"
										@click="game.confirmPlay()">
										出牌
									</button>
								</div>
							</div>

							<div
								v-else
								class="flex items-center justify-between gap-3">
								<div class="min-w-0">
									<p
										class="text-[calc(13px*var(--ui-small-fs))] font-medium text-rose-200/90">
										{{ game.bossName }} 反击
										{{ game.required }} 点
									</p>
									<p
										class="mt-1 text-[calc(12px*var(--ui-small-fs))] text-white/40 tabular-nums">
										已选 {{ game.defenseValue }} 点<template
											v-if="game.defenseShort > 0"
											>，还需
											{{ game.defenseShort }} 点</template
										><template v-else>，可以抵挡</template>
									</p>
								</div>
								<div class="flex shrink-0 items-center gap-1.5">
									<button
										v-if="game.defenseSelected.length"
										type="button"
										class="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/50 transition-colors hover:border-white/25 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
										@click="game.clearDefense()">
										清空
									</button>
									<button
										type="button"
										class="rounded-full px-4 py-1.5 text-[calc(13.5px*var(--ui-small-fs))] font-semibold transition-transform duration-200 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
										:class="
											game.defenseReady
												? 'bg-rose-400 text-[#1c0509] hover:-translate-y-0.5'
												: 'cursor-not-allowed bg-white/15 text-white/40'
										"
										:disabled="!game.defenseReady"
										@click="game.confirmDefense()">
										抵挡
									</button>
								</div>
							</div>
						</div>

						<HandArea
							:cards="game.sortedHand"
							:selected="handSelected"
							:tone="handTone"
							:interactive="handInteractive"
							:empty-text="
								game.mustFlip
									? '手牌已空，使用一张小丑重置手牌'
									: '手牌已空'
							"
							@pick="onPick"
							@hint="onCardHint"
							@hintend="tip = null" />
					</div>
				</section>

				<BattleLog class="hidden min-h-0 lg:flex" :entries="game.log" />
			</div>
		</div>

		<!-- 弃牌堆 -->
		<GameModal
			v-model:show="discardShow"
			title="弃牌堆"
			:subtitle="`共 ${game.discard.length} 张，使用红桃的招募技能可以把这里的牌洗回摸牌堆底部`"
			max-width="640px">
			<div class="max-h-[60vh] overflow-y-auto pr-1">
				<div
					v-if="!sortedDiscard.length"
					class="py-6 text-center text-[calc(13px*var(--ui-small-fs))] text-white/30">
					弃牌堆是空的
				</div>
				<div v-else class="flex flex-wrap gap-1.5">
					<div
						v-for="card in sortedDiscard"
						:key="card.id"
						class="w-[52px]">
						<RegicideCard
							:card="card"
							:interactive="false"
							@hint="onDiscardHint"
							@hintend="tip = null" />
					</div>
				</div>
			</div>
		</GameModal>

		<!-- 战报（移动端） -->
		<GameModal v-model:show="logShow" title="战报" max-width="560px">
			<BattleLog class="max-h-[64vh]" :entries="game.log" />
		</GameModal>

		<!-- 结算 -->
		<GameModal
			:show="resultShow"
			:closable="false"
			:title="game.phase === 'won' ? '弑君成功' : '义军覆灭'"
			:subtitle="
				game.phase === 'won'
					? '十二名皇室成员全部倒下，你成为了真正的弑君者。'
					: '手牌不足以抵挡反击，这支孤军倒在了王座之前。'
			"
			max-width="460px">
			<div
				v-if="game.phase === 'won'"
				class="mb-3 flex items-center gap-2.5 rounded-2xl border px-3 py-2.5"
				:style="{
					borderColor: `${GRADE_META[game.grade].color}55`,
					background: `${GRADE_META[game.grade].color}14`,
				}">
				<span
					class="grid h-9 w-9 place-items-center rounded-full text-base"
					:style="{
						background: `${GRADE_META[game.grade].color}22`,
						color: GRADE_META[game.grade].color,
					}">
					★
				</span>
				<div>
					<p
						class="text-[calc(14px*var(--ui-fs))] font-semibold"
						:style="{ color: GRADE_META[game.grade].color }">
						{{ GRADE_META[game.grade].label }}
					</p>
					<p class="text-[calc(12px*var(--ui-small-fs))] text-white/40">
						{{ GRADE_META[game.grade].text }}
					</p>
				</div>
			</div>

			<div class="grid grid-cols-3 gap-2">
				<div
					class="rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-center">
					<p
						class="text-[calc(11px*var(--ui-small-fs))] tracking-[0.16em] text-white/30">
						回合
					</p>
					<p
						class="mt-1 text-lg font-semibold text-white tabular-nums">
						{{ game.turn }}
					</p>
				</div>
				<div
					class="rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-center">
					<p
						class="text-[calc(11px*var(--ui-small-fs))] tracking-[0.16em] text-white/30">
						击败
					</p>
					<p
						class="mt-1 text-lg font-semibold text-white tabular-nums">
						{{ game.defeated.length - game.converted }}/{{
							ENEMY_TOTAL
						}}
					</p>
				</div>
				<div
					class="rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-center">
					<p
						class="text-[calc(11px*var(--ui-small-fs))] tracking-[0.16em] text-white/30">
						感化
					</p>
					<p
						class="mt-1 text-lg font-semibold text-white tabular-nums">
						{{ game.converted }}
					</p>
				</div>
			</div>

			<div class="mt-4 flex items-center justify-between gap-2">
				<button
					v-if="
						game.lastRecord &&
						game.actions.length &&
						!saveReplayDone
					"
					type="button"
					class="rounded-full border border-violet-300/30 bg-violet-400/10 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-violet-200 transition-colors hover:bg-violet-400/20"
					@click="saveReplay">
					保存本局回放
				</button>
				<span
					v-else-if="saveReplayDone"
					class="text-[calc(12px*var(--ui-small-fs))] text-violet-300/60">
					回放已保存
				</span>
				<span v-else />
				<div class="flex flex-wrap items-center justify-end gap-2">
					<button
						type="button"
						class="rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-[calc(13px*var(--ui-small-fs))] text-white/55 transition-colors hover:border-white/25 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
						@click="leaveToHome">
						返回游戏主页
					</button>
					<button
						type="button"
						class="rounded-full bg-amber-300 px-4 py-1.5 text-[calc(13.5px*var(--ui-small-fs))] font-semibold text-[#14060f] transition-transform duration-200 hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
						@click="restart">
						再来一局
					</button>
				</div>
			</div>
		</GameModal>

		<!-- 退出确认 -->
		<GameExitDialog
			:show="exitShow"
			title="退出游戏"
			subtitle="当前进度会自动保存，可随时在设置页继续。"
			@cancel="exitShow = false"
			@setup="backToSetup"
			@home="goHome" />

		<CardTooltip
			:hint="tip?.hint ?? null"
			:anchor="tip?.anchor ?? null"
			@close="tip = null" />
	</div>
</template>
