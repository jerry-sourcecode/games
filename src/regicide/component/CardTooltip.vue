<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from "vue";
import type { CardHint } from "../data/cardHint";

interface TipAnchor {
	left: number;
	top: number;
	bottom: number;
	width: number;
}

const props = defineProps<{
	hint: CardHint | null;
	anchor: TipAnchor | null;
}>();

const emit = defineEmits<{ close: [] }>();

const WIDTH = 236;
const GAP = 10;
const EST_HEIGHT = 150;

const placement = computed(() => {
	if (!props.anchor) return null;
	const anchor = props.anchor;
	const centerX = anchor.left + anchor.width / 2;
	const half = WIDTH / 2;
	const left = Math.min(
		Math.max(centerX, half + 8),
		Math.max(half + 8, window.innerWidth - half - 8),
	);
	const above = anchor.top > EST_HEIGHT + GAP + 8;
	return {
		left: `${left}px`,
		top: above ? `${anchor.top - GAP}px` : `${anchor.bottom + GAP}px`,
		transform: `translate(-50%, ${above ? "-100%" : "0"})`,
		arrow: above,
	};
});

function close() {
	emit("close");
}

onMounted(() => {
	window.addEventListener("scroll", close, true);
	window.addEventListener("resize", close);
});

onBeforeUnmount(() => {
	window.removeEventListener("scroll", close, true);
	window.removeEventListener("resize", close);
});
</script>

<template>
	<Teleport to="body">
		<Transition name="card-tip">
			<div
				v-if="hint && placement"
				class="pointer-events-none fixed z-[90] rounded-xl border border-white/15 bg-[#140c1e]/95 p-2.5 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.95)] backdrop-blur-md"
				:style="{
					left: placement.left,
					top: placement.top,
					transform: placement.transform,
					width: `${WIDTH}px`,
				}"
				role="tooltip">
				<div class="flex items-baseline justify-between gap-2">
					<span
						class="text-[calc(14px*var(--ui-fs))] font-semibold tabular-nums"
						:style="{ color: hint.color }">
						{{ hint.symbol }}{{ hint.rank }}
						<span
							class="ml-1 text-[calc(11.5px*var(--ui-small-fs))] font-normal text-white/35">
							{{ hint.suitLabel }}
						</span>
					</span>
					<span class="text-[calc(11.5px*var(--ui-small-fs))] text-white/45 tabular-nums">
						攻击力 {{ hint.value }}
					</span>
				</div>

				<p class="mt-1 text-[calc(12px*var(--ui-small-fs))] leading-5 text-white/60">
					<b class="font-medium" :style="{ color: hint.color }">
						{{ hint.power }} </b
					>：{{ hint.powerText }}
				</p>

				<p
					class="mt-1 border-t border-white/10 pt-1 text-[calc(11.5px*var(--ui-small-fs))] leading-5"
					:class="
						hint.blocked
							? 'text-rose-300/85'
							: 'text-emerald-200/80'
					">
					{{ hint.result }}
				</p>

				<p
					v-if="hint.combo"
					class="mt-1 text-[calc(11.5px*var(--ui-small-fs))] leading-5 text-white/35">
					{{ hint.combo }}
				</p>

				<span
					class="absolute left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 border-white/15 bg-[#140c1e]"
					:class="
						placement.arrow
							? '-bottom-1 border-r border-b'
							: '-top-1 border-t border-l'
					"
					aria-hidden="true" />
			</div>
		</Transition>
	</Teleport>
</template>

<style scoped>
.card-tip-enter-active,
.card-tip-leave-active {
	transition:
		opacity 140ms ease,
		margin-top 140ms ease;
}

.card-tip-enter-from,
.card-tip-leave-to {
	opacity: 0;
	margin-top: 4px;
}

@media (prefers-reduced-motion: reduce) {
	.card-tip-enter-active,
	.card-tip-leave-active {
		transition: none;
	}
}
</style>
