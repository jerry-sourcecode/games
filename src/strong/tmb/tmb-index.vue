<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useDialog, useMessage } from "naive-ui";
import { formatDateTime } from "@/utils/utils";
import { DIE_META } from "../core/dice";
import { STRONG_ICON_CHART } from "../data/strongGame";
import type { DieColor, DieState } from "../core/types";
import DiceTable from "../component/dice-table.vue";
import HeroSummary from "../component/hero-summary.vue";
import DiceTray from "../component/dice-tray.vue";
import CardBrief from "../component/card-brief.vue";
import InventoryPanel, {
	type PanelItem,
} from "../component/inventory-panel.vue";
import {
	DICTATORS,
	HEROES,
	dictatorImage,
	encounterImage,
	encounterImageOf,
	encounterKindLabel,
	enemyImage,
	enhancedHeroImage,
	findEnemy,
	heroImage,
	type TmbEnemy,
} from "./data/cards";
import { HP_CAP, SETTLE_LABEL, useTmbGame, type TmbCard } from "./game/store";

const emit = defineEmits<{ playing: [boolean] }>();

const game = useTmbGame();
const message = useMessage();
const dialog = useDialog();

watch(
	() => game.notice,
	(value) => {
		if (value) message.warning(value.text, { duration: 3500 });
	},
);

const started = ref(false);
const pickHero = ref(1);
const pickDictator = ref(1);
const selected = ref<string[]>([]);
const zoom = ref<string | null>(null);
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
			!game.pendingDart) ||
		(game.restPending && !game.pendingScout && !game.pendingDart),
);

watch(started, (value) => emit("playing", value));

const selectedDice = computed(() =>
	game.invested.filter((die) => selected.value.includes(die.id) && !die.used),
);

function start() {
	game.newGame({ hero: pickHero.value, dictator: pickDictator.value });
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
	started.value = true;
	selected.value = [];
}

function restart() {
	game.newGame({ hero: pickHero.value, dictator: pickDictator.value });
	selected.value = [];
}

/** 回到选英雄界面（清掉本局状态与存档摘要） */
function backToSetup() {
	game.clearSave();
	game.refreshSave();
	started.value = false;
	selected.value = [];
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

/** 解锁遭遇卡面（库存里只存了编号） */
function unlockArt(no?: number) {
	return no ? encounterImageOf({ kind: "unlock", no }) : "";
}

/** 还空着的骰槽颜色（按卡面顺序） */
function openSlots(slots: DieColor[], placed: DieColor[]) {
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
});
</script>

<template>
	<div
		class="bg-[#05070c] text-white"
		:class="started ? 'lg:h-full lg:overflow-hidden' : ''">
		<div
			class="mx-auto flex max-w-7xl flex-col gap-3 px-3 py-3"
			:class="started ? 'lg:h-full lg:min-h-0' : ''">
			<!-- 开局设置 -->
			<section
				v-if="!started"
				class="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
				<h1 class="text-[calc(23px*var(--ui-fs))] font-semibold">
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
								: 'border-white/10 bg-white/[0.03] hover:border-white/25'
						"
						@click="pickHero = hero.no">
						<div class="relative">
							<img
								:src="heroImage(hero.no)"
								alt=""
								class="block w-full" />
							<span
								class="absolute right-1 top-1 cursor-zoom-in rounded bg-black/60 px-1.5 py-0.5 text-[calc(12.5px*var(--ui-fs))] text-white/75 hover:bg-black/85"
								title="放大卡面"
								@click.stop="zoom = heroImage(hero.no)">
								放大
							</span>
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
								: 'border-white/10 bg-white/[0.03] hover:border-white/25'
						"
						@click="pickDictator = boss.no">
						<div class="relative">
							<img
								:src="bossArt(boss.no)"
								alt=""
								class="block w-full" />
							<span
								class="absolute top-1 right-1 cursor-zoom-in rounded bg-black/60 px-1.5 py-0.5 text-[calc(12.5px*var(--ui-fs))] text-white/75 hover:bg-black/85"
								@click.stop="zoom = bossArt(boss.no)">
								放大
							</span>
							<span
								class="absolute bottom-1 left-1 rounded bg-black/65 px-1.5 py-0.5 text-[calc(12.5px*var(--ui-fs))] text-amber-200/90 hover:bg-black/85"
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
								class="text-[calc(13px*var(--ui-fs))] text-white/45">
								生命 {{ boss.life }} / 攻击 {{ boss.damage }} ·
								{{ boss.type }} ： 最小天数
								{{ boss.minDays }}
							</p>
						</div>
					</button>
				</div>

				<div
					v-if="game.savedInfo"
					class="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-sky-400/30 bg-sky-400/[0.07] px-3 py-2">
					<div>
						<p
							class="text-[calc(15px*var(--ui-fs))] font-medium text-sky-100">
							有一局未完成的存档
						</p>
						<p
							class="mt-0.5 text-[calc(13.5px*var(--ui-fs))] text-white/45">
							{{ game.savedInfo.hero }} · 第
							{{ game.savedInfo.day }} 天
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
							class="rounded-full border border-white/15 px-3 py-1.5 text-[calc(14.5px*var(--ui-fs))] text-white/45 hover:border-white/35 hover:text-white/75"
							@click="game.clearSave()">
							删除存档
						</button>
					</div>
				</div>

				<button
					type="button"
					class="mt-4 rounded-full bg-emerald-400 px-5 py-2 text-[calc(16px*var(--ui-fs))] font-semibold text-[#04120c]"
					@click="start">
					开始游戏
				</button>
				<p class="mt-2 text-[calc(13.5px*var(--ui-fs))] text-white/30">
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
						<span
							class="text-[calc(13.5px*var(--ui-fs))] text-white/25"
							>已自动存档</span
						>
						<button
							type="button"
							class="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[calc(14.5px*var(--ui-fs))]"
							title="查看卡面图标对照表"
							@click="zoom = STRONG_ICON_CHART">
							图标
						</button>
						<button
							type="button"
							class="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[calc(14.5px*var(--ui-fs))]"
							@click="restart">
							重开
						</button>
					</div>
				</div>

				<div
					class="grid gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-[260px_minmax(0,1fr)_260px] lg:overflow-hidden">
					<!-- 左：英雄 + 备用计划 + 骰池 -->
					<section
						class="flex flex-col gap-2 lg:min-h-0 lg:overflow-y-auto">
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
									class="text-[calc(13px*var(--ui-fs))] text-white/35">
									{{ game.backupCharged }}/4
								</span>
							</div>
							<div class="mt-1.5 flex gap-1.5">
								<button
									v-for="(slot, index) in game.backup"
									:key="index"
									type="button"
									class="grid h-9 w-9 place-items-center rounded border text-[calc(13px*var(--ui-fs))] font-bold"
									:class="
										slot.dice.length
											? 'border-fuchsia-300/70 ring-1 ring-fuchsia-300/40'
											: 'border-white/15 opacity-70'
									"
									:style="{
										backgroundColor:
											DIE_META[slot.color].bg,
									}"
									:title="`${DIE_META[slot.color].label}色骰槽`"
									@click="onSlotClick(index)">
									{{ slot.dice.length || "" }}
								</button>
							</div>
							<p
								class="mt-1 text-[calc(12.5px*var(--ui-fs))] leading-5 text-white/30">
								选中一颗未命中骰子后点骰槽放入；4 槽满可翻面
							</p>
							<div class="mt-1.5 flex flex-wrap gap-1.5">
								<button
									type="button"
									class="rounded border border-fuchsia-300/40 px-2 py-0.5 text-[calc(13px*var(--ui-fs))] text-fuchsia-100 disabled:opacity-35"
									:disabled="!game.backupCharged"
									@click="game.useBackup()">
									使用备用计划
								</button>
								<button
									type="button"
									class="rounded border border-amber-300/50 px-2 py-0.5 text-[calc(13px*var(--ui-fs))] text-amber-100 disabled:opacity-35"
									:disabled="!game.canFlip"
									@click="game.flipHero()">
									翻至强化天赋
								</button>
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
										!!game.pendingAttr
									"
									@click="game.rollInvested()">
									掷骰（剩余 {{ game.throwsLeft }} 次）
								</button>
								<button
									type="button"
									class="rounded-lg border border-white/15 px-3 py-1.5 text-[calc(14.5px*var(--ui-fs))] disabled:opacity-35"
									:disabled="
										game.phase !== 'strategy' ||
										!!game.pendingAttr
									"
									@click="game.toSettlement()">
									进入结算
								</button>
							</div>
						</DiceTray>
					</section>

					<!-- 中：天数 + 牌堆 + 激活区 -->
					<section
						class="flex flex-col gap-2 lg:min-h-0 lg:overflow-y-auto">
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
									交战 {{ game.combatNo }}：投入 → 掷骰 → 应用
								</template>
								<template v-else-if="game.phase === 'settle'">
									结算第 {{ game.settleStep }} 步：{{
										SETTLE_LABEL[game.settleStep]
									}}
								</template>
								<template v-else>对局结束</template>
							</p>

							<!-- 待选择的【即时】奖励 -->
							<div
								v-if="game.pendingRewards.length"
								class="rounded-lg border border-emerald-400/30 bg-emerald-400/[0.08] p-2">
								<p
									class="text-[calc(13.5px*var(--ui-fs))] text-emerald-100/80">
									【即时】奖励待你选择（来自
									{{
										game.pendingRewards
											.map((item) => item.source)
											.join("、")
									}}）
								</p>
								<div
									v-for="reward in game.pendingRewards"
									:key="reward.uid"
									class="mt-1.5 rounded border border-white/10 bg-black/25 p-1.5">
									<div
										class="flex items-start justify-between gap-1">
										<p
											class="text-[calc(12.5px*var(--ui-fs))] leading-5 text-white/55">
											{{ reward.text }}
										</p>
										<button
											type="button"
											class="shrink-0 rounded border border-white/15 px-1.5 py-0.5 text-[calc(12px*var(--ui-fs))] text-white/40 hover:border-rose-300/50 hover:text-rose-200"
											title="放弃这条奖励"
											@click="
												game.dropReward(reward.uid)
											">
											放弃
										</button>
									</div>

									<!-- 二选一属性 -->
									<div
										v-if="reward.mode === 'stat'"
										class="mt-1 flex flex-wrap gap-1.5">
										<button
											v-for="option in reward.options"
											:key="option.key"
											type="button"
											class="rounded bg-emerald-400 px-2.5 py-1 text-[calc(13.5px*var(--ui-fs))] font-semibold text-[#04120c]"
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
											class="rounded border border-white/20 px-2 py-0.5 text-[calc(13px*var(--ui-fs))] text-white/70 hover:border-emerald-300/60 hover:text-white"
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
											class="rounded border border-white/20 px-2 py-0.5 text-[calc(13px*var(--ui-fs))] text-white/70 hover:border-emerald-300/60 hover:text-white"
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
											class="rounded border border-white/20 px-2 py-0.5 text-[calc(13px*var(--ui-fs))] text-white/70 hover:border-emerald-300/60 hover:text-white"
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
												class="grid h-7 w-7 place-items-center rounded border text-[calc(12.5px*var(--ui-fs))]"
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
												class="text-[calc(12.5px*var(--ui-fs))] text-white/25">
												{{
													reward.from === "abolished"
														? "没有已废除的骰子"
														: "消耗区没有可放的骰子"
												}}
											</span>
										</div>
										<button
											type="button"
											class="mt-1 rounded bg-emerald-400 px-2.5 py-1 text-[calc(13px*var(--ui-fs))] font-semibold text-[#04120c] disabled:opacity-35"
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

							<!-- 达兹特「影袭者」：战斗序列 +1 或敌人 Pt -1 -->
							<div
								v-if="game.pendingShadow"
								class="flex flex-wrap items-center gap-1.5 rounded-lg border border-fuchsia-400/30 bg-fuchsia-400/[0.08] p-2">
								<span
									class="text-[calc(13.5px*var(--ui-fs))] text-fuchsia-100/80">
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
											class="text-[calc(13px*var(--ui-fs))] text-white/80">
											{{ DIE_META[die.color].label }}
										</span>
									</button>
									<span
										v-if="!game.spent.length"
										class="text-[calc(13.5px*var(--ui-fs))] text-white/25">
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
								@zoom="zoom = encounterImageOf(game.pendingScout)">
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
									class="text-[calc(13px*var(--ui-fs))] leading-6 text-white/50">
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
											class="text-[calc(13px*var(--ui-fs))] text-white/30">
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
								:subtitle="encounterKindLabel(game.pendingEncounter.kind)"
								:text="game.pendingEncounter.text"
								@zoom="zoom = encounterImageOf(game.pendingEncounter)">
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
										!game.pendingAttr
									">
									<button
										type="button"
										class="rounded bg-amber-300 px-3 py-1 text-[calc(14.5px*var(--ui-fs))] font-semibold text-[#1a1204]"
										@click="game.startBattle()">
										战斗
									</button>
									<button
										type="button"
										class="rounded border border-white/20 px-3 py-1 text-[calc(14.5px*var(--ui-fs))] text-sky-100"
										@click="game.drawEncounter()">
										遭遇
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
							:subtitle="encounterKindLabel(game.lastEncounter.kind)"
							:text="game.lastEncounter.text"
							@zoom="zoom = encounterImageOf(game.lastEncounter)" />

						<div class="grid grid-cols-3 gap-2">
							<div class="flex flex-col gap-1">
								<p
									class="text-[calc(13px*var(--ui-fs))] text-white/35">
									1Pt 牌堆 · {{ game.one.length }} 张
								</p>
								<button
									v-if="game.pileTops.one"
									type="button"
									class="cursor-zoom-in overflow-hidden rounded-lg border border-white/10 bg-white/[0.03] p-1.5 text-left"
									@click="
										zoom = enemyImage(game.pileTops.one)
									">
									<img
										:src="enemyImage(game.pileTops.one)"
										alt=""
										class="block w-full rounded border border-white/10" />
									<p
										class="mt-1.5 truncate text-[calc(13px*var(--ui-fs))] text-white/70">
										{{ game.pileTops.one.name }}
									</p>
									<p
										class="text-[calc(12.5px*var(--ui-fs))] text-white/40">
										生命 {{ game.pileTops.one.life }} / 攻击
										{{ game.pileTops.one.damage }} —
										{{ game.pileTops.one.type }}
									</p>
								</button>
								<div
									v-else
									class="rounded-lg border border-dashed border-white/10 px-1.5 py-4 text-center text-[calc(13px*var(--ui-fs))] text-white/25">
									已清空
								</div>
							</div>
							<div class="flex flex-col gap-1">
								<p
									class="text-[calc(13px*var(--ui-fs))] text-white/35">
									5Pt 牌堆 · {{ game.five.length }} 张
								</p>
								<button
									v-if="game.pileTops.five"
									type="button"
									class="cursor-zoom-in overflow-hidden rounded-lg border border-white/10 bg-white/[0.03] p-1.5 text-left"
									@click="
										zoom = enemyImage(game.pileTops.five)
									">
									<img
										:src="enemyImage(game.pileTops.five)"
										alt=""
										class="block w-full rounded border border-white/10" />
									<p
										class="mt-1.5 truncate text-[calc(13px*var(--ui-fs))] text-white/70">
										{{ game.pileTops.five.name }}
									</p>
									<p
										class="text-[calc(12.5px*var(--ui-fs))] text-white/40">
										生命 {{ game.pileTops.five.life }} /
										攻击 {{ game.pileTops.five.damage }} —
										{{ game.pileTops.five.type }}
									</p>
								</button>
								<div
									v-else
									class="rounded-lg border border-dashed border-white/10 px-1.5 py-4 text-center text-[calc(13px*var(--ui-fs))] text-white/25">
									已清空
								</div>
							</div>
							<div class="flex flex-col gap-1">
								<p
									class="text-[calc(13px*var(--ui-fs))] text-white/35">
									遭遇牌堆 · {{ game.encounters.length }} 张
								</p>
								<button
									v-if="game.pileTops.encounter"
									type="button"
									class="cursor-zoom-in overflow-hidden rounded-lg border border-white/10 bg-white/[0.03] p-1.5 text-left"
									@click="
										zoom = encounterImageOf(
											game.pileTops.encounter,
										)
									">
									<img
										:src="
											encounterImageOf(
												game.pileTops.encounter,
											)
										"
										alt=""
										class="block w-full rounded border border-white/10" />
									<p
										class="mt-1.5 truncate text-[calc(13px*var(--ui-fs))] text-white/70">
										{{ game.pileTops.encounter.name }}
									</p>
									<p
										class="text-[calc(12.5px*var(--ui-fs))] text-white/40">
										{{
											encounterKindLabel(
												game.pileTops.encounter.kind,
											)
										}}
									</p>
								</button>
								<div
									v-else
									class="rounded-lg border border-dashed border-white/10 px-1.5 py-4 text-center text-[calc(13px*var(--ui-fs))] text-white/25">
									已清空
								</div>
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
								<img
									:src="cardImage(card)"
									alt=""
									class="block w-full cursor-zoom-in rounded border border-white/10"
									@click.stop="zoom = cardImage(card)" />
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
									class="mt-2 flex flex-wrap items-center gap-1 text-[calc(12.5px*var(--ui-fs))]">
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
								class="text-[calc(13.5px*var(--ui-fs))] text-white/25">
								激活区没有卡牌
							</p>
						</div>
					</section>

					<!-- 右：独裁者 + 库存 + 日志 -->
					<section
						class="flex flex-col gap-2 lg:min-h-0 lg:overflow-hidden">
						<div
							class="shrink-0 rounded-xl border border-rose-400/40 bg-rose-500/10 p-3">
							<p
								class="text-[calc(14px*var(--ui-fs))] tracking-wide text-rose-200/70">
								独裁者
							</p>
							<button
								type="button"
								class="mt-1 block w-full cursor-zoom-in overflow-hidden rounded-lg border border-rose-300/30"
								@click="zoom = bossArt(game.dictator.no)">
								<img
									:src="bossArt(game.dictator.no)"
									alt=""
									class="block w-full" />
							</button>
							<button
								type="button"
								class="mt-1 w-full rounded border border-white/15 bg-white/[0.04] px-2 py-1 text-[calc(13px*var(--ui-fs))] text-white/60 hover:border-rose-300/40 hover:text-white/80"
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
								class="text-[calc(13px*var(--ui-fs))] text-white/45">
								生命 {{ game.dictator.life }} / 攻击
								{{ game.dictator.damage }} —
								{{ game.dictator.type }}
							</p>
							<p
								class="mt-1 text-[calc(13px*var(--ui-fs))] leading-5 text-white/30">
								最小天数 {{ game.dictator.minDays }} ·
								已完成遭遇
								{{ game.dictatorEncounters }}
							</p>
						</div>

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
										<img
											v-if="item.no"
											:src="unlockArt(item.no)"
											alt=""
											class="w-10 shrink-0 cursor-zoom-in self-start rounded border border-white/10"
											@click.stop="
												zoom = unlockArt(item.no)
											" />
										<div class="min-w-0 flex-1">
											<div
												class="flex items-center justify-between gap-1">
												<p
													class="text-[calc(13px*var(--ui-fs))] text-white/75">
													{{ item.name }}
												</p>
												<span
													class="text-[calc(12.5px*var(--ui-fs))]"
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
												class="text-[calc(12.5px*var(--ui-fs))] leading-5 text-white/40">
												{{ item.text }}
											</p>
											<div
												v-if="
													!item.unlocked &&
													item.slotColors?.length
												"
												class="mt-1 flex items-center gap-1">
												<span
													class="text-[calc(12.5px*var(--ui-fs))] text-white/30"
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
															DIE_META[color].bg,
													}"
													:title="
														DIE_META[color].label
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
							class="min-h-[96px] max-h-[40vh] flex-1 overflow-y-auto rounded-xl border border-white/10 bg-black/30 p-2 lg:max-h-none">
							<p
								class="text-[calc(14px*var(--ui-fs))] tracking-wide text-white/45">
								战斗日志
							</p>
							<ul class="mt-1 flex flex-col gap-0.5">
								<li
									v-for="(line, index) in [
										...game.log,
									].reverse()"
									:key="index"
									class="text-[calc(13px*var(--ui-fs))] leading-6 text-white/45">
									{{ line }}
								</li>
							</ul>
						</div>
					</section>
				</div>
			</template>
		</div>

		<DiceTable v-if="started" />

		<!-- 对局结束 -->
		<div
			v-if="started && game.result"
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

		<div
			v-if="zoom"
			class="fixed inset-0 z-50 grid place-items-center bg-black/85 p-6"
			@click="zoom = null">
			<img
				:src="zoom"
				alt=""
				class="max-h-[86vh] w-auto max-w-full rounded-xl border border-white/20 shadow-2xl" />
		</div>
	</div>
</template>
