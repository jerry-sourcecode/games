<script setup lang="ts">
import { computed } from "vue";
import { planDef } from "../data/cards";
import { cardPoints } from "../game/rules";
import type { CardInstance } from "../game/types";
import MintPlanCard from "./MintPlanCard.vue";
import MintToken from "./MintToken.vue";

const props = defineProps<{
	mints: number;
	score: number;
	buildings: number;
	cards: CardInstance[];
	firstPlayer: boolean;
	pendingFirstPlayer: boolean;
}>();

const emit = defineEmits<{ inspect: [card: CardInstance] }>();

const built = computed(() => props.cards.filter((card) => card.built));
const unbuilt = computed(() => props.cards.filter((card) => !card.built));
</script>

<template>
	<section
		class="rounded-2xl border border-emerald-300/15 bg-gradient-to-b from-emerald-500/[0.06] to-white/[0.015] p-2.5">
		<div class="flex items-center justify-between gap-2">
			<div class="flex items-center gap-1.5">
				<span
					class="grid h-6 w-6 place-items-center rounded-full border border-emerald-200/30 bg-emerald-300/15 text-[calc(13.5px*var(--ui-small-fs))] text-emerald-100">
					❧
				</span>
				<p
					class="text-[calc(15.5px*var(--ui-fs))] font-semibold text-emerald-100">
					你的区域
				</p>
			</div>
			<span
				v-if="firstPlayer || pendingFirstPlayer"
				class="rounded-full border border-amber-300/40 bg-amber-400/15 px-1.5 py-0.5 text-[calc(10.5px*var(--ui-small-fs))] text-amber-200">
				{{
					firstPlayer && pendingFirstPlayer
						? "先手"
						: firstPlayer
							? "本轮先手"
							: "下轮先手"
				}}
			</span>
		</div>

		<div class="mt-2 flex items-center gap-1.5">
			<span
				class="inline-flex items-center rounded-md bg-white/[0.07] px-2 py-0.5 text-[calc(13.5px*var(--ui-small-fs))] font-semibold text-white/80 tabular-nums">
				<MintToken :size="13" />{{ mints }}
			</span>
			<span
				class="rounded-md bg-amber-400/10 px-2 py-0.5 text-[calc(13.5px*var(--ui-small-fs))] font-semibold text-amber-200 tabular-nums">
				★ {{ score }}
			</span>
			<span
				class="rounded-md bg-white/[0.04] px-2 py-0.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/40 tabular-nums">
				建筑 {{ buildings }}
			</span>
		</div>

		<div class="mt-2 space-y-2">
			<div>
				<p
					class="text-[calc(11px*var(--ui-small-fs))] tracking-[0.16em] text-white/25 uppercase">
					计划 {{ unbuilt.length }}
				</p>
				<div
					v-if="unbuilt.length"
					class="mt-1 flex flex-wrap gap-1.5">
					<div
						v-for="card in unbuilt"
						:key="card.uid"
						class="w-20">
						<MintPlanCard
							:card="card"
							size="md"
							interactive
							@pick="emit('inspect', card)" />
					</div>
				</div>
				<p
					v-else
					class="mt-1 text-[calc(11.5px*var(--ui-small-fs))] text-white/25">
					去供应商买计划
				</p>
			</div>

			<div>
				<p
					class="text-[calc(11px*var(--ui-small-fs))] tracking-[0.16em] text-white/25 uppercase">
					建筑 {{ built.length }}
				</p>
				<div
					v-if="built.length"
					class="mt-1 flex flex-wrap gap-1.5">
					<div
						v-for="card in built"
						:key="card.uid"
						class="w-20">
						<MintPlanCard
							:card="card"
							size="md"
							interactive
							:points="cardPoints(card, cards)"
							@pick="emit('inspect', card)" />
					</div>
				</div>
				<p
					v-else
					class="mt-1 text-[calc(11.5px*var(--ui-small-fs))] text-white/25">
					还没有建筑
				</p>
			</div>
		</div>

		<p
			v-if="built.length"
			class="mt-1.5 truncate text-[calc(11px*var(--ui-small-fs))] text-white/25">
			{{ built.map((card) => `${planDef(card.no).name} ${cardPoints(card, cards)}★`).join(" · ") }}
		</p>
	</section>
</template>
