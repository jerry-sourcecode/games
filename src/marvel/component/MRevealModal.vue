<script setup lang="ts">
/**
 * 翻开卡牌确认弹层：每翻开 1 张遭遇牌或敌人的增效牌，先放大展示并等待玩家点击「确认」，
 * 确认后引擎才继续结算（含涌动 / 凶险 / 九头蛇士兵等额外翻牌与增效效果）。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { cardImage } from "../data/cards";
import { KIND_LABEL } from "../game/effects";
import { cardOf, useMarvelGame } from "../game/store";

const game = useMarvelGame();

const revealId = computed(() => game.pendingReveal?.cardId ?? null);
const card = computed(() => (revealId.value ? cardOf(revealId.value) : null));
/** 主线 / 支线密谋原图侧放，展示时转正 */
const isRotated = computed(() => {
	const id = revealId.value ?? "";
	return id.includes("main_scheme") || id.includes("side_scheme");
});
const kindText = computed(() =>
	card.value ? (KIND_LABEL[card.value.kind] ?? card.value.kind) : "",
);
const isBoost = computed(() => game.pendingReveal?.kind === "boost");
/** 该遭遇牌是否由上一张牌的「涌动」额外触发翻开 */
const isSurge = computed(() => !isBoost.value && !!game.pendingReveal?.surge);
/** 增效牌的引发者（如「犀牛人 攻击」「【虎鲨】攻击」） */
const boostOwner = computed(() => game.pendingReveal?.owner ?? "");
const boostValue = computed(() =>
	isBoost.value ? (card.value?.boost ?? 0) : 0,
);
const confirmBtn = ref<HTMLButtonElement | null>(null);
/** 弹层刚切换时短暂上锁，避免双击 / 连按一次跳过两张牌 */
let armedAt = 0;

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
			class="fixed inset-0 z-[120] flex flex-col items-center justify-center gap-3 bg-ink-950/94 p-4 backdrop-blur-md sm:gap-4"
			role="dialog"
			aria-modal="true"
			:aria-label="`翻开${isBoost ? '增效牌' : '遭遇牌'}：${card.name}${isSurge ? '（涌动）' : ''}${isBoost && boostOwner ? `（${boostOwner} 引发）` : ''}`">
			<div
				class="flex shrink-0 flex-wrap items-center justify-center gap-2 text-[calc(13px*var(--ui-fs))] tracking-[0.28em] text-brass-200/80 uppercase">
				<span
					class="rounded-full border px-2.5 py-0.5 text-[calc(12px*var(--ui-fs))] tracking-[0.12em]"
					:class="
						isBoost
							? 'border-amber-400/55 bg-amber-500/15 text-amber-200'
							: 'border-rose-400/50 bg-rose-500/15 text-rose-200'
					">
					{{ isBoost ? "增效牌" : "遭遇牌" }}
				</span>
				<span class="text-bone/60">{{ kindText }}</span>
				<span
					v-if="isBoost"
					class="rounded-full border border-amber-300/35 bg-amber-300/10 px-2 py-0.5 text-[calc(12px*var(--ui-fs))] tracking-normal text-amber-100/90">
					增效 +{{ boostValue }}
				</span>
				<span
					v-if="isBoost && boostOwner"
					class="rounded-full border border-amber-300/35 bg-amber-300/10 px-2 py-0.5 text-[calc(12px*var(--ui-fs))] tracking-normal text-amber-100/90">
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
				class="min-h-0 max-h-[66dvh] max-w-[92vw] rounded-2xl object-contain shadow-2xl ring-1 ring-brass-200/30" />

			<div
				class="flex shrink-0 flex-col items-center gap-2 text-center">
				<p
					class="text-[calc(17px*var(--ui-fs))] font-semibold text-bone">
					{{ card.name }}<span
						v-if="isSurge"
						class="ml-2 inline-block align-middle rounded-full border border-rose-400/50 bg-rose-500/15 px-2 py-0.5 text-[calc(12px*var(--ui-fs))] font-normal tracking-[0.12em] text-rose-200"
						>涌动</span>
				</p>
				<p
					class="text-[calc(12.5px*var(--ui-fs))] text-bone/45">
					{{
						isBoost
							? `${boostOwner ? `由${boostOwner}引发 · ` : ""}确认后结算这张增效牌的效果`
							: "确认后结算这张遭遇牌的效果"
					}}
				</p>
				<button
					ref="confirmBtn"
					type="button"
					class="mt-1 inline-flex min-w-[148px] cursor-pointer items-center justify-center rounded-full border border-brass-200/70 bg-gradient-to-b from-brass-300 to-brass-500 px-7 py-2 text-[calc(15px*var(--ui-fs))] font-semibold text-ink-950 shadow-[0_10px_28px_-10px_rgba(220,181,107,0.65)] transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass-200 active:translate-y-px"
					@click="confirm">
					确认
				</button>
			</div>
		</div>
	</Teleport>
</template>
