<script setup lang="ts">
import { computed, ref } from "vue";
import { objectiveImage } from "@/sprawl/data/cards";
import { scoreDetailOf, type CityScore } from "@/sprawl/game/score";
import SprawlScoreDetail from "./SprawlScoreDetail.vue";

const props = defineProps<{
	score: CityScore;
	/** off=只显示目标分 total=显示当前总分 detail=显示明细 */
	assist: "off" | "total" | "detail";
	/** 当前展开明细的目标卡 */
	focused: number | null;
	/** row=横向罗列（手机），column=纵向铺满（右侧栏） */
	layout?: "row" | "column";
}>();

const emit = defineEmits<{ focus: [no: number | null] }>();

const vertical = computed(() => props.layout === "column");

const detail = computed(() => scoreDetailOf(props.score));

/** 手机上明细默认收起，避免挤掉棋盘 */
const expanded = ref(false);

function toggle(no: number) {
	if (props.assist !== "detail") return;
	emit("focus", props.focused === no ? null : no);
}

function signed(value: number) {
	if (value === 0) return "0";
	return value > 0 ? `+${value}` : `${value}`;
}
</script>

<template>
	<div class="flex min-h-0 flex-col gap-2" :class="vertical ? 'h-full' : ''">
		<div
			class="flex min-h-0 gap-2"
			:class="
				vertical
					? 'no-scrollbar flex-1 flex-col items-stretch overflow-y-auto'
					: 'flex-wrap items-start justify-center gap-1.5 sm:gap-2'
			">
			<div
				v-for="item in score.objectives"
				:key="item.no"
				:class="vertical ? 'w-full shrink-0' : 'min-w-0'">
				<button
					type="button"
					class="relative block overflow-hidden rounded-lg border text-left transition-all focus-visible:ring-2 focus-visible:ring-emerald-300/70 focus-visible:outline-none"
					:class="[
						vertical ? 'w-full rounded-xl' : '',
						focused === item.no
							? 'border-amber-300/80 ring-2 ring-amber-300/50'
							: 'border-white/12 hover:border-white/30',
					]"
					:title="item.desc"
					@click="toggle(item.no)">
					<img
						:src="objectiveImage(item.no)"
						:alt="item.name"
						class="block w-full"
						:class="vertical ? 'h-auto' : 'h-[74px] w-auto sm:h-[104px]'"
						draggable="false" />

					<span
						class="absolute bottom-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white/85 tabular-nums backdrop-blur">
						{{ item.name }}
					</span>

					<span
						v-if="assist !== 'off'"
						class="absolute top-1 right-1 grid h-6 min-w-6 place-items-center rounded-full px-1 text-[11px] font-bold tabular-nums shadow"
						:class="
							item.score > 0
								? 'bg-emerald-400 text-[#04120c]'
								: item.score < 0
									? 'bg-rose-500 text-white'
									: 'bg-white/15 text-white/70'
						">
						{{ item.score > 0 ? `+${item.score}` : item.score }}
					</span>
				</button>
			</div>
		</div>

		<p
			v-if="assist === 'detail' && focused !== null"
			class="shrink-0 rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[10.5px] leading-4 text-white/55">
			{{ score.objectives.find((item) => item.no === focused)?.detail }}
		</p>

		<!-- 右侧栏：完整分数明细（固定在底部，目标卡独自滚动） -->
		<div
			v-if="vertical"
			class="shrink-0 rounded-xl border border-white/10 bg-white/[0.025] px-3 py-2.5">
			<SprawlScoreDetail v-if="assist === 'detail'" :detail="detail" />

			<template v-else>
				<div class="flex items-center justify-between">
					<span class="text-[11px] text-white/35">目标分</span>
					<span
						class="text-[16px] font-semibold text-white/85 tabular-nums">{{
							score.target
						}}</span>
				</div>
				<div v-if="assist === 'total'" class="mt-1 flex items-center justify-between">
					<span class="text-[11px] text-white/35">当前</span>
					<span
						class="text-[16px] font-semibold tabular-nums"
						:class="score.win ? 'text-emerald-300' : 'text-amber-200'">
						{{ score.total }}
					</span>
				</div>
			</template>
		</div>

		<!-- 手机上：折叠的分数明细 -->
		<div v-else class="flex flex-col gap-1.5">
			<button
				v-if="assist === 'detail'"
				type="button"
				class="flex w-full items-center justify-between rounded-xl border border-white/10 bg-white/[0.025] px-3 py-1.5 text-left text-[11px] transition-colors hover:border-white/25 focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
				:aria-expanded="expanded"
				@click="expanded = !expanded">
				<span class="flex items-center gap-2">
					<span class="text-white/35">总分</span>
					<span
						class="font-semibold tabular-nums"
						:class="score.win ? 'text-emerald-300' : 'text-amber-200'">
						{{ score.total }}
					</span>
					<span class="text-white/22 tabular-nums">/ {{ score.target }}</span>
				</span>
				<span class="text-[10.5px] text-white/35">
					{{ expanded ? "收起明细" : "分数明细" }}
				</span>
			</button>

			<div
				v-if="assist === 'detail' && expanded"
				class="rounded-xl border border-white/10 bg-white/[0.025] px-3 py-2">
				<SprawlScoreDetail :detail="detail" />
			</div>

			<div
				v-if="assist !== 'detail'"
				class="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-white/10 bg-white/[0.025] px-3 py-2 text-[11px]">
				<span class="text-white/35">目标分</span>
				<span class="font-semibold text-white/85 tabular-nums">{{
					score.target
				}}</span>
				<template v-if="assist === 'total'">
					<span class="text-white/20">|</span>
					<span class="text-white/35">当前</span>
					<span
						class="font-semibold tabular-nums"
						:class="score.win ? 'text-emerald-300' : 'text-amber-200'">
						{{ score.total }}
					</span>
				</template>
			</div>
		</div>
	</div>
</template>
