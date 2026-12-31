<script setup lang="ts">
import { computed, ref } from "vue";
import {
	beachObjectiveImage,
	cardImage,
	czObjectiveImage,
	objectiveImage,
} from "@/sprawl/data/cards";
import { scoreDetailOf, type CityScore } from "@/sprawl/game/score";
import SprawlScoreDetail from "./SprawlScoreDetail.vue";

const props = defineProps<{
	score: CityScore;
	/** off=只显示目标分 detail=显示明细（可折叠） */
	assist: "off" | "detail";
	/** 当前展开明细的目标卡；海滩目标用 100 + 编号、施工任务用 200 + 编号 作 key */
	focused: number | null;
	/** row=横向罗列（手机），column=纵向铺满（右侧栏） */
	layout?: "row" | "column";
}>();

const emit = defineEmits<{ focus: [no: number | null] }>();

const vertical = computed(() => props.layout === "column");

const detail = computed(() => scoreDetailOf(props.score));

/** 手机上明细默认收起，避免挤掉棋盘 */
const expanded = ref(false);
/** 右侧栏的分数明细默认收起，只留「总分 / 目标分」一行，把高度让给任务卡 */
const scoreOpen = ref(false);

interface PanelCard {
	key: number;
	name: string;
	desc: string;
	image: string;
	score: number;
	detailText: string;
	beach: boolean;
	cz: boolean;
	monster: boolean;
	/** 角标文案；空字符串表示不显示 */
	badge: string;
}

/** 3 张普通目标 + 可选的海滩目标 + 可选的施工区域任务卡 */
const cards = computed<PanelCard[]>(() => {
	const list: PanelCard[] = props.score.objectives.map((item) => ({
		key: item.no,
		name: item.name,
		desc: item.desc,
		image: objectiveImage(item.no),
		score: item.score,
		detailText: item.detail,
		beach: false,
		cz: false,
		monster: false,
		badge: "",
	}));
	const beach = props.score.beach;
	if (beach) {
		list.push({
			key: 100 + beach.no,
			name: beach.name,
			desc: beach.desc,
			image: beachObjectiveImage(beach.no),
			score: beach.score,
			detailText: beach.detail,
			beach: true,
			cz: false,
			monster: false,
			badge: "海滩",
		});
	}
	const cz = props.score.cz;
	if (cz) {
		list.push({
			key: 200 + cz.no,
			name: cz.name,
			desc: `${cz.job}；未完成时${cz.penaltyRule}`,
			image: czObjectiveImage(cz.no),
			score: cz.score,
			detailText: `${cz.job} → ${cz.detail}（${cz.penaltyRule}）`,
			beach: false,
			cz: true,
			monster: false,
			badge: "工地",
		});
	}
	const monster = props.score.monster;
	if (monster) {
		list.push({
			key: 301,
			name: monster.name,
			desc: "所在行、列的商业城区每个 -2；没有商业城区则 +3",
			image: cardImage(301),
			score: monster.score,
			detailText: monster.detail,
			beach: false,
			cz: false,
			monster: true,
			badge: "破坏王",
		});
	}
	const roadwork = props.score.roadwork;
	if (roadwork) {
		list.push({
			key: 400 + roadwork.no,
			name: "道路工程",
			desc: "所有道路端口都要接到已有道路；不打完会扣分",
			image: cardImage(roadwork.no),
			score: roadwork.score,
			detailText: roadwork.detail,
			beach: false,
			cz: true,
			monster: false,
			badge: "工程订单",
		});
	}
	if (props.score.poi) {
		list.push({
			key: 500,
			name: "名胜",
			desc: "金边街区周围每有一张含同型街区的卡 +1",
			image: cardImage(501),
			score: props.score.poi.score,
			detailText: props.score.poi.detail,
			beach: false,
			cz: false,
			monster: false,
			badge: "名胜",
		});
	}
	return list;
});

const focusedDetail = computed(
	() => cards.value.find((item) => item.key === props.focused)?.detailText,
);

function toggle(key: number) {
	if (props.assist !== "detail") return;
	emit("focus", props.focused === key ? null : key);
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
				v-for="item in cards"
				:key="item.key"
				:class="vertical ? 'w-full shrink-0' : 'min-w-0'">
				<button
					type="button"
					class="relative block cursor-pointer overflow-hidden rounded-lg border text-left transition-all focus-visible:ring-2 focus-visible:ring-emerald-300/70 focus-visible:outline-none"
					:class="[
						vertical ? 'w-full rounded-xl' : '',
						focused === item.key
							? 'border-amber-300/80 ring-2 ring-amber-300/50'
							: item.beach
								? 'border-sky-300/40 hover:border-sky-300/70'
								: item.cz
									? 'border-amber-400/40 hover:border-amber-300/70'
									: item.monster
										? 'border-rose-400/40 hover:border-rose-300/70'
										: 'border-white/12 hover:border-white/30',
					]"
					:title="item.desc"
					@click="toggle(item.key)">
					<img
						:src="item.image"
						:alt="item.name"
						class="block w-full"
						:class="vertical ? 'h-auto' : 'h-[74px] w-auto sm:h-[104px]'"
						draggable="false" />

					<span
						class="absolute bottom-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-[calc(11px*var(--ui-small-fs))] font-semibold text-white/85 tabular-nums backdrop-blur">
						{{ item.name }}
					</span>

					<span
						v-if="item.badge"
						class="absolute top-1 left-1 rounded px-1.5 py-0.5 text-[calc(10.5px*var(--ui-small-fs))] font-semibold text-white backdrop-blur"
						:class="
							item.beach
								? 'bg-sky-500/80'
								: item.cz
									? 'bg-amber-500/85'
									: item.monster
										? 'bg-rose-500/85'
										: 'bg-white/25'
						">
						{{ item.badge }}
					</span>

					<span
						v-if="assist !== 'off'"
						class="absolute top-1 right-1 grid h-6 min-w-6 place-items-center rounded-full px-1 text-[calc(12px*var(--ui-small-fs))] font-bold tabular-nums shadow"
						:class="
							item.score > 0
								? 'bg-emerald-400 text-[#04120c]'
								: item.score < 0
									? 'bg-rose-500 text-white'
									: 'bg-white/15 text-white/70'
						">
						{{ signed(item.score) }}
					</span>
				</button>
			</div>
		</div>

		<p
			v-if="assist === 'detail' && focusedDetail"
			class="shrink-0 rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[calc(11.5px*var(--ui-small-fs))] leading-5 text-white/55">
			{{ focusedDetail }}
		</p>

		<!-- 右侧栏：完整分数明细（固定在底部，目标卡独自滚动） -->
		<div
			v-if="vertical"
			class="shrink-0 rounded-xl border border-white/10 bg-white/[0.025] px-3 py-2.5">
			<template v-if="assist === 'detail'">
				<button
					type="button"
					class="flex w-full cursor-pointer items-center justify-between gap-2 text-left focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
					:aria-expanded="scoreOpen"
					@click="scoreOpen = !scoreOpen">
					<span class="flex items-baseline gap-1.5">
						<span class="text-[calc(12px*var(--ui-small-fs))] text-white/35">总分</span>
						<span
							class="text-[calc(17px*var(--ui-fs))] font-semibold tabular-nums"
							:class="score.win ? 'text-emerald-300' : 'text-amber-200'">
							{{ score.total }}
						</span>
						<span class="text-[calc(12px*var(--ui-small-fs))] text-white/25 tabular-nums">
							/ 目标 {{ score.target }}
						</span>
					</span>
					<span class="shrink-0 text-[calc(11.5px*var(--ui-small-fs))] text-white/35">
						{{ scoreOpen ? "收起" : "明细" }}
					</span>
				</button>

				<div
					v-if="scoreOpen"
					class="mt-1.5 border-t border-white/[0.07] pt-1.5">
					<SprawlScoreDetail :detail="detail" />
				</div>
			</template>

			<template v-else>
				<div class="flex items-center justify-between">
					<span class="text-[calc(12px*var(--ui-small-fs))] text-white/35">目标分</span>
					<span
						class="text-[calc(17px*var(--ui-fs))] font-semibold text-white/85 tabular-nums">{{ score.target }}</span>
				</div>
			</template>
		</div>

		<!-- 手机上：折叠的分数明细 -->
		<div v-else class="flex flex-col gap-1.5">
			<button
				v-if="assist === 'detail'"
				type="button"
				class="flex w-full cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/[0.025] px-3 py-1.5 text-left text-[calc(12px*var(--ui-small-fs))] transition-colors hover:border-white/25 focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
				:aria-expanded="expanded"
				@click="expanded = !expanded">
				<span class="flex items-center gap-2">
					<span class="text-white/35">总分</span>
					<span
						class="font-semibold tabular-nums"
						:class="score.win ? 'text-emerald-300' : 'text-amber-200'">
						{{ score.total }}
					</span>
					<span class="text-white/22 tabular-nums">
						/ 目标 {{ score.target }}
					</span>
				</span>
				<span class="text-[calc(11.5px*var(--ui-small-fs))] text-white/35">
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
				class="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-white/10 bg-white/[0.025] px-3 py-2 text-[calc(12px*var(--ui-small-fs))]">
				<span class="text-white/35">目标分</span>
				<span class="font-semibold text-white/85 tabular-nums">{{
					score.target
				}}</span>
			</div>
		</div>
	</div>
</template>
