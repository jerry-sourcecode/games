<script setup lang="ts">
import { computed } from "vue";
import ZoomBadge from "@/strong/component/zoom-badge.vue";
import { planDef, planImage } from "../data/cards";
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
const image = computed(() => planImage(props.card.no));

const WIDTH = {
	xs: "w-10",
	sm: "w-14",
	md: "w-20",
	lg: "w-28",
} as const;

const title = computed(
	() => `${def.value.name}｜费用 ${def.value.cost}｜${def.value.effect}`,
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
		v-hover-preview="hidden ? null : image"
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
				<p class="relative text-[calc(17.5px*var(--ui-fs))] text-emerald-200/70">
					❧
				</p>
			</div>
		</template>

		<template v-else>
			<img
				:src="image"
				:alt="def.name"
				class="block aspect-[700/1000] w-full object-cover"
				loading="lazy"
				draggable="false" />
			<ZoomBadge compact @zoom="openZoom(image)" />
		</template>
	</div>
</template>
