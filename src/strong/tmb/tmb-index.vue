<script setup lang="ts">
import GameExitDialog from "@/components/GameExitDialog.vue";
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useDialog, useMessage } from "naive-ui";
import { formatDateTime } from "@/utils/utils";
import { DIE_META } from "../core/dice";
import { STRONG_ICON_CHART } from "../data/strongGame";
import type { DieColor, DieState } from "../core/types";
import DiceTable from "../component/dice-table.vue";
import StrongLogModal from "../component/strong-log-modal.vue";
import HeroSummary from "../component/hero-summary.vue";
import DiceTray from "../component/dice-tray.vue";
import CardBrief from "../component/card-brief.vue";
import PileCard from "../component/pile-card.vue";
import ZoomBadge from "../component/zoom-badge.vue";
import { NSlider } from "naive-ui";
import InventoryPanel, {
	type PanelItem,
} from "../component/inventory-panel.vue";
import {
	DICTATORS,
	HEROES,
	dictatorImage,
	encounterImage,
	encounterImageOf,
	unlockEncounterImage,
	encounterKindLabel,
	enemyImage,
	enhancedHeroImage,
	findEnemy,
	heroImage,
	type TmbEncounter,
	type TmbEnemy,
} from "./data/cards";
import { HP_CAP, SETTLE_LABEL, useTmbGame, type TmbCard } from "./game/store";

const emit = defineEmits<{ playing: [boolean]; exit: [] }>();
const exitShow = ref(false);
/** 移动端战报弹层 */
const logShow = ref(false);
/** 移动端底部抽屉：left 骰池/英雄，right 背包/日志 */
const mobileDrawer = ref<"left" | "right" | null>(null);

const game = useTmbGame();
const message = useMessage();
const dialog = useDialog();

watch(
	() => game.notice,
	(value) => {
		if (value) message.warning(value.text, { duration: 3500 });
	},
);

const props = defineProps<{ replayMode?: boolean }>();
const replayMode = computed(() => Boolean(props.replayMode));
const started = ref(false);

const pickHero = ref(1);
const pickDictator = ref(1);
/** 难度等级 1~5 */
const pickLevel = ref(1);
/** 难度等级名称 */
const LEVEL_NAMES = [
	"胸有成竹",
	"激流勇进",
	"游刃有余",
	"盖世英雄",
	"天下无双",
];
/** Slider 刻度：等级 → 称号 */
const levelMarks = Object.fromEntries(
	LEVEL_NAMES.map((name, index) => [index + 1, name]),
) as Record<number, string>;
const levelTooltip = (value: number) =>
	`等级 ${value}「${LEVEL_NAMES[value - 1]}」`;
const selected = ref<string[]>([]);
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

/** 危险的飞镖：要投掷的骰子数 */
const dartCount = ref(3);
/** 待选即时奖励里已勾选的骰子（按奖励 uid 分组） */
const rewardSel = ref<Record<string, string[]>>({});

/** 背包条目（点行使用、右侧丢弃） */
const bagItems = computed<PanelItem[]>(() =>
	game.rewards.map((item) => ({
		key: item.uid,
		name: item.name,
		text: item.text,
		tag: /【一次性】/.test(item.text) ? "一次性" : "持续",
	})),
);

function confirmUseItem(key: string) {
	const item = game.rewards.find((entry) => entry.uid === key);
	if (!item) return;
	const once = /【一次性】/.test(item.text);
	dialog.warning({
		title: `使用「${item.name}」？`,
		content: `${once ? "一次性物品，使用后弃置。" : "持续物品，使用后继续保留。"}\n${item.text}`,
		positiveText: "使用",
		negativeText: "取消",
		onPositiveClick: () => {
			game.useItem(key);
			message.success(`使用「${item.name}」`);
		},
	});
}

/** 这条奖励能挑的骰子：来源是消耗区或已废除堆，且颜色有对应的备用计划骰槽 */
function rewardDice(reward: { from?: "spent" | "abolished" }) {
	const source = reward.from === "abolished" ? game.abolished : game.spent;
	return source.filter((die) =>
		game.backup.some((slot) => slot.color === die.color),
	);
}

function toggleRewardDie(rewardUid: string, dieId: string, limit: number) {
	const list = rewardSel.value[rewardUid] ?? [];
	if (list.includes(dieId)) {
		rewardSel.value = {
			...rewardSel.value,
			[rewardUid]: list.filter((id) => id !== dieId),
		};
		return;
	}
	if (list.length >= limit) return;
	rewardSel.value = { ...rewardSel.value, [rewardUid]: [...list, dieId] };
}

function confirmRewardBackup(reward: { uid: string }) {
	game.gainRewardBackup(reward.uid, rewardSel.value[reward.uid] ?? []);
	const next = { ...rewardSel.value };
	delete next[reward.uid];
	rewardSel.value = next;
}

/** 中栏提示卡里是否有可点的行动按钮 */
const showActions = computed(
	() =>
		(game.phase === "activate" &&
			!game.restPending &&
			!game.pendingEncounter &&
			!game.pendingScout &&
			!game.pendingDart &&
			!game.pendingSwap) ||
		(game.restPending && !game.pendingScout && !game.pendingDart),
);

watch(started, (value) => emit("playing", value));

const selectedDice = computed(() =>
	game.invested.filter((die) => selected.value.includes(die.id) && !die.used),
);

function start() {
	game.newGame({
		hero: pickHero.value,
		dictator: pickDictator.value,
		level: pickLevel.value,
	});
	started.value = true;
	selected.value = [];
}

function resume() {
	if (!game.resumeGame()) {
		message.error("存档已损坏或版本不匹配，已清除");
		game.clearSave();
		return;
	}
	pickHero.value = game.heroNo;
	pickDictator.value = game.dictatorNo;
	pickLevel.value = game.level;
	started.value = true;
	selected.value = [];
}

function restart() {
	game.newGame({
		hero: pickHero.value,
		dictator: pickDictator.value,
		level: game.level,
	});
	selected.value = [];
}

/** 回到选英雄界面（清掉本局状态与存档摘要） */
function backToSetup() {
	game.clearSave();
	game.refreshSave();
	pickLevel.value = game.level;
	started.value = false;
	selected.value = [];
}

/** 退出弹窗：返回设置页（保留存档，可继续游戏） */
function exitToSetup() {
	exitShow.value = false;
	selected.value = [];
	game.refreshSave();
	started.value = false;
}

/** 退出弹窗：返回游戏主页（玩法介绍） */
function exitToHome() {
	exitShow.value = false;
	emit("exit");
}

function cardImage(card: TmbCard) {
	if (card.tentacle) return encounterImage(card.no);
	if (card.isDictator) return bossArt(card.no);
	const enemy: TmbEnemy | null = findEnemy(card.pt, card.no);
	return enemy ? enemyImage(enemy) : "";
}

/** 英雄卡：翻到强化天赋面后展示强化面卡图 */
function heroArt() {
	return game.enhanced
		? enhancedHeroImage(game.hero.no)
		: heroImage(game.hero.no);
}

/** 独裁者两面：a = 战斗设置面，b = 效果面 */
const bossFaces = ref<Record<number, "a" | "b">>({});

function bossFace(no: number) {
	return bossFaces.value[no] ?? "a";
}

function bossArt(no: number) {
	return dictatorImage(no, bossFace(no));
}

function toggleBossFace(no: number) {
	bossFaces.value = {
		...bossFaces.value,
		[no]: bossFace(no) === "a" ? "b" : "a",
	};
}

/** 解锁遭遇卡面（库存里只存了编号）：未解锁显示正面，解锁后显示物品面 */
function unlockArt(no?: number, unlocked = false) {
	return no ? unlockEncounterImage(no, unlocked) : "";
}

/** 一堆牌顶端卡的展示数据（图片 / 名称 / 副标题） */
function pileView(enemy: TmbEnemy | null | undefined) {
	if (!enemy) return null;
	return {
		image: enemyImage(enemy),
		name: enemy.name,
		meta: `生命 ${enemy.life} / 攻击 ${enemy.damage} — ${enemy.type}`,
	};
}

function encounterView(card: TmbEncounter | null | undefined) {
	if (!card) return null;
	return {
		image: encounterImageOf(card),
		name: card.name,
		meta: encounterKindLabel(card.kind),
	};
}

const pileOne = computed(() => pileView(game.pileTops.one));
const pileFive = computed(() => pileView(game.pileTops.five));
const pileEncounter = computed(() => encounterView(game.pileTops.encounter));
const scoutedOnePile = computed(() => pileView(game.scouted.one[0]));
const scoutedFivePile = computed(() => pileView(game.scouted.five[0]));
const scoutedEncounterPile = computed(() =>
	encounterView(game.scouted.encounter[0]),
);

/** 战斗序列：某一堆现在能不能取（有卡且不会超出剩余 Pt） */
function canDraw(key: "one" | "five" | "scoutedOne" | "scoutedFive") {
	if (!game.pendingDraw) return false;
	const pile = game.drawPiles.find((item) => item.key === key);
	return Boolean(pile && !pile.disabled);
}

/** 战斗序列现在该选什么 */
const drawHint = computed(() => {
	const draw = game.pendingDraw;
	if (!draw) return "";
	if (draw.need >= 5)
		return `选择要激活的敌人（5Pt 或 1Pt，还剩 ${draw.need} Pt）`;
	return "选择一个 1Pt 敌人";
});

/** 小型盔甲：当前要结算的那一笔【生命】损失 */
const hpLossTop = computed(() => game.pendingHpLoss[0] ?? null);

/** 还空着的骰槽颜色（按卡面顺序） */ function openSlots(
	slots: DieColor[],
	placed: DieColor[],
) {
	const open = [...slots];
	for (const color of placed) {
		const index = open.indexOf(color);
		if (index >= 0) open.splice(index, 1);
	}
	return open;
}

function throwDarts(count: number) {
	game.throwDarts(count);
}

function onPoolClick(die: DieState) {
	if (game.phase !== "strategy") return;
	game.toggleInvest(die.id);
	selected.value = [];
}

function onInvestedClick(die: DieState) {
	if (game.phase !== "strategy") return;
	if (die.face && !die.used) {
		selected.value = selected.value.includes(die.id)
			? selected.value.filter((id) => id !== die.id)
			: [...selected.value, die.id];
		return;
	}
	game.toggleInvest(die.id);
}

function onCardClick(card: TmbCard) {
	if (game.phase !== "strategy" || !selected.value.length) return;
	game.applyDice(selected.value, card.uid);
	selected.value = [];
}

function onSlotClick(index: number) {
	const die = selectedDice.value.find((item) => item.face === "miss");
	if (!die) {
		message.warning("先在激活区选中一颗未命中的骰子");
		return;
	}
	game.chargeBackup(index, die.id);
	selected.value = selected.value.filter((id) => id !== die.id);
}

function onUnlockClick(uid: string) {
	if (!selected.value.length) {
		message.warning("先在激活区选中若干骰子");
		return;
	}
	game.claimUnlock(uid, selected.value);
	selected.value = [];
}

function hpPercent(card: TmbCard) {
	return Math.max(0, Math.min(100, (card.life / card.maxLife) * 100));
}

function colorName(color: DieColor) {
	return DIE_META[color].label;
}

onMounted(() => {
	pickHero.value = game.heroNo;
	pickDictator.value = game.dictatorNo;
	game.refreshSave();
	window.addEventListener("keydown", onZoomKeydown);
});

onUnmounted(() => {
	window.removeEventListener("keydown", onZoomKeydown);
});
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
				<h1
					class="font-serif text-[calc(24px*var(--ui-fs))] font-bold tracking-wide text-[#f5c96a]">
					选择英雄
				</h1>
				<div
					class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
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
								class="truncate text-[calc(14.5px*var(--ui-fs))] font-medium">
								{{ hero.name }}
							</p>
						</div>
					</button>
				</div>

				<h1 class="mt-4 text-[calc(23px*var(--ui-fs))] font-semibold">
					选择独裁者
				</h1>
				<div class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
					<button
						v-for="boss in DICTATORS"
						:key="boss.no"
						type="button"
						class="group overflow-hidden rounded-xl border text-left transition-colors"
						:class="
							pickDictator === boss.no
								? 'border-rose-300/70 bg-rose-400/10 ring-2 ring-rose-300/40'
								: 'border-white/10 bg-white/[0.03] hover:border-amber-300/45'
						"
						@click="pickDictator = boss.no">
						<div
							v-hover-preview="bossArt(boss.no)"
							class="relative">
							<img
								:src="bossArt(boss.no)"
								alt=""
								class="block w-full" />
							<ZoomBadge @zoom="zoom = bossArt(boss.no)" />
							<span
								class="absolute bottom-1 left-1 rounded bg-black/65 px-1.5 py-0.5 text-[calc(12.5px*var(--ui-small-fs))] text-amber-200/90 hover:bg-black/85"
								@click.stop="toggleBossFace(boss.no)">
								{{
									bossFace(boss.no) === "a"
										? "设置面 ▸ 效果面"
										: "效果面 ▸ 设置面"
								}}
							</span>
						</div>
						<div class="p-1.5">
							<p
								class="truncate text-[calc(14.5px*var(--ui-fs))] font-medium">
								{{ boss.name }}
							</p>
							<p
								class="text-[calc(13px*var(--ui-small-fs))] text-white/45">
								生命 {{ boss.life }} / 攻击 {{ boss.damage }} ·
								{{ boss.type }}
							</p>
						</div>
					</button>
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
							class="mt-0.5 text-[calc(13.5px*var(--ui-small-fs))] text-white/45">
							{{ game.savedInfo.hero }} · 第
							{{ game.savedInfo.day }} 天
							{{ formatDateTime(game.savedInfo.at) }}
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
							class="rounded-full border border-white/15 px-3 py-1.5 text-[calc(14.5px*var(--ui-fs))] text-white/45 hover:border-white/35 hover:text-white/75"
							@click="game.clearSave()">
							删除存档
						</button>
					</div>
				</div>

				<!-- 难度等级 -->
				<div
					class="mt-4 rounded-xl border border-white/10 bg-white/[0.03] p-3">
					<p
						class="text-[calc(14.5px*var(--ui-fs))] tracking-wide text-white/45">
						难度等级
					</p>
					<div class="mt-3 max-w-[560px] pb-6">
						<n-slider
							v-model:value="pickLevel"
							:min="1"
							:max="LEVEL_NAMES.length"
							step="mark"
							:marks="levelMarks"
							:format-tooltip="levelTooltip"
							show-tooltip />
					</div>
					<p
						class="mt-1 text-[calc(13px*var(--ui-small-fs))] text-white/45">
						等级 {{ pickLevel }}「{{ LEVEL_NAMES[pickLevel - 1] }}」
						· 等级越高，遭遇堆里保留的独裁者遭遇越多
					</p>
				</div>

				<button
					type="button"
					class="mt-4 bo-btn-primary px-6 py-2 text-[calc(16px*var(--ui-fs))]"
					@click="start">
					开始游戏
				</button>
				<p
					class="mt-2 text-[calc(13.5px*var(--ui-small-fs))] text-white/30">
					<button
						type="button"
						class="underline decoration-white/20 underline-offset-2 hover:text-white/60"
						@click="zoom = STRONG_ICON_CHART">
						查看卡面图标对照表
					</button>
				</p>
			</section>

			<template v-else>
				<!-- 顶栏 -->
				<div
					class="flex flex-wrap items-center gap-2 text-[calc(14.5px*var(--ui-fs))] text-white/50">
					<span class="text-rose-200">第 {{ game.day }} 天</span>
					<span
						class="rounded bg-white/10 px-1.5 py-0.5 text-[calc(13px*var(--ui-small-fs))] text-white/55"
						:title="`难度等级 ${game.level}：${LEVEL_NAMES[game.level - 1]}`">
						等级 {{ game.level }}
					</span>
					<span class="text-white/15">|</span>
					<span>
						{{
							game.phase === "activate"
								? game.restPending
									? "休整阶段"
									: "激活阶段"
								: game.phase === "strategy"
									? `策略阶段 · 剩余投掷 ${game.throwsLeft}/${game.strategyRate}`
									: game.phase === "settle"
										? `结算 · ${SETTLE_LABEL[game.settleStep]}`
										: "游戏结束"
						}}
					</span>
					<span class="text-white/15">|</span>
					<span class="text-rose-300"
						>♥ {{ game.hp }}/{{ HP_CAP }}</span
					>
					<span class="text-white/15">|</span>
					<span
						>骰池 {{ game.pool.length }} · 激活区
						{{ game.invested.length }} · 消耗区
						{{ game.spent.length }}</span
					>
					<span v-if="game.combatNo > 1" class="text-amber-300"
						>交战 {{ game.combatNo }}</span
					>
					<span v-if="game.endgame" class="text-rose-300">终局</span>
					<span
						v-if="game.enhanced"
						class="rounded bg-amber-300/20 px-1 text-amber-200">
						强化天赋
					</span>
					<span
						v-if="game.bannedColors.length"
						class="text-orange-200">
						禁止投入：{{
							game.bannedColors.map(colorName).join(" / ")
						}}
					</span>
					<div class="ml-auto flex items-center gap-1.5">
						<button
							type="button"
							class="replay-allow press cursor-pointer rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[calc(14.5px*var(--ui-fs))] hover:border-white/25 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-amber-300/50 focus-visible:outline-none lg:hidden"
							title="查看本局战报"
							@click="logShow = true">
							战报
						</button>
						<button
							type="button"
							class="replay-allow press cursor-pointer rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[calc(14.5px*var(--ui-fs))] hover:border-white/25 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-amber-300/50 focus-visible:outline-none"
							title="查看卡面图标对照表"
							@click="zoom = STRONG_ICON_CHART">
							图标
						</button>
						<button
							v-if="!replayMode"
							type="button"
							class="press rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[calc(14.5px*var(--ui-fs))] hover:border-white/25 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
							@click="exitShow = true">
							退出
						</button>
					</div>
				</div>

				<div
					class="strong-layout grid gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-[260px_minmax(0,1fr)_260px] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden">
					<!-- 左：英雄 + 备用计划 + 骰池 -->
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
							:image="heroArt()"
							:name="game.hero.name"
							:hp="game.hp"
							:hp-cap="HP_CAP"
							:strategy="game.strategyRate"
							:recover="game.recoverRate"
							:note="game.enhanced ? '（强化）' : ''"
							@zoom="zoom = heroArt()" />
						<!-- 备用计划骰槽 -->
						<div
							class="rounded-xl border border-fuchsia-400/25 bg-fuchsia-400/[0.05] p-3">
							<div class="flex items-center justify-between">
								<p
									class="text-[calc(14px*var(--ui-fs))] tracking-wide text-fuchsia-200/70">
									备用计划
								</p>
								<span
									class="text-[calc(13px*var(--ui-small-fs))] text-white/35">
									{{ game.backupCharged }}/{{
										game.backup.length
									}}
								</span>
							</div>
							<div class="mt-1.5 flex gap-1.5">
								<button
									v-for="(slot, index) in game.backup"
									:key="index"
									type="button"
									class="grid h-9 w-9 place-items-center rounded border text-[calc(13px*var(--ui-small-fs))] font-bold"
									:class="
										slot.dice.length
											? 'border-fuchsia-300/70 ring-1 ring-fuchsia-300/40'
											: 'border-white/15 opacity-70'
									"
									:style="{
										backgroundColor: slot.color
											? DIE_META[slot.color].bg
											: 'rgba(255,255,255,0.06)',
									}"
									:title="
										slot.color
											? `${DIE_META[slot.color].label}色骰槽`
											: '通用骰槽'
									"
									@click="onSlotClick(index)">
									{{
										slot.dice.length ||
										(slot.color ? "" : "任")
									}}
								</button>
							</div>
							<div class="mt-1.5 flex flex-wrap gap-1.5">
								<button
									v-if="game.hero.no !== 3"
									type="button"
									class="rounded border border-fuchsia-300/40 px-2 py-0.5 text-[calc(13px*var(--ui-small-fs))] text-fuchsia-100 disabled:opacity-35"
									:disabled="
										!game.backupCharged ||
										!!game.pendingBackupSlot
									"
									:title="`${game.hero.backup}：${game.hero.backupText}`"
									@click="game.useBackup()">
									使用备用计划
								</button>
								<button
									type="button"
									class="rounded border border-amber-300/50 px-2 py-0.5 text-[calc(13px*var(--ui-small-fs))] text-amber-100 disabled:opacity-35"
									:disabled="!game.canFlip"
									@click="game.flipHero()">
									翻至强化天赋
								</button>
							</div>
							<!-- E 细胞：选要消耗哪个骰槽 -->
							<div
								v-if="game.pendingBackupSlot"
								class="mt-1.5 rounded border border-fuchsia-300/40 bg-fuchsia-400/[0.08] p-1.5">
								<p
									class="text-[calc(12.5px*var(--ui-small-fs))] text-fuchsia-100/80">
									E
									细胞：选一个骰槽消耗（决定把哪种颜色的普通命中改成暴击）
								</p>
								<div class="mt-1 flex flex-wrap gap-1">
									<button
										v-for="entry in game.chargedSlots"
										:key="entry.index"
										type="button"
										class="grid h-7 w-7 place-items-center rounded border border-white/25 text-[calc(12.5px*var(--ui-small-fs))]"
										:style="{
											backgroundColor: entry.slot.color
												? DIE_META[entry.slot.color].bg
												: 'rgba(255,255,255,0.06)',
										}"
										@click="game.useBackup(entry.index)">
										{{
											entry.slot.color
												? DIE_META[entry.slot.color]
														.label
												: entry.slot.dice[0]
													? DIE_META[
															entry.slot.dice[0]
																.color
														].label
													: "任"
										}}
									</button>
								</div>
							</div>
							<!-- 长剑：选要收回的骰子 -->
							<div
								v-if="game.pendingBackupSword"
								class="mt-1.5 rounded border border-fuchsia-300/40 bg-fuchsia-400/[0.08] p-1.5">
								<p
									class="text-[calc(12.5px*var(--ui-small-fs))] text-fuchsia-100/80">
									长剑：选一颗从已击败敌人身上收回的骰子
								</p>
								<div class="mt-1 flex flex-wrap gap-1">
									<button
										v-for="entry in game.swordDice"
										:key="entry.dieId"
										type="button"
										class="rounded border border-white/20 px-1.5 py-0.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/70 hover:border-fuchsia-300/60 hover:text-white"
										@click="game.useSword(entry.dieId)">
										{{ DIE_META[entry.color].label }} ·
										{{ entry.cardName }}
									</button>
								</div>
							</div>
						</div>

						<DiceTray
							compact
							:pool="game.pool"
							:invested="game.invested"
							:selected="selected"
							:pool-enabled="game.phase === 'strategy'"
							:pool-disabled-colors="game.bannedColors"
							invested-title="投入区骰子"
							@pool-click="onPoolClick"
							@invested-click="onInvestedClick">
							<div class="mt-2 flex flex-wrap gap-1.5">
								<button
									type="button"
									class="rounded-lg bg-sky-400 px-3 py-1.5 text-[calc(14.5px*var(--ui-fs))] font-semibold text-sky-950 disabled:opacity-35"
									:disabled="
										game.phase !== 'strategy' ||
										!game.throwsLeft ||
										!!game.pendingAttr ||
										game.pendingIgnoreTarget ||
										game.pendingSwap ||
										game.oxidizerPicks > 0
									"
									@click="game.rollInvested()">
									掷骰（剩余 {{ game.throwsLeft }} 次）
								</button>
								<button
									type="button"
									class="rounded-lg border border-white/15 px-3 py-1.5 text-[calc(14.5px*var(--ui-fs))] disabled:opacity-35"
									:disabled="
										game.phase !== 'strategy' ||
										!!game.pendingAttr ||
										game.pendingIgnoreTarget ||
										game.pendingSwap ||
										game.oxidizerPicks > 0
									"
									@click="game.toSettlement()">
									进入结算
								</button>
							</div>
						</DiceTray>
					</section>

					<!-- 中：天数 + 牌堆 + 激活区 -->
					<section
						class="strong-main replay-scroll flex flex-col gap-2 lg:min-h-0 lg:overflow-y-auto">
						<div
							class="space-y-1.5 rounded-xl border p-2.5"
							:class="
								game.phase === 'strategy'
									? 'border-emerald-400/30 bg-emerald-400/[0.07]'
									: 'border-sky-400/30 bg-sky-400/[0.07]'
							">
							<p
								class="text-[calc(14.5px*var(--ui-fs))] font-medium">
								<template v-if="game.pendingAttr">
									{{
										game.pendingAttr.reason
									}}：选择要减少的属性（{{
										game.pendingAttr.amount
									}}
									点，剩 {{ game.pendingAttr.remaining }} 次）
								</template>
								<template v-else-if="game.pendingIgnoreTarget">
									时间跳跃：选择要忽略效果的敌人
								</template>
								<template v-else-if="game.pendingScout">
									侦查「{{
										game.pendingScout.name
									}}」的惩罚：选择如何支付
								</template>
								<template v-else-if="game.pendingDart">
									危险的飞镖：选择要投掷的骰子数量
								</template>
								<template v-else-if="game.pendingEncounter">
									莫尔诺遭遇「{{
										game.pendingEncounter.name
									}}」：选择战斗或跳过
								</template>
								<template v-else-if="game.restPending">
									本场战斗结束：选择休息或侦查
									<span
										v-if="game.extraScouts"
										class="text-emerald-200">
										（高级鱼竿：还能额外侦查
										{{ game.extraScouts }} 次）
									</span>
								</template>
								<template v-else-if="game.phase === 'activate'">
									第 {{ game.day }} 天 · 战斗序列需要
									{{ game.day }} Pt
									<span class="text-fuchsia-200">
										<template v-if="game.battlePtMod !== 0">
											（影袭者修正
											{{ game.battlePtMod > 0 ? "+" : ""
											}}{{ game.battlePtMod }} Pt）
										</template>
									</span>
									<span
										v-if="game.endgameDue"
										class="text-rose-200">
										（已达独裁者最小天数
										{{ game.dictator.minDays }}，必须开战）
									</span>
								</template>
								<template v-else-if="game.phase === 'strategy'">
									交战
								</template>
								<template v-else-if="game.phase === 'settle'">
									结算第 {{ game.settleStep }} 步：{{
										SETTLE_LABEL[game.settleStep]
									}}
								</template>
								<template v-else>对局结束</template>
							</p>

							<!-- 时间跳跃：交战开始时挑 1 名敌人忽略效果 -->
							<div
								v-if="game.pendingIgnoreTarget"
								class="rounded-lg border border-fuchsia-400/30 bg-fuchsia-400/[0.08] p-2">
								<p
									class="text-[calc(13.5px*var(--ui-small-fs))] text-fuchsia-100/80">
									时间跳跃：消耗 1
									颗备用计划骰，本场交战忽略某名敌人的【特殊】/【后续】
								</p>
								<div class="mt-1 flex flex-wrap gap-1.5">
									<button
										v-for="card in game.ignoreTargets"
										:key="card.uid"
										type="button"
										class="rounded border border-white/20 px-2 py-0.5 text-[calc(13px*var(--ui-small-fs))] text-white/70 hover:border-fuchsia-300/60 hover:text-white"
										:title="card.effect ?? ''"
										@click="
											game.chooseIgnoreEffect(card.uid)
										">
										{{ card.name }}
									</button>
									<button
										type="button"
										class="rounded border border-white/15 px-2 py-0.5 text-[calc(13px*var(--ui-small-fs))] text-white/45"
										@click="game.skipIgnoreEffect()">
										不使用
									</button>
								</div>
							</div>

							<!-- 待选择的【即时】奖励 -->
							<div
								v-if="game.pendingRewards.length"
								class="rounded-lg border border-emerald-400/30 bg-emerald-400/[0.08] p-2">
								<p
									class="text-[calc(13.5px*var(--ui-small-fs))] text-emerald-100/80">
									来自
									{{
										game.pendingRewards
											.map((item) => item.source)
											.join("、")
									}}
									的即时奖励
								</p>
								<div
									v-for="reward in game.pendingRewards"
									:key="reward.uid"
									class="mt-1.5 rounded border border-white/10 bg-black/25 p-1.5">
									<div
										class="flex items-start justify-between gap-1">
										<p
											class="text-[calc(12.5px*var(--ui-small-fs))] leading-5 text-white/55">
											{{ reward.text }}
										</p>
										<button
											type="button"
											class="shrink-0 rounded border border-white/15 px-1.5 py-0.5 text-[calc(12px*var(--ui-small-fs))] text-white/40 hover:border-rose-300/50 hover:text-rose-200"
											@click="
												game.dropReward(reward.uid)
											">
											放弃
										</button>
									</div>

									<!-- 二选一属性 -->
									<div
										v-if="reward.mode === 'instant'"
										class="mt-1 flex flex-wrap gap-1.5">
										<button
											type="button"
											class="rounded bg-emerald-400 px-2.5 py-1 text-[calc(13.5px*var(--ui-small-fs))] font-semibold text-[#04120c]"
											@click="
												game.gainRewardInstant(
													reward.uid,
												)
											">
											获得奖励
										</button>
										<button
											type="button"
											class="rounded border border-amber-300/50 px-2.5 py-1 text-[calc(13.5px*var(--ui-small-fs))] text-amber-100"
											@click="
												game.steamRobot(reward.uid)
											">
											放弃奖励 +1 生命
										</button>
									</div>
									<div
										v-else-if="reward.mode === 'keep'"
										class="mt-1 flex flex-wrap gap-1.5">
										<button
											type="button"
											class="rounded bg-emerald-400 px-2.5 py-1 text-[calc(13.5px*var(--ui-small-fs))] font-semibold text-[#04120c]"
											@click="
												game.gainRewardInstant(
													reward.uid,
												)
											">
											立即结算
										</button>
										<button
											type="button"
											class="rounded border border-amber-300/50 px-2.5 py-1 text-[calc(13.5px*var(--ui-small-fs))] text-amber-100"
											@click="
												game.keepRewardAsItem(
													reward.uid,
												)
											">
											寻宝者：留作一次性物品
										</button>
									</div>
									<div
										v-else-if="reward.mode === 'stat'"
										class="mt-1 flex flex-wrap gap-1.5">
										<button
											v-for="option in reward.options"
											:key="option.key"
											type="button"
											class="rounded bg-emerald-400 px-2.5 py-1 text-[calc(13.5px*var(--ui-small-fs))] font-semibold text-[#04120c]"
											@click="
												game.gainRewardStat(
													reward.uid,
													option.key,
												)
											">
											+{{ option.amount }}【{{
												option.key === "strategy"
													? "策略"
													: "恢复"
											}}】
										</button>
									</div>

									<!-- 自己选侦查哪堆 -->
									<div
										v-else-if="reward.mode === 'scout'"
										class="mt-1 flex flex-wrap gap-1.5">
										<button
											type="button"
											class="rounded border border-white/20 px-2 py-0.5 text-[calc(13px*var(--ui-small-fs))] text-white/70 hover:border-emerald-300/60 hover:text-white"
											@click="
												game.scoutReward(
													reward.uid,
													'one',
												)
											">
											侦查 1Pt 堆
										</button>
										<button
											type="button"
											class="rounded border border-white/20 px-2 py-0.5 text-[calc(13px*var(--ui-small-fs))] text-white/70 hover:border-emerald-300/60 hover:text-white"
											@click="
												game.scoutReward(
													reward.uid,
													'five',
												)
											">
											侦查 5Pt 堆
										</button>
										<button
											type="button"
											class="rounded border border-white/20 px-2 py-0.5 text-[calc(13px*var(--ui-small-fs))] text-white/70 hover:border-emerald-300/60 hover:text-white"
											@click="
												game.scoutReward(
													reward.uid,
													'encounter',
												)
											">
											侦查遭遇堆
										</button>
									</div>

									<!-- 自己挑骰子放进备用计划 -->
									<div
										v-else-if="reward.mode === 'backup'"
										class="mt-1">
										<div class="flex flex-wrap gap-1">
											<button
												v-for="die in rewardDice(
													reward,
												)"
												:key="die.id"
												type="button"
												class="grid h-7 w-7 place-items-center rounded border text-[calc(12.5px*var(--ui-small-fs))]"
												:class="
													(
														rewardSel[reward.uid] ??
														[]
													).includes(die.id)
														? 'border-emerald-300 ring-2 ring-emerald-300/60'
														: 'border-white/20'
												"
												:style="{
													backgroundColor:
														DIE_META[die.color].bg,
												}"
												@click="
													toggleRewardDie(
														reward.uid,
														die.id,
														reward.limit ?? 1,
													)
												">
												{{ DIE_META[die.color].label }}
											</button>
											<span
												v-if="
													!rewardDice(reward).length
												"
												class="text-[calc(12.5px*var(--ui-small-fs))] text-white/25">
												{{
													reward.from === "abolished"
														? "没有已废除的骰子"
														: "消耗区没有可放的骰子"
												}}
											</span>
										</div>
										<button
											type="button"
											class="mt-1 rounded bg-emerald-400 px-2.5 py-1 text-[calc(13px*var(--ui-small-fs))] font-semibold text-[#04120c] disabled:opacity-35"
											:disabled="
												!(rewardSel[reward.uid] ?? [])
													.length
											"
											@click="
												confirmRewardBackup(reward)
											">
											放入备用计划（{{
												(rewardSel[reward.uid] ?? [])
													.length
											}}/{{ reward.limit ?? 1 }}）
										</button>
									</div>
								</div>
							</div>

							<!-- 盖斯特「抓取 / 索取」：与牌堆顶互换 -->
							<div
								v-if="game.pendingSwap"
								class="rounded-lg border border-violet-400/40 bg-violet-400/[0.08] p-2">
								<p
									class="text-[calc(13.5px*var(--ui-small-fs))] text-violet-100/85">
									{{ game.enhanced ? "索取" : "抓取" }}：选择
									1 名敌人与对应牌堆顶部互换（可以不换）
								</p>
								<div class="mt-1 flex flex-wrap gap-1.5">
									<button
										v-for="card in game.swapCandidates"
										:key="card.uid"
										type="button"
										class="rounded border border-white/20 px-2 py-0.5 text-[calc(13px*var(--ui-small-fs))] text-white/75 hover:border-violet-300/60 hover:text-white"
										@click="game.swapWithPile(card.uid)">
										{{ card.name }}（{{ card.pt }}Pt）
									</button>
									<button
										type="button"
										class="rounded border border-white/15 px-2 py-0.5 text-[calc(13px*var(--ui-small-fs))] text-white/45"
										@click="game.skipSwap()">
										不互换
									</button>
								</div>
							</div>

							<!-- 氧化终局：选择启用的技能 -->
							<div
								v-if="game.oxidizerPicks > 0"
								class="rounded-lg border border-sky-400/40 bg-sky-400/[0.08] p-2">
								<p
									class="text-[calc(13.5px*var(--ui-small-fs))] text-sky-100/85">
									氧化：选择
									{{ game.oxidizerPicks }} 项技能（已选
									{{ game.oxidizerSkills.length }}）
								</p>
								<div class="mt-1 flex flex-col gap-1">
									<button
										v-for="skill in game.OXIDIZER_SKILLS"
										:key="skill.key"
										type="button"
										class="rounded border px-2 py-1 text-left text-[calc(13px*var(--ui-small-fs))] transition-colors"
										:class="
											game.oxidizerSkills.includes(
												skill.key,
											)
												? 'border-emerald-300/60 bg-emerald-400/15 text-emerald-100'
												: 'border-white/15 text-white/70 hover:border-sky-300/60 hover:text-white'
										"
										:disabled="
											game.oxidizerSkills.includes(
												skill.key,
											)
										"
										@click="
											game.pickOxidizerSkill(skill.key)
										">
										<span class="font-medium">
											{{ skill.name }}
										</span>
										<span class="text-white/45">
											— {{ skill.text }}
										</span>
									</button>
								</div>
							</div>

							<!-- 物品需要选择目标 / 骰子 -->
							<div
								v-if="game.pendingItemTarget"
								class="rounded-lg border border-emerald-300/40 bg-emerald-400/[0.08] p-2">
								<p
									class="text-[calc(13.5px*var(--ui-small-fs))] text-emerald-100/85">
									<template
										v-if="
											game.pendingItemTarget.kind ===
											'defeat'
										">
										选择要击败并弃置的非独裁者敌人
									</template>
									<template
										v-else-if="
											game.pendingItemTarget.kind ===
											'finishOff'
										">
										选择要击败的敌人（生命 ≤ 1）
									</template>
									<template
										v-else-if="
											game.pendingItemTarget.kind ===
											'ignore'
										">
										选择要忽略效果的敌人
									</template>
									<template
										v-else-if="
											game.pendingItemTarget.kind ===
											'ignoreFollowup'
										">
										选择要忽略【后续】的敌人
									</template>
									<template
										v-else-if="
											game.pendingItemTarget.kind ===
											'recoverColor'
										">
										选择要恢复的颜色（该颜色所有已消耗骰子）
									</template>
									<template
										v-else-if="
											game.pendingItemTarget.kind ===
											'transfer'
										">
										香蕉薰：选择要转移的伤害
									</template>
									<template v-else>
										选择要放进备用计划的骰子（已废除 /
										已消耗）
									</template>
								</p>
								<div
									v-if="
										game.pendingItemTarget.kind ===
											'defeat' ||
										game.pendingItemTarget.kind ===
											'finishOff' ||
										game.pendingItemTarget.kind ===
											'ignore' ||
										game.pendingItemTarget.kind ===
											'ignoreFollowup'
									"
									class="mt-1 flex flex-wrap gap-1.5">
									<button
										v-for="card in game.pendingItemCards"
										:key="card.uid"
										type="button"
										class="rounded border border-white/20 px-2 py-0.5 text-[calc(13px*var(--ui-small-fs))] text-white/75 hover:border-emerald-300/60 hover:text-white"
										@click="
											game.resolveItemTarget(card.uid)
										">
										{{ card.name }}（♥{{ card.life }}）
									</button>
								</div>
								<div
									v-else-if="
										game.pendingItemTarget.kind ===
										'recoverColor'
									"
									class="mt-1 flex flex-wrap gap-1">
									<button
										v-for="color in [
											'yellow',
											'green',
											'blue',
											'purple',
											'red',
										]"
										:key="color"
										type="button"
										class="grid h-7 w-7 place-items-center rounded border border-white/20 text-[calc(12.5px*var(--ui-small-fs))]"
										:style="{
											backgroundColor:
												DIE_META[color as DieColor].bg,
										}"
										@click="
											game.resolveItemColor(
												color as DieColor,
											)
										">
										{{ DIE_META[color as DieColor].label }}
									</button>
								</div>
								<div
									v-else-if="
										game.pendingItemTarget.kind ===
										'transfer'
									"
									class="mt-1 flex flex-col gap-1">
									<button
										v-for="option in game.transferOptions"
										:key="`${option.sourceUid}-${option.victimUid}`"
										type="button"
										class="rounded border border-white/20 px-2 py-0.5 text-left text-[calc(13px*var(--ui-small-fs))] text-white/75 hover:border-emerald-300/60 hover:text-white"
										@click="
											game.resolveTransfer(
												option.sourceUid,
												option.victimUid,
											)
										">
										{{ option.sourceName }}（{{
											option.amount
										}}）→
										{{ option.victimName }}
									</button>
									<span
										v-if="!game.transferOptions.length"
										class="text-[calc(12.5px*var(--ui-small-fs))] text-white/25">
										没有符合条件的组合（需要一名敌人身上的已应用伤害足以击败另一名）
									</span>
								</div>
								<div v-else class="mt-1 flex flex-wrap gap-1">
									<button
										v-for="die in game.itemBackupDice"
										:key="die.id"
										type="button"
										class="grid h-7 w-7 place-items-center rounded border border-white/20 text-[calc(12.5px*var(--ui-small-fs))]"
										:style="{
											backgroundColor:
												DIE_META[die.color].bg,
										}"
										@click="game.resolveItemBackup(die.id)">
										{{ DIE_META[die.color].label }}
									</button>
									<span
										v-if="!game.itemBackupDice.length"
										class="text-[calc(12.5px*var(--ui-small-fs))] text-white/25">
										没有可用的骰子
									</span>
								</div>
								<button
									type="button"
									class="mt-1.5 rounded border border-white/15 px-2 py-0.5 text-[calc(13px*var(--ui-small-fs))] text-white/45"
									@click="game.cancelItemTarget()">
									取消
								</button>
							</div>

							<!-- 小型盔甲：生命损失可以改用属性抵扣 -->
							<div
								v-if="hpLossTop"
								class="rounded-lg border border-sky-300/40 bg-sky-400/[0.08] p-2">
								<p
									class="text-[calc(13.5px*var(--ui-small-fs))] text-sky-100/85">
									小型盔甲 · {{ hpLossTop.reason }}：还要减少
									{{ hpLossTop.amount }} 点【生命】
								</p>
								<div class="mt-1 flex flex-wrap gap-1.5">
									<button
										type="button"
										class="rounded bg-sky-400 px-2 py-0.5 text-[calc(13.5px*var(--ui-small-fs))] font-semibold text-[#02121c]"
										@click="game.payHpLoss('hp')">
										-1【生命】
									</button>
									<button
										type="button"
										class="rounded border border-white/25 px-2 py-0.5 text-[calc(13.5px*var(--ui-small-fs))] text-white/75 hover:border-sky-300/60 hover:text-white"
										@click="game.payHpLoss('strategy')">
										-1【策略】
									</button>
									<button
										type="button"
										class="rounded border border-white/25 px-2 py-0.5 text-[calc(13.5px*var(--ui-small-fs))] text-white/75 hover:border-sky-300/60 hover:text-white"
										@click="game.payHpLoss('recover')">
										-1【恢复】
									</button>
								</div>
							</div>

							<!-- 后续效果环节：可以先打出忽略【后续】的物品 -->
							<div
								v-if="game.followupOffered"
								class="flex flex-wrap items-center gap-1.5 rounded-lg border border-amber-300/40 bg-amber-400/[0.08] p-2">
								<span
									class="text-[calc(13.5px*var(--ui-small-fs))] text-amber-100/85">
									后续效果环节：可先打出「海藻飘带」忽略 1
									名敌人的【后续】
								</span>
								<button
									type="button"
									class="rounded bg-amber-400 px-2 py-0.5 text-[calc(13.5px*var(--ui-small-fs))] font-semibold text-[#1a1200]"
									@click="game.skipFollowupItem()">
									不用物品，继续
								</button>
							</div>

							<!-- 辛德：骰子数值 -1 换属性 +1 -->
							<div
								v-if="game.xindeCandidates.length"
								class="rounded-lg border border-rose-300/40 bg-rose-400/[0.08] p-2">
								<p
									class="text-[calc(13.5px*var(--ui-small-fs))] text-rose-100/85">
									辛德：选择 1 颗骰子把数值 -1，换取任意属性
									+1
								</p>
								<div class="mt-1 flex flex-wrap gap-1">
									<button
										v-for="die in game.xindeCandidates"
										:key="die.id"
										type="button"
										class="rounded border px-2 py-0.5 text-[calc(13px*var(--ui-small-fs))]"
										:class="
											game.xindeDie === die.id
												? 'border-rose-300 text-white'
												: 'border-white/20 text-white/70'
										"
										@click="game.xindePick(die.id)">
										{{ DIE_META[die.color].label }}
										{{ die.face === "crit" ? 2 : 1 }}
									</button>
								</div>
								<div
									v-if="game.xindeDie"
									class="mt-1 flex flex-wrap gap-1.5">
									<button
										type="button"
										class="rounded bg-rose-400 px-2 py-0.5 text-[calc(13.5px*var(--ui-small-fs))] font-semibold text-[#1c0208]"
										@click="game.xindeGain('hp')">
										+1【生命】
									</button>
									<button
										type="button"
										class="rounded border border-white/25 px-2 py-0.5 text-[calc(13.5px*var(--ui-small-fs))] text-white/75"
										@click="game.xindeGain('strategy')">
										+1【策略】
									</button>
									<button
										type="button"
										class="rounded border border-white/25 px-2 py-0.5 text-[calc(13.5px*var(--ui-small-fs))] text-white/75"
										@click="game.xindeGain('recover')">
										+1【恢复】
									</button>
								</div>
							</div>

							<!-- 闪电手杖（解锁遭遇 10） -->
							<div
								v-if="game.staffColors.length"
								class="rounded-lg border border-cyan-300/40 bg-cyan-400/[0.08] p-2">
								<p
									class="text-[calc(13.5px*var(--ui-small-fs))] text-cyan-100/85">
									闪电手杖：消耗骰池 1
									颗骰子，把该颜色所有未命中改为【普通命中】
								</p>
								<div class="mt-1 flex flex-wrap gap-1">
									<button
										v-for="color in game.staffColors"
										:key="color"
										type="button"
										class="grid h-7 w-7 place-items-center rounded border border-white/20 text-[calc(12.5px*var(--ui-small-fs))] text-black/80"
										:style="{
											backgroundColor: DIE_META[color].bg,
										}"
										@click="game.useStaff(color)">
										{{ DIE_META[color].label }}
									</button>
								</div>
							</div>

							<!-- 山寨乌木制品：弃置物品后的免费侦查 -->
							<div
								v-if="game.pendingFreeScout"
								class="flex flex-wrap items-center gap-1.5 rounded-lg border border-lime-300/40 bg-lime-400/[0.08] p-2">
								<span
									class="text-[calc(13.5px*var(--ui-small-fs))] text-lime-100/85">
									山寨乌木制品：选择要侦查的牌堆
								</span>
								<button
									type="button"
									class="rounded bg-lime-400 px-2 py-0.5 text-[calc(13.5px*var(--ui-small-fs))] font-semibold text-[#101a02]"
									@click="game.freeScout('one')">
									1Pt
								</button>
								<button
									type="button"
									class="rounded bg-lime-400 px-2 py-0.5 text-[calc(13.5px*var(--ui-small-fs))] font-semibold text-[#101a02]"
									@click="game.freeScout('five')">
									5Pt
								</button>
								<button
									type="button"
									class="rounded bg-lime-400 px-2 py-0.5 text-[calc(13.5px*var(--ui-small-fs))] font-semibold text-[#101a02]"
									@click="game.freeScout('encounter')">
									遭遇
								</button>
							</div>

							<!-- 达兹特「影袭者」：战斗序列 +1 或敌人 Pt -1 -->
							<div
								v-if="game.pendingShadow"
								class="flex flex-wrap items-center gap-1.5 rounded-lg border border-fuchsia-400/30 bg-fuchsia-400/[0.08] p-2">
								<span
									class="text-[calc(13.5px*var(--ui-small-fs))] text-fuchsia-100/80">
									影袭者：
								</span>
								<button
									type="button"
									class="rounded bg-fuchsia-400 px-3 py-1 text-[calc(14px*var(--ui-fs))] font-semibold text-[#1a0512]"
									@click="game.chooseShadow('plus')">
									战斗序列 +1
								</button>
								<button
									type="button"
									class="rounded border border-white/25 px-3 py-1 text-[calc(14px*var(--ui-fs))] text-white/75"
									@click="game.chooseShadow('minus')">
									敌人 Pt -1
								</button>
							</div>

							<!-- 恢复骰子（结算第 4 步，放在中栏最上方） -->
							<div
								v-if="
									game.phase === 'settle' &&
									game.settleStep === 4
								"
								class="rounded-lg border border-emerald-400/25 bg-emerald-400/[0.06] p-2">
								<p
									class="text-[calc(14px*var(--ui-fs))] text-emerald-200/80">
									恢复骰子（{{ game.recoveredThisStep }}/{{
										game.recoverRate
									}}）
								</p>
								<div class="mt-1 flex flex-wrap gap-1">
									<button
										v-for="die in game.spent"
										:key="die.id"
										type="button"
										class="grid h-7 w-7 place-items-center overflow-hidden rounded border border-white/20 hover:ring-2 hover:ring-emerald-300/70"
										:style="{
											backgroundColor:
												DIE_META[die.color].bg,
										}"
										@click="game.recoverPick(die.id)">
										<span
											class="text-[calc(13px*var(--ui-small-fs))] text-white/80">
											{{ DIE_META[die.color].label }}
										</span>
									</button>
									<span
										v-if="!game.spent.length"
										class="text-[calc(13.5px*var(--ui-small-fs))] text-white/25">
										消耗区没有骰子
									</span>
								</div>
								<button
									type="button"
									class="mt-1.5 rounded bg-emerald-400 px-3 py-1 text-[calc(14px*var(--ui-fs))] font-semibold text-[#04120c]"
									@click="game.settleNext()">
									{{
										game.recoveredThisStep === 0
											? "跳过恢复"
											: "确认恢复并继续"
									}}
								</button>
							</div>

							<!-- 选择要减少的属性（辛德 / 藤壶） -->
							<div
								v-if="game.pendingAttr"
								class="flex flex-wrap gap-1.5 rounded-lg border border-rose-400/30 bg-rose-500/[0.08] p-2">
								<button
									type="button"
									class="rounded bg-rose-400 px-3 py-1 text-[calc(14.5px*var(--ui-fs))] font-semibold text-[#1a0508]"
									@click="game.chooseAttrLoss('hp')">
									【生命】 -{{ game.pendingAttr.amount }}
								</button>
								<button
									type="button"
									class="rounded border border-white/25 px-3 py-1 text-[calc(14.5px*var(--ui-fs))] text-white/75 disabled:opacity-35"
									:disabled="
										game.strategyRate -
											game.pendingAttr.amount <
										1
									"
									@click="game.chooseAttrLoss('strategy')">
									【策略】 -{{ game.pendingAttr.amount }}
								</button>
								<button
									type="button"
									class="rounded border border-white/25 px-3 py-1 text-[calc(14.5px*var(--ui-fs))] text-white/75 disabled:opacity-35"
									:disabled="
										game.recoverRate -
											game.pendingAttr.amount <
										1
									"
									@click="game.chooseAttrLoss('recover')">
									【恢复】 -{{ game.pendingAttr.amount }}
								</button>
								<button
									v-if="game.pendingAttr.allowItem"
									type="button"
									class="rounded border border-amber-300/40 px-3 py-1 text-[calc(14.5px*var(--ui-fs))] text-amber-200/80"
									@click="game.chooseItemLoss()">
									改为弃置 1 个物品
								</button>
							</div>

							<!-- 侦查莫尔诺遭遇的惩罚 -->
							<CardBrief
								v-if="game.pendingScout"
								tone="rose"
								:clamp="0"
								:image="encounterImageOf(game.pendingScout)"
								:title="game.pendingScout.name"
								:text="
									game.pendingScout.scoutPenalty ===
									'lose1OrAbolish'
										? '废除 1 颗骰子，或 -1【生命】。'
										: '从骰池消耗 2 颗骰子，或废除 1 颗骰子。'
								"
								@zoom="
									zoom = encounterImageOf(game.pendingScout)
								">
								<div class="flex flex-wrap gap-1.5">
									<button
										v-if="
											game.pendingScout.scoutPenalty ===
											'lose1OrAbolish'
										"
										type="button"
										class="rounded bg-rose-400 px-3 py-1 text-[calc(14.5px*var(--ui-fs))] font-semibold text-[#1a0508]"
										@click="game.resolveScout('lose')">
										-1【生命】
									</button>
									<button
										v-else
										type="button"
										class="rounded bg-rose-400 px-3 py-1 text-[calc(14.5px*var(--ui-fs))] font-semibold text-[#1a0508]"
										@click="game.resolveScout('spend')">
										消耗 2 颗骰子
									</button>
									<button
										type="button"
										class="rounded border border-white/20 px-3 py-1 text-[calc(14.5px*var(--ui-fs))] text-white/70"
										@click="game.resolveScout('abolish')">
										废除 1 颗骰子
									</button>
								</div>
							</CardBrief>

							<!-- 危险的飞镖：自选骰子数 -->
							<div
								v-if="game.pendingDart"
								class="rounded-lg border border-amber-400/30 bg-amber-400/[0.07] p-2">
								<p
									class="text-[calc(13px*var(--ui-small-fs))] leading-6 text-white/50">
									投掷「任意数量」的骰子，总和要大于
									{{ 6 - game.strategyRate }}（= 6
									-【策略】）。 成功 +1【策略】，失败
									-1【生命】；未命中可放入备用计划。
								</p>
								<div
									class="mt-1.5 flex flex-wrap items-center gap-1.5">
									<div class="flex items-center gap-1">
										<button
											type="button"
											class="h-6 w-6 rounded border border-white/20 text-[calc(15px*var(--ui-fs))] leading-none text-white/70"
											@click="
												dartCount = Math.max(
													1,
													dartCount - 1,
												)
											">
											−
										</button>
										<span
											class="min-w-6 text-center text-[calc(15px*var(--ui-fs))] font-semibold">
											{{
												Math.min(
													dartCount,
													game.pool.length,
												)
											}}
										</span>
										<button
											type="button"
											class="h-6 w-6 rounded border border-white/20 text-[calc(15px*var(--ui-fs))] leading-none text-white/70"
											@click="
												dartCount = Math.min(
													game.pool.length,
													dartCount + 1,
												)
											">
											＋
										</button>
										<span
											class="text-[calc(13px*var(--ui-small-fs))] text-white/30">
											/ 骰池 {{ game.pool.length }}
										</span>
									</div>
									<button
										type="button"
										class="rounded bg-amber-300 px-3 py-1 text-[calc(14.5px*var(--ui-fs))] font-semibold text-[#1a1204] disabled:opacity-40"
										:disabled="!game.pool.length"
										@click="throwDarts(dartCount)">
										投掷
									</button>
								</div>
							</div>

							<!-- 莫尔诺二选一 -->
							<CardBrief
								v-if="game.pendingEncounter"
								tone="amber"
								:clamp="0"
								:image="encounterImageOf(game.pendingEncounter)"
								:title="game.pendingEncounter.name"
								:subtitle="
									encounterKindLabel(
										game.pendingEncounter.kind,
									)
								"
								:text="game.pendingEncounter.text"
								@zoom="
									zoom = encounterImageOf(
										game.pendingEncounter,
									)
								">
								<div class="flex flex-wrap gap-1.5">
									<button
										type="button"
										class="rounded bg-amber-300 px-3 py-1 text-[calc(14.5px*var(--ui-fs))] font-semibold text-[#1a1204]"
										@click="game.chooseMorno(1)">
										选项 1：开战
									</button>
									<button
										type="button"
										class="rounded border border-white/20 px-3 py-1 text-[calc(14.5px*var(--ui-fs))] text-white/70"
										@click="game.chooseMorno(2)">
										选项 2：跳过战斗
									</button>
								</div>
							</CardBrief>

							<div
								v-if="showActions"
								class="flex flex-wrap gap-1.5">
								<template
									v-if="
										game.phase === 'activate' &&
										!game.restPending &&
										!game.pendingEncounter &&
										!game.pendingScout &&
										!game.pendingDart &&
										!game.pendingAttr &&
										!game.pendingSwap &&
										!game.pendingDraw
									">
									<button
										type="button"
										class="rounded bg-amber-300 px-3 py-1 text-[calc(14.5px*var(--ui-fs))] font-semibold text-[#1a1204]"
										@click="game.startBattle()">
										战斗
									</button>
									<button
										v-if="game.encounters.length"
										type="button"
										class="rounded border border-white/20 px-3 py-1 text-[calc(14.5px*var(--ui-fs))] text-sky-100"
										@click="game.drawEncounter(false)">
										遭遇{{
											game.scouted.encounter.length
												? "（原堆）"
												: ""
										}}
									</button>
									<button
										v-if="game.scouted.encounter.length"
										type="button"
										class="rounded border border-violet-300/50 px-3 py-1 text-[calc(14.5px*var(--ui-fs))] text-violet-100"
										@click="game.drawEncounter(true)">
										遭遇（侦查后
										{{ game.scouted.encounter[0]?.name }}）
									</button>
								</template>
								<template
									v-if="
										game.restPending &&
										!game.pendingScout &&
										!game.pendingDart &&
										!game.pendingAttr
									">
									<button
										type="button"
										class="rounded bg-emerald-400 px-3 py-1 text-[calc(14.5px*var(--ui-fs))] font-semibold text-[#04120c]"
										@click="game.rest()">
										休息
									</button>
									<button
										type="button"
										class="rounded border border-sky-300/40 px-3 py-1 text-[calc(14.5px*var(--ui-fs))] text-sky-100"
										@click="game.scout('one')">
										侦查 1Pt 堆
									</button>
									<button
										type="button"
										class="rounded border border-sky-300/40 px-3 py-1 text-[calc(14.5px*var(--ui-fs))] text-sky-100"
										@click="game.scout('five')">
										侦查 5Pt 堆
									</button>
									<button
										type="button"
										class="rounded border border-sky-300/40 px-3 py-1 text-[calc(14.5px*var(--ui-fs))] text-sky-100"
										@click="game.scout('encounter')">
										侦查遭遇堆
									</button>
								</template>
							</div>
						</div>

						<!-- 刚抽到的遭遇卡（莫尔诺另有二选一面板） -->
						<CardBrief
							v-if="game.lastEncounter && !game.pendingEncounter"
							tone="amber"
							:image="encounterImageOf(game.lastEncounter)"
							:title="game.lastEncounter.name"
							:subtitle="
								encounterKindLabel(game.lastEncounter.kind)
							"
							:text="game.lastEncounter.text"
							@zoom="
								zoom = encounterImageOf(game.lastEncounter)
							" />

						<!-- 战斗序列：从牌堆里挑来源 -->
						<div
							v-if="game.pendingDraw"
							class="rounded-xl border border-amber-400/40 bg-amber-400/[0.08] p-2.5">
							<p
								class="text-[calc(14px*var(--ui-fs))] text-amber-100/90">
								战斗序列 {{ game.pendingDraw.total }} Pt · 还需
								{{ game.pendingDraw.need }} Pt
								<span class="text-white/40">
									（已取
									{{ game.pendingDraw.picked.length }} 名）
								</span>
							</p>
							<p
								class="mt-0.5 text-[calc(14px*var(--ui-fs))] font-medium text-amber-200">
								{{ drawHint }}
							</p>
							<div class="mt-1.5 flex flex-wrap gap-1.5">
								<button
									type="button"
									class="rounded border border-white/20 px-2 py-0.5 text-[calc(13px*var(--ui-small-fs))] text-white/60 hover:border-white/40 hover:text-white/90"
									@click="game.autoDrawRest()">
									自动补齐
								</button>
								<button
									type="button"
									class="rounded border border-white/15 px-2 py-0.5 text-[calc(13px*var(--ui-small-fs))] text-white/45"
									@click="game.cancelDraw()">
									取消
								</button>
							</div>
						</div>

						<div class="grid grid-cols-3 gap-2">
							<!-- 1Pt：原堆 + 侦查后堆 -->
							<div class="flex flex-col gap-2">
								<PileCard
									label="1Pt 牌堆"
									:count="game.one.length"
									:image="pileOne?.image"
									:name="pileOne?.name"
									:meta="pileOne?.meta"
									:pickable="canDraw('one')"
									@pick="game.drawBattleCard('one')"
									@zoom="pileOne && (zoom = pileOne.image)" />
								<PileCard
									v-if="game.scouted.one.length"
									scouted
									label="侦查后 1Pt"
									:count="game.scouted.one.length"
									:image="scoutedOnePile?.image"
									:name="scoutedOnePile?.name"
									:meta="scoutedOnePile?.meta"
									:pickable="canDraw('scoutedOne')"
									@pick="game.drawBattleCard('scoutedOne')"
									@zoom="
										scoutedOnePile &&
										(zoom = scoutedOnePile.image)
									" />
							</div>
							<!-- 5Pt：原堆 + 侦查后堆 -->
							<div class="flex flex-col gap-2">
								<PileCard
									label="5Pt 牌堆"
									:count="game.five.length"
									:image="pileFive?.image"
									:name="pileFive?.name"
									:meta="pileFive?.meta"
									:pickable="canDraw('five')"
									@pick="game.drawBattleCard('five')"
									@zoom="
										pileFive && (zoom = pileFive.image)
									" />
								<PileCard
									v-if="game.scouted.five.length"
									scouted
									label="侦查后 5Pt"
									:count="game.scouted.five.length"
									:image="scoutedFivePile?.image"
									:name="scoutedFivePile?.name"
									:meta="scoutedFivePile?.meta"
									:pickable="canDraw('scoutedFive')"
									@pick="game.drawBattleCard('scoutedFive')"
									@zoom="
										scoutedFivePile &&
										(zoom = scoutedFivePile.image)
									" />
							</div>
							<!-- 遭遇：原堆 + 侦查后堆（只展示，抽取走下方按钮） -->
							<div class="flex flex-col gap-2">
								<PileCard
									label="遭遇牌堆"
									:count="game.encounters.length"
									:image="pileEncounter?.image"
									:name="pileEncounter?.name"
									:meta="pileEncounter?.meta"
									@zoom="
										pileEncounter &&
										(zoom = pileEncounter.image)
									" />
								<PileCard
									v-if="game.scouted.encounter.length"
									scouted
									label="侦查后遭遇"
									:count="game.scouted.encounter.length"
									:image="scoutedEncounterPile?.image"
									:name="scoutedEncounterPile?.name"
									:meta="scoutedEncounterPile?.meta"
									@zoom="
										scoutedEncounterPile &&
										(zoom = scoutedEncounterPile.image)
									" />
							</div>
						</div>

						<div class="flex flex-wrap gap-2">
							<div
								v-for="card in game.active"
								:key="card.uid"
								class="w-[190px] cursor-pointer rounded-xl border bg-white/[0.04] p-2.5 transition-colors max-sm:w-full"
								:class="
									card.defeated
										? 'border-white/10 opacity-45'
										: card.isDictator
											? 'border-rose-400/60 bg-rose-500/10'
											: 'border-white/12'
								"
								@click="onCardClick(card)">
								<div
									v-hover-preview="cardImage(card)"
									class="relative">
									<img
										:src="cardImage(card)"
										alt=""
										class="block w-full rounded border border-white/10" />
									<ZoomBadge @zoom="zoom = cardImage(card)" />
								</div>
								<div
									class="mt-1.5 flex items-center justify-between gap-1">
									<p
										class="truncate text-[calc(14.5px*var(--ui-fs))] font-medium">
										{{ card.name }}
									</p>
									<span
										class="text-[calc(14px*var(--ui-fs))] text-white/60">
										{{ card.life }}/{{ card.maxLife }}
									</span>
								</div>
								<div
									class="mt-2 flex flex-wrap items-center gap-1 text-[calc(12.5px*var(--ui-small-fs))]">
									<span
										class="rounded bg-white/10 px-1 text-white/45">
										{{ card.pt }}Pt
									</span>
									<span
										class="rounded bg-white/10 px-1 text-white/45">
										{{ card.type }}
									</span>
									<span
										v-if="card.defeated"
										class="rounded bg-emerald-400/20 px-1 text-emerald-200">
										已击败
									</span>
								</div>
								<div
									class="mt-1 h-1 overflow-hidden rounded bg-white/10">
									<div
										class="h-full bg-rose-400"
										:style="{
											width: hpPercent(card) + '%',
										}" />
								</div>
							</div>
							<p
								v-if="!game.active.length"
								class="text-[calc(13.5px*var(--ui-small-fs))] text-white/25">
								激活区没有卡牌
							</p>
						</div>
					</section>

					<!-- 右：上（解锁遭遇 + 背包 + 独裁者）/ 下（战斗日志，固定 30% 高） -->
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
							<div
								v-if="game.unlockCards.length"
								class="shrink-0 rounded-xl border border-sky-400/30 bg-sky-400/[0.06] p-3">
								<p
									class="text-[calc(14px*var(--ui-fs))] tracking-wide text-sky-200/70">
									解锁遭遇
								</p>
								<ul class="mt-1 flex flex-col gap-1">
									<li
										v-for="item in game.unlockCards"
										:key="item.uid"
										class="cursor-pointer rounded border border-white/10 bg-black/25 px-1.5 py-1 hover:border-sky-300/50"
										@click="onUnlockClick(item.uid)">
										<div class="flex gap-1.5">
											<div
												v-if="item.no"
												v-hover-preview="
													unlockArt(
														item.no,
														item.unlocked,
													)
												"
												class="relative w-10 shrink-0 self-start">
												<img
													:src="
														unlockArt(
															item.no,
															item.unlocked,
														)
													"
													alt=""
													class="block w-full rounded border border-white/10" />
												<ZoomBadge
													compact
													@zoom="
														zoom = unlockArt(
															item.no,
															item.unlocked,
														)
													" />
											</div>
											<div class="min-w-0 flex-1">
												<div
													class="flex items-center justify-between gap-1">
													<p
														class="text-[calc(13px*var(--ui-small-fs))] text-white/75">
														{{ item.name }}
													</p>
													<span
														class="text-[calc(12.5px*var(--ui-small-fs))]"
														:class="
															item.unlocked
																? 'text-emerald-300'
																: 'text-white/40'
														">
														{{
															item.unlocked
																? "已解锁"
																: `${item.placed.length}/${item.need}`
														}}
													</span>
												</div>
												<p
													class="text-[calc(12.5px*var(--ui-small-fs))] leading-5 text-white/40">
													{{ item.text }}
												</p>
												<div
													v-if="
														!item.unlocked &&
														item.slotColors?.length
													"
													class="mt-1 flex items-center gap-1">
													<span
														class="text-[calc(12.5px*var(--ui-small-fs))] text-white/30"
														>缺</span
													>
													<span
														v-for="(
															color, i
														) in openSlots(
															item.slotColors,
															item.placed,
														)"
														:key="i"
														class="h-3 w-3 rounded-sm border border-white/20"
														:style="{
															backgroundColor:
																DIE_META[color]
																	.bg,
														}"
														:title="
															DIE_META[color]
																.label
														" />
												</div>
											</div>
										</div>
									</li>
								</ul>
							</div>

							<InventoryPanel
								compact
								:items="bagItems"
								:count="game.rewards.length"
								:cap="game.inventoryCap"
								empty="击败敌人后在这里记录获得的奖励"
								@use="confirmUseItem"
								@discard="game.discardItem" />

							<div
								class="shrink-0 rounded-xl border border-rose-400/40 bg-rose-500/10 p-3">
								<p
									class="text-[calc(14px*var(--ui-fs))] tracking-wide text-rose-200/70">
									独裁者
								</p>
								<div
									v-hover-preview="bossArt(game.dictator.no)"
									class="relative mt-1 overflow-hidden rounded-lg border border-rose-300/30">
									<img
										:src="bossArt(game.dictator.no)"
										alt=""
										class="block w-full" />
									<ZoomBadge
										@zoom="
											zoom = bossArt(game.dictator.no)
										" />
								</div>
								<button
									type="button"
									class="mt-1 w-full rounded border border-white/15 bg-white/[0.04] px-2 py-1 text-[calc(13px*var(--ui-small-fs))] text-white/60 hover:border-rose-300/40 hover:text-white/80"
									@click="toggleBossFace(game.dictator.no)">
									{{
										bossFace(game.dictator.no) === "a"
											? "当前：设置面 · 切换看效果面"
											: "当前：效果面 · 切换看设置面"
									}}
								</button>
								<p
									class="mt-1 text-[calc(15px*var(--ui-fs))] font-semibold">
									{{ game.dictator.name }}
								</p>
								<p
									class="text-[calc(13px*var(--ui-small-fs))] text-white/45">
									生命 {{ game.dictator.life }} / 攻击
									{{ game.dictator.damage }} —
									{{ game.dictator.type }}
								</p>
								<p
									class="mt-1 text-[calc(13px*var(--ui-small-fs))] leading-5 text-white/30">
									最小天数 {{ game.dictator.minDays }} ·
									已完成遭遇
									{{ game.dictatorEncounters }}
								</p>
							</div>
						</div>

						<div
							class="replay-scroll min-h-[96px] shrink-0 rounded-xl border border-white/10 bg-black/30 p-2 lg:min-h-0 lg:basis-[30%] lg:overflow-y-auto">
							<p
								class="text-[calc(14px*var(--ui-fs))] tracking-wide text-white/45">
								战斗日志
							</p>
							<ul class="mt-1 flex flex-col gap-1">
								<li
									v-for="(line, index) in [
										...game.log,
									].reverse()"
									:key="index"
									class="text-[calc(13px*var(--ui-small-fs))] leading-[1.6] text-white/45">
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
						🎒 背包/日志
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

		<!-- 对局结束 -->
		<div
			v-if="started && game.result && !replayMode"
			class="fixed inset-0 z-40 grid place-items-center bg-black/70 p-6">
			<div
				class="w-full max-w-sm rounded-2xl border p-5 text-center"
				:class="
					game.result === 'win'
						? 'border-emerald-400/40 bg-emerald-500/10'
						: 'border-rose-400/40 bg-rose-500/10'
				">
				<p class="text-[calc(23px*var(--ui-fs))] font-semibold">
					{{
						game.result === "win"
							? "击败独裁者，胜利！"
							: "生命归零，失败"
					}}
				</p>
				<p
					class="mt-1.5 text-[calc(14.5px*var(--ui-fs))] text-white/50">
					{{ game.hero.name }} vs {{ game.dictator.name }} · 第
					{{ game.day }} 天· 击败 {{ game.kills }} 名敌人 · 完成
					{{ game.dictatorEncounters }} 张独裁者遭遇
				</p>
				<div class="mt-4 flex justify-center gap-2">
					<button
						type="button"
						class="rounded-full bg-white/90 px-4 py-1.5 text-[calc(15px*var(--ui-fs))] font-semibold text-[#0b0d12]"
						@click="restart">
						再来一局
					</button>
					<button
						type="button"
						class="rounded-full border border-white/20 px-4 py-1.5 text-[calc(15px*var(--ui-fs))] text-white/70"
						@click="backToSetup">
						回到选择
					</button>
				</div>
			</div>
		</div>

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

		<GameExitDialog
			:show="exitShow && !replayMode"
			title="退出游戏"
			subtitle="当前进度会自动保存，可随时从设置页继续。"
			@cancel="exitShow = false"
			@setup="exitToSetup"
			@home="exitToHome" />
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
