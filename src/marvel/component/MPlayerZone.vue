<script setup lang="ts">
/**
 * 玩家区域：玩家（英雄 / 第二身份）、盟友、升级 / 支援。
 * 桌面端占据右侧栏（原详情预览位置），移动端回到主牌桌。
 * 卡牌大图由悬浮预览统一展示，主动能力按钮直接列在对应卡牌旁。
 */
import { computed, ref } from "vue";
import MCard from "./MCard.vue";
import type { Selection } from "./detail";
import type { PayRequest } from "./payment";
import { clearHoverCard, setHoverCard } from "./preview";
import { STATUS_CARD_ID, type AbilityDef } from "../game/effects";
import { STATUS_LABEL } from "../game/engine";
import { cardOf, useMarvelGame } from "../game/store";
import type { StatusKind } from "../game/types";

const props = withDefaults(
	defineProps<{
		picked: Selection | null;
		/** 牌桌点选的合法目标 key（"hero" / 盟友 uid），与攻击 / 化解目标同一视觉 */
		pickKeys?: string[];
		/** 目标按钮文案（如「治疗 2」） */
		pickLabel?: string;
		/** 多选模式下已点选的目标 key */
		multiPicks?: string[];
	}>(),
	{ pickKeys: () => [], pickLabel: "选择", multiPicks: () => [] },
);
const emit = defineEmits<{
	"select-hero": [];
	"select-ally": [uid: string];
	"select-upgrade": [cardId: string];
	"select-support": [cardId: string];
	"select-status": [kind: StatusKind];
	"select-obligation": [cardId: string];
	"pick": [key: string];
	pay: [req: PayRequest];
}>();

const game = useMarvelGame();
const showDiscard = ref(false);
const discardPlayable = computed(() =>
	game.discard.filter((id) => game.canPlayCard(id)),
);

function hpPct(current: number, max: number): number {
	if (max <= 0) return 0;
	return Math.max(0, Math.min(100, Math.round((current / max) * 100)));
}

function statusLabel(kind: StatusKind): string {
	return STATUS_LABEL[kind] ?? kind;
}

function statusClass(kind: StatusKind): string {
	switch (kind) {
		case "stunned":
			return "border-amber-300/40 bg-amber-300/10 text-amber-200";
		case "confused":
			return "border-violet-300/40 bg-violet-300/10 text-violet-200";
		case "tough":
			return "border-sky-300/40 bg-sky-300/10 text-sky-200";
		default:
			return "border-rose-300/40 bg-rose-300/10 text-rose-200";
	}
}

/** 英雄当前展示的身份卡 */
const heroCardId = computed(() =>
	game.isHero ? game.heroId : game.alterEgoId,
);

/** 当前选中的行动者来源（"hero" 或盟友 uid） */
const actorSource = computed(() =>
	props.picked?.kind === "actor" ? props.picked.source : null,
);
const playerPhase = computed(
	() => game.phase === "player" && game.result === null,
);
const heroSelected = computed(() => actorSource.value === "hero");
const heroActive = computed(
	() =>
		heroSelected.value &&
		game.isHero &&
		!game.heroExhausted &&
		playerPhase.value,
);

function allySelected(uid: string): boolean {
	return actorSource.value === uid;
}
function allyActive(uid: string): boolean {
	const ally = game.allies.find((a) => a.uid === uid);
	return !!ally && allySelected(uid) && !ally.exhausted && playerPhase.value;
}

/** 当前是否处于牌桌点选目标状态（治疗等效果指向英雄 / 盟友） */
const pickSet = computed(() => new Set(props.pickKeys));
/** 多选模式下已选中的目标（英雄 / 盟友） */
const multiPickSet = computed(() => new Set(props.multiPicks));
function isMultiPicked(key: string): boolean {
	return multiPickSet.value.has(key);
}
function pickBtnLabel(key: string): string {
	return isMultiPicked(key) ? "已选" : props.pickLabel;
}
function canPick(key: string): boolean {
	return pickSet.value.has(key);
}
function clickHero() {
	if (canPick("hero")) emit("pick", "hero");
	else emit("select-hero");
}
function clickAlly(uid: string) {
	if (canPick(uid)) emit("pick", uid);
	else emit("select-ally", uid);
}

function isStatusPicked(kind: StatusKind): boolean {
	return (
		props.picked?.kind === "status" &&
		props.picked.cardId === STATUS_CARD_ID[kind]
	);
}
function isObligationPicked(id: string): boolean {
	return props.picked?.kind === "obligation" && props.picked.cardId === id;
}
function isUpgradePicked(id: string): boolean {
	return props.picked?.kind === "upgrade" && props.picked.cardId === id;
}
function isSupportPicked(id: string): boolean {
	return props.picked?.kind === "support" && props.picked.cardId === id;
}

/* 状态 / 重担标签没有卡牌缩略图，单独挂悬浮预览 */
function hoverStatus(kind: StatusKind) {
	setHoverCard(STATUS_CARD_ID[kind] ?? null);
}
function hoverCard(id: string) {
	setHoverCard(id);
}
function unhover(cardId?: string) {
	clearHoverCard(cardId);
}

/* ---------------------------------------------------------- 主动能力 */

function useHeroAbility() {
	const ability = game.heroAbility;
	const cost = ability?.cost ?? 0;
	if (cost > 0) {
		emit("pay", {
			action: `使用【${game.heroName}】的英雄能力`,
			type: "hero-ability",
			cost,
			need: cost,
			icons: ability?.costIcons,
			cardId: game.formCard?.id ?? "",
			closeOnDone: false,
		});
		return;
	}
	game.useHeroAbility();
}

function useCardAbility(cardId: string, ability: AbilityDef) {
	const cost = ability.cost ?? 0;
	if (cost > 0) {
		emit("pay", {
			action: `使用【${cardOf(cardId)?.name ?? "卡牌"}】的能力`,
			type: "ability",
			cost,
			need: cost,
			icons: ability.costIcons,
			cardId,
			abilityId: ability.id,
			closeOnDone: false,
		});
		return;
	}
	game.useCardAbility(cardId, ability.id);
}

function useAllyAbility(uid: string, cardId: string, ability: AbilityDef) {
	const cost = ability.cost ?? 0;
	if (cost > 0) {
		emit("pay", {
			action: `使用【${cardOf(cardId)?.name ?? "盟友"}】的能力`,
			type: "ally-ability",
			cost,
			need: cost,
			icons: ability.costIcons,
			cardId,
			uid,
			abilityId: ability.id,
			closeOnDone: false,
		});
		return;
	}
	game.useAllyAbility(uid, ability.id);
}
</script>

<template>
	<div class="flex flex-col gap-3">
		<!-- 牌库 / 弃牌 / 资源 -->
		<div
			class="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[calc(13px*var(--ui-small-fs))] text-bone/35">
			<span>牌库 {{ game.deck.length }}</span>
			<button
				type="button"
				class="cursor-pointer underline decoration-white/20 underline-offset-2 hover:text-bone/70"
				@click="showDiscard = !showDiscard">
				弃牌 {{ game.discard.length }}
			</button>
			<span>
				可用资源
				<b class="text-brass-200">{{ game.resourcesAvailable }}</b>
			</span>
		</div>

		<div
			v-if="showDiscard"
			class="rounded-xl border border-white/10 bg-white/[0.03] p-2">
			<div class="mb-1.5 flex items-center justify-between text-[calc(12px*var(--ui-small-fs))] text-bone/55">
				<span>玩家弃牌堆（{{ game.discard.length }}）</span>
				<button type="button" class="cursor-pointer hover:text-bone" @click="showDiscard = false">收起</button>
			</div>
			<div v-if="discardPlayable.length" class="flex flex-wrap gap-2">
				<button
					v-for="id in discardPlayable"
					:key="`dp-${id}`"
					type="button"
					class="ability-btn"
					@click="game.playCard(id)">
					打出【{{ cardOf(id)?.name }}】
				</button>
			</div>
			<div class="mt-1.5 flex flex-wrap gap-1">
				<MCard
					v-for="(id, i) in game.discard"
					:key="`dc-${i}-${id}`"
					:card-id="id"
					:width="54"
					:interactable="true" />
			</div>
		</div>

		<!-- 玩家 -->
		<section class="flex flex-col gap-2">
			<div class="flex items-center justify-between gap-2">
				<span class="eyebrow text-brass-300/70">玩家</span>
				<span
					class="text-[calc(12px*var(--ui-small-fs))] text-bone/40">
					{{ game.isHero ? "英雄身份" : "第二身份" }} 手牌上限
					{{ game.handSize }}
				</span>
			</div>

			<div class="flex items-start gap-3">
				<div class="relative shrink-0">
					<MCard
						:card-id="heroCardId"
						:width="112"
						:dim="game.heroExhausted"
						:interactable="true"
						:selected="heroSelected || isMultiPicked('hero')"
						:glow="
							canPick('hero')
								? 'gold'
								: heroActive
									? 'green'
									: 'none'
						"
						@click="clickHero" />
					<button
						v-if="canPick('hero')"
						type="button"
						class="target-btn target-btn-gold"
						:class="isMultiPicked('hero') ? 'ring-2 ring-white/60' : ''"
						@click.stop="emit('pick', 'hero')">
						{{ pickBtnLabel("hero") }}
					</button>
					<span
						v-if="game.heroExhausted"
						class="pointer-events-none absolute -top-1.5 left-1/2 -translate-x-1/2 rounded-full border border-white/15 bg-ink-950/95 px-2 py-0.5 text-[calc(11px*var(--ui-small-fs))] whitespace-nowrap text-bone/60">
						已横置
					</span>
				</div>

				<div class="flex min-w-0 flex-1 flex-col gap-1.5">
					<!-- 生命 -->
					<div>
						<div
							class="mb-1 flex items-center justify-between text-[calc(12px*var(--ui-small-fs))] text-bone/45">
							<span>生命</span>
							<span class="text-emerald-200"
								>{{ game.hp }}/{{ game.maxHp }}</span
							>
						</div>
						<div
							class="h-1.5 overflow-hidden rounded-full bg-white/10">
							<div
								class="h-full rounded-full bg-gradient-to-r from-emerald-500 to-lime-300 transition-all duration-500"
								:style="{
									width: hpPct(game.hp, game.maxHp) + '%',
								}" />
						</div>
					</div>

					<!-- 基础数值 -->
					<div class="grid grid-cols-3 gap-1 text-center">
						<div
							class="rounded-lg border border-white/8 bg-white/[0.03] py-1">
							<p
								class="text-[calc(11px*var(--ui-small-fs))] text-bone/35">
								攻击
							</p>
							<p
								class="text-[calc(15px*var(--ui-fs))] text-rose-200">
								{{ game.attackStat }}
							</p>
						</div>
						<div
							class="rounded-lg border border-white/8 bg-white/[0.03] py-1">
							<p
								class="text-[calc(11px*var(--ui-small-fs))] text-bone/35">
								化解
							</p>
							<p
								class="text-[calc(15px*var(--ui-fs))] text-sky-200">
								{{ game.thwartStat }}
							</p>
						</div>
						<div
							class="rounded-lg border border-white/8 bg-white/[0.03] py-1">
							<p
								class="text-[calc(11px*var(--ui-small-fs))] text-bone/35">
								防御
							</p>
							<p
								class="text-[calc(15px*var(--ui-fs))] text-brass-200">
								{{ game.defenseStat }}
							</p>
						</div>
					</div>

					<span
						v-if="game.hasAerial"
						class="w-max rounded-full border border-sky-300/45 bg-sky-400/10 px-2 py-0.5 text-[calc(12px*var(--ui-small-fs))] text-sky-200">
						空中
					</span>

					<div class="flex flex-wrap gap-1.5">
						<button
							type="button"
							class="action-btn"
							:disabled="
								game.phase !== 'player' ||
								game.flipUsed ||
								!!game.pendingTarget
							"
							:title="
								game.pendingTarget
									? '正在选择目标，暂不可行动'
									: game.flipUsed
										? '本轮已变换过身份'
										: '每轮 1 次，不消耗行动'
							"
							@click="game.flipIdentity()">
							变换身份
						</button>
						<button
							v-if="!game.isHero"
							type="button"
							class="action-btn"
							:disabled="
								game.phase !== 'player' ||
								game.heroExhausted ||
								game.hp >= game.maxHp ||
								!!game.pendingTarget
							"
							title="第二身份行动：横置英雄并恢复"
							@click="game.recover()">
							恢复 {{ game.recoverStat }}
						</button>
					</div>

					<div v-if="game.heroAbility">
						<button
							type="button"
							class="action-btn-gold"
							:disabled="!!game.heroAbilityReason"
							:title="
								game.heroAbilityReason ?? game.heroAbility.label
							"
							@click="useHeroAbility()">
							{{ game.heroAbility.label }}
						</button>
					</div>
				</div>
			</div>

			<!-- 玩家状态 -->
			<div v-if="game.status.length" class="flex flex-wrap gap-1">
				<button
					v-for="s in game.status"
					:key="s"
					type="button"
					class="cursor-pointer rounded-full border px-1.5 py-0.5 text-[calc(12px*var(--ui-small-fs))] leading-4 transition hover:brightness-125"
					:class="[
						statusClass(s),
						isStatusPicked(s) ? 'ring-2 ring-white/50' : '',
					]"
					:title="`查看【${statusLabel(s)}】状态卡`"
					@mouseenter="hoverStatus(s)"
					@mouseleave="unhover(STATUS_CARD_ID[s])"
					@click="emit('select-status', s)">
					{{ statusLabel(s) }}
				</button>
			</div>

			<!-- 重担 -->
			<div v-if="game.obligations.length" class="flex flex-wrap gap-1">
				<button
					v-for="o in game.obligations"
					:key="o"
					type="button"
					class="cursor-pointer rounded-full border border-rose-300/45 bg-rose-400/10 px-1.5 py-0.5 text-[calc(12px*var(--ui-small-fs))] leading-4 text-rose-200 transition hover:brightness-125"
					:class="isObligationPicked(o) ? 'ring-2 ring-white/50' : ''"
					:title="`查看【${cardOf(o)?.name ?? '重担'}】`"
					@mouseenter="hoverCard(o)"
					@mouseleave="unhover(o)"
					@click="emit('select-obligation', o)">
					重担·{{ cardOf(o)?.name }}
				</button>
			</div>
		</section>

		<div class="h-px shrink-0 bg-white/[0.06]" />

		<!-- 盟友 -->
		<section class="flex flex-col gap-2">
			<div class="flex items-center justify-between gap-2">
				<span class="eyebrow text-brass-300/70">盟友</span>
				<span
					class="text-[calc(12px*var(--ui-small-fs))] text-bone/35">
					{{ game.allies.length }} / {{ game.allyLimit }} 位
				</span>
			</div>
			<div v-if="game.allies.length" class="flex flex-col gap-2">
				<div
					v-for="a in game.allies"
					:key="a.uid"
					class="flex items-start gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-2">
					<div class="relative shrink-0">
						<MCard
							:card-id="a.cardId"
							:width="108"
							:dim="a.exhausted"
							:interactable="true"
							:selected="allySelected(a.uid) || isMultiPicked(a.uid)"
							:glow="
								canPick(a.uid)
									? 'gold'
									: allyActive(a.uid)
										? 'green'
										: 'none'
							"
							@click="clickAlly(a.uid)" />
						<button
							v-if="canPick(a.uid)"
							type="button"
							class="target-btn target-btn-gold target-btn-sm"
							:class="isMultiPicked(a.uid) ? 'ring-2 ring-white/60' : ''"
							@click.stop="emit('pick', a.uid)">
							{{ pickBtnLabel(a.uid) }}
						</button>
						<span
							v-if="game.uses[a.cardId] !== undefined"
							class="pointer-events-none absolute -top-1.5 -right-1.5 rounded-full border border-brass-300/50 bg-ink-950/95 px-1.5 text-[calc(11.5px*var(--ui-small-fs))] text-brass-200"
							title="指示物数量">
							{{ game.uses[a.cardId] }}
						</span>
						<button
							v-if="a.status.includes('tough')"
							type="button"
							class="absolute -top-1.5 -left-1.5 z-10 cursor-pointer rounded-full border border-sky-300/50 bg-ink-950/95 px-1.5 py-0.5 text-[calc(11px*var(--ui-small-fs))] text-sky-200 transition hover:brightness-125"
							:class="
								isStatusPicked('tough')
									? 'ring-2 ring-white/50'
									: ''
							"
							title="查看【不屈】状态卡"
							@mouseenter="hoverStatus('tough')"
							@mouseleave="unhover(STATUS_CARD_ID.tough)"
							@click.stop="emit('select-status', 'tough')">
							不屈
						</button>
						<span
							v-if="a.exhausted"
							class="pointer-events-none absolute inset-x-1 bottom-1 rounded bg-ink-950/85 py-0.5 text-center text-[calc(11px*var(--ui-small-fs))] text-bone/60">
							已横置
						</span>
					</div>

					<div class="flex min-w-0 flex-1 flex-col gap-1">
						<div
							class="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
							<span
								class="truncate text-[calc(13px*var(--ui-small-fs))] text-bone/80">
								{{ cardOf(a.cardId)?.name }}
							</span>
							<span
								class="text-[calc(12px*var(--ui-small-fs))] text-bone/55">
								♥ {{ a.hp }}/{{ a.maxHp }}
							</span>
						</div>
						<button
							v-for="ab in game.allyAbilities(a.cardId)"
							:key="ab.id"
							type="button"
							class="ability-btn"
							:disabled="!!game.allyAbilityReason(a.uid, ab)"
							:title="game.allyAbilityReason(a.uid, ab) ?? ''"
							@click="useAllyAbility(a.uid, a.cardId, ab)">
							<span>{{ ab.label }}</span>
						</button>
						<p
							v-if="!game.allyAbilities(a.cardId).length"
							class="text-[calc(12px*var(--ui-small-fs))] leading-5 text-bone/30">
							没有自动化主动能力。
						</p>
					</div>
				</div>
			</div>
			<p
				v-else
				class="text-[calc(13px*var(--ui-small-fs))] leading-5 text-bone/30">
				还没有盟友。
			</p>
		</section>

		<div class="h-px shrink-0 bg-white/[0.06]" />

		<!-- 升级 / 支援 -->
		<section class="flex flex-col gap-2">
			<div class="flex items-center justify-between gap-2">
				<span class="eyebrow text-brass-300/70">升级 / 支援</span>
				<span
					class="text-[calc(12px*var(--ui-small-fs))] text-bone/35">
					{{ game.upgrades.length + game.supports.length }} 张
				</span>
			</div>

			<div
				v-if="game.upgrades.length || game.supports.length"
				class="flex flex-col gap-2">
				<!-- 升级 -->
				<div
					v-for="id in game.upgrades"
					:key="`u-${id}`"
					class="flex items-start gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-2">
					<div class="relative shrink-0">
						<MCard
							:card-id="id"
							:width="68"
							:dim="!!game.tapped[`u:${id}`]"
							:interactable="true"
							:selected="isUpgradePicked(id)"
							@click="emit('select-upgrade', id)" />
						<span
							v-if="game.upgradeTargets[id]"
							class="pointer-events-none absolute -top-1.5 -left-1.5 rounded-full border border-amber-300/50 bg-ink-950/95 px-1.5 py-0.5 text-[calc(10.5px*var(--ui-small-fs))] leading-3 text-amber-200"
							:title="
								game.upgradeTargets[id] === 'villain'
									? '已附属反派'
									: '已附属爪牙'
							">
							{{
								game.upgradeTargets[id] === "villain"
									? "附反派"
									: "附爪牙"
							}}
						</span>
						<span
							v-if="game.uses[id] !== undefined"
							class="absolute -top-1.5 -right-1.5 rounded-full border border-brass-300/50 bg-ink-950/95 px-1.5 text-[calc(11.5px*var(--ui-small-fs))] text-brass-200">
							{{ game.uses[id] }}
						</span>
						<span
							v-if="game.tapped[`u:${id}`]"
							class="pointer-events-none absolute inset-x-0.5 bottom-0.5 rounded bg-ink-950/85 text-center text-[calc(10.5px*var(--ui-small-fs))] text-bone/60">
							横置
						</span>
					</div>
					<div class="flex min-w-0 flex-1 flex-col gap-1">
						<div class="flex items-center gap-1.5">
							<span
								class="shrink-0 rounded-full border border-brass-300/35 bg-brass-300/10 px-1.5 text-[calc(10.5px*var(--ui-small-fs))] leading-4 text-brass-200">
								升级
							</span>
							<span
								class="truncate text-[calc(13px*var(--ui-small-fs))] text-bone/80">
								{{ cardOf(id)?.name }}
							</span>
						</div>
						<button
							v-for="ab in game.cardAbilities(id)"
							:key="ab.id"
							type="button"
							class="ability-btn"
							:disabled="!!game.abilityBlockReason(id, ab)"
							:title="game.abilityBlockReason(id, ab) ?? ''"
							@click="useCardAbility(id, ab)">
							<span>{{ ab.label }}</span>
						</button>
						<p
							v-if="!game.cardAbilities(id).length"
							class="text-[calc(12px*var(--ui-small-fs))] leading-5 text-bone/30">
							无主动行动，效果见卡面。
						</p>
					</div>
				</div>

				<!-- 支援 -->
				<div
					v-for="id in game.supports"
					:key="`s-${id}`"
					class="flex items-start gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-2">
					<div class="relative shrink-0">
						<MCard
							:card-id="id"
							:width="84"
							:dim="!!game.tapped[`s:${id}`]"
							:interactable="true"
							:selected="isSupportPicked(id)"
							@click="emit('select-support', id)" />
						<span
							v-if="game.uses[id] !== undefined"
							class="absolute -top-1.5 -right-1.5 rounded-full border border-brass-300/50 bg-ink-950/95 px-1.5 text-[calc(11.5px*var(--ui-small-fs))] text-brass-200">
							{{ game.uses[id] }}
						</span>
						<span
							v-if="game.tapped[`s:${id}`]"
							class="pointer-events-none absolute inset-x-0.5 bottom-0.5 rounded bg-ink-950/85 text-center text-[calc(10.5px*var(--ui-small-fs))] text-bone/60">
							横置
						</span>
					</div>
					<div class="flex min-w-0 flex-1 flex-col gap-1">
						<div class="flex items-center gap-1.5">
							<span
								class="shrink-0 rounded-full border border-sky-300/35 bg-sky-300/10 px-1.5 text-[calc(10.5px*var(--ui-small-fs))] leading-4 text-sky-200">
								支援
							</span>
							<span
								class="truncate text-[calc(13px*var(--ui-small-fs))] text-bone/80">
								{{ cardOf(id)?.name }}
							</span>
						</div>
						<button
							v-for="ab in game.cardAbilities(id)"
							:key="ab.id"
							type="button"
							class="ability-btn"
							:disabled="!!game.abilityBlockReason(id, ab)"
							:title="game.abilityBlockReason(id, ab) ?? ''"
							@click="useCardAbility(id, ab)">
							<span>{{ ab.label }}</span>
						</button>
						<div
							v-if="id === 'hawkeye-upgrade-hawkeyes-quiver' && game.quiverArrows.length"
							class="flex flex-wrap items-center gap-1.5">
							<span class="text-[calc(11.5px*var(--ui-small-fs))] text-bone/45">附属箭矢：</span>
							<button
								v-for="arrow in game.quiverArrows"
								:key="`qa-${arrow}`"
								type="button"
								class="ability-btn"
								:disabled="!!game.playBlockReason(arrow)"
								:title="game.playBlockReason(arrow) ?? ''"
								@click="game.playCard(arrow)">
								打出【{{ cardOf(arrow)?.name }}】
							</button>
						</div>
						<p
							v-if="!game.cardAbilities(id).length"
							class="text-[calc(12px*var(--ui-small-fs))] leading-5 text-bone/30">
							没有自动化主动行动。
						</p>
					</div>
				</div>
			</div>
			<p
				v-else
				class="text-[calc(13px*var(--ui-small-fs))] leading-5 text-bone/30">
				还没有升级或支援。
			</p>
		</section>
	</div>
</template>

<style scoped>
.action-btn {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	border-radius: 9999px;
	border: 1px solid rgb(255 255 255 / 0.13);
	background: rgb(255 255 255 / 0.045);
	padding: 0.3rem 0.72rem;
	font-size: calc(11.5px * var(--ui-small-fs));
	line-height: 1.4;
	color: rgb(242 239 231 / 0.78);
	white-space: nowrap;
	cursor: pointer;
	transition:
		border-color 0.2s,
		background-color 0.2s,
		color 0.2s;
}
.action-btn:hover:not(:disabled) {
	border-color: rgb(220 181 107 / 0.55);
	background: rgb(220 181 107 / 0.1);
	color: #f7e6bd;
}
.action-btn:disabled {
	opacity: 0.32;
	cursor: not-allowed;
}
.action-btn-gold {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	border-radius: 9999px;
	border: 1px solid rgb(238 208 143 / 0.45);
	background: rgb(238 208 143 / 0.12);
	padding: 0.3rem 0.72rem;
	font-size: calc(11.5px * var(--ui-small-fs));
	line-height: 1.4;
	color: #fbf3dc;
	white-space: nowrap;
	cursor: pointer;
	transition:
		border-color 0.2s,
		background 0.2s;
}
.action-btn-gold:hover:not(:disabled) {
	border-color: rgb(238 208 143 / 0.8);
	background: rgb(238 208 143 / 0.2);
}
.action-btn-gold:disabled {
	opacity: 0.32;
	cursor: not-allowed;
}
.ability-btn {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 0.5rem;
	width: 100%;
	border-radius: 0.65rem;
	border: 1px solid rgb(238 208 143 / 0.28);
	background: rgb(238 208 143 / 0.08);
	padding: 0.38rem 0.6rem;
	text-align: left;
	font-size: calc(11.5px * var(--ui-small-fs));
	line-height: 1.35;
	color: rgb(251 243 220 / 0.9);
	transition: all 0.2s;
	cursor: pointer;
}
.ability-btn:hover:not(:disabled) {
	border-color: rgb(238 208 143 / 0.55);
	background: rgb(238 208 143 / 0.14);
}
.ability-btn:disabled {
	opacity: 0.35;
	cursor: not-allowed;
}
</style>
