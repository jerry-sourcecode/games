<script setup lang="ts">
import { computed, h, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import BackHome from "@/components/BackHome.vue";
import ReplayBar from "@/components/ReplayBar.vue";
import GameIntro from "@/components/GameIntro.vue";
import GameRules from "@/components/GameRules.vue";
import PalmCardArea from "@/palm/component/palm-card-area.vue";
import PalmModal from "@/palm/component/palm-modal.vue";
import PalmResources from "@/palm/component/palm-resources.vue";
import { palmGame } from "@/palm/data/palmGame";
import PalmIndex from "@/palm/palm-index.vue";
import { usePalm } from "@/palm/game/palmStore";
import {
	usePalmRecord,
	type PalmGrade,
	type PalmRecord,
	type PalmReplayStep,
} from "@/palm/data/palmRecord";
import RecordArchive, { type ArchiveRow } from "@/components/RecordArchive.vue";
import { formatDateTime } from "@/utils/utils";
import { deleteRecordFlow } from "@/utils/recordActions";

const started = ref(false);
const palmRecord = usePalmRecord();
const palm = usePalm();
/** PalmIndex 常驻实例，用于普通开局前复位到设置页 */
const palmIndexRef = ref<InstanceType<typeof PalmIndex> | null>(null);

/** 从介绍页点「开始游戏」：进游戏区前先复位到设置页 */
function beginGame() {
	palmIndexRef.value?.resetToSetup();
	started.value = true;
}

/** 最新一局排在最前 */
const rows = computed(() => [...palmRecord.records].reverse());

const archiveRows = computed<ArchiveRow[]>(() =>
	rows.value.map((item) => ({
		key: `palm-${item.time}`,
		time: item.time,
		deck: "棕榈岛",
		hero: `评价 ${item.grade}`,
		opponent: `${item.turns} 回合`,
		win: null,
		metric: item.score,
		extraMetric: item.upgrades,
		detail: `${item.score} 分 · 评价 ${item.grade} · ${item.turns} 回合 · 升级 ${item.upgrades} 次`,
		hasReplay: Boolean(item.replayV2),
		onReplay: () => openReplay(item),
		onDelete: () => onDelete(item),
	})),
);
const archiveKpi4 = (items: ArchiveRow[]) => {
	if (!items.length) return "0";
	return String(
		Math.round(
			(items.reduce((sum, r) => sum + (r.metric ?? 0), 0) / items.length) *
				10,
		) / 10,
	);
};

/* ---------- 回放 ---------- */

/** 是否处于回放模式（渲染 PalmIndex 但锁交互） */
const replayMode = ref(false);
/** 回放控制条是否暂时收起，收成右下角一个小胶囊，避免挡住画面 */
const replayCollapsed = ref(false);
/** 当前回放帧数 / 帧描述（Pinia 自动解包 ref，无需 .value） */
const replayCount = computed(() => palm.replayFrames.length);
const replayIndex = computed(() => palm.replayIndex);
/** 控制条顶部显示「下一步将要做什么」，而不是当前这帧刚做完的操作 */
const replayLabel = computed(() => {
	const next = palm.replayFrames[replayIndex.value + 1];
	return next ? `下一步：${next.label}` : "本局结束";
});

/** 从记录进入回放 */
function openReplay(record: PalmRecord) {
	if (!record.replayV2) return;
	if (!palm.rebuildReplay(record.replayV2)) return;
	replayCollapsed.value = false;
	replayMode.value = true;
	started.value = true;
}

function onDelete(row: PalmRecord) {
	void deleteRecordFlow(
		palmRecord.records,
		row,
		"棕榈岛",
		`${row.score} 分 · 评价 ${row.grade} · ${formatDateTime(row.time)}`,
	);
}

function replayStep(delta: number) {
	palm.showReplayFrame(replayIndex.value + delta);
}

function replayGoto(index: number) {
	palm.showReplayFrame(index);
}

/** 退出回放，回到记录列表 */
function closeReplay() {
	palm.exitReplay();
	replayCollapsed.value = false;
	replayMode.value = false;
	started.value = false;
}

const route = useRoute();
const router = useRouter();

// 从「我的」页面点回放进入：按记录时间定位并自动开始回放
onMounted(() => {
	const raw = route.query.replay;
	if (typeof raw !== "string" || !raw) return;
	const target = Number(raw);
	const item = palmRecord.records.find((rec) => rec.time === target);
	if (item) openReplay(item);
	void router.replace({ path: route.path });
});

/* ---------- 旧版文字复盘（只读兼容） ---------- */

const replayRecord = ref<PalmRecord | null>(null);
/** 展开的那一步 */
const replayOpen = ref<number | null>(null);

const replaySteps = computed<PalmReplayStep[]>(
	() => replayRecord.value?.replay ?? [],
);

function openOldReplay(record: PalmRecord) {
	if (!record.replay?.length) return;
	replayOpen.value = null;
	replayRecord.value = record;
}

function toggleStep(index: number) {
	replayOpen.value = replayOpen.value === index ? null : index;
}

</script>

<template>
	<div class="relative min-h-dvh overflow-hidden">
		<div class="page-backdrop" style="--lamp: 56 189 248" aria-hidden="true" />

		<div
			class="relative mx-auto flex min-h-dvh w-full flex-col px-4 py-3 sm:px-5"
			:class="started ? 'max-w-[1560px]' : 'max-w-5xl'">
			<div v-if="!started" class="mb-2 flex items-center">
				<BackHome />
			</div>
			<main class="flex-1">
				<GameIntro
					v-show="!started"
					:game="palmGame"
					@start="beginGame">
					<RecordArchive
						:rows="archiveRows"
						title="战绩档案"
						note="按评价汇总棕榈岛对局，支持逐步回放"
						kpi4-label="平均得分"
						:kpi4="archiveKpi4"
						group-label="评价"
						hero-label="评价"
						opponent-label="回合"
						metric-label="得分"
						extra-label="升级次数" />
				</GameIntro>

				<section
					v-show="started"
					class="relative"
					:class="replayMode ? 'cursor-not-allowed' : ''">
					<PalmIndex
						ref="palmIndexRef"
						:replay-mode="replayMode"
						@exit="replayMode ? closeReplay() : (started = false)" />

					<ReplayBar
						v-if="replayMode"
						:collapsed="replayCollapsed"
						:index="replayIndex"
						:total="Math.max(0, replayCount - 1)"
						:label="replayLabel"
						accent="#38bdf8"
						@step="replayStep"
						@goto="replayGoto"
						@collapse="replayCollapsed = true"
						@expand="replayCollapsed = false"
						@exit="closeReplay" />
				</section>
			</main>
		</div>

		<GameRules
			v-if="started"
			:title="palmGame.name"
			:markdown="palmGame.gameplay" />

		<!-- 旧版文字复盘（只读兼容） -->
		<PalmModal
			:show="replayRecord !== null"
			title="旧版复盘（只读）"
			:subtitle="
				replayRecord
					? `${formatDateTime(replayRecord.time)} · ${replayRecord.score} 分 · 评价 ${replayRecord.grade} · 升级 ${replayRecord.upgrades} 次 · 共 ${replayRecord.turns} 回合`
					: ''
			"
			max-width="760px"
			@update:show="replayRecord = null">
			<div class="max-h-[62vh] overflow-y-auto pr-1">
				<ol class="flex flex-col gap-1">
					<li
						v-for="(step, index) in replaySteps"
						:key="index"
						class="rounded-xl border border-white/[0.07] bg-white/[0.02]">
						<button
							type="button"
							class="flex w-full items-center gap-2 px-2.5 py-1.5 text-left transition-colors hover:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-sky-400/40 focus-visible:outline-none"
							@click="toggleStep(index)">
							<span
								class="w-9 shrink-0 text-[calc(11px*var(--ui-small-fs))] text-white/25 tabular-nums">
								{{ index === 0 ? "开局" : index }}
							</span>
							<span
								class="min-w-0 flex-1 truncate text-[calc(12.5px*var(--ui-small-fs))] text-white/70">
								{{ step.label }}
							</span>
							<span
								class="shrink-0 text-[calc(11.5px*var(--ui-small-fs))] text-white/35 tabular-nums">
								{{ step.round }} 轮 {{ step.turn }} 回合
							</span>
							<span
								class="shrink-0 text-[calc(11.5px*var(--ui-small-fs))] text-sky-300/70 tabular-nums">
								{{ step.score }} 分
							</span>
						</button>

						<div
							v-if="replayOpen === index"
							class="border-t border-white/[0.07] px-2.5 py-2">
							<p class="text-[calc(11px*var(--ui-small-fs))] tracking-[0.12em] text-white/25">
								这一步之后
							</p>
							<div class="mt-1.5 flex flex-wrap items-start gap-2">
								<figure
									v-for="(card, i) in step.top"
									:key="`${i}-${card.cardNo}-${card.area}`"
									class="flex flex-col items-center gap-1">
									<PalmCardArea
										class="border border-white/10"
										:card-no="card.cardNo"
										:source="card.source"
										:area="card.area"
										:width="92" />
									<figcaption class="text-[calc(10.5px*var(--ui-small-fs))] text-white/30">
										{{ i === 0 ? "牌库顶" : `第 ${i + 1} 张` }}
									</figcaption>
								</figure>

								<div class="flex min-w-0 flex-1 flex-col gap-1.5">
									<div class="flex items-center gap-1.5">
										<span class="text-[calc(11px*var(--ui-small-fs))] text-white/30">
											已储存
										</span>
										<span
											v-if="!step.stored.length"
											class="text-[calc(11.5px*var(--ui-small-fs))] text-white/25">
											无
										</span>
									</div>
									<div
										v-for="item in step.stored"
										:key="item.name"
										class="flex items-center gap-1.5">
										<span class="text-[calc(11.5px*var(--ui-small-fs))] text-white/45">
											{{ item.name }}
										</span>
										<PalmResources
											:items="item.gain"
											:wild="item.wild"
											size="xs" />
									</div>
									<div
										class="mt-0.5 flex items-center gap-2 text-[calc(11px*var(--ui-small-fs))] text-white/25 tabular-nums">
										<span>升级 {{ step.upgrades }} 次</span>
									</div>
								</div>
							</div>
						</div>
					</li>
				</ol>
			</div>

			<p class="mt-2 text-[calc(11.5px*var(--ui-small-fs))] leading-5 text-white/25">
				点击任意一步可以看到那一步之后的牌库顶与已储存资源。
			</p>
		</PalmModal>
	</div>
</template>
