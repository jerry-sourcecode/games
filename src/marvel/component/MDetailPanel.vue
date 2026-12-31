<script setup lang="ts">
/**
 * 卡牌 / 角色详情面板：以大尺寸卡图预览为主，下方只保留当前动态状态与可执行操作。
 * 桌面端放在右侧栏，移动端放在底部弹层。
 */
import { computed } from "vue";
import MCard from "./MCard.vue";
import MResIcon from "./MResIcon.vue";
import type { DetailView } from "./detail";
import type { PayRequest } from "./payment";
import { REACTIVE_EVENTS, SIMPLIFIED_CARDS } from "../game/effects";
import { STATUS_LABEL } from "../game/engine";
import { cardOf, useMarvelGame } from "../game/store";
import type { ResourceType, StatusKind } from "../game/types";

const props = defineProps<{ detail: DetailView | null }>();
const emit = defineEmits<{ close: []; pay: [req: PayRequest] }>();

const game = useMarvelGame();

const playableKind = computed(() => {
	const kind = props.detail?.card?.kind;
	return (
		kind === "event" ||
		kind === "ally" ||
		kind === "upgrade" ||
		kind === "support"
	);
});

const RESOURCE_LABEL: Record<string, string> = {
	energy: "能量",
	physical: "物理",
	mental: "精神",
	wild: "任意",
};

/** 这张手牌自身印刷的资源点数（卡图左下角图标个数） */
const selfValue = computed(() =>
	props.detail ? game.cardValue(props.detail.cardId) : 0,
);

/** 印刷资源文字：如「能量 ×2」「精神」「能量/物理」 */
const resourceText = computed(() => {
	const d = props.detail;
	if (!d) return "";
	const types = game.resourceTypesOf(d.cardId);
	if (!types.length) return "";
	const uniq = [...new Set(types)];
	if (uniq.length === 1) {
		const label = RESOURCE_LABEL[uniq[0]!] ?? uniq[0]!;
		return types.length > 1 ? `${label} ×${types.length}` : label;
	}
	return types.map((t) => RESOURCE_LABEL[t] ?? t).join("/");
});

const handReason = computed(() => {
	if (props.detail?.kind !== "hand") return null;
	return game.playBlockReason(props.detail.cardId);
});

const simp = computed(() =>
	props.detail ? (SIMPLIFIED_CARDS[props.detail.cardId] ?? null) : null,
);

/** 简化文本中的资源图标标记：[能量] / [精神] / [物理] / [任意] */
const MARKER_TYPE: Record<string, ResourceType> = {
	能量: "energy",
	精神: "mental",
	物理: "physical",
	任意: "wild",
};
const simpParts = computed<Array<{ text?: string; type?: ResourceType }>>(
	() => {
		const text = simp.value;
		if (!text) return [];
		return text
			.split(/\[(能量|精神|物理|任意)\]/)
			.filter((seg) => seg !== "")
			.map((seg) =>
				MARKER_TYPE[seg] ? { type: MARKER_TYPE[seg] } : { text: seg },
			);
	},
);

/** 这张牌自身印刷的资源图标（逐个显示） */
const selfTypes = computed<ResourceType[]>(() =>
	props.detail ? game.resourceTypesOf(props.detail.cardId) : [],
);

/** 已附属到敌人的升级牌（原子重建 / 真言套锁）：显示当前附属对象 */
const upgradeTarget = computed(() => {
	const d = props.detail;
	if (!d || d.kind !== "upgrade") return "";
	const target = game.upgradeTargets[d.cardId];
	if (!target) return "";
	if (target === "villain") return game.villainCard?.name ?? "反派";
	const m = game.minions.find((x) => x.uid === target);
	if (!m) return "爪牙";
	return cardOf(m.cardId)?.name ?? "爪牙";
});

/** 响应 / 打断类事件：不能主动打出，满足条件时自动结算 */
const reactiveNote = computed(() =>
	props.detail ? (REACTIVE_EVENTS[props.detail.cardId] ?? null) : null,
);

/** 当前附属的拆除费用（卡面资源图标逐张读图设定） */
const dismissCost = computed(() =>
	game.attachmentDismissCost(props.detail?.cardId ?? ""),
);
/** 附属拆除条件（不能拆除的附属给出原因） */
const dismissReason = computed(() => {
	const d = props.detail;
	if (!d || d.kind !== "attachment") return null;
	return game.attachmentDismissReason(d.cardId);
});

const abilities = computed(() => {
	const d = props.detail;
	if (!d || (d.kind !== "upgrade" && d.kind !== "support")) return [];
	return game.cardAbilities(d.cardId);
});

const allyAbilities = computed(() => {
	const d = props.detail;
	if (!d || d.kind !== "ally" || !d.ally) return [];
	return game.allyAbilities(d.ally.cardId);
});

/** 盟友使用基础能力后的受到反击伤害说明（卡图化解 / 攻击下方星形图标数量；没有图标的能力不列） */
const allyBacklash = computed(() => {
	const a = props.detail?.ally;
	if (!a) return "";
	const parts: string[] = [];
	const atk = game.allySelfDamage(a.cardId, "attack");
	const thw = game.allySelfDamage(a.cardId, "thwart");
	if (atk > 0) parts.push(`攻击后 ${atk}`);
	if (thw > 0) parts.push(`化解后 ${thw}`);
	return parts.join(" / ");
});

function statusLabel(kind: StatusKind) {
	return STATUS_LABEL[kind] ?? kind;
}

function play() {
	const d = props.detail;
	if (!d) return;
	const cost = game.cardCost(d.cardId);
	// 打出的牌不能使用自身支付费用，必须支付全额费用
	const need = cost;
	if (need > 0) {
		emit("pay", {
			action: `打出【${d.card?.name ?? d.title}】`,
			type: "play",
			cost,
			need,
			excludeId: d.cardId,
			cardId: d.cardId,
			closeOnDone: true,
		});
		return;
	}
	if (game.playCard(d.cardId)) emit("close");
}

function useAbility(cardId: string, abilityId: string) {
	const ab = abilities.value.find((a) => a.id === abilityId);
	const cost = ab?.cost ?? 0;
	if (cost > 0) {
		emit("pay", {
			action: `使用【${props.detail?.title ?? "卡牌"}】的能力`,
			type: "ability",
			cost,
			need: cost,
			icons: ab?.costIcons,
			cardId,
			abilityId,
			closeOnDone: false,
		});
		return;
	}
	game.useCardAbility(cardId, abilityId);
}

function useAllyAbility(uid: string, abilityId: string) {
	const ab = allyAbilities.value.find((a) => a.id === abilityId);
	const cost = ab?.cost ?? 0;
	if (cost > 0) {
		emit("pay", {
			action: `使用【${props.detail?.title ?? "盟友"}】的能力`,
			type: "ally-ability",
			cost,
			need: cost,
			icons: ab?.costIcons,
			cardId: props.detail?.ally?.cardId ?? "",
			uid,
			abilityId,
			closeOnDone: false,
		});
		return;
	}
	game.useAllyAbility(uid, abilityId);
}

function dismiss(cardId: string) {
	const c = game.attachmentDismissCost(cardId);
	if (c.amount > 0) {
		emit("pay", {
			action: `拆除附属【${props.detail?.title ?? cardId}】`,
			type: "dismiss",
			cost: c.amount,
			need: c.amount,
			icons: c.icons,
			cardId,
			closeOnDone: true,
		});
		return;
	}
	if (game.dismissAttachment(cardId)) emit("close");
}
</script>

<template>
	<div v-if="detail" class="flex min-h-0 flex-col gap-2.5">
		<div class="flex items-center justify-between gap-2">
			<div class="flex flex-wrap gap-1">
				<span
					v-if="detail.card?.official === false"
					class="rounded-full border border-amber-300/30 bg-amber-300/10 px-2 py-0.5 text-[calc(12px*var(--ui-small-fs))] text-amber-200/80">
					民间卡
				</span>
				<span
					v-if="detail.kind === 'hero'"
					class="rounded-full border border-emerald-300/30 bg-emerald-300/10 px-2 py-0.5 text-[calc(12px*var(--ui-small-fs))] text-emerald-200/80">
					{{ game.isHero ? "英雄身份" : "第二身份" }}
				</span>
				<span
					v-if="detail.kind === 'status'"
					class="rounded-full border border-sky-300/30 bg-sky-300/10 px-2 py-0.5 text-[calc(12px*var(--ui-small-fs))] text-sky-200/85">
					状态卡
				</span>
				<span
					v-if="detail.kind === 'obligation'"
					class="rounded-full border border-rose-300/35 bg-rose-300/10 px-2 py-0.5 text-[calc(12px*var(--ui-small-fs))] text-rose-200/85">
					重担
				</span>
				<span
					v-if="detail.kind === 'ally' && detail.ally"
					class="rounded-full border border-sky-300/30 bg-sky-300/10 px-2 py-0.5 text-[calc(12px*var(--ui-small-fs))] text-sky-200/85">
					生命 {{ detail.ally.hp }}/{{ detail.ally.maxHp }}
				</span>
				<span
					v-for="s in detail.ally?.status ?? []"
					:key="s"
					class="rounded-full border border-white/12 bg-white/5 px-2 py-0.5 text-[calc(12px*var(--ui-small-fs))] text-bone/60">
					{{ statusLabel(s) }}
				</span>
			</div>
		</div>

		<!-- 大卡图预览 -->
		<div class="flex justify-center">
			<div class="relative">
				<MCard :card-id="detail.cardId" :width="288" />
				<span
					v-if="game.uses[detail.cardId] !== undefined"
					class="pointer-events-none absolute -top-2 -right-2 rounded-full border border-brass-300/55 bg-ink-950/95 px-2.5 py-0.5 text-[calc(14px*var(--ui-fs))] font-semibold text-brass-200 shadow-[0_4px_14px_rgba(0,0,0,0.6)]"
					title="指示物数量">
					{{ game.uses[detail.cardId] }}
				</span>
			</div>
		</div>

		<!-- 手牌动态资源信息 -->
		<p
			v-if="detail.kind === 'hand' && (playableKind || selfValue > 0)"
			class="text-center text-[calc(13px*var(--ui-small-fs))] leading-5 text-bone/50">
			<template v-if="playableKind">
				费用
				<b class="text-brass-200">{{ game.cardCost(detail.cardId) }}</b>
				/ 可用资源
				<b class="text-brass-200">{{
					game.resourcesAvailableFor(detail.cardId) - selfValue
				}}</b>
			</template>
		</p>

		<!-- 盟友当前数值与受到反击 -->
		<p
			v-if="detail.kind === 'ally' && detail.ally"
			class="text-center text-[calc(13px*var(--ui-small-fs))] leading-5 text-bone/50">
			化解
			<b class="text-sky-200">{{ game.allyThwart(detail.ally.uid) }}</b>
			/ 攻击
			<b class="text-rose-200">{{ game.allyAttack(detail.ally.uid) }}</b>
		</p>

		<!-- 英雄当前数值 -->
		<div
			v-if="detail.kind === 'hero'"
			class="grid grid-cols-4 gap-1.5 text-center">
			<div
				class="rounded-lg border border-white/8 bg-white/[0.03] py-1.5">
				<p class="text-[calc(12px*var(--ui-small-fs))] text-bone/35">攻击</p>
				<p
					class="text-[calc(17px*var(--ui-fs))] text-rose-200">
					{{ game.attackStat }}
				</p>
			</div>
			<div
				class="rounded-lg border border-white/8 bg-white/[0.03] py-1.5">
				<p class="text-[calc(12px*var(--ui-small-fs))] text-bone/35">化解</p>
				<p
					class="text-[calc(17px*var(--ui-fs))] text-sky-200">
					{{ game.thwartStat }}
				</p>
			</div>
			<div
				class="rounded-lg border border-white/8 bg-white/[0.03] py-1.5">
				<p class="text-[calc(12px*var(--ui-small-fs))] text-bone/35">防御</p>
				<p
					class="text-[calc(17px*var(--ui-fs))] text-brass-200">
					{{ game.defenseStat }}
				</p>
			</div>
			<div
				class="rounded-lg border border-white/8 bg-white/[0.03] py-1.5">
				<p class="text-[calc(12px*var(--ui-small-fs))] text-bone/35">
					{{ game.isHero ? "手牌" : "恢复" }}
				</p>
				<p
					class="text-[calc(17px*var(--ui-fs))] text-emerald-200">
					{{ game.isHero ? game.handSize : game.recoverStat }}
				</p>
			</div>
		</div>

		<!-- 简化结算说明（仅在仍有简化时出现） -->
		<p
			v-if="simp"
			class="rounded-lg border border-amber-300/25 bg-amber-300/[0.06] px-2.5 py-1.5 text-[calc(13px*var(--ui-small-fs))] leading-5 text-amber-200/85">
			简化结算：<template v-for="(part, i) in simpParts" :key="i"
				><MResIcon
					v-if="part.type"
					:type="part.type"
					:size="17"
					class="mx-0.5 inline-block align-[-3px]" /><template
					v-else
					>{{ part.text }}</template
				></template
			>
		</p>

		<!-- 已附属敌人的升级牌（原子重建 / 真言套锁） -->
		<p
			v-if="upgradeTarget"
			class="rounded-lg border border-amber-300/25 bg-amber-300/[0.06] px-2.5 py-1.5 text-[calc(13px*var(--ui-small-fs))] leading-5 text-amber-200/85">
			当前附属：{{ upgradeTarget }}
		</p>

		<!-- 手牌操作 -->
		<template v-if="detail.kind === 'hand'">
			<p
				v-if="reactiveNote"
				class="rounded-lg border border-sky-300/25 bg-sky-300/[0.06] px-2.5 py-1.5 text-[calc(13px*var(--ui-small-fs))] leading-5 text-sky-100/85">
				{{ reactiveNote }}
			</p>
			<button
				v-else-if="playableKind"
				type="button"
				class="play-btn"
				:disabled="!!handReason"
				:title="handReason ?? ''"
				@click="play">
				{{ handReason ? handReason : `打出` }}
			</button>
			<p
				v-else
				class="text-[calc(13px*var(--ui-small-fs))] leading-5 text-bone/35">
				这张牌不能直接打出：支付费用时会作为资源从手牌弃掉。
			</p>
		</template>

		<!-- 场上牌的主动能力 -->
		<div
			v-if="detail.kind === 'upgrade' || detail.kind === 'support'"
			class="flex flex-col gap-1.5">
			<template v-if="abilities.length">
				<button
					v-for="ab in abilities"
					:key="ab.id"
					type="button"
					class="ability-btn"
					:disabled="!!game.abilityBlockReason(detail.cardId, ab)"
					:title="game.abilityBlockReason(detail.cardId, ab) ?? ''"
					@click="useAbility(detail.cardId, ab.id)">
					<span>{{ ab.label }}</span>
				</button>
			</template>
			<p
				v-else-if="detail.kind === 'upgrade'"
				class="text-[calc(13px*var(--ui-small-fs))] leading-5 text-bone/30">
				没有自动化主动行动：效果以卡面文字或被动加成为准。
			</p>
		</div>

		<!-- 盟友主动能力 -->
		<div
			v-if="detail.kind === 'ally' && detail.ally"
			class="flex flex-col gap-1.5">
			<button
				v-for="ab in allyAbilities"
				:key="ab.id"
				type="button"
				class="ability-btn"
				:disabled="!!game.allyAbilityReason(detail.ally.uid, ab)"
				:title="game.allyAbilityReason(detail.ally.uid, ab) ?? ''"
				@click="useAllyAbility(detail.ally.uid, ab.id)">
				<span>{{ ab.label }}</span>
			</button>
		</div>

		<!-- 附属拆除 -->
		<div v-if="detail.kind === 'attachment'" class="flex flex-col gap-1.5">
			<p
				class="flex flex-wrap items-center gap-x-1 text-[calc(13px*var(--ui-small-fs))] leading-5 text-bone/40">
				<span>拆除条件：英雄身份、英雄就绪，支付</span>
				<span
					v-if="dismissCost.icons?.length"
					class="inline-flex items-center gap-0.5">
					<MResIcon
						v-for="(t, i) in dismissCost.icons"
						:key="i"
						:type="t"
						:size="16" />
				</span>
				<span>{{ dismissCost.amount }} 点资源并横置英雄。</span>
			</p>
			<p
				v-if="dismissReason"
				class="text-[calc(12.5px*var(--ui-small-fs))] leading-5 text-bone/40">
				{{ dismissReason }}
			</p>
			<button
				v-else
				type="button"
				class="play-btn"
				@click="dismiss(detail.cardId)">
				花费 {{ dismissCost.amount }} 点资源拆除
			</button>
		</div>

		<!-- 角色提示 -->
		<p
			v-if="
				detail.kind === 'hero' &&
				!(game.isHero && !game.heroExhausted && game.phase === 'player')
			"
			class="text-[calc(13px*var(--ui-small-fs))] leading-5 text-bone/35">
			{{
				!game.isHero
					? "第二身份无法攻击或化解，可恢复、变换身份，或让盟友行动。"
					: game.heroExhausted
						? "英雄已横置：本轮无法再攻击或化解。"
						: "当前不能行动。"
			}}
		</p>
	</div>
	<p
		v-else
		class="rounded-xl border border-dashed border-white/10 px-3 py-6 text-center text-[calc(13.5px*var(--ui-small-fs))] leading-6 text-bone/30">
		点击手牌、英雄、盟友或场上的牌查看大图与可用操作。
	</p>
</template>

<style scoped>
.play-btn {
	border-radius: 9999px;
	border: 1px solid rgb(238 208 143 / 0.5);
	background: linear-gradient(
		180deg,
		rgb(238 208 143 / 0.95),
		rgb(191 150 80 / 0.95)
	);
	padding: 0.45rem 0.9rem;
	font-size: calc(12px * var(--ui-small-fs));
	font-weight: 600;
	color: #17110a;
	transition:
		filter 0.2s,
		transform 0.2s;
	cursor: pointer;
}
.play-btn:hover:not(:disabled) {
	filter: brightness(1.08);
	transform: translateY(-1px);
}
.play-btn:disabled {
	border-color: rgb(255 255 255 / 0.12);
	background: rgb(255 255 255 / 0.06);
	color: rgb(242 239 231 / 0.4);
	cursor: not-allowed;
}
.ability-btn {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 0.5rem;
	border-radius: 0.75rem;
	border: 1px solid rgb(238 208 143 / 0.28);
	background: rgb(238 208 143 / 0.08);
	padding: 0.45rem 0.7rem;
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
