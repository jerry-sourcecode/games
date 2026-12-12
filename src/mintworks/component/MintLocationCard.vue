<script setup lang="ts">
import { computed } from "vue";
import ZoomBadge from "@/strong/component/zoom-badge.vue";
import {
	LOCATION_KIND_META,
	locationDef,
	locationImage,
	planDef,
} from "../data/cards";
import { openZoom } from "../game/zoom";
import type { LocationState } from "../game/types";

const props = defineProps<{
	loc: LocationState;
	aiName: string;
	status: { ok: boolean; reason: string; costText: string };
	disabled?: boolean;
}>();

const emit = defineEmits<{ pick: [] }>();

const def = computed(() => locationDef(props.loc.no));
const kind = computed(() => LOCATION_KIND_META[def.value.kind]);
const image = computed(() => locationImage(props.loc.no));
const closed = computed(() => !props.loc.open);
const contractName = computed(() =>
	props.loc.no === 1 || props.loc.no === 2
		? planDef(def.value.contractPlan ?? 1).name
		: "",
);
const costText = computed(() => {
	if (def.value.cost === "plan") return "计划费用";
	if (def.value.cost === "copy") return "1 + 目标";
	return `${def.value.cost}`;
});
const ownerText = computed(() => {
	if (props.loc.owner === "player") return "业主：你";
	if (props.loc.owner === "ai") return `业主：${props.aiName}`;
	return "";
});
const full = computed(() => props.loc.slots.every(Boolean));

function slotClass(owner: "player" | "ai" | null, burned = false) {
	if (burned) return "border-amber-300/70 bg-amber-400/20 text-amber-200";
	if (owner === "player")
		return "border-emerald-300/70 bg-emerald-400/25 text-emerald-100";
	if (owner === "ai")
		return "border-rose-300/70 bg-rose-400/25 text-rose-100";
	return "border-dashed border-white/45 bg-white/[0.08] text-white/50";
}
</script>

<template>
	<button
		type="button"
		class="group relative w-full min-w-0 overflow-hidden rounded-2xl border bg-white/[0.02] text-left transition-all duration-200 focus-visible:ring-2 focus-visible:ring-emerald-300/60 focus-visible:outline-none"
		:class="[
			status.ok && !disabled
				? 'border-emerald-300/45 hover:-translate-y-0.5 hover:border-emerald-200/70'
				: 'border-white/10',
			closed ? 'opacity-80' : '',
			disabled ? 'cursor-not-allowed' : 'cursor-pointer',
		]"
		:title="status.ok ? def.effect : status.reason"
		@click="emit('pick')">
		<div class="relative">
			<img
				:src="image"
				:alt="def.name"
				class="block aspect-[1024/736] w-full object-cover"
				loading="lazy"
				draggable="false" />

			<span
				class="absolute top-1.5 left-1.5 rounded-full border border-white/20 bg-black/65 px-2 py-0.5 text-[calc(12px*var(--ui-fs))] font-semibold text-white/85 backdrop-blur">
				{{ costText }}
			</span>

			<span
				class="absolute top-1.5 right-8 rounded-full px-2 py-0.5 text-[calc(11px*var(--ui-fs))] font-semibold text-[#08110e]"
				:style="{ background: kind.color }">
				{{ kind.label }}
			</span>

			<span
				v-if="ownerText"
				class="absolute bottom-1.5 left-1.5 rounded-full border border-white/15 bg-black/65 px-2 py-0.5 text-[calc(11px*var(--ui-fs))] text-white/75 backdrop-blur">
				{{ ownerText }}
			</span>

			<div
				v-if="closed"
				class="absolute inset-0 grid place-items-center bg-[#04100d]/80 backdrop-blur-[1px]">
				<div class="text-center">
					<p class="text-[calc(19.5px*var(--ui-fs))] text-white/35">🔒</p>
					<p
						class="mt-0.5 text-[calc(12px*var(--ui-fs))] font-medium text-white/70">
						契约未开启
					</p>
					<p
						class="mt-0.5 text-[calc(10.5px*var(--ui-fs))] text-white/35">
						建成「{{ contractName }}」后开启
					</p>
				</div>
			</div>

			<ZoomBadge compact @zoom="openZoom(image)" />

			<div
				v-if="full"
				class="absolute inset-x-0 top-0 h-0.5 bg-white/20" />
		</div>

		<div class="space-y-1.5 p-2">
			<div class="flex items-center justify-between gap-1">
				<p
					class="truncate text-[calc(14.5px*var(--ui-fs))] font-semibold text-white/90">
					{{ def.name }}
				</p>
				<span
					class="shrink-0 text-[calc(11px*var(--ui-fs))] text-white/30">
					{{ loc.slots.filter(Boolean).length }}/{{ def.slots }}
				</span>
			</div>

			<p
				class="line-clamp-2 min-h-[2.4em] text-[calc(12px*var(--ui-fs))] leading-5 text-white/45">
				{{ def.effect }}
			</p>

			<div class="flex items-center gap-1">
				<span
					v-for="(slot, index) in loc.slots"
					:key="index"
					class="grid h-5 w-5 place-items-center rounded-full border text-[calc(10.5px*var(--ui-fs))] font-semibold tabular-nums"
					:class="slotClass(slot?.owner ?? null, slot?.burned)"
					:title="
						slot
							? `${slot.owner === 'player' ? '你' : aiName}${
									slot.burned
										? '（移出游戏）'
										: slot.spent > 0
											? `：${slot.spent} 薄荷`
											: '占据'
								}`
							: '空位'
					">
					{{
						slot
							? slot.burned
								? "×"
								: slot.spent > 0
									? slot.spent
									: "·"
							: ""
					}}
				</span>

				<span
					v-if="!status.ok && !disabled"
					class="ml-auto truncate text-[calc(10.5px*var(--ui-fs))] text-white/25">
					{{ status.reason }}
				</span>
			</div>
		</div>
	</button>
</template>
