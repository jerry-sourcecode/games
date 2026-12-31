<script setup lang="ts">
/**
 * 查看牌库顶并选择 1 张加入手牌（如钢铁侠第二身份「未来学家」）：
 * 展示牌库顶若干张牌的卡图，玩家点击其中 1 张后，其余卡牌弃掉。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { cardImage } from "../data/cards";
import { KIND_LABEL } from "../game/effects";
import { cardOf, useMarvelGame } from "../game/store";

const game = useMarvelGame();

const req = computed(() =>
	game.replayMode ? null : game.pendingTopPick,
);
const cards = computed(() => req.value?.cards ?? []);
const title = computed(() => `查看牌库顶 ${cards.value.length} 张牌`);
const restCount = computed(() => Math.max(0, cards.value.length - 1));
const primaryRef = ref<HTMLButtonElement | null>(null);
const dialogRef = ref<HTMLElement | null>(null);
/** 选定后短暂上锁，避免双击 / 连按跳过选择 */
const picking = ref(false);

function cardName(id: string): string {
	return cardOf(id)?.name ?? id;
}

function cardKind(id: string): string {
	const kind = cardOf(id)?.kind;
	return kind ? KIND_LABEL[kind] ?? kind : "";
}

function pick(index: number) {
	if (picking.value || index < 0 || index >= cards.value.length) return;
	picking.value = true;
	game.chooseTopPick(index);
}

function onKeydown(event: KeyboardEvent) {
	if (!req.value) return;
	if (event.key >= "1" && event.key <= "9") {
		const idx = Number(event.key) - 1;
		if (idx < cards.value.length) {
			event.preventDefault();
			pick(idx);
		}
	}
}

watch(
	() => req.value?.cards.join("|") ?? "",
	async (key) => {
		if (!key) return;
		picking.value = false;
		await nextTick();
		primaryRef.value = dialogRef.value?.querySelector("button") ?? null;
		primaryRef.value?.focus();
	},
	{ immediate: true },
);

onMounted(() => window.addEventListener("keydown", onKeydown));
onBeforeUnmount(() => window.removeEventListener("keydown", onKeydown));
</script>

<template>
	<Teleport to="body">
		<div
			v-if="req"
			ref="dialogRef"
			class="fixed inset-0 z-[125] flex overflow-y-auto bg-ink-950/94 p-4 backdrop-blur-md"
			role="dialog"
			aria-modal="true"
			:aria-label="`${title}：选择 1 张加入手牌，其余弃掉`">
			<div
				class="m-auto flex w-full max-w-5xl flex-col items-center gap-3 sm:gap-4">
				<div
					class="flex shrink-0 flex-wrap items-center justify-center gap-2 text-[calc(13px*var(--ui-small-fs))] tracking-[0.28em] text-brass-200/80 uppercase">
					<span
						class="rounded-full border border-brass-300/55 bg-brass-400/15 px-2.5 py-0.5 text-[calc(12px*var(--ui-small-fs))] tracking-[0.12em] text-brass-100">
						未来学家
					</span>
				</div>

				<div class="flex shrink-0 flex-col items-center gap-1 text-center">
					<p
						class="text-[calc(17px*var(--ui-fs))] font-semibold text-bone">
						{{ title }}
					</p>
					<p class="text-[calc(12.5px*var(--ui-small-fs))] text-bone/50">
						选择 1 张加入手牌，其余
						{{ restCount }} 张弃掉
					</p>
				</div>

				<div
					class="flex w-full flex-wrap items-start justify-center gap-3 sm:gap-4">
					<button
						v-for="(id, index) in cards"
						:key="`${id}-${index}`"
						type="button"
						class="group relative flex max-w-[78vw] shrink-0 cursor-pointer flex-col items-center gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-2 pb-2.5 transition duration-200 hover:-translate-y-1.5 hover:border-brass-300/60 hover:bg-brass-400/10 focus-visible:-translate-y-1.5 focus-visible:border-brass-300/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass-200 active:translate-y-0 disabled:cursor-default disabled:opacity-60"
						:aria-label="`将【${cardName(id)}】加入手牌（按 ${index + 1}）`"
						:disabled="picking"
						@click="pick(index)">
						<span
							class="pointer-events-none absolute top-3 left-3 z-10 flex h-6 w-6 items-center justify-center rounded-full border border-brass-200/60 bg-ink-950/85 text-[calc(12px*var(--ui-small-fs))] font-semibold text-brass-200 shadow-lg">
							{{ index + 1 }}
						</span>
						<img
							:src="cardImage(id)"
							:alt="cardName(id)"
							class="max-h-[46dvh] w-auto max-w-[min(72vw,240px)] rounded-xl object-contain shadow-[0_18px_40px_-18px_rgba(0,0,0,0.9)] ring-1 ring-brass-200/25 transition group-hover:ring-brass-300/70 sm:max-w-[min(28vw,240px)]" />
						<div class="flex flex-col items-center gap-0.5 px-1">
							<span
								class="text-[calc(14px*var(--ui-fs))] font-semibold text-bone">
								{{ cardName(id) }}
							</span>
							<span
								class="text-[calc(11.5px*var(--ui-small-fs))] tracking-[0.08em] text-bone/45">
								{{ cardKind(id) }} · 点击加入手牌
							</span>
						</div>
					</button>
				</div>
			</div>
		</div>
	</Teleport>
</template>
