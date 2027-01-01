<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import BackHome from "@/components/BackHome.vue";
import ReplayBar from "@/components/ReplayBar.vue";
import GameIntro from "@/components/GameIntro.vue";
import GameRules from "@/components/GameRules.vue";
import MintLog from "@/mintworks/component/MintLog.vue";
import MintModal from "@/mintworks/component/MintModal.vue";
import { mintworksGame } from "@/mintworks/data/mintworksGame";
import {
	useMintRecord,
	type MintRecord,
} from "@/mintworks/data/record";
import { useMintGame } from "@/mintworks/game/store";
import MintWorksIndex from "@/mintworks/mintworks-index.vue";
import { deleteRecordFlow } from "@/utils/recordActions";
import RecordArchive, { type ArchiveRow } from "@/components/RecordArchive.vue";

const started = ref(false);

const game = useMintGame();
const record = useMintRecord();

const logShow = ref(false);
const logRecord = ref<MintRecord | null>(null);

/** 最新一局排在最前 */
const rows = computed(() => [...record.records].reverse());

const archiveRows = computed<ArchiveRow[]>(() =>
	rows.value.map((item) => ({
		key: `mint-${item.id}-${item.time}`,
		time: item.time,
		deck: "薄荷工厂",
		hero: item.aiName,
		opponent: `${item.playerScore} : ${item.aiScore}`,
		win:
			item.result === "win"
				? true
				: item.result === "lose"
					? false
					: null,
		metric: item.playerScore,
		extraMetric: item.playerBuildings,
		detail: `${item.playerScore} : ${item.aiScore} · ${item.aiName} · ${item.rounds} 轮 · 建筑 ${item.playerBuildings} : ${item.aiBuildings}`,
		hasReplay: Boolean(item.replayV2),
		hasInspect: Boolean(item.log?.length),
		inspectLabel: "旧记录",
		onReplay: () => openReplay(item),
		onInspect: () => openLog(item),
		onDelete: () => onDelete(item),
	})),
);
const archiveKpi4 = (items: ArchiveRow[]) =>
	String(items.reduce((m, r) => Math.max(m, r.metric ?? 0), 0));

/* ---------- 回放 ---------- */

/**
 * 是否处于回放模式。直接读 store 的 replayMode 作为唯一真相源，
 * 避免组件与 store 两份状态不同步导致锁交互残留。
 */
const replayMode = computed(() => game.replayMode);
/** 回放控制条是否暂时收起，收成右下角一个小胶囊，避免挡住画面 */
const replayCollapsed = ref(false);
/** 当前回放帧数 / 下标 / 描述（Pinia 自动解包 ref） */
const replayCount = computed(() => game.replayFrames.length);
const replayIndex = computed(() => game.replayIndex);
/** 顶部显示「下一步将要做什么」 */
const replayLabel = computed(() => {
	const next = game.replayFrames[replayIndex.value + 1];
	return next ? `下一步：${next.label}` : "本局结束";
});

/** 从记录进入回放 */
function openReplay(item: MintRecord) {
	if (!item.replayV2) return;
	if (!game.rebuildReplay(item.replayV2)) return;
	replayCollapsed.value = false;
	started.value = true;
}

function onDelete(item: MintRecord) {
	void deleteRecordFlow(
		record.records,
		item,
		"薄荷工厂",
		`${item.playerScore} : ${item.aiScore} · ${formatTime(item.time)}`,
	);
}

function replayStep(delta: number) {
	game.showReplayFrame(replayIndex.value + delta);
}

function replayGoto(index: number) {
	game.showReplayFrame(index);
}

/** 退出回放，回到记录列表 */
function closeReplay() {
	game.exitReplay();
	// 兜底：即使退出回放后仍停留在终局帧，也不让结算弹窗弹到主页
	game.resetToSetup();
	replayCollapsed.value = false;
	started.value = false;
}

const route = useRoute();
const router = useRouter();

// 从「我的」页面点回放进入：按记录时间定位并自动开始回放
onMounted(() => {
	const raw = route.query.replay;
	if (typeof raw !== "string" || !raw) return;
	const target = Number(raw);
	const item = record.records.find((rec) => rec.time === target);
	if (item) openReplay(item);
	void router.replace({ path: route.path });
});

function pad(value: number) {
	return String(value).padStart(2, "0");
}

function formatTime(ts: number) {
	const date = new Date(ts);
	return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
		date.getHours(),
	)}:${pad(date.getMinutes())}`;
}

function start() {
	game.resetToSetup();
	started.value = true;
}

function exit() {
	// 结算后返回主页：确保已结束的局面被清掉，避免常驻组件的结算弹窗残留
	if (game.finished) game.resetToSetup();
	started.value = false;
}

/** 旧版行动记录只读查看（老记录才有 log，新记录只保留回放） */
function openLog(item: MintRecord) {
	if (!item.log?.length) return;
	logRecord.value = item;
	logShow.value = true;
}

const logSubtitle = computed(() => {
	const item = logRecord.value;
	if (!item) return "";
	const result =
		item.result === "win"
			? "胜利"
			: item.result === "lose"
				? "失败"
				: "平局";
	return `${formatTime(item.time)} · ${result} · ${item.playerScore}—${item.aiScore} · ${item.rounds} 轮 · ${item.reason}`;
});

const RESULT_META = {
	win: { label: "胜", className: "border-emerald-400/35 bg-emerald-500/12 text-emerald-200" },
	lose: { label: "负", className: "border-rose-400/30 bg-rose-500/10 text-rose-200" },
	draw: { label: "平", className: "border-white/20 bg-white/10 text-white/55" },
} as const;
</script>

<template>
	<div class="relative min-h-dvh overflow-hidden">
		<div class="page-backdrop" style="--lamp: 52 211 153" aria-hidden="true" />

		<div
			class="relative mx-auto flex w-full flex-col"
			:class="
				started
					? 'h-dvh min-h-0 max-w-[1280px]'
					: 'min-h-dvh max-w-5xl px-4 py-3 sm:px-5'
			">
			<div v-if="!started" class="mb-2 flex items-center">
				<BackHome />
			</div>

			<main :class="started ? 'min-h-0 flex-1' : 'flex-1'">
				<GameIntro v-show="!started" :game="mintworksGame" @start="start">
					<RecordArchive
						:rows="archiveRows"
						title="战绩档案"
						note="按 AI 对手汇总薄荷工厂对局，支持回放与旧记录查看"
						kpi4-label="最高得分"
						:kpi4="archiveKpi4"
						group-label="AI 对手"
						hero-label="AI 对手"
						opponent-label="比分"
						metric-label="我方得分"
						extra-label="建筑数"
						show-clear
						:on-clear="() => record.clear()" />
				</GameIntro>

				<section
					v-show="started"
					class="relative"
					:class="[started ? 'h-full' : '', replayMode ? 'cursor-not-allowed' : '']">
					<MintWorksIndex
						:replay-mode="replayMode"
						@exit="replayMode ? closeReplay() : exit()" />

					<ReplayBar
						v-if="replayMode"
						:collapsed="replayCollapsed"
						:index="replayIndex"
						:total="Math.max(0, replayCount - 1)"
						:label="replayLabel"
						accent="#34d399"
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
			:title="mintworksGame.name"
			:pdfs="mintworksGame.rulePdfs" />

		<!-- 旧版行动记录（只读兼容） -->
		<MintModal
			v-model:show="logShow"
			title="旧版行动记录（只读）"
			:subtitle="logSubtitle"
			max-width="560px">
			<MintLog
				v-if="logRecord?.log?.length"
				class="max-h-[62vh]"
				:entries="logRecord.log" />
			<p
				v-else
				class="py-6 text-center text-[calc(14.5px*var(--ui-fs))] text-white/30">
				这一局的记录已被清理。
			</p>
		</MintModal>
	</div>
</template>
