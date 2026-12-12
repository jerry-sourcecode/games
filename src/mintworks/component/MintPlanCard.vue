<script setup lang="ts">
import { computed } from "vue";
import ZoomBadge from "@/strong/component/zoom-badge.vue";
import {
	PLAN_TYPE_META,
	planDef,
	planImage,
} from "../data/cards";
import { openZoom } from "../game/zoom";
import type { CardInstance } from "../game/types";

const props = withDefaults(
	defineProps<{
		card: CardInstance;
		size?: "xs" | "sm" | "md" | "lg";
		hidden?: boolean;
		selected?: boolean;
		disabled?: boolean;
		interactive?: boolean;
		points?: number | null;
	}>(),
	{
		size: "sm",
		hidden: false,
		selected: false,
		disabled: false,
		interactive: false,
		points: null,
	},
);

const emit = defineEmits<{ pick: [] }>();

const def = computed(() => planDef(props.card.no));
const typeMeta = computed(() => PLAN_TYPE_META[def.value.type]);
const image = computed(() => planImage(props.card.no));

const WIDTH = {
	xs: "w-10",
	sm: "w-14",
	md: "w-20",
	lg: "w-28",
} as const;

const title = computed(
	() =>
		`${def.value.name}｜${typeMeta.value.label}｜费用 ${def.value.cost}｜${def.value.effect}`,
);

function onClick() {
	if (props.disabled || props.hidden) return;
	emit("pick");
}
</script>

<template>
	<div
		role="button"
		:tabindex="interactive && !disabled && !hidden ? 0 : -1"
		:aria-disabled="disabled || hidden"
		class="group relative block shrink-0 overflow-hidden rounded-lg border text-left transition-all duration-200 focus-visible:ring-2 focus-visible:ring-emerald-300/70 focus-visible:outline-none"
		:class="[
			WIDTH[size],
			selected
				? 'border-emerald-300 ring-2 ring-emerald-300/60'
				: 'border-white/15',
			disabled
				? 'cursor-not-allowed opacity-40 grayscale'
				: interactive || !hidden
					? 'cursor-pointer hover:-translate-y-0.5 hover:border-emerald-200/60'
					: 'cursor-default',
		]"
		:title="hidden ? '未公开的计划' : title"
		@click="onClick"
		@keydown.enter="onClick"
		@keydown.space.prevent="onClick">
		<template v-if="hidden">
			<div
				class="relative grid aspect-[700/1000] w-full place-items-center bg-gradient-to-br from-[#0b2f28] via-[#08221e] to-[#050c0a]">
				<div
					class="absolute inset-1.5 rounded-md border border-emerald-200/15" />
				<div class="relative text-center">
					<p
						class="text-[calc(17.5px*var(--ui-fs))] text-emerald-200/70">
						❧
					</p>
					<p
						class="mt-0.5 text-[calc(10.5px*var(--ui-fs))] tracking-[0.2em] text-emerald-100/35">
						计划
					</p>
				</div>
			</div>
		</template>

		<template v-else>
			<img
				:src="image"
				:alt="def.name"
				class="block aspect-[700/1000] w-full object-cover"
				loading="lazy"
				draggable="false" />

			<span
				v-if="size === 'md' || size === 'lg'"
				class="absolute top-1 left-1 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[calc(10.5px*var(--ui-fs))] font-semibold text-[#08110e]"
				:style="{ background: typeMeta.color }">
				{{ typeMeta.symbol }}
			</span>

			<span
				v-if="size !== 'xs'"
				class="absolute grid h-4 min-w-4 place-items-center rounded-full border border-white/50 bg-white/90 px-1 text-[calc(10.5px*var(--ui-fs))] font-bold text-[#0a2a23]"
				:class="size === 'sm' ? 'top-1 left-1' : 'top-6 right-1'">
				{{ def.cost }}
			</span>

			<ZoomBadge compact @zoom="openZoom(image)" />

			<div
				class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent px-1 pt-3 pb-1">
				<p
					class="truncate text-[calc(11px*var(--ui-fs))] font-medium text-white/90">
					{{ def.name }}
				</p>
				<p
					v-if="card.built"
					class="mt-0.5 flex items-center gap-0.5 text-[calc(10.5px*var(--ui-fs))] text-amber-200">
					<span>★</span>
					<span class="tabular-nums">{{ points ?? 0 }}</span>
					<span class="ml-auto text-white/40">建筑</span>
				</p>
				<p
					v-else
					class="mt-0.5 text-[calc(10.5px*var(--ui-fs))] text-white/40">
					计划
				</p>
			</div>
		</template>
	</div>
</template>
