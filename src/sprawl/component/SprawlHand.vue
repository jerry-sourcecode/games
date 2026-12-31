<script setup lang="ts">
import { cardImage, isBeachCard, isCzCard, isMonsterCard } from "@/sprawl/data/cards";

defineProps<{
	hand: number[];
	/** 每张卡各自的朝向：key 为卡号，true 表示已旋转 180° */
	flips: Record<number, boolean>;
	/** 正在拖动的卡，用于高亮 */
	dragging: number | null;
	/** 必须立刻打出的卡（海滩卡，或任务卡要求立刻打出的工地卡），其余卡会被禁用 */
	forced?: number | null;
	disabled?: boolean;
}>();

const emit = defineEmits<{
	pick: [cardNo: number, event: PointerEvent];
	rotate: [cardNo: number];
}>();
</script>

<template>
	<div class="flex select-none items-end justify-center gap-3">
		<div
			v-for="cardNo in hand"
			:key="cardNo"
			class="relative transition-transform duration-200"
			:class="[
				dragging === cardNo ? '-translate-y-1.5' : 'hover:-translate-y-1',
				forced != null && forced !== cardNo ? 'opacity-40' : '',
			]">
			<button
				type="button"
				class="relative block w-[26vw] max-w-[150px] min-w-[76px] cursor-grab overflow-hidden rounded-lg border shadow-[0_14px_30px_-18px_rgba(0,0,0,0.9)] transition-colors focus-visible:ring-2 focus-visible:ring-emerald-300/70 focus-visible:outline-none active:cursor-grabbing xl:max-w-[176px]"
				:class="
					dragging === cardNo
						? 'border-emerald-300/80 ring-2 ring-emerald-300/40'
						: forced === cardNo
							? isBeachCard(cardNo)
								? 'border-sky-300/80 ring-2 ring-sky-300/40'
								: isMonsterCard(cardNo)
									? 'border-rose-300/80 ring-2 ring-rose-300/40'
									: 'border-amber-300/80 ring-2 ring-amber-300/40'
							: 'border-white/12 hover:border-white/25'
				"
				:disabled="disabled || (forced != null && forced !== cardNo)"
				style="touch-action: none"
				:aria-label="`城市卡 ${cardNo}`"
				:data-hand-card="cardNo"
				@pointerdown="(event) => emit('pick', cardNo, event)">
				<img
					:src="cardImage(cardNo)"
					:alt="`城市卡 ${cardNo}`"
					class="block h-auto w-full transition-transform duration-300"
					:class="flips[cardNo] ? 'rotate-180' : ''"
					draggable="false" />

				<span
					v-if="forced === cardNo"
					class="pointer-events-none absolute bottom-1 left-1 rounded px-1.5 py-0.5 text-[calc(10.5px*var(--ui-small-fs))] font-semibold text-white shadow"
					:class="isBeachCard(cardNo) ? 'bg-sky-500/90' : 'bg-amber-500/90'">
					必须立即打出
				</span>

				<span
					v-else-if="isMonsterCard(cardNo)"
					class="pointer-events-none absolute bottom-1 left-1 rounded bg-rose-500/90 px-1.5 py-0.5 text-[calc(10.5px*var(--ui-small-fs))] font-semibold text-white shadow">
					破坏王
				</span>

				<span
					v-else-if="isCzCard(cardNo)"
					class="pointer-events-none absolute bottom-1 left-1 rounded bg-amber-500/85 px-1.5 py-0.5 text-[calc(10.5px*var(--ui-small-fs))] font-semibold text-white shadow">
					工地
				</span>
			</button>

			<button
				type="button"
				class="absolute -top-2.5 -right-2.5 z-10 grid h-7 w-7 place-items-center rounded-full border text-[calc(13px*var(--ui-small-fs))] shadow-lg backdrop-blur transition-colors after:absolute after:-inset-1.5 after:content-[''] focus-visible:ring-2 focus-visible:ring-emerald-300/70 focus-visible:outline-none"
				:class="
					flips[cardNo]
						? 'border-emerald-300/80 bg-emerald-400/20 text-emerald-200 hover:bg-emerald-400/30'
						: 'border-white/30 bg-black/70 text-white/75 hover:border-emerald-300/70 hover:text-emerald-200'
				"
				:title="
					flips[cardNo]
						? `把城市卡 ${cardNo} 转回正向`
						: `把城市卡 ${cardNo} 旋转 180°`
				"
				:aria-label="`旋转城市卡 ${cardNo}`"
				:data-rotate-card="cardNo"
				@pointerdown.stop.prevent
				@click.stop="emit('rotate', cardNo)">
				⟳
			</button>
		</div>

		<p
			v-if="!hand.length"
			class="py-6 text-center text-[calc(13px*var(--ui-small-fs))] text-white/30">
			手牌已空
		</p>
	</div>
</template>
