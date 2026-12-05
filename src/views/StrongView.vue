<script setup lang="ts">
import { computed, h, ref, watch } from "vue";
import BackHome from "@/components/BackHome.vue";
import GameIntro from "@/components/GameIntro.vue";
import { NDataTable } from "naive-ui";
import StrongIndex from "@/strong/strong-index.vue";
import TmbIndex from "@/strong/tmb/tmb-index.vue";
import { strongGame } from "@/strong/data/strongGame";
import { useStrongRecord } from "@/strong/data/strongRecord";
import { useTmbRecord } from "@/strong/tmb/data/record";
import { useCloudSave } from "@/cloud/store";
import { formatDateTime } from "@/utils/utils";

const started = ref(false);
/** 进入游戏后先选模组：solar = 太阳哨兵，tmb = 骸骨险境 */
const moduleId = ref<"solar" | "tmb" | null>(null);
/** 模组内部是否已进入对局（选择英雄时允许整页滚动） */
const playing = ref(false);
const strongRecord = useStrongRecord();
const tmbRecord = useTmbRecord();
const cloud = useCloudSave();

/** 两个模组的战绩合到一张表里，按时间倒序 */
interface CombinedRecord {
	key: string;
	time: number;
	module: string;
	hero: string;
	boss: string;
	/** 太阳哨兵是轮数，骸骨险境是天数 */
	length: number;
	kills: number;
	win: boolean;
	extra: string;
}

const combinedRecords = computed<CombinedRecord[]>(() => {
	const rows: CombinedRecord[] = [
		...strongRecord.records.map((item, index) => ({
			key: `solar-${item.time}-${index}`,
			time: item.time,
			module: "太阳哨兵",
			hero: item.hero,
			boss: item.boss,
			length: item.rounds,
			kills: item.kills,
			win: item.win,
			extra: item.task ? `任务：${item.task}` : "",
		})),
		...tmbRecord.records.map((item, index) => ({
			key: `tmb-${item.time}-${index}`,
			time: item.time,
			module: "骸骨险境",
			hero: item.hero,
			boss: item.dictator,
			length: item.days,
			kills: item.kills,
			win: item.win,
			extra: `独裁者遭遇 ${item.dictatorEncounters}`,
		})),
	];
	return rows.sort((a, b) => b.time - a.time);
});

const recordColumns = [
	{
		title: "时间",
		key: "time",
		render(row: CombinedRecord) {
			return h("p", null, formatDateTime(row.time));
		},
	},
	{
		title: "模组",
		key: "module",
		render(row: CombinedRecord) {
			const tmb = row.module === "骸骨险境";
			return h(
				"span",
				{
					style: {
						display: "inline-flex",
						alignItems: "center",
						padding: "2px 9px",
						borderRadius: "999px",
						fontSize: "12px",
						color: tmb ? "#e4a0b0" : "#f0c670",
						backgroundColor: tmb
							? "rgba(244, 63, 94, 0.12)"
							: "rgba(240, 180, 41, 0.12)",
						border: `1px solid ${
							tmb
								? "rgba(244, 63, 94, 0.32)"
								: "rgba(240, 180, 41, 0.32)"
						}`,
					},
				},
				row.module,
			);
		},
	},
	{ title: "英雄", key: "hero" },
	{ title: "头目", key: "boss" },
	{ title: "轮数 / 天数", key: "length" },
	{ title: "击败", key: "kills" },
	{ title: "备注", key: "extra" },
	{
		title: "结果",
		key: "win",
		render(row: CombinedRecord) {
			const win = row.win;
			return h(
				"div",
				{
					style: {
						display: "inline-flex",
						alignItems: "center",
						padding: "3px 12px",
						borderRadius: "6px",
						fontSize: "14px",
						color: win ? "#16a34a" : "#dc2626",
						backgroundColor: win
							? "rgba(22, 163, 74, 0.1)"
							: "rgba(220, 38, 38, 0.1)",
						border: `1px solid ${
							win
								? "rgba(22, 163, 74, 0.3)"
								: "rgba(220, 38, 38, 0.3)"
						}`,
					},
				},
				h("span", win ? "胜利" : "失败"),
			);
		},
	},
];

// 进游戏前先拉一次云存档，记录列表才是最新的
void cloud.ready();

// 换模组时先解除「对局中」锁高，让选择英雄的页面可以正常滚动
watch(moduleId, () => {
	playing.value = false;
});
</script>

<template>
	<div
		class="relative"
		:class="playing ? 'lg:h-dvh lg:overflow-hidden' : 'min-h-dvh overflow-hidden'">
		<div class="pointer-events-none absolute inset-0 overflow-hidden">
			<div
				class="absolute -top-40 left-1/2 h-[560px] w-[900px] -translate-x-1/2 rounded-full bg-amber-500/12 blur-[130px]" />
			<div class="absolute inset-0 bg-grid-fade" />
		</div>

		<div
			class="relative mx-auto flex w-full flex-col px-5 py-3 sm:px-6"
			:class="
				playing
					? 'lg:h-full lg:min-h-0 max-w-6xl'
					: started
						? 'min-h-dvh max-w-6xl'
						: 'min-h-dvh max-w-5xl'
			">
			<div class="mb-2 flex shrink-0 items-center">
				<BackHome />
			</div>
			<main class="min-h-0 flex-1">
				<GameIntro
					v-if="!started"
					:game="strongGame"
					@start="started = true">
					<p
						v-if="!combinedRecords.length"
						class="text-[13px] text-white/35">
						还没有战绩。两个模组的对局记录都会汇总在这里。
					</p>
					<NDataTable
						v-else
						:columns="recordColumns"
						:data="combinedRecords" />
				</GameIntro>

				<section v-else-if="!moduleId" class="relative">
					<div class="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
						<h1 class="text-[19px] font-semibold">选择模组</h1>
						<p class="mt-1 text-[12px] text-white/35">
							《20 强》基础规则相同，每个模组有各自的敌人牌库与战役流程
						</p>
						<div class="mt-3 grid gap-3 sm:grid-cols-2">
							<button
								type="button"
								class="group overflow-hidden rounded-xl border border-white/10 bg-white/[0.03] p-3 text-left transition-colors hover:border-amber-300/50"
								@click="moduleId = 'solar'">
								<p class="text-[15px] font-semibold text-amber-200">太阳哨兵</p>
								<p class="mt-0.5 text-[11.5px] text-white/40">
									三条冲突牌堆、任务卡与头目；科幻虫群题材
								</p>
								<p class="mt-1 text-[11px] text-white/25">17 颗骰子 · 45 张冲突卡 · 4 名头目 · 6 名英雄</p>
							</button>
							<button
								type="button"
								class="group overflow-hidden rounded-xl border border-white/10 bg-white/[0.03] p-3 text-left transition-colors hover:border-rose-300/50"
								@click="moduleId = 'tmb'">
								<p class="text-[15px] font-semibold text-rose-200">骸骨险境</p>
								<p class="mt-0.5 text-[11.5px] text-white/40">
									日期计数器、战斗序列与独裁者；Too Many Bones 题材
								</p>
								<p class="mt-1 text-[11px] text-white/25">1Pt / 5Pt 敌人堆 · 4 名独裁者 · 5 名基尔洛克</p>
							</button>
						</div>
					</div>
				</section>
				<section v-else class="relative" :class="playing ? 'h-full' : ''">
					<StrongIndex
						v-if="moduleId === 'solar'"
						@playing="playing = $event" />
					<TmbIndex v-else @playing="playing = $event" />
				</section>
			</main>
		</div>
	</div>
</template>
