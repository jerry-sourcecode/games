<script setup lang="ts">
import {
	computed,
	nextTick,
	onBeforeUnmount,
	onMounted,
	ref,
	watch,
} from "vue";
import { useMessage } from "naive-ui";
import { wait } from "@/utils/utils";
import BackHome from "@/components/BackHome.vue";
import ZoomBadge from "@/strong/component/zoom-badge.vue";
import {
	ADVANCED_LOCATION_CHOICES,
	AI_PERSONAS,
	PLAN_TYPE_META,
	aiDef,
	aiPriorityText,
	locationDef,
	planDef,
	type AiId,
} from "./data/cards";
import {
	DIFFICULTIES,
	builderCost,
	cardPoints,
	findDifficulty,
	recycleGain,
	supplierCost,
} from "./game/rules";
import type { DifficultyId } from "./game/types";
import { useMintGame } from "./game/store";
import type { CardInstance, PlaceChoices } from "./game/types";
import { closeZoom, openZoom, zoomImage } from "./game/zoom";
import MintAiPanel from "./component/MintAiPanel.vue";
import MintAmount from "./component/MintAmount.vue";
import MintLocationCard from "./component/MintLocationCard.vue";
import GameExitDialog from "@/components/GameExitDialog.vue";
import MintLog from "./component/MintLog.vue";
import MintModal from "./component/MintModal.vue";
import MintPlanCard from "./component/MintPlanCard.vue";
import MintPlayerPanel from "./component/MintPlayerPanel.vue";
import MintText from "./component/MintText.vue";
import MintToken from "./component/MintToken.vue";

const emit = defineEmits<{ exit: [] }>();

/** 回放模式：局面由回放引擎驱动，锁交互、不写存档、不弹结算 */
const props = withDefaults(defineProps<{ replayMode?: boolean }>(), {
	replayMode: false,
});

const game = useMintGame();
const message = useMessage();

/** 结算弹窗里是否已点过「保存本局回放」 */
const saveReplayDone = ref(false);

/** 结算弹窗里点「保存本局回放」：战绩已自动记录，这里只补写回放数据 */
function saveReplay() {
	if (game.saveReplayToLastRecord()) saveReplayDone.value = true;
}

type SetupPersona = AiId | "random";
type SetupAdvanced = number | null | "random";

const setupPersona = ref<SetupPersona>("rachael");
const setupAdvanced = ref<SetupAdvanced>(null);
const setupDifficulty = ref<DifficultyId>("normal");
const advancedOptions = ADVANCED_LOCATION_CHOICES.map((no) => locationDef(no));
const canResume = ref(false);

/** 当前对局的难度（界面顶部展示用） */
const difficultyDef = computed(() => findDifficulty(game.state.difficulty));
const selectedDifficulty = computed(() =>
	findDifficulty(setupDifficulty.value),
);

/** 难度预览：AI 实际开局薄荷（始终按人格起始值，不随难度变化） */
function difficultyAiMints(): string {
	const persona =
		setupPersona.value === "random"
			? null
			: aiDef(setupPersona.value as AiId);
	if (!persona) return "按人格";
	if (persona.mints === null) return "∞";
	return `${persona.mints}`;
}

onMounted(() => {
	canResume.value = game.hasSave();
});

const actionNo = ref<number | null>(null);
const actionShow = computed({
	get: () => actionNo.value !== null,
	set: (value: boolean) => {
		if (!value) actionNo.value = null;
	},
});
const pickCard = ref<string | null>(null);
const pickOwn = ref<string | null>(null);
const pickSupply = ref<string | null>(null);
const pickTarget = ref<number | null>(null);
const tempCard = ref<string | null>(null);
const tempOwn = ref<string | null>(null);
const tempSupply = ref<string | null>(null);

const logShow = ref(false);
const exitShow = ref(false);
/** 移动端底部抽屉：left 玩家/供应，right 对手/日志 */
const mobileDrawer = ref<"left" | "right" | null>(null);
const inspect = ref<{
	card: CardInstance;
	owner: "player" | "ai";
} | null>(null);
const inspectShow = computed({
	get: () => inspect.value !== null,
	set: (value: boolean) => {
		if (!value) inspect.value = null;
	},
});
const aiThinking = ref(false);

const actionLoc = computed(() =>
	actionNo.value === null
		? null
		: (game.findLocation(actionNo.value) ?? null),
);
const actionDef = computed(() =>
	actionLoc.value ? locationDef(actionLoc.value.no) : null,
);

const choices = computed<PlaceChoices>(() => {
	const no = actionNo.value;
	if (no === 3 || no === 4 || no === 10) {
		return { cardUid: pickCard.value ?? undefined };
	}
	if (no === 9) {
		return {
			ownUid: pickOwn.value ?? undefined,
			supplyUid: pickSupply.value ?? undefined,
		};
	}
	if (no === 8) {
		return {
			target: pickTarget.value ?? undefined,
			tempCardUid: tempCard.value ?? undefined,
			tempOwnUid: tempOwn.value ?? undefined,
			tempSupplyUid: tempSupply.value ?? undefined,
		};
	}
	return {};
});

const actionCheck = computed(() =>
	actionNo.value === null
		? null
		: game.checkPlace(actionNo.value, choices.value),
);
const quote = computed(() =>
	actionNo.value === null ? null : game.quote(actionNo.value, choices.value),
);
const canConfirm = computed(() => quote.value !== null && !aiThinking.value);

const supplyCards = computed(() => game.state.supply);
const playerCards = computed(() => game.state.player.cards);
const playerPlans = computed(() => game.playerPlans);
const playerBuilt = computed(() =>
	game.state.player.cards.filter((card) => card.built),
);
const tempTargets = computed(() => game.occupiedTargets);
const tempTargetDef = computed(() =>
	pickTarget.value === null ? null : locationDef(pickTarget.value),
);
const tempNeedsCard = computed(
	() =>
		pickTarget.value === 3 ||
		pickTarget.value === 4 ||
		pickTarget.value === 10,
);
const tempNeedsSwap = computed(() => pickTarget.value === 9);
const tempCardOptions = computed(() =>
	pickTarget.value === 3 ? supplyCards.value : playerPlans.value,
);

const inspectCards = computed(() =>
	inspect.value?.owner === "ai"
		? game.state.ai.cards
		: game.state.player.cards,
);
const inspectPoints = computed(() =>
	inspect.value ? cardPoints(inspect.value.card, inspectCards.value) : 0,
);
const inspectScoreText = computed(() => {
	if (!inspect.value) return "";
	const def = planDef(inspect.value.card.no);
	const current = inspect.value.card.built
		? `（当前 ${inspectPoints.value} 分）`
		: "";
	switch (def.scoreKind) {
		case "buildings":
			return `每有一栋自己的建筑 1 分${current}`;
		case "plans":
			return `玩家区域中每张计划卡 2 分${current}`;
		case "culture":
			return `每有一栋【文化】建筑 1 分${current}`;
		case "gallery":
			return `等于此卡上的薄荷数${current}`;
		case "landfill":
			return `基础 ${def.points} 分 + 最低【文化】建筑分数${current}`;
		default:
			return def.points > 0 ? `${def.points} 分` : "无得分";
	}
});

const statusText = computed(() => {
	if (game.state.phase === "ended") return "对局已经结束";
	if (game.state.phase === "setup") return "选择对手后开始";
	if (aiThinking.value) return `${game.persona.name} 正在行动…`;
	if (game.state.playerSkippedRound)
		return `你已跳过本轮，${game.persona.name} 行动结束后进入下一轮`;
	if (game.state.playerPassed)
		return `你已跳过，等待 ${game.persona.name} 行动后轮到你`;
	if (game.state.turn === "ai") return `${game.persona.name} 的回合`;
	return "轮到你：选择地点放置工人，或跳过";
});

function resetChoices() {
	pickCard.value = null;
	pickOwn.value = null;
	pickSupply.value = null;
	pickTarget.value = null;
	tempCard.value = null;
	tempOwn.value = null;
	tempSupply.value = null;
}

function openAction(no: number) {
	if (props.replayMode) return;
	if (aiThinking.value) return;
	if (game.state.phase === "ended") return;
	resetChoices();
	actionNo.value = no;
}

function confirmAction() {
	if (actionNo.value === null) return;
	const result = game.place(actionNo.value, choices.value);
	if (!result.ok) {
		message.error(result.error ?? "无法在该地点放置");
		return;
	}
	actionNo.value = null;
}

function doPass() {
	if (props.replayMode) return;
	if (!game.canAct) return;
	game.pass();
}

function doSkipRound() {
	if (props.replayMode) return;
	if (!game.canAct) return;
	game.skipRound();
}

function doRestart() {
	closeZoom();
	saveReplayDone.value = false;
	game.restart();
	actionNo.value = null;
}

/** 退出弹窗：返回设置页（保留存档，可继续游戏） */
function backToSetup() {
	exitShow.value = false;
	closeZoom();
	actionNo.value = null;
	game.resetToSetup();
	canResume.value = game.hasSave();
}

/** 退出弹窗：返回游戏主页（玩法介绍） */
function goHome() {
	exitShow.value = false;
	emit("exit");
}

/** 结算弹窗：返回游戏主页，同时收起弹窗并清空已结束的局面 */
function leaveToHome() {
	closeZoom();
	actionNo.value = null;
	inspect.value = null;
	exitShow.value = false;
	logShow.value = false;
	game.resetToSetup();
	emit("exit");
}

function pickRandom<T>(items: readonly T[]): T {
	return items[Math.floor(Math.random() * items.length)] ?? items[0]!;
}

function startNewGame() {
	const rolledAi =
		setupPersona.value === "random" ? pickRandom(AI_PERSONAS) : null;
	const rolledAdvanced =
		setupAdvanced.value === "random"
			? pickRandom(ADVANCED_LOCATION_CHOICES)
			: null;
	const personaId = rolledAi?.id ?? (setupPersona.value as AiId);
	const advancedNo = rolledAdvanced ?? (setupAdvanced.value as number | null);

	closeZoom();
	saveReplayDone.value = false;
	game.newGame(personaId, advancedNo, setupDifficulty.value);

	const parts: string[] = [];
	if (rolledAi) parts.push(`对手 ${aiDef(personaId).name}`);
	if (rolledAdvanced !== null) {
		parts.push(`高级地点 ${locationDef(rolledAdvanced).name}`);
	}
	if (parts.length) message.success(`随机结果：${parts.join(" · ")}`);
}

function resumeGame() {
	closeZoom();
	canResume.value = game.load();
}

function openInspect(card: CardInstance) {
	const owner = game.state.player.cards.some((item) => item.uid === card.uid)
		? "player"
		: "ai";
	inspect.value = { card, owner };
}

function supplierCostOf(card: CardInstance) {
	return supplierCost(card.no, game.state.player.cards);
}

function recycleGainOf(card: CardInstance) {
	return recycleGain(card);
}

function cardPointsOf(card: CardInstance, cards: CardInstance[]) {
	return cardPoints(card, cards);
}

/** AI 行动前 / 行动后的停顿（毫秒）：先让玩家看清轮到 AI，再让玩家看清 AI 刚做了什么 */
const AI_BEFORE_MS = 520;
const AI_AFTER_MS = 660;

let aiToken = 0;
async function runAiLoop() {
	if (props.replayMode) return;
	if (aiThinking.value) return;
	// 新一轮全屏过场期间先按住 AI，过场结束后由 dismissRoundCurtain 接力
	if (roundCurtain.value) return;
	if (
		game.state.phase !== "development" ||
		game.state.turn !== "ai" ||
		game.state.aiPassed
	) {
		return;
	}
	const token = ++aiToken;
	aiThinking.value = true;
	try {
		// 行动前暂停
		await wait(AI_BEFORE_MS);
		if (token !== aiToken) return;
		if (
			game.state.phase !== "development" ||
			game.state.turn !== "ai" ||
			game.state.aiPassed
		) {
			return;
		}
		game.aiTakeTurn();
		await nextTick();
		if (token !== aiToken) return;
		// 行动后暂停：让玩家看清 AI 的落子与日志变化，再交还操作权
		await wait(AI_AFTER_MS);
	} finally {
		if (token === aiToken) {
			aiThinking.value = false;
			// 这一手也可能直接触发本轮结束（如双方都跳过 → 维护 → 新一轮仍由 AI 先手）：
			// watch 在 aiThinking 为 true 时不会重复启动循环，这里补一次接力
			if (
				!props.replayMode &&
				!roundCurtain.value &&
				game.state.phase === "development" &&
				game.state.turn === "ai" &&
				!game.state.aiPassed
			) {
				void runAiLoop();
			}
		}
	}
}

/* ---------- 新一轮全屏过场动画（点击任意处继续，不自动收起） ---------- */
const roundCurtain = ref<{
	id: number;
	round: number;
	firstPlayer: "player" | "ai";
} | null>(null);

function clearRoundCurtain() {
	roundCurtain.value = null;
}

function dismissRoundCurtain() {
	const wasShowing = roundCurtain.value !== null;
	clearRoundCurtain();
	if (wasShowing && !props.replayMode) void runAiLoop();
}

// game.roundIntro 只在真正开启新一轮时写入（读档 / 回放重建不写入）
// 组件常驻（v-show）时 props.replayMode 切回对局可能残留旧通知，按 id 与回放态过滤
watch(
	() => game.roundIntro?.id ?? null,
	() => {
		const intro = game.roundIntro;
		if (!intro || props.replayMode) {
			clearRoundCurtain();
			return;
		}
		roundCurtain.value = {
			id: intro.id,
			round: intro.round,
			firstPlayer: intro.firstPlayer,
		};
	},
	{ immediate: true },
);

watch(
	() => [
		game.state.phase,
		game.state.turn,
		game.state.aiPassed,
		game.state.round,
		game.state.startedAt,
	],
	() => {
		if (props.replayMode) return;
		void runAiLoop();
	},
	{ immediate: true },
);

// 组件常驻（v-show）后内部 UI 状态需要随进出对局 / 回放手动复位
watch(
	() => props.replayMode,
	(active) => {
		aiToken += 1;
		aiThinking.value = false;
		clearRoundCurtain();
		actionNo.value = null;
		inspect.value = null;
		exitShow.value = false;
		logShow.value = false;
		closeZoom();
		if (active) {
			// 进入回放：等待 view 的 rebuildReplay 驱动画面
		}
	},
);

watch(
	() => game.state.phase,
	(phase) => {
		if (phase === "ended") {
			actionNo.value = null;
			aiThinking.value = false;
			aiToken += 1;
		}
		if (phase === "setup") {
			// 回到设置页（退出对局 / 返回设置 / 下一局开始前）：清掉上一局留下的弹窗与选择
			clearRoundCurtain();
			actionNo.value = null;
			inspect.value = null;
			exitShow.value = false;
			logShow.value = false;
			aiThinking.value = false;
			aiToken += 1;
			closeZoom();
		}
	},
);

onBeforeUnmount(() => {
	aiToken += 1;
	aiThinking.value = false;
	clearRoundCurtain();
	closeZoom();
});
</script>

<template>
	<div
		class="relative flex h-dvh flex-col overflow-hidden"
		:class="replayMode ? 'pointer-events-none' : ''">
		<div class="pointer-events-none absolute inset-0">
			<div
				class="absolute -top-40 left-1/2 h-[560px] w-[900px] -translate-x-1/2 rounded-full bg-emerald-500/12 blur-[130px]" />
			<div class="absolute inset-0 bg-grid-fade" />
		</div>

		<!-- 开局设置 -->
		<div
			v-if="game.state.phase === 'setup'"
			class="relative mx-auto flex h-dvh w-full max-w-5xl flex-col gap-4 overflow-y-auto px-4 py-4 [&>*]:shrink-0 sm:px-6">
			<header class="flex items-center justify-between gap-3">
				<BackHome />
				<div class="flex items-center gap-2">
					<button
						type="button"
						class="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[calc(12.5px*var(--ui-small-fs))] text-white/45 transition-colors hover:border-white/25 hover:text-white focus-visible:outline-none"
						@click="emit('exit')">
						返回游戏主页
					</button>
				</div>
			</header>

			<section>
				<h1
					class="text-[calc(23.5px*var(--ui-fs))] font-semibold tracking-tight text-white">
					薄荷工厂
				</h1>
				<p
					class="mt-1 max-w-2xl text-[calc(14px*var(--ui-fs))] leading-6 text-white/45">
					选择一位 AI 对手。
				</p>
			</section>

			<section>
				<div class="flex items-end justify-between gap-2">
					<div>
						<p
							class="text-[calc(14.5px*var(--ui-fs))] font-semibold text-white/80">
							选择对手
						</p>
						<p
							class="mt-0.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/30">
							AI 会按地点线从左到右选择第一个可用的地点。
						</p>
					</div>
					<button
						type="button"
						class="shrink-0 rounded-full border px-3 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] transition-colors focus-visible:ring-2 focus-visible:ring-emerald-300/60 focus-visible:outline-none"
						:class="
							setupPersona === 'random'
								? 'border-emerald-300/70 bg-emerald-400/12 text-emerald-200'
								: 'border-white/12 bg-white/5 text-white/45 hover:border-white/30 hover:text-white'
						"
						@click="setupPersona = 'random'">
						🎲 随机对手
					</button>
				</div>

				<div class="mw-ai-grid mt-2 grid gap-2.5 sm:grid-cols-2">
					<button
						v-for="ai in AI_PERSONAS"
						:key="ai.id"
						type="button"
						class="overflow-hidden rounded-2xl border bg-white/[0.02] p-2 text-left transition-all duration-200 focus-visible:ring-2 focus-visible:ring-emerald-300/60 focus-visible:outline-none"
						:class="
							setupPersona === ai.id
								? 'border-emerald-300/70 bg-emerald-400/10'
								: 'border-white/10 hover:border-white/25'
						"
						@click="setupPersona = ai.id">
						<div class="flex gap-2">
							<div
								v-hover-preview="`/MintWorks/ai-${ai.no}.webp`"
								class="relative h-20 w-14 shrink-0">
								<img
									:alt="ai.name"
									class="h-full w-full rounded-lg border border-white/15 object-cover"
									:src="`/MintWorks/ai-${ai.no}.webp`"
									loading="lazy"
									draggable="false" />
								<ZoomBadge
									compact
									@zoom="
										openZoom(`/MintWorks/ai-${ai.no}.webp`)
									" />
							</div>
							<div class="min-w-0 flex-1">
								<div
									class="flex items-start justify-between gap-2">
									<div>
										<p
											class="text-[calc(15.5px*var(--ui-fs))] font-semibold text-white/90">
											{{ ai.name }}
										</p>
										<p
											class="text-[calc(12px*var(--ui-small-fs))] text-white/35">
											{{ ai.title }}
										</p>
									</div>
									<span
										class="inline-flex shrink-0 items-center rounded-full border border-white/15 bg-black/30 px-1.5 py-0.5 text-[calc(11.5px*var(--ui-small-fs))] text-white/60 tabular-nums">
										<MintToken :size="11" />{{
											ai.mints === null ? "∞" : ai.mints
										}}
									</span>
								</div>
								<p
									class="mt-1 text-[calc(11.5px*var(--ui-small-fs))] leading-5 text-white/45">
									{{ aiPriorityText(ai) }}
								</p>
								<ul class="mw-ai-traits mt-1 space-y-0.5">
									<li
										v-for="trait in ai.traits"
										:key="trait"
										class="text-[calc(11px*var(--ui-small-fs))] leading-4 text-white/35">
										· {{ trait }}
									</li>
								</ul>
							</div>
						</div>
					</button>
				</div>
			</section>

			<section>
				<p
					class="text-[calc(14.5px*var(--ui-fs))] font-semibold text-white/80">
					初始难度
				</p>
				<div class="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-5">
					<button
						v-for="diff in DIFFICULTIES"
						:key="diff.id"
						type="button"
						class="rounded-xl border px-2 py-2 text-center text-[calc(13.5px*var(--ui-small-fs))] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-emerald-300/60 focus-visible:outline-none"
						:class="
							setupDifficulty === diff.id
								? 'border-emerald-300/70 bg-emerald-400/10 text-emerald-200'
								: 'border-white/10 bg-white/[0.02] text-white/60 hover:border-white/25 hover:text-white/80'
						"
						@click="setupDifficulty = diff.id">
						{{ diff.name }}
					</button>
				</div>
				<p
					class="mt-2 text-[calc(12px*var(--ui-small-fs))] leading-5 text-white/40">
					{{ selectedDifficulty.desc }}
				</p>
			</section>

			<section>
				<p
					class="text-[calc(14.5px*var(--ui-fs))] font-semibold text-white/80">
					高级地点（可选）
				</p>
				<p
					class="mt-0.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/30">
					放在大乐透之后，双方都可以使用；随机会从下列高级地点中抽取一张。
				</p>
				<div class="mw-advanced-row mt-2 flex flex-wrap items-stretch gap-2">
					<button
						type="button"
						class="flex w-36 shrink-0 items-center justify-center self-stretch rounded-xl border border-dashed px-3 py-2 text-center text-[calc(12.5px*var(--ui-small-fs))] transition-colors focus-visible:ring-2 focus-visible:ring-emerald-300/60 focus-visible:outline-none"
						:class="
							setupAdvanced === null
								? 'border-emerald-300/60 bg-emerald-400/10 text-emerald-200'
								: 'border-white/15 text-white/40 hover:border-white/30'
						"
						@click="setupAdvanced = null">
						不加入高级地点
					</button>
					<button
						type="button"
						class="flex w-36 flex-col items-center justify-center gap-1 self-stretch rounded-xl border border-dashed px-3 py-2 text-center text-[calc(12.5px*var(--ui-small-fs))] transition-colors focus-visible:ring-2 focus-visible:ring-emerald-300/60 focus-visible:outline-none"
						:class="
							setupAdvanced === 'random'
								? 'border-emerald-300/60 bg-emerald-400/10 text-emerald-200'
								: 'border-white/15 text-white/40 hover:border-white/30'
						"
						@click="setupAdvanced = 'random'">
						<span
							class="text-[calc(18px*var(--ui-fs))] leading-none"
							aria-hidden="true">
							🎲
						</span>
						<span>随机高级地点</span>
					</button>
					<button
						v-for="loc in advancedOptions"
						:key="loc.no"
						type="button"
						class="w-36 overflow-hidden rounded-xl border bg-white/[0.02] text-left transition-all duration-200 focus-visible:ring-2 focus-visible:ring-emerald-300/60 focus-visible:outline-none"
						:class="
							setupAdvanced === loc.no
								? 'border-emerald-300/70 ring-1 ring-emerald-300/40'
								: 'border-white/10 hover:border-white/25'
						"
						@click="setupAdvanced = loc.no">
						<div
							v-hover-preview="
								`/MintWorks/location-${loc.no}.webp`
							"
							class="relative">
							<img
								:src="`/MintWorks/location-${loc.no}.webp`"
								:alt="loc.name"
								class="block aspect-[1024/736] w-full object-cover"
								loading="lazy"
								draggable="false" />
							<ZoomBadge
								compact
								@zoom="
									openZoom(
										`/MintWorks/location-${loc.no}.webp`,
									)
								" />
						</div>
						<div class="p-1.5">
							<p
								class="text-[calc(12.5px*var(--ui-small-fs))] font-medium text-white/80">
								{{ loc.name }}
							</p>
							<p
								class="mt-0.5 line-clamp-2 text-[calc(10.5px*var(--ui-small-fs))] leading-4 text-white/35">
								<MintText :text="loc.effect" :size="10" />
							</p>
						</div>
					</button>
				</div>
			</section>

			<div class="flex flex-wrap items-center gap-2 pb-14">
				<button
					v-if="canResume"
					type="button"
					class="rounded-full border border-emerald-300/45 bg-emerald-400/12 px-5 py-2 text-[calc(15px*var(--ui-fs))] font-semibold text-emerald-200 transition-colors hover:border-emerald-300/70 hover:bg-emerald-400/20 focus-visible:ring-2 focus-visible:ring-emerald-300/60 focus-visible:outline-none"
					@click="resumeGame">
					继续游戏
				</button>
				<button
					type="button"
					class="rounded-full bg-emerald-300 px-5 py-2 text-[calc(15.5px*var(--ui-fs))] font-semibold text-[#04120c] transition-transform duration-200 hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
					@click="startNewGame">
					开始游戏
				</button>
			</div>
		</div>

		<!-- 对局 -->
		<div
			v-else
			class="relative mx-auto flex w-full max-w-[1280px] min-h-0 flex-1 flex-col gap-2.5 px-3 py-3 sm:px-5 sm:py-4">
			<header class="flex flex-wrap items-center justify-between gap-2">
				<div class="flex items-center gap-2">
					<BackHome />
					<div class="hidden sm:block">
						<p
							class="text-[calc(15.5px*var(--ui-fs))] font-semibold text-white/90">
							薄荷工厂
						</p>
					</div>
				</div>

				<div class="flex flex-wrap items-center gap-1.5">
					<span
						class="rounded-full border border-emerald-300/20 bg-emerald-400/[0.06] px-2.5 py-1 text-[calc(13px*var(--ui-small-fs))] text-emerald-200/70"
						:title="difficultyDef.desc">
						难度 {{ difficultyDef.name }}
					</span>
					<span
						class="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[calc(13px*var(--ui-small-fs))] text-white/55 tabular-nums">
						目标 {{ game.targetScore }} 分
					</span>
					<span
						class="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[calc(13px*var(--ui-small-fs))] text-white/55 tabular-nums">
						第 {{ game.state.round }} 轮
					</span>
					<span
						class="rounded-full border border-emerald-300/25 bg-emerald-400/10 px-2.5 py-1 text-[calc(13px*var(--ui-small-fs))] text-emerald-200/80">
						{{
							game.state.phase === "development"
								? game.state.turn === "player"
									? "你的回合"
									: `${game.persona.name} 回合`
								: game.state.phase === "maintenance"
									? "维护阶段"
									: "已结束"
						}}
					</span>
					<span
						v-if="!game.bankInfinite"
						class="inline-flex items-center rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[calc(13px*var(--ui-small-fs))] text-white/45 tabular-nums"
						title="薄荷供应堆">
						银行<MintToken :size="12" />{{ game.bank }}
					</span>
					<button
						type="button"
						class="pointer-events-auto cursor-pointer rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[calc(13px*var(--ui-small-fs))] text-white/45 transition-colors hover:border-white/25 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none lg:hidden"
						title="查看行动记录（只读，不影响回放进度）"
						@click="logShow = true">
						记录
					</button>
					<button
						type="button"
						class="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[calc(13px*var(--ui-small-fs))] text-white/45 transition-colors hover:border-rose-400/40 hover:text-rose-200 focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
						@click="exitShow = true">
						退出
					</button>
				</div>
			</header>

			<div
				class="mw-layout grid min-h-0 flex-1 gap-3 lg:grid-cols-[230px_minmax(0,1fr)_270px] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden xl:grid-cols-[260px_minmax(0,1fr)_300px]">
				<!-- 左栏：玩家数据（回放时保持可滚动、可点开卡牌详情 / 放大图） -->
				<section
					class="mw-drawer mw-drawer-left flex min-h-0 flex-col gap-2.5 lg:overflow-y-auto lg:pr-1"
					:class="[
						{ 'is-open': mobileDrawer === 'left' },
						replayMode ? 'pointer-events-auto cursor-default' : '',
					]">
					<button
						type="button"
						class="mw-drawer-close"
						@click="mobileDrawer = null">
						收起 ✕
					</button>
					<MintPlayerPanel
						:mints="game.state.player.mints"
						:score="game.playerScore"
						:buildings="game.playerBuildings"
						:cards="game.state.player.cards"
						:first-player="game.state.firstPlayer === 'player'"
						:pending-first-player="
							game.state.pendingFirstPlayer === 'player'
						"
						@inspect="openInspect" />

					<section
						class="rounded-2xl border border-white/10 bg-white/[0.02] p-2.5">
						<div class="flex items-center justify-between gap-2">
							<p
								class="text-[calc(11.5px*var(--ui-small-fs))] tracking-[0.18em] text-white/30 uppercase">
								计划供应堆
							</p>
							<span
								class="text-[calc(11px*var(--ui-small-fs))] text-white/25 tabular-nums">
								牌堆 {{ game.state.deck.length }}
							</span>
						</div>
						<div class="mt-1.5 flex flex-wrap gap-2">
							<div
								v-for="card in supplyCards"
								:key="card.uid"
								class="w-20">
								<MintPlanCard
									:card="card"
									size="md"
									interactive
									@pick="openInspect(card)" />
							</div>
							<p
								v-if="!supplyCards.length"
								class="py-2 text-[calc(12px*var(--ui-small-fs))] text-white/25">
								供应堆已空
							</p>
						</div>
					</section>
				</section>

				<!-- 中栏：游戏版图（回放时允许滚动查看版图） -->
				<section
					class="mw-main flex min-h-0 flex-col gap-2.5 lg:overflow-y-auto lg:pr-1"
					:class="
						replayMode ? 'pointer-events-auto cursor-default' : ''
					">
					<div
						class="rounded-2xl border border-white/10 bg-white/[0.025] p-2">
						<div
							class="flex items-center justify-between gap-2 px-1 pb-1.5">
							<p
								class="text-[calc(12.5px*var(--ui-small-fs))] tracking-[0.2em] text-white/30 uppercase">
								地点线
							</p>
						</div>
						<div
							class="grid grid-cols-2 gap-2 pb-1 sm:grid-cols-3 xl:grid-cols-4">
							<MintLocationCard
								v-for="loc in game.state.locations"
								:key="loc.no"
								:loc="loc"
								:ai-name="game.persona.name"
								:status="game.canPlace(loc.no)"
								:disabled="aiThinking || replayMode"
								@pick="openAction(loc.no)" />
						</div>
					</div>

					<div
						class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3 py-2"
						:class="
							aiThinking
								? 'border-amber-300/20 bg-amber-400/[0.05]'
								: 'border-white/10 bg-white/[0.025]'
						">
						<div class="min-w-0">
							<p
								class="truncate text-[calc(14.5px*var(--ui-fs))] font-medium"
								:class="
									aiThinking
										? 'text-amber-200/90'
										: 'text-white/75'
								">
								{{ statusText }}
							</p>
						</div>

						<div class="flex shrink-0 items-center gap-1.5">
							<button
								type="button"
								class="rounded-full px-3.5 py-1.5 text-[calc(14px*var(--ui-fs))] font-semibold transition-transform duration-200 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
								:class="
									game.canAct && !aiThinking && !replayMode
										? 'bg-emerald-300 text-[#04120c] hover:-translate-y-0.5'
										: 'cursor-not-allowed bg-white/10 text-white/30'
								"
								:disabled="
									!game.canAct || aiThinking || replayMode
								"
								title="跳过这次行动：对手行动后还会轮到你；双方都跳过才结束本轮"
								@click="doPass">
								跳过
							</button>
							<button
								type="button"
								class="rounded-full border px-3.5 py-1.5 text-[calc(14px*var(--ui-fs))] font-semibold transition-transform duration-200 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
								:class="
									game.canAct && !aiThinking && !replayMode
										? 'border-amber-300/45 bg-amber-400/10 text-amber-100 hover:-translate-y-0.5 hover:bg-amber-400/20'
										: 'cursor-not-allowed border-white/10 bg-white/5 text-white/30'
								"
								:disabled="
									!game.canAct || aiThinking || replayMode
								"
								title="跳过本轮剩余行动：对手继续行动直到本轮结束，下一轮再轮到你"
								@click="doSkipRound">
								跳过本轮
							</button>
						</div>
					</div>
				</section>

				<!-- 右栏：敌人数据与战报（回放时可滚动、可点开 AI 卡牌详情 / 放大图） -->
				<aside
					class="mw-drawer mw-drawer-right flex min-h-0 flex-col gap-2.5 lg:overflow-hidden"
					:class="[
						{ 'is-open': mobileDrawer === 'right' },
						replayMode ? 'pointer-events-auto cursor-default' : '',
					]">
					<button
						type="button"
						class="mw-drawer-close"
						@click="mobileDrawer = null">
						收起 ✕
					</button>
					<div
						class="flex min-h-0 flex-col gap-2.5 lg:flex-1 lg:overflow-y-auto lg:pr-1">
						<MintAiPanel
							:persona="game.persona"
							:mints-text="game.aiMintsText"
							:score="game.aiScore"
							:buildings="game.aiBuildings"
							:cards="game.state.ai.cards"
							:first-player="game.state.firstPlayer === 'ai'"
							:pending-first-player="
								game.state.pendingFirstPlayer === 'ai'
							"
							@inspect="openInspect" />
					</div>

					<div
						class="hidden shrink-0 lg:block lg:basis-[30%] lg:min-h-0">
						<MintLog class="h-full" :entries="game.state.log" />
					</div>
				</aside>
			</div>

			<!-- 移动端底部工具栏：主操作区常驻，左右栏按需抽屉展开 -->
			<div class="mw-mobile-bar shrink-0">
				<button
					type="button"
					class="flex-1 rounded-xl border border-white/12 bg-white/5 px-3 py-2 text-[calc(14px*var(--ui-fs))] text-white/70"
					:class="{ 'is-active': mobileDrawer === 'left' }"
					@click="
						mobileDrawer = mobileDrawer === 'left' ? null : 'left'
					">
					👤 玩家/供应
				</button>
				<button
					type="button"
					class="flex-1 rounded-xl border border-white/12 bg-white/5 px-3 py-2 text-[calc(14px*var(--ui-fs))] text-white/70"
					:class="{ 'is-active': mobileDrawer === 'right' }"
					@click="
						mobileDrawer = mobileDrawer === 'right' ? null : 'right'
					">
					🤖 对手/日志
				</button>
			</div>
			<div
				v-if="mobileDrawer"
				class="mw-mobile-mask"
				@click="mobileDrawer = null" />
		</div>

		<!-- 地点行动 -->
		<MintModal
			v-model:show="actionShow"
			:title="actionDef?.name ?? '地点'"
			:subtitle="actionDef?.effect"
			max-width="660px">
			<div v-if="actionLoc && actionDef" class="space-y-3">
				<div class="flex flex-wrap items-center gap-1.5">
					<span
						class="inline-flex items-center gap-1 rounded-md bg-white/[0.06] px-2 py-0.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/60">
						费用
						<MintText
							v-if="actionCheck"
							:text="actionCheck.costText"
							:mints="game.state.player.mints" />
						<template v-else>—</template>
					</span>
					<span
						class="rounded-md bg-white/[0.04] px-2 py-0.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/40">
						空位
						{{ actionLoc.slots.filter(Boolean).length }}/{{
							actionDef.slots
						}}
					</span>
					<span
						v-if="actionLoc.owner"
						class="rounded-md bg-emerald-400/10 px-2 py-0.5 text-[calc(12.5px*var(--ui-small-fs))] text-emerald-200/80">
						业主：{{
							actionLoc.owner === "player"
								? "你"
								: game.persona.name
						}}
					</span>
					<span
						v-if="!actionLoc.open"
						class="rounded-md bg-rose-400/10 px-2 py-0.5 text-[calc(12.5px*var(--ui-small-fs))] text-rose-200/80">
						契约未开启
					</span>
				</div>

				<!-- 供应商 -->
				<div v-if="actionLoc.no === 3">
					<div class="flex flex-wrap gap-2">
						<div
							v-for="card in supplyCards"
							:key="card.uid"
							role="button"
							tabindex="0"
							class="rounded-xl border p-1 text-left transition-colors focus-visible:ring-2 focus-visible:ring-emerald-300/60 focus-visible:outline-none"
							:class="[
								pickCard === card.uid
									? 'border-emerald-300 bg-emerald-400/10'
									: 'border-white/10 hover:border-white/30',
								supplierCostOf(card) > game.state.player.mints
									? 'cursor-not-allowed opacity-40'
									: 'cursor-pointer',
							]"
							@click="
								supplierCostOf(card) <=
									game.state.player.mints &&
								(pickCard = card.uid)
							"
							@keydown.enter="
								supplierCostOf(card) <=
									game.state.player.mints &&
								(pickCard = card.uid)
							"
							@keydown.space.prevent="
								supplierCostOf(card) <=
									game.state.player.mints &&
								(pickCard = card.uid)
							">
							<MintPlanCard
								:card="card"
								size="md"
								:selected="pickCard === card.uid"
								:interactive="true" />
							<p
								class="mt-1 text-center text-[calc(11.5px*var(--ui-small-fs))] text-white/45 tabular-nums">
								支付 {{ supplierCostOf(card) }}
							</p>
						</div>
					</div>
					<p
						v-if="!supplyCards.length"
						class="py-3 text-center text-[calc(13.5px*var(--ui-small-fs))] text-white/30">
						供应堆没有计划。
					</p>
				</div>

				<!-- 建筑工 -->
				<div v-else-if="actionLoc.no === 4">
					<div class="flex flex-wrap gap-2">
						<div
							v-for="card in playerPlans"
							:key="card.uid"
							role="button"
							tabindex="0"
							class="cursor-pointer rounded-xl border p-1 transition-colors focus-visible:ring-2 focus-visible:ring-emerald-300/60 focus-visible:outline-none"
							:class="
								pickCard === card.uid
									? 'border-emerald-300 bg-emerald-400/10'
									: 'border-white/10 hover:border-white/30'
							"
							@click="pickCard = card.uid"
							@keydown.enter="pickCard = card.uid"
							@keydown.space.prevent="pickCard = card.uid">
							<MintPlanCard
								:card="card"
								size="md"
								:selected="pickCard === card.uid"
								:interactive="true" />
						</div>
					</div>
					<p
						v-if="!playerPlans.length"
						class="py-3 text-center text-[calc(13.5px*var(--ui-small-fs))] text-white/30">
						你没有未建成的计划，先去供应商买一张。
					</p>
				</div>

				<!-- 回收站 -->
				<div v-else-if="actionLoc.no === 10">
					<p
						class="mb-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/40">
						选择一张未建成计划回收，获得「费用 + 卡面分数」数量的
						<MintToken :size="12" />。
					</p>
					<div class="flex flex-wrap gap-2">
						<div
							v-for="card in playerPlans"
							:key="card.uid"
							role="button"
							tabindex="0"
							class="cursor-pointer rounded-xl border p-1 transition-colors focus-visible:ring-2 focus-visible:ring-emerald-300/60 focus-visible:outline-none"
							:class="
								pickCard === card.uid
									? 'border-emerald-300 bg-emerald-400/10'
									: 'border-white/10 hover:border-white/30'
							"
							@click="pickCard = card.uid"
							@keydown.enter="pickCard = card.uid"
							@keydown.space.prevent="pickCard = card.uid">
							<MintPlanCard
								:card="card"
								size="md"
								:selected="pickCard === card.uid"
								:interactive="true" />
							<p
								class="mt-1 flex items-center justify-center text-[calc(11.5px*var(--ui-small-fs))] text-emerald-200/70 tabular-nums">
								+{{ recycleGainOf(card)
								}}<MintToken :size="11" />
							</p>
						</div>
					</div>
					<p
						v-if="!playerPlans.length"
						class="py-3 text-center text-[calc(13.5px*var(--ui-small-fs))] text-white/30">
						没有可回收的计划。
					</p>
				</div>

				<!-- 跳蚤市场 -->
				<div v-else-if="actionLoc.no === 9" class="space-y-2.5">
					<div>
						<p
							class="mb-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/40">
							你的计划 / 建筑
						</p>
						<div class="flex flex-wrap gap-2">
							<div
								v-for="card in playerCards"
								:key="card.uid"
								role="button"
								tabindex="0"
								class="cursor-pointer rounded-xl border p-1 transition-colors focus-visible:ring-2 focus-visible:ring-emerald-300/60 focus-visible:outline-none"
								:class="
									pickOwn === card.uid
										? 'border-emerald-300 bg-emerald-400/10'
										: 'border-white/10 hover:border-white/30'
								"
								@click="pickOwn = card.uid"
								@keydown.enter="pickOwn = card.uid"
								@keydown.space.prevent="pickOwn = card.uid">
								<MintPlanCard
									:card="card"
									size="sm"
									:selected="pickOwn === card.uid"
									:interactive="true"
									:points="
										card.built
											? cardPointsOf(card, playerCards)
											: null
									" />
							</div>
						</div>
					</div>
					<div>
						<p
							class="mb-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/40">
							计划供应堆
						</p>
						<div class="flex flex-wrap gap-2">
							<div
								v-for="card in supplyCards"
								:key="card.uid"
								role="button"
								tabindex="0"
								class="cursor-pointer rounded-xl border p-1 transition-colors focus-visible:ring-2 focus-visible:ring-emerald-300/60 focus-visible:outline-none"
								:class="
									pickSupply === card.uid
										? 'border-emerald-300 bg-emerald-400/10'
										: 'border-white/10 hover:border-white/30'
								"
								@click="pickSupply = card.uid"
								@keydown.enter="pickSupply = card.uid"
								@keydown.space.prevent="pickSupply = card.uid">
								<MintPlanCard
									:card="card"
									size="sm"
									:selected="pickSupply === card.uid"
									:interactive="true" />
							</div>
						</div>
					</div>
				</div>

				<!-- 团队力量 -->
				<div v-else-if="actionLoc.no === 8" class="space-y-2.5">
					<div>
						<p
							class="mb-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/40">
							选择要复制的已用地点
						</p>
						<div class="flex flex-wrap gap-1.5">
							<button
								v-for="target in tempTargets"
								:key="target.no"
								type="button"
								class="rounded-xl border px-2.5 py-1.5 text-left text-[calc(12.5px*var(--ui-small-fs))] transition-colors focus-visible:ring-2 focus-visible:ring-emerald-300/60 focus-visible:outline-none"
								:class="
									pickTarget === target.no
										? 'border-emerald-300 bg-emerald-400/10 text-emerald-100'
										: 'border-white/10 text-white/60 hover:border-white/25'
								"
								@click="
									pickTarget = target.no;
									tempCard = null;
									tempOwn = null;
									tempSupply = null;
								">
								{{ target.name }}
								<span
									class="ml-1 inline-flex items-center text-[calc(11px*var(--ui-small-fs))] text-white/35 tabular-nums">
									<MintAmount
										:value="target.cost"
										:size="10" />
								</span>
							</button>
						</div>
						<p
							v-if="!tempTargets.length"
							class="py-2 text-center text-[calc(13px*var(--ui-small-fs))] text-white/30">
							还没有被占用的地点。
						</p>
					</div>

					<div v-if="tempNeedsCard && tempTargetDef">
						<p
							class="mb-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/40">
							复制「{{ tempTargetDef.name }}」：选择计划
						</p>
						<div class="flex flex-wrap gap-2">
							<div
								v-for="card in tempCardOptions"
								:key="card.uid"
								role="button"
								tabindex="0"
								class="cursor-pointer rounded-xl border p-1 transition-colors focus-visible:ring-2 focus-visible:ring-emerald-300/60 focus-visible:outline-none"
								:class="
									tempCard === card.uid
										? 'border-emerald-300 bg-emerald-400/10'
										: 'border-white/10 hover:border-white/30'
								"
								@click="tempCard = card.uid"
								@keydown.enter="tempCard = card.uid"
								@keydown.space.prevent="tempCard = card.uid">
								<MintPlanCard
									:card="card"
									size="sm"
									:selected="tempCard === card.uid"
									:interactive="true" />
							</div>
						</div>
					</div>

					<div v-if="tempNeedsSwap" class="space-y-2.5">
						<div>
							<p
								class="mb-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/40">
								复制跳蚤市场：你的卡
							</p>
							<div class="flex flex-wrap gap-2">
								<div
									v-for="card in playerCards"
									:key="card.uid"
									role="button"
									tabindex="0"
									class="cursor-pointer rounded-xl border p-1 transition-colors focus-visible:ring-2 focus-visible:ring-emerald-300/60 focus-visible:outline-none"
									:class="
										tempOwn === card.uid
											? 'border-emerald-300 bg-emerald-400/10'
											: 'border-white/10 hover:border-white/30'
									"
									@click="tempOwn = card.uid"
									@keydown.enter="tempOwn = card.uid"
									@keydown.space.prevent="tempOwn = card.uid">
									<MintPlanCard
										:card="card"
										size="sm"
										:selected="tempOwn === card.uid"
										:interactive="true"
										:points="
											card.built
												? cardPointsOf(
														card,
														playerCards,
													)
												: null
										" />
								</div>
							</div>
						</div>
						<div>
							<p
								class="mb-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/40">
								复制跳蚤市场：供应堆
							</p>
							<div class="flex flex-wrap gap-2">
								<div
									v-for="card in supplyCards"
									:key="card.uid"
									role="button"
									tabindex="0"
									class="cursor-pointer rounded-xl border p-1 transition-colors focus-visible:ring-2 focus-visible:ring-emerald-300/60 focus-visible:outline-none"
									:class="
										tempSupply === card.uid
											? 'border-emerald-300 bg-emerald-400/10'
											: 'border-white/10 hover:border-white/30'
									"
									@click="tempSupply = card.uid"
									@keydown.enter="tempSupply = card.uid"
									@keydown.space.prevent="
										tempSupply = card.uid
									">
									<MintPlanCard
										:card="card"
										size="sm"
										:selected="tempSupply === card.uid"
										:interactive="true" />
								</div>
							</div>
						</div>
					</div>
				</div>

				<div
					v-if="actionCheck && !actionCheck.ok"
					class="rounded-xl border border-amber-300/25 bg-amber-400/[0.06] px-3 py-2 text-[calc(13px*var(--ui-small-fs))] text-amber-100/75">
					<MintText :text="actionCheck.reason" :size="13" />
				</div>

				<div class="flex flex-wrap items-center justify-end gap-2 pt-1">
					<button
						type="button"
						class="rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-[calc(14.5px*var(--ui-fs))] text-white/55 transition-colors hover:border-white/25 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
						@click="actionNo = null">
						取消
					</button>
					<button
						type="button"
						class="rounded-full px-4 py-1.5 text-[calc(15px*var(--ui-fs))] font-semibold transition-transform duration-200 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
						:class="
							canConfirm
								? 'bg-emerald-300 text-[#04120c] hover:-translate-y-0.5'
								: 'cursor-not-allowed bg-white/15 text-white/40'
						"
						:disabled="!canConfirm"
						@click="confirmAction">
						确认放置<template v-if="quote !== null">
							· {{ quote }}<MintToken :size="12" />
						</template>
					</button>
				</div>
			</div>
		</MintModal>

		<!-- 行动记录 -->
		<MintModal v-model:show="logShow" title="行动记录" max-width="560px">
			<MintLog class="max-h-[64vh]" :entries="game.state.log" />
		</MintModal>

		<!-- 卡牌详情 -->
		<MintModal
			v-model:show="inspectShow"
			title="卡牌详情"
			:subtitle="
				inspect
					? `${PLAN_TYPE_META[planDef(inspect.card.no).type].label} · 费用 ${
							planDef(inspect.card.no).cost
						} · ${inspect.card.built ? '建筑' : '计划'}`
					: ''
			"
			max-width="540px">
			<div v-if="inspect" class="flex gap-3.5">
				<div class="w-28 shrink-0">
					<MintPlanCard
						:card="inspect.card"
						size="lg"
						interactive
						:points="inspectPoints" />
				</div>
				<div class="min-w-0 flex-1 space-y-1">
					<div>
						<p
							class="text-[calc(16.5px*var(--ui-fs))] leading-6 font-semibold text-white/85">
							{{ planDef(inspect.card.no).name }}
						</p>
					</div>
					<div v-if="planDef(inspect.card.no).quote">
						<p
							class="text-[calc(13.5px*var(--ui-small-fs))] leading-5 text-white/45 italic">
							{{ planDef(inspect.card.no).quote }}
						</p>
					</div>
					<div>
						<p class="mint-inspect-label">效果</p>
						<p
							class="text-[calc(14px*var(--ui-fs))] leading-6 text-white/65">
							<MintText :text="planDef(inspect.card.no).effect" />
						</p>
					</div>
					<div>
						<p class="mint-inspect-label">得分</p>
						<p
							class="text-[calc(14px*var(--ui-fs))] leading-6 text-amber-100/85 tabular-nums">
							<MintText :text="inspectScoreText" />
						</p>
					</div>
					<div class="flex flex-wrap gap-1.5">
						<span
							v-if="inspect.card.mints > 0"
							class="inline-flex items-center rounded-md bg-emerald-400/10 px-2 py-0.5 text-[calc(12.5px*var(--ui-small-fs))] text-emerald-200/85 tabular-nums">
							卡上 {{ inspect.card.mints
							}}<MintToken :size="11" />
						</span>
					</div>
				</div>
			</div>
		</MintModal>

		<!-- 退出确认 -->
		<GameExitDialog
			:show="exitShow"
			title="退出游戏"
			subtitle="当前进度会保存在存档中，可随时从设置页继续。"
			@cancel="exitShow = false"
			@setup="backToSetup"
			@home="goHome" />

		<!-- 结算 -->
		<MintModal
			:show="!replayMode && game.finished"
			:closable="false"
			:title="
				game.state.result === 'win'
					? '你赢了'
					: game.state.result === 'lose'
						? `${game.persona.name}赢了`
						: '平局'
			"
			:subtitle="game.state.endReason ?? ''"
			max-width="500px">
			<div class="grid grid-cols-2 gap-2">
				<div
					class="rounded-2xl border border-emerald-300/25 bg-emerald-400/[0.06] px-3 py-2.5">
					<p
						class="text-[calc(12.5px*var(--ui-small-fs))] tracking-[0.16em] text-emerald-200/50">
						你
					</p>
					<p
						class="mt-1 text-2xl font-semibold text-emerald-100 tabular-nums">
						{{ game.playerScore }} <span class="text-sm">★</span>
					</p>
					<p
						class="mt-1 flex items-center text-[calc(12px*var(--ui-small-fs))] text-white/40 tabular-nums">
						建筑 {{ game.playerBuildings }} ·<MintToken
							:size="11" />{{ game.playerMintTotal }}
					</p>
				</div>
				<div
					class="rounded-2xl border border-rose-300/20 bg-rose-400/[0.05] px-3 py-2.5">
					<p
						class="text-[calc(12.5px*var(--ui-small-fs))] tracking-[0.16em] text-rose-200/50">
						{{ game.persona.name }}
					</p>
					<p
						class="mt-1 text-2xl font-semibold text-rose-100 tabular-nums">
						{{ game.aiScore }} <span class="text-sm">★</span>
					</p>
					<p
						class="mt-1 flex items-center text-[calc(12px*var(--ui-small-fs))] text-white/40 tabular-nums">
						建筑 {{ game.aiBuildings }} ·<MintToken :size="11" />{{
							game.aiInfinite ? "∞" : game.aiMintTotal
						}}
					</p>
				</div>
			</div>

			<p
				v-if="game.state.forcedWinner"
				class="mt-2.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/35">
				共 {{ game.state.round }} 轮。本局由特殊胜利条件直接判定。
			</p>
			<p
				v-else
				class="mt-2.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/35">
				共
				{{ game.state.round }}
				轮。同分时依次比较建筑数量（少者胜）与
				<MintToken :size="12" />
				数量（多者胜）。
			</p>

			<div class="mt-4 flex items-center justify-between gap-2">
				<button
					v-if="
						game.lastRecord &&
						game.actions.length &&
						!saveReplayDone
					"
					type="button"
					class="rounded-full border border-emerald-300/30 bg-emerald-400/10 px-3.5 py-1.5 text-[calc(13px*var(--ui-small-fs))] text-emerald-200 transition-colors hover:bg-emerald-400/20"
					@click="saveReplay">
					保存本局回放
				</button>
				<span
					v-else-if="saveReplayDone"
					class="text-[calc(12.5px*var(--ui-small-fs))] text-emerald-300/60">
					回放已保存
				</span>
				<span v-else />
				<div class="flex flex-wrap items-center justify-end gap-2">
					<button
						type="button"
						class="rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-[calc(14.5px*var(--ui-fs))] text-white/55 transition-colors hover:border-white/25 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
						@click="leaveToHome">
						返回游戏主页
					</button>
					<button
						type="button"
						class="rounded-full bg-emerald-300 px-4 py-1.5 text-[calc(15px*var(--ui-fs))] font-semibold text-[#04120c] transition-transform duration-200 hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
						@click="doRestart">
						再来一局
					</button>
				</div>
			</div>
		</MintModal>

		<!-- 卡图放大 -->
		<Teleport to="body">
			<div
				v-if="zoomImage"
				class="fixed inset-0 z-[90] grid cursor-zoom-out place-items-center bg-black/85 p-6"
				@click="closeZoom">
				<img
					:src="zoomImage"
					alt="放大图片"
					class="max-h-[86vh] w-auto max-w-full rounded-xl border border-white/20 shadow-2xl"
					draggable="false" />
			</div>
		</Teleport>

		<!-- 新一轮全屏过场动画 -->
		<Teleport to="body">
			<Transition name="mint-curtain-out">
				<div
					v-if="roundCurtain"
					:key="roundCurtain.id"
					class="mint-curtain fixed inset-0 z-[200] grid cursor-pointer place-items-center overflow-hidden"
					role="presentation"
					aria-hidden="true"
					@click="dismissRoundCurtain">
					<div class="mint-curtain-glow" />
					<div class="mint-curtain-grid" />
					<div class="mint-curtain-sweep" />
					<div
						class="relative flex flex-col items-center gap-3 px-6 text-center">
						<p class="mint-curtain-kicker">
							ROUND {{ roundCurtain.round }}
						</p>
						<div class="mint-curtain-ring">
							<span class="mint-curtain-num">{{
								roundCurtain.round
							}}</span>
						</div>
						<h2 class="mint-curtain-title">
							第 {{ roundCurtain.round }} 轮
						</h2>
						<p class="mint-curtain-sub">
							先手：{{
								roundCurtain.firstPlayer === "player"
									? "你"
									: game.persona.name
							}}
						</p>
					</div>
					<p class="mint-curtain-hint">点击任意处继续</p>
				</div>
			</Transition>
		</Teleport>
	</div>
</template>

<style scoped>
.mint-inspect-label {
	margin-bottom: 0.1em;
	font-size: calc(12px * var(--ui-small-fs));
	letter-spacing: 0.16em;
	text-transform: uppercase;
	color: rgb(255 255 255 / 0.3);
}

/* ---------- 新一轮全屏过场 ---------- */
.mint-curtain {
	background:
		radial-gradient(
			circle at 50% 42%,
			rgb(16 185 129 / 0.24),
			transparent 58%
		),
		radial-gradient(
			circle at 50% 118%,
			rgb(52 211 153 / 0.16),
			transparent 56%
		),
		linear-gradient(180deg, #03130c 0%, #041a10 100%);
	animation: mint-curtain-in 0.28s ease-out both;
}
.mint-curtain-out-leave-active {
	transition:
		opacity 0.42s ease,
		transform 0.42s ease;
	pointer-events: none;
}
.mint-curtain-out-leave-to {
	opacity: 0;
	transform: scale(1.04);
}
.mint-curtain-glow {
	position: absolute;
	left: 50%;
	top: 44%;
	width: min(92vw, 780px);
	height: min(92vw, 780px);
	border-radius: 9999px;
	background: radial-gradient(
		circle,
		rgb(110 231 183 / 0.28),
		rgb(16 185 129 / 0.1) 42%,
		transparent 68%
	);
	filter: blur(10px);
	animation: mint-curtain-pulse 1.9s ease-out both;
}
.mint-curtain-grid {
	position: absolute;
	inset: 0;
	background-image:
		linear-gradient(rgb(110 231 183 / 0.07) 1px, transparent 1px),
		linear-gradient(90deg, rgb(110 231 183 / 0.07) 1px, transparent 1px);
	background-size: 56px 56px;
	-webkit-mask-image: radial-gradient(
		circle at 50% 44%,
		black,
		transparent 72%
	);
	mask-image: radial-gradient(circle at 50% 44%, black, transparent 72%);
	animation: mint-curtain-fade 0.9s ease-out both;
}
.mint-curtain-sweep {
	position: absolute;
	inset: -30%;
	background: linear-gradient(
		105deg,
		transparent 42%,
		rgb(167 243 208 / 0.16) 50%,
		transparent 58%
	);
	animation: mint-curtain-sweep 1.5s 0.12s cubic-bezier(0.22, 0.68, 0.36, 1)
		both;
}
.mint-curtain-kicker {
	font-size: calc(12.5px * var(--ui-small-fs));
	letter-spacing: 0.62em;
	text-indent: 0.62em;
	color: rgb(167 243 208 / 0.75);
	animation: mint-curtain-kicker 0.7s 0.16s cubic-bezier(0.22, 0.68, 0.36, 1)
		both;
}
.mint-curtain-ring {
	position: relative;
	display: grid;
	place-items: center;
	width: clamp(144px, 30vh, 218px);
	height: clamp(144px, 30vh, 218px);
	border-radius: 9999px;
	background: radial-gradient(
		circle at 50% 30%,
		rgb(52 211 153 / 0.26),
		rgb(6 78 59 / 0.38) 60%,
		rgb(2 23 16 / 0.92) 100%
	);
	box-shadow:
		0 0 0 1px rgb(167 243 208 / 0.35),
		0 0 46px rgb(16 185 129 / 0.45),
		inset 0 0 32px rgb(110 231 183 / 0.25);
	animation: mint-curtain-ring-in 0.72s cubic-bezier(0.2, 1.25, 0.35, 1) both;
}
.mint-curtain-ring::before {
	content: "";
	position: absolute;
	inset: -12px;
	border-radius: 9999px;
	border: 1px dashed rgb(167 243 208 / 0.35);
	animation: mint-curtain-spin 9s linear infinite;
}
.mint-curtain-ring::after {
	content: "";
	position: absolute;
	inset: -26px;
	border-radius: 9999px;
	border: 1px solid rgb(110 231 183 / 0.18);
	animation: mint-curtain-ripple 1.4s ease-out 0.25s both;
}
.mint-curtain-num {
	font-size: clamp(62px, 12.5vh, 100px);
	font-weight: 800;
	line-height: 1;
	color: #d1fae5;
	text-shadow: 0 0 34px rgb(110 231 183 / 0.7);
	font-variant-numeric: tabular-nums;
	animation: mint-curtain-num-in 0.65s 0.08s cubic-bezier(0.2, 1.2, 0.35, 1)
		both;
}
.mint-curtain-title {
	font-size: clamp(30px, 5.6vh, 46px);
	font-weight: 700;
	letter-spacing: 0.18em;
	text-indent: 0.18em;
	color: #f0fdf8;
	text-shadow: 0 6px 30px rgb(16 185 129 / 0.4);
	animation: mint-curtain-rise 0.62s 0.22s cubic-bezier(0.22, 0.68, 0.36, 1)
		both;
}
.mint-curtain-sub {
	display: inline-flex;
	align-items: center;
	gap: 12px;
	font-size: calc(14.5px * var(--ui-fs));
	color: rgb(209 250 229 / 0.72);
	animation: mint-curtain-rise 0.62s 0.36s cubic-bezier(0.22, 0.68, 0.36, 1)
		both;
}
.mint-curtain-sub::before,
.mint-curtain-sub::after {
	content: "";
	width: 44px;
	height: 1px;
	background: linear-gradient(90deg, transparent, rgb(110 231 183 / 0.6));
}
.mint-curtain-sub::after {
	transform: scaleX(-1);
}
.mint-curtain-hint {
	position: absolute;
	left: 0;
	right: 0;
	bottom: max(28px, env(safe-area-inset-bottom));
	text-align: center;
	font-size: calc(12px * var(--ui-small-fs));
	letter-spacing: 0.2em;
	color: rgb(255 255 255 / 0.32);
	animation: mint-curtain-fade 0.5s 0.9s both;
}

@keyframes mint-curtain-in {
	from {
		opacity: 0;
	}
	to {
		opacity: 1;
	}
}
@keyframes mint-curtain-fade {
	from {
		opacity: 0;
	}
	to {
		opacity: 1;
	}
}
@keyframes mint-curtain-pulse {
	0% {
		opacity: 0;
		transform: translate(-50%, -50%) scale(0.6);
	}
	38% {
		opacity: 1;
	}
	100% {
		opacity: 0.85;
		transform: translate(-50%, -50%) scale(1.08);
	}
}
@keyframes mint-curtain-sweep {
	0% {
		transform: translateX(-60%);
		opacity: 0;
	}
	22% {
		opacity: 1;
	}
	100% {
		transform: translateX(60%);
		opacity: 0;
	}
}
@keyframes mint-curtain-ring-in {
	0% {
		opacity: 0;
		transform: scale(0.4) rotate(-24deg);
	}
	100% {
		opacity: 1;
		transform: scale(1) rotate(0deg);
	}
}
@keyframes mint-curtain-spin {
	to {
		transform: rotate(360deg);
	}
}
@keyframes mint-curtain-ripple {
	0% {
		opacity: 0.85;
		transform: scale(0.82);
	}
	100% {
		opacity: 0;
		transform: scale(1.24);
	}
}
@keyframes mint-curtain-num-in {
	0% {
		opacity: 0;
		transform: scale(0.5);
	}
	100% {
		opacity: 1;
		transform: scale(1);
	}
}
@keyframes mint-curtain-kicker {
	0% {
		opacity: 0;
		letter-spacing: 1.1em;
	}
	100% {
		opacity: 1;
		letter-spacing: 0.62em;
	}
}
@keyframes mint-curtain-rise {
	0% {
		opacity: 0;
		transform: translateY(14px);
		filter: blur(6px);
	}
	100% {
		opacity: 1;
		transform: translateY(0);
		filter: blur(0);
	}
}

@media (prefers-reduced-motion: reduce) {
	.mint-curtain,
	.mint-curtain * {
		animation-duration: 0.01ms !important;
		animation-delay: 0ms !important;
		animation-iteration-count: 1 !important;
	}
}
@media (max-width: 639px) {
	.mw-ai-grid {
		grid-template-columns: minmax(0, 1fr);
		gap: 0.5rem;
	}
	.mw-ai-traits {
		display: none;
	}
	.mw-advanced-row {
		flex-wrap: nowrap;
		overflow-x: auto;
		padding-bottom: 4px;
		scrollbar-width: none;
	}
	.mw-advanced-row::-webkit-scrollbar {
		display: none;
	}
	.mw-advanced-row > button {
		flex: none;
	}
}
@media (min-width: 1024px) {
	.mw-mobile-bar,
	.mw-mobile-mask,
	.mw-drawer-close {
		display: none;
	}
}
@media (max-width: 1023px) {
	.mw-layout {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
	}
	.mw-main {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
	}
	.mw-drawer {
		position: fixed;
		left: 0;
		right: 0;
		bottom: 0;
		z-index: 70;
		height: min(76dvh, 680px);
		padding: 0.85rem 0.75rem 1rem;
		border: 1px solid rgb(52 211 153 / 0.28);
		border-bottom: 0;
		border-radius: 18px 18px 0 0;
		background: #0d1512;
		box-shadow: 0 -20px 60px -20px rgb(0 0 0 / 0.9);
		overflow-y: auto;
		visibility: hidden;
		pointer-events: none;
		transform: translateY(105%);
		transition: transform 240ms cubic-bezier(0.32, 0.72, 0, 1);
	}
	.mw-drawer.is-open {
		visibility: visible;
		pointer-events: auto;
		transform: translateY(0);
	}
	.mw-drawer-close {
		position: sticky;
		top: 0;
		z-index: 5;
		align-self: flex-end;
		flex: none;
		border: 1px solid rgb(52 211 153 / 0.35);
		border-radius: 999px;
		background: rgb(13 21 18 / 0.95);
		padding: 0.25rem 0.75rem;
		color: #86efac;
		font-size: calc(13px * var(--ui-small-fs));
		cursor: pointer;
	}
	.mw-mobile-mask {
		position: fixed;
		inset: 0;
		z-index: 60;
		background: rgb(0 0 0 / 0.62);
		backdrop-filter: blur(2px);
		pointer-events: auto;
	}
	.mw-mobile-bar {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding-top: 0.5rem;
		border-top: 1px solid rgb(52 211 153 / 0.18);
		pointer-events: auto;
	}
	.mw-mobile-bar .is-active {
		border-color: rgb(52 211 153 / 0.7);
		background: rgb(52 211 153 / 0.16);
		color: #d1fae5;
	}
}
</style>
