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
import { NDataTable } from "naive-ui";
import type { DataTableColumns } from "naive-ui";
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

const GRADE_TONE: Record<
	PalmGrade,
	{ color: string; bg: string; border: string }
> = {
	S: {
		color: "#fbbf24",
		bg: "rgba(251,191,36,0.12)",
		border: "rgba(251,191,36,0.35)",
	},
	A: {
		color: "#a78bfa",
		bg: "rgba(167,139,250,0.12)",
		border: "rgba(167,139,250,0.35)",
	},
	B: {
		color: "#38bdf8",
		bg: "rgba(56,189,248,0.12)",
		border: "rgba(56,189,248,0.35)",
	},
	C: {
		color: "#94a3b8",
		bg: "rgba(148,163,184,0.12)",
		border: "rgba(148,163,184,0.32)",
	},
	D: {
		color: "#64748b",
		bg: "transparent",
		border: "rgba(100,116,139,0.3)",
	},
	"—": {
		color: "#64748b",
		bg: "transparent",
		border: "rgba(100,116,139,0.3)",
	},
};

const columns: DataTableColumns<PalmRecord> = [
	{
		title: "时间",
		key: "time",
		render: (row) => h("p", null, formatDateTime(row.time)),
	},
	{
		title: "得分",
		key: "score",
		render: (row) =>
			h(
				"span",
				{ style: { fontWeight: 600, color: "#e2e8f0" } },
				String(row.score),
			),
	},
	{
		title: "升级次数",
		key: "upgrades",
		render: (row) => h("span", null, String(row.upgrades)),
	},
	{
		title: "评价",
		key: "grade",
		render: (row) => {
			const tone = GRADE_TONE[row.grade] ?? GRADE_TONE["—"];
			return h(
				"div",
				{
					style: {
						display: "inline-flex",
						alignItems: "center",
						padding: "2px 12px",
						borderRadius: "6px",
						fontSize: "13px",
						fontWeight: 600,
						color: tone.color,
						backgroundColor: tone.bg,
						border: `1px solid ${tone.border}`,
					},
				},
				row.grade,
			);
		},
	},
	{
		title: "回放",
		key: "replay",
		render: (row) => {
			const hasV2 = Boolean(row.replayV2);
			const hasOld = Boolean(row.replay?.length);
			const color = hasV2 ? "#bae6fd" : "#94a3b8";
			return h(
				"button",
				{
					type: "button",
					disabled: !hasV2 && !hasOld,
					title: hasV2
						? "逐步回放这一局"
						: hasOld
							? "查看旧版文字复盘（只读）"
							: "这局没有留下回放",
					onClick: () => {
						if (hasV2) openReplay(row);
						else if (hasOld) openOldReplay(row);
					},
					style: {
						padding: "2px 10px",
						borderRadius: "6px",
						fontSize: "12px",
						cursor:
							hasV2 || hasOld ? "pointer" : "not-allowed",
						opacity: hasV2 || hasOld ? 1 : 0.35,
						color,
						backgroundColor: hasV2
							? "rgba(56,189,248,0.12)"
							: hasOld
								? "rgba(148,163,184,0.08)"
								: "transparent",
						border: `1px solid ${
							hasV2
								? "rgba(56,189,248,0.35)"
								: "rgba(148,163,184,0.25)"
						}`,
					},
				},
				hasV2
					? "回放"
					: hasOld
						? `旧复盘 · ${row.replay!.length} 步`
						: "无",
			);
		},
	},
	{
		title: "操作",
		key: "delete",
		render: (row) =>
			h(
				"button",
				{
					type: "button",
					title: "删除回放或这条记录",
					onClick: () => onDelete(row),
					style: {
						padding: "2px 10px",
						borderRadius: "6px",
						fontSize: "12px",
						cursor: "pointer",
						color: "rgba(242,239,231,0.55)",
						backgroundColor: "rgba(242,239,231,0.05)",
						border: "1px solid rgba(242,239,231,0.14)",
					},
				},
				"删除",
			),
	},
];
</script>

<template>
	<div class="relative min-h-dvh overflow-hidden">
		<div class="page-backdrop" style="--lamp: 56 189 248" aria-hidden="true" />

		<div
			class="relative mx-auto flex min-h-dvh w-full flex-col px-4 py-3 sm:px-5"
			:class="started ? 'max-w-[1560px]' : 'max-w-5xl'">
			<div class="mb-2 flex items-center">
				<BackHome />
			</div>
			<main class="flex-1">
				<GameIntro
					v-show="!started"
					:game="palmGame"
					@start="beginGame">
					<div
						class="rounded-2xl border border-white/10 bg-white/[0.025] p-3">
						<NDataTable
							:columns="columns"
							:data="rows"
							size="small">
							<template #empty>
								<p
									class="py-6 text-center text-[calc(13px*var(--ui-small-fs))] text-white/35">
									暂无对局记录，完成一局后会出现在这里。
								</p>
							</template>
						</NDataTable>
					</div>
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
