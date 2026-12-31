<script setup lang="ts">
import { computed } from "vue";

const props = withDefaults(
	defineProps<{
		/** 是否收起成右下角的小胶囊 */
		collapsed?: boolean;
		/** 当前帧下标 */
		index: number;
		/** 总步数（帧数 - 1） */
		total: number;
		/** 顶部说明，如「下一步：投资骰子」 */
		label: string;
		/** 游戏主色，默认黄铜 */
		accent?: string;
	}>(),
	{ collapsed: false, accent: "#dcb56b" },
);

const emit = defineEmits<{
	step: [delta: number];
	goto: [index: number];
	collapse: [];
	expand: [];
	exit: [];
}>();

const clamped = computed(() => Math.min(Math.max(0, props.index), props.total));
const progress = computed(() => {
	if (props.total <= 0) return "0%";
	return `${(clamped.value / props.total) * 100}%`;
});
const accentTint = computed(() => `${props.accent}1f`);
const accentLine = computed(() => `${props.accent}59`);
</script>

<template>
	<Transition name="replay-bar">
		<div
			v-if="!collapsed"
			class="fixed inset-x-0 bottom-3 z-[80] mx-auto w-[min(94vw,680px)] cursor-default select-none sm:bottom-4">
			<div
				class="flex flex-col gap-2 rounded-2xl border bg-[#0a0a0b]/95 px-3 py-2.5 shadow-[0_24px_70px_-28px_rgba(0,0,0,0.95)] backdrop-blur-md sm:px-4 sm:py-3"
				:style="{
					borderColor: accentLine,
					backgroundImage: `radial-gradient(120% 100% at 0% 0%, ${accentTint}, transparent 55%)`,
				}">
				<!-- 第一行：状态与下一步说明 -->
				<div class="flex min-w-0 items-center gap-2 sm:gap-2.5">
					<span
						class="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[calc(11px*var(--ui-small-fs))] font-medium tracking-[0.14em]"
						:style="{
							borderColor: accentLine,
							background: accentTint,
							color: accent,
						}">
						<span
							class="h-1.5 w-1.5 rounded-full"
							:style="{
								background: accent,
								boxShadow: `0 0 8px ${accent}`,
							}" />
						回放
					</span>
					<span
						class="min-w-0 flex-1 truncate text-[calc(12.5px*var(--ui-small-fs))] text-bone/70"
						:title="label">
						{{ label }}
					</span>
					<span
						class="shrink-0 rounded-md bg-white/[0.06] px-1.5 py-0.5 font-mono text-[calc(11px*var(--ui-small-fs))] text-bone/55 tabular-nums">
						{{ clamped }} / {{ total }}
					</span>
					<button
						type="button"
						class="press shrink-0 cursor-pointer rounded-full border border-line bg-white/[0.04] px-2 py-0.5 text-[calc(11px*var(--ui-small-fs))] text-bone/45 hover:border-line-strong hover:text-bone focus-visible:ring-2 focus-visible:ring-brass-300/50 focus-visible:outline-none"
						title="暂时收起回放窗口，方便查看画面"
						@click="emit('collapse')">
						收起 ▾
					</button>
				</div>
				<!-- 第二行：时间轴 + 步进 -->
				<div class="flex items-center gap-1.5 sm:gap-2">
					<button
						type="button"
						class="press flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-line bg-white/[0.06] px-2.5 py-1.5 text-[calc(12px*var(--ui-small-fs))] text-bone/75 hover:border-line-strong hover:bg-white/10 hover:text-bone focus-visible:ring-2 focus-visible:ring-brass-300/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:border-line disabled:hover:bg-white/[0.06]"
						title="上一步"
						:disabled="clamped <= 0"
						@click="emit('step', -1)">
						<span aria-hidden="true">←</span>
						<span class="hidden sm:inline">上一步</span>
					</button>
					<input
						type="range"
						class="replay-range min-w-0 flex-1"
						:style="{ '--replay-progress': progress }"
						min="0"
						:max="total"
						:value="clamped"
						aria-label="回放进度"
						:title="`第 ${clamped} 步 / 共 ${total} 步`"
						@input="
							emit(
								'goto',
								Number(($event.target as HTMLInputElement).value),
							)
						" />
					<button
						type="button"
						class="press flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-line bg-white/[0.06] px-2.5 py-1.5 text-[calc(12px*var(--ui-small-fs))] text-bone/75 hover:border-line-strong hover:bg-white/10 hover:text-bone focus-visible:ring-2 focus-visible:ring-brass-300/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:border-line disabled:hover:bg-white/[0.06]"
						title="下一步"
						:disabled="clamped >= total"
						@click="emit('step', 1)">
						<span class="hidden sm:inline">下一步</span>
						<span aria-hidden="true">→</span>
					</button>
					<span
						class="mx-0.5 hidden h-5 w-px shrink-0 bg-line-strong sm:block" />
					<button
						type="button"
						class="press shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-[calc(12px*var(--ui-small-fs))] font-semibold text-[#14110a] shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] hover:brightness-105 focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none"
						:style="{ background: accent }"
						title="退出回放"
						@click="emit('exit')">
						退出回放
					</button>
				</div>
			</div>
		</div>
	</Transition>

	<!-- 收起后的回放胶囊：点一下重新展开控制条，不遮挡画面 -->
	<Transition name="replay-bar">
		<button
			v-if="collapsed"
			type="button"
			class="press fixed right-4 bottom-4 z-[80] flex cursor-pointer items-center gap-2 rounded-full border bg-ink-900/95 px-4 py-2 text-[calc(12px*var(--ui-small-fs))] text-bone/70 shadow-[0_20px_60px_-30px_rgba(0,0,0,0.9)] backdrop-blur-md hover:text-bone focus-visible:ring-2 focus-visible:ring-brass-300/50 focus-visible:outline-none"
			:style="{ borderColor: accentLine }"
			title="展开回放窗口"
			@click="emit('expand')">
			<span
				class="h-1.5 w-1.5 rounded-full"
				:style="{ background: accent, boxShadow: `0 0 8px ${accent}` }" />
			<span class="tracking-[0.12em]" :style="{ color: accent }">回放</span>
			<span class="font-mono text-bone/45 tabular-nums">
				{{ clamped }} / {{ total }}
			</span>
			<span class="text-bone/60">展开 ▴</span>
		</button>
	</Transition>
</template>
