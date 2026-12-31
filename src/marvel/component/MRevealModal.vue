<script setup lang="ts">
/**
 * 翻开卡牌确认弹层：每翻开 1 张遭遇牌或敌人的增效牌，先放大展示并等待玩家点击「确认」，
 * 确认后引擎才继续结算（含涌动 / 凶险 / 九头蛇士兵等额外翻牌与增效效果）。
 */
import {
	computed,
	nextTick,
	onBeforeUnmount,
	onMounted,
	ref,
	watch,
} from "vue";
import { cardImage } from "../data/cards";
import { KIND_LABEL, RESOURCE_LABEL } from "../game/effects";
import { cardOf, useMarvelGame } from "../game/store";
import type { ResourceType } from "../game/types";
import MResIcon from "./MResIcon.vue";
import { isSidewaysScheme } from "./orientation";

const game = useMarvelGame();

const revealId = computed(() => game.pendingReveal?.cardId ?? null);
const card = computed(() => (revealId.value ? cardOf(revealId.value) : null));
/** 主线 / 支线密谋原图侧放，展示时转正 */
const isRotated = computed(() => isSidewaysScheme(revealId.value ?? ""));
const kindText = computed(() =>
	card.value ? (KIND_LABEL[card.value.kind] ?? card.value.kind) : "",
);
const isBoost = computed(() => game.pendingReveal?.kind === "boost");
/** 绿巨人攻击后的强制响应：弃掉牌库顶并展示这张牌 */
const isHulk = computed(() => game.pendingReveal?.kind === "hulk");
/** 该遭遇牌是否由上一张牌的「涌动」额外触发翻开 */
const isSurge = computed(
	() => !isBoost.value && !isHulk.value && !!game.pendingReveal?.surge,
);
/** 回放模式：只做展示，确认后推进回放帧 */
const isReplay = computed(() => game.replayMode);
const kindBadge = computed(() =>
	isBoost.value ? "增效牌" : isHulk.value ? "绿巨人" : "遭遇牌",
);
const hintText = computed(() => {
	if (isBoost.value) {
		return `${boostOwner.value ? `由${boostOwner.value}引发 · ` : ""}${
			isReplay.value
				? "回放：点击继续下一步"
				: "确认后结算这张增效牌的效果"
		}`;
	}
	if (isHulk.value) {
		return isReplay.value
			? "回放：点击继续下一步"
			: "绿巨人攻击后的强制响应 · 确认后按其印刷资源结算";
	}
	return isReplay.value
		? "回放：点击继续下一步"
		: "确认后结算这张遭遇牌的效果";
});
/** 增效牌的引发者（如「犀牛人 攻击」「【虎鲨】攻击」） */
const boostOwner = computed(() => game.pendingReveal?.owner ?? "");
const boostValue = computed(() =>
	isBoost.value ? (card.value?.boost ?? 0) : 0,
);
const confirmBtn = ref<HTMLButtonElement | null>(null);
/** 弹层刚切换时短暂上锁，避免双击 / 连按一次跳过两张牌 */
let armedAt = 0;

const ASPECT_LABEL: Record<string, string> = {
	aggression: "进攻",
	justice: "正义",
	protection: "防护",
	leadership: "领袖",
	basic: "基础",
	hero: "英雄专属",
};
/** 绿巨人响应所弃牌库顶卡牌的印刷资源 */
const cardResources = computed<ResourceType[]>(
	() => card.value?.resources ?? [],
);
const resourcesText = computed(() =>
	cardResources.value.map((r) => RESOURCE_LABEL[r] ?? r).join(" / "),
);
/** 绿巨人强制响应：按印刷资源触发的效果（[任意] 视同以上全部） */
const hulkEffects = computed(() => {
	const icons = cardResources.value;
	const hasWild = icons.includes("wild");
	return [
		{
			type: "physical" as ResourceType,
			text: "对 1 个敌人造成 2 点伤害",
			active: icons.includes("physical") || hasWild,
		},
		{
			type: "energy" as ResourceType,
			text: "对每个角色造成 1 点伤害",
			active: icons.includes("energy") || hasWild,
		},
		{
			type: "mental" as ResourceType,
			text: "弃掉绿巨人",
			active: icons.includes("mental") || hasWild,
		},
		{
			type: "wild" as ResourceType,
			text: "以上全部效果",
			active: hasWild,
		},
	];
});
/** 牌面属性标签（类型 / 属性 / 费用 / 盟友数值） */
const attrChips = computed(() => {
	const c = card.value;
	if (!c) return [];
	const chips: { label: string; value: string }[] = [
		{ label: "类型", value: KIND_LABEL[c.kind] ?? c.kind },
	];
	if (c.aspect) {
		chips.push({
			label: "属性",
			value: ASPECT_LABEL[c.aspect] ?? c.aspect,
		});
	}
	if (c.cost !== undefined) {
		chips.push({ label: "费用", value: String(c.cost) });
	}
	if (c.kind === "ally") {
		if (c.attack !== undefined) {
			chips.push({ label: "攻击", value: String(c.attack) });
		}
		if (c.thwart !== undefined) {
			chips.push({ label: "化解", value: String(c.thwart) });
		}
		if (c.hp !== undefined) {
			chips.push({ label: "生命", value: String(c.hp) });
		}
	}
	return chips;
});

function confirm() {
	if (!revealId.value) return;
	if (Date.now() - armedAt < 180) return;
	game.confirmReveal();
}

function onKeydown(event: KeyboardEvent) {
	if (!revealId.value) return;
	if (event.key === "Enter" || event.key === " ") {
		event.preventDefault();
		if (!event.repeat) confirm();
	}
}

watch(
	revealId,
	async (id) => {
		if (!id) return;
		armedAt = Date.now();
		await nextTick();
		confirmBtn.value?.focus();
	},
	{ immediate: true },
);

onMounted(() => window.addEventListener("keydown", onKeydown));
onBeforeUnmount(() => window.removeEventListener("keydown", onKeydown));
</script>

<template>
	<Teleport to="body">
		<div
			v-if="revealId && card"
			class="fixed inset-0 z-[120] flex overflow-y-auto bg-ink-950/94 p-4 backdrop-blur-md"
			role="dialog"
			aria-modal="true"
			:aria-label="`${isHulk ? '绿巨人翻开牌库顶' : `翻开${isBoost ? '增效牌' : '遭遇牌'}`}：${card.name}${isSurge ? '（涌动）' : ''}${isBoost && boostOwner ? `（${boostOwner} 引发）` : ''}`">
			<div
				class="m-auto flex w-full flex-col items-center gap-3 sm:gap-4">
				<div
					class="flex shrink-0 flex-wrap items-center justify-center gap-2 text-[calc(13px*var(--ui-small-fs))] tracking-[0.28em] text-brass-200/80 uppercase">
					<span
						class="rounded-full border px-2.5 py-0.5 text-[calc(12px*var(--ui-small-fs))] tracking-[0.12em]"
						:class="
							isBoost
								? 'border-amber-400/55 bg-amber-500/15 text-amber-200'
								: isHulk
									? 'border-emerald-400/55 bg-emerald-500/15 text-emerald-200'
									: 'border-rose-400/50 bg-rose-500/15 text-rose-200'
						">
						{{ kindBadge }}
					</span>
					<span v-if="isReplay" class="text-bone/35">回放</span>
					<span class="text-bone/60">{{ kindText }}</span>
					<span
						v-if="isBoost"
						class="rounded-full border border-amber-300/35 bg-amber-300/10 px-2 py-0.5 text-[calc(12px*var(--ui-small-fs))] tracking-normal text-amber-100/90">
						增效 +{{ boostValue }}
					</span>
					<span
						v-if="isBoost && boostOwner"
						class="rounded-full border border-amber-300/35 bg-amber-300/10 px-2 py-0.5 text-[calc(12px*var(--ui-small-fs))] tracking-normal text-amber-100/90">
						由 {{ boostOwner }} 引发
					</span>
				</div>

				<!-- 卡图：横向密谋转正 -->
				<div
					v-if="isRotated"
					class="relative w-[min(92vw,calc(64dvh*1.3995))] shrink-0"
					style="aspect-ratio: 1030 / 736">
					<img
						:src="cardImage(revealId ?? '')"
						:alt="card.name"
						class="absolute top-1/2 left-1/2 max-w-none rounded-2xl shadow-2xl ring-1 ring-brass-200/30"
						style="
							width: 100%;
							transform: translate(-50%, -50%) rotate(-90deg)
								scale(0.7143);
						" />
				</div>
				<img
					v-else
					:src="cardImage(revealId ?? '')"
					:alt="card.name"
					class="min-h-0 max-w-[92vw] rounded-2xl object-contain shadow-2xl ring-1 ring-brass-200/30"
					:class="isHulk ? 'max-h-[44dvh]' : 'max-h-[66dvh]'" />

				<!-- 绿巨人响应：牌面属性 + 该牌印刷资源将触发的效果 -->
				<div
					v-if="isHulk"
					class="w-[min(92vw,560px)] shrink-0 rounded-2xl border border-emerald-300/25 bg-white/[0.04] p-3 text-left shadow-[0_18px_40px_-24px_rgba(0,0,0,0.9)] backdrop-blur-sm">
					<div
						class="mt-2.5 text-[calc(12px*var(--ui-small-fs))] tracking-[0.16em] text-emerald-200/80">
						绿巨人强制响应将触发
					</div>
					<div class="mt-1 grid gap-1 sm:grid-cols-2">
						<div
							v-for="e in hulkEffects"
							:key="e.type"
							class="flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[calc(12.5px*var(--ui-small-fs))] transition"
							:class="
								e.active
									? 'border-emerald-300/45 bg-emerald-400/10 text-bone'
									: 'border-white/[0.06] bg-white/[0.02] text-bone/35'
							">
							<MResIcon
								:type="e.type"
								:size="16"
								:class="
									e.active ? '' : 'opacity-35 grayscale'
								" />
							<span
								class="shrink-0"
								:class="
									e.active ? 'text-bone/70' : 'text-bone/35'
								"
								>{{ RESOURCE_LABEL[e.type] }}</span
							>
							<span class="text-bone/35">→</span>
							<span :class="e.active ? 'font-medium' : ''">{{
								e.text
							}}</span>
						</div>
					</div>
					<p
						class="mt-1.5 text-[calc(12px*var(--ui-small-fs))] text-bone/45">
						<template v-if="!cardResources.length"
							>这张牌没有印刷资源，本次不触发任何效果。</template
						>
						<template v-else
							>高亮项为这张牌印刷资源实际会触发的效果<template
								v-if="cardResources.includes('wild')"
								>；[任意] 视同以上全部效果</template
							>。</template
						>
					</p>
				</div>

				<div
					class="flex shrink-0 flex-col items-center gap-2 text-center">
					<p
						class="text-[calc(17px*var(--ui-fs))] font-semibold text-bone">
						{{ card.name
						}}<span
							v-if="isSurge"
							class="ml-2 inline-block align-middle rounded-full border border-rose-400/50 bg-rose-500/15 px-2 py-0.5 text-[calc(12px*var(--ui-small-fs))] font-normal tracking-[0.12em] text-rose-200"
							>涌动</span
						>
					</p>
					<p class="text-[calc(12.5px*var(--ui-small-fs))] text-bone/45">
						{{ hintText }}
					</p>
					<button
						ref="confirmBtn"
						type="button"
						class="mt-1 inline-flex min-w-[148px] cursor-pointer items-center justify-center rounded-full border border-brass-200/70 bg-gradient-to-b from-brass-300 to-brass-500 px-7 py-2 text-[calc(15px*var(--ui-fs))] font-semibold text-ink-950 shadow-[0_10px_28px_-10px_rgba(220,181,107,0.65)] transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass-200 active:translate-y-px"
						@click="confirm">
						{{ isReplay ? "继续" : "确认" }}
					</button>
				</div>
			</div>
		</div>
	</Teleport>
</template>
