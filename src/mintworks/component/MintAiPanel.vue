<script setup lang="ts">
import { computed } from "vue";
import ZoomBadge from "@/strong/component/zoom-badge.vue";
import {
	aiImage,
	aiPriorityText,
	type AiDef,
} from "../data/cards";
import { cardPoints } from "../game/rules";
import { openZoom } from "../game/zoom";
import type { CardInstance } from "../game/types";
import MintPlanCard from "./MintPlanCard.vue";

const props = defineProps<{
	persona: AiDef;
	mintsText: string;
	score: number;
	buildings: number;
	cards: CardInstance[];
	firstPlayer: boolean;
	pendingFirstPlayer: boolean;
}>();

const emit = defineEmits<{
	inspect: [card: CardInstance];
}>();

const built = computed(() =>
	props.cards.filter((card) => card.built),
);
const unbuilt = computed(() =>
	props.cards.filter((card) => !card.built),
);
const portrait = computed(() => aiImage(props.persona.no));
const priority = computed(() => aiPriorityText(props.persona));
</script>

<template>
	<section
		class="rounded-2xl border border-rose-300/15 bg-gradient-to-b from-rose-500/[0.06] to-white/[0.015] p-2.5">
		<div class="flex items-start justify-between gap-2">
			<div class="min-w-0">
				<p
					class="truncate text-[calc(15.5px*var(--ui-fs))] font-semibold text-rose-100">
					{{ persona.name }}
				</p>
				<p
					class="truncate text-[calc(12px*var(--ui-fs))] text-white/35">
					{{ persona.title }}
				</p>
			</div>
			<span
				v-if="firstPlayer || pendingFirstPlayer"
				class="shrink-0 rounded-full border border-amber-300/40 bg-amber-400/15 px-1.5 py-0.5 text-[calc(10.5px*var(--ui-fs))] text-amber-200">
				{{
					firstPlayer && pendingFirstPlayer
						? "先手"
						: firstPlayer
							? "本轮先手"
							: "下轮先手"
				}}
			</span>
		</div>

		<div class="mt-1.5 flex items-center gap-1.5">
			<span
				class="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[calc(12.5px*var(--ui-fs))] text-white/65 tabular-nums">
				薄荷 {{ mintsText }}
			</span>
			<span
				class="rounded-md bg-amber-400/10 px-1.5 py-0.5 text-[calc(12.5px*var(--ui-fs))] text-amber-200/90 tabular-nums">
				★ {{ score }}
			</span>
			<span
				class="rounded-md bg-white/[0.04] px-1.5 py-0.5 text-[calc(12.5px*var(--ui-fs))] text-white/40 tabular-nums">
				建筑 {{ buildings }}
			</span>
		</div>

		<div
			class="relative mt-2 overflow-hidden rounded-xl border border-white/15 bg-black/20">
			<img
				:src="portrait"
				:alt="persona.name"
				class="block w-full"
				loading="lazy"
				draggable="false" />
			<ZoomBadge compact @zoom="openZoom(portrait)" />
		</div>

		<div class="mt-2 space-y-1">
			<p
				v-for="trait in persona.traits"
				:key="trait"
				class="text-[calc(12px*var(--ui-fs))] leading-5 text-white/40">
				· {{ trait }}
			</p>
			<p
				class="rounded-lg bg-black/20 px-2 py-1 text-[calc(11.5px*var(--ui-fs))] leading-5 text-white/30">
				供应商：{{ priority }}
			</p>
		</div>

		<div class="mt-2 flex items-center justify-between">
			<p
				class="text-[calc(11.5px*var(--ui-fs))] tracking-[0.18em] text-white/25 uppercase">
				建筑 {{ built.length }} · 计划 {{ unbuilt.length }}
			</p>
		</div>

		<div
			v-if="built.length || unbuilt.length"
			class="mt-1.5 flex flex-wrap gap-1">
			<div
				v-for="card in built"
				:key="card.uid"
				class="w-10">
				<MintPlanCard
					:card="card"
					size="xs"
					interactive
					:points="cardPoints(card, cards)"
					@pick="emit('inspect', card)" />
			</div>
			<div
				v-for="card in unbuilt"
				:key="card.uid"
				class="w-10">
				<MintPlanCard :card="card" size="xs" hidden />
			</div>
		</div>

		<p
			v-else
			class="mt-2 text-[calc(12px*var(--ui-fs))] text-white/25">
				AI 还没有计划卡。
		</p>

		<p
			v-if="unbuilt.length"
			class="mt-1 text-[calc(11px*var(--ui-fs))] text-white/25">
			AI 会用建筑工建造最早获得的计划
		</p>
	</section>
</template>
