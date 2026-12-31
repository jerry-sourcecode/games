<script setup lang="ts">
import type { ScoreDetail } from "@/sprawl/game/score";
import { ZONE_NAME } from "@/sprawl/game/types";

defineProps<{ detail: ScoreDetail }>();

function signed(value: number) {
	if (value === 0) return "0";
	return value > 0 ? `+${value}` : `${value}`;
}

function tone(value: number) {
	if (value > 0) return "text-emerald-300";
	if (value < 0) return "text-rose-300";
	return "text-white/45";
}
</script>

<template>
	<div class="flex flex-col gap-0.5 text-[calc(11.5px*var(--ui-small-fs))] leading-[19px]">
		<!-- 基础分 -->
		<div class="flex items-baseline gap-1">
			<span class="shrink-0 font-medium text-white/70">基础</span>
			<span
				class="mx-0.5 mb-0.5 h-px flex-1 self-end border-b border-dotted border-white/22" />
			<span
				class="shrink-0 font-semibold tabular-nums"
				:class="tone(detail.baseTotal)">
				{{ signed(detail.baseTotal) }}
			</span>
		</div>

		<div
			v-for="item in detail.zones"
			:key="item.zone"
			class="flex items-baseline gap-1 pl-2.5">
			<span class="shrink-0 text-white/50">{{ ZONE_NAME[item.zone] }}</span>
			<span class="shrink-0 text-white/22">最大组 {{ item.count }} 格</span>
			<span
				class="mx-0.5 mb-0.5 h-px min-w-2 flex-1 self-end border-b border-dotted border-white/12" />
			<span class="shrink-0 tabular-nums" :class="tone(item.score)">
				{{ signed(item.score) }}
			</span>
		</div>

		<div class="flex items-baseline gap-1 pl-2.5">
			<span class="shrink-0 text-white/50">道路</span>
			<span class="shrink-0 text-white/22">{{ detail.roadCount }} 条</span>
			<span
				class="mx-0.5 mb-0.5 h-px min-w-2 flex-1 self-end border-b border-dotted border-white/12" />
			<span class="shrink-0 tabular-nums text-rose-300/90">
				{{ signed(-detail.roadCount) }}
			</span>
		</div>

		<!-- 任务分 -->
		<div class="mt-1.5 flex items-baseline gap-1">
			<span class="shrink-0 font-medium text-white/70">任务</span>
			<span
				class="mx-0.5 mb-0.5 h-px flex-1 self-end border-b border-dotted border-white/22" />
			<span
				class="shrink-0 font-semibold tabular-nums"
				:class="tone(detail.objectiveTotal)">
				{{ signed(detail.objectiveTotal) }}
			</span>
		</div>

		<div
			v-for="item in detail.objectives"
			:key="item.no"
			class="flex items-baseline gap-1 pl-2.5">
			<span class="shrink-0 text-white/22 tabular-nums">{{ item.no }}</span>
			<span class="min-w-0 shrink text-white/50">
				<span class="line-clamp-1">{{ item.name }}</span>
			</span>
			<span
				class="mx-0.5 mb-0.5 h-px min-w-2 flex-1 self-end border-b border-dotted border-white/12" />
			<span class="shrink-0 tabular-nums" :class="tone(item.score)">
				{{ signed(item.score) }}
			</span>
		</div>

		<!-- 海滩扩展的额外目标 -->
		<template v-if="detail.beach">
			<div class="mt-1.5 flex items-baseline gap-1">
				<span class="shrink-0 font-medium text-sky-200/80">海滩</span>
				<span
					class="mx-0.5 mb-0.5 h-px flex-1 self-end border-b border-dotted border-sky-300/25" />
				<span
					class="shrink-0 font-semibold tabular-nums"
					:class="tone(detail.beach.score)">
					{{ signed(detail.beach.score) }}
				</span>
			</div>
			<div class="flex items-baseline gap-1 pl-2.5">
				<span class="min-w-0 shrink text-white/50">
					<span class="line-clamp-1">{{ detail.beach.name }}</span>
				</span>
				<span
					class="mx-0.5 mb-0.5 h-px min-w-2 flex-1 self-end border-b border-dotted border-white/12" />
				<span
					class="shrink-0 tabular-nums"
					:class="tone(detail.beach.score)">
					{{ signed(detail.beach.score) }}
				</span>
			</div>
		</template>

		<!-- 施工区域扩展的罚分 -->
		<template v-if="detail.cz">
			<div class="mt-1.5 flex items-baseline gap-1">
				<span class="shrink-0 font-medium text-amber-200/80">工地</span>
				<span
					class="mx-0.5 mb-0.5 h-px flex-1 self-end border-b border-dotted border-amber-300/25" />
				<span
					class="shrink-0 font-semibold tabular-nums"
					:class="tone(detail.cz.score)">
					{{ signed(detail.cz.score) }}
				</span>
			</div>
			<div class="flex items-baseline gap-1 pl-2.5">
				<span class="min-w-0 shrink text-white/50">
					<span class="line-clamp-1">{{ detail.cz.name }}</span>
				</span>
				<span
					class="mx-0.5 mb-0.5 h-px min-w-2 flex-1 self-end border-b border-dotted border-white/12" />
				<span class="shrink-0 tabular-nums" :class="tone(detail.cz.score)">
					{{ signed(detail.cz.score) }}
				</span>
			</div>
			<div class="pl-2.5 text-[calc(11px*var(--ui-small-fs))] leading-5 text-white/30">
				{{ detail.cz.detail }}
			</div>
		</template>

		<!-- 破坏王 -->
		<template v-if="detail.monster">
			<div class="mt-1.5 flex items-baseline gap-1">
				<span class="shrink-0 font-medium text-rose-200/80">破坏王</span>
				<span
					class="mx-0.5 mb-0.5 h-px flex-1 self-end border-b border-dotted border-rose-300/25" />
				<span
					class="shrink-0 font-semibold tabular-nums"
					:class="tone(detail.monster.score)">
					{{ signed(detail.monster.score) }}
				</span>
			</div>
			<div class="flex items-baseline gap-1 pl-2.5">
				<span class="min-w-0 shrink text-white/50">
					<span class="line-clamp-1">{{ detail.monster.name }}</span>
				</span>
				<span
					class="mx-0.5 mb-0.5 h-px min-w-2 flex-1 self-end border-b border-dotted border-white/12" />
				<span
					class="shrink-0 tabular-nums"
					:class="tone(detail.monster.score)">
					{{ signed(detail.monster.score) }}
				</span>
			</div>
			<div class="pl-2.5 text-[calc(11px*var(--ui-small-fs))] leading-5 text-white/30">
				{{ detail.monster.detail }}
			</div>
		</template>

		<!-- 道路工程 / 名胜 -->
		<template v-if="detail.roadwork">
			<div class="mt-1.5 flex items-baseline gap-1">
				<span class="shrink-0 font-medium text-white/70">工程</span>
				<span
					class="mx-0.5 mb-0.5 h-px flex-1 self-end border-b border-dotted border-white/22" />
				<span
					class="shrink-0 font-semibold tabular-nums"
					:class="tone(detail.roadwork.score)">
					{{ signed(detail.roadwork.score) }}
				</span>
			</div>
			<div class="pl-2.5 text-[calc(11px*var(--ui-small-fs))] leading-5 text-white/30">
				{{ detail.roadwork.detail }}
			</div>
		</template>

		<template v-if="detail.poi">
			<div class="mt-1.5 flex items-baseline gap-1">
				<span class="shrink-0 font-medium text-white/70">名胜</span>
				<span
					class="mx-0.5 mb-0.5 h-px flex-1 self-end border-b border-dotted border-white/22" />
				<span
					class="shrink-0 font-semibold tabular-nums"
					:class="tone(detail.poi.score)">
					{{ signed(detail.poi.score) }}
				</span>
			</div>
			<div class="pl-2.5 text-[calc(11px*var(--ui-small-fs))] leading-5 text-white/30">
				{{ detail.poi.detail }}
			</div>
		</template>

		<!-- 总分 -->
		<div
			class="mt-1.5 flex items-baseline gap-1 border-t border-white/12 pt-1.5">
			<span class="shrink-0 font-semibold text-white/85">总分</span>
			<span
				class="mx-0.5 mb-0.5 h-px flex-1 self-end border-b border-dotted border-white/22" />
			<span
				class="shrink-0 text-[calc(14px*var(--ui-fs))] font-bold tabular-nums"
				:class="detail.win ? 'text-emerald-300' : 'text-amber-200'">
				{{ detail.total }}
			</span>
		</div>

		<div class="flex items-baseline gap-1 pl-2.5">
			<span class="shrink-0 text-white/22">目标分</span>
			<span
				class="mx-0.5 mb-0.5 h-px min-w-2 flex-1 self-end border-b border-dotted border-white/12" />
			<span class="shrink-0 text-white/45 tabular-nums">
				{{ detail.target }}
			</span>
		</div>
	</div>
</template>
