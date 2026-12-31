<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import BackHome from "@/components/BackHome.vue";
import ReplayBar from "@/components/ReplayBar.vue";
import GameIntro from "@/components/GameIntro.vue";
import GameRules from "@/components/GameRules.vue";
import BattleLog from "@/regicide/component/BattleLog.vue";
import GameModal from "@/regicide/component/GameModal.vue";
import { regicideGame } from "@/regicide/data/regicideGame";
import {
	useRegicideRecord,
	type RegicideRecord,
} from "@/regicide/data/regicideRecord";
import { useRegicideGame } from "@/regicide/game/regicideStore";
import RegicideIndex from "@/regicide/regicide-index.vue";
import { deleteRecordFlow } from "@/utils/recordActions";
import RecordArchive, { type ArchiveRow } from "@/components/RecordArchive.vue";

const started = ref(false);

const record = useRegicideRecord();
const game = useRegicideGame();
/** RegicideIndex 常驻实例，用于普通开局前复位到设置页 */
const regicideIndexRef = ref<InstanceType<typeof RegicideIndex> | null>(null);

const logShow = ref(false);
const logRecord = ref<RegicideRecord | null>(null);

/** 最新一局排在最前 */
const rows = computed(() => [...record.records].reverse());

const archiveRows = computed<ArchiveRow[]>(() =>
	rows.value.map((item) => ({
		key: `regicide-${item.id}-${item.time}`,
		time: item.time,
		deck: "弑君",
		hero:
			item.result === "won"
				? `胜利 · ${GRADE_META[item.grade].label}`
				: "失败",
		opponent: item.boss,
		win: item.result === "won",
		metric: item.defeated,
		extraMetric: item.turns,
		detail: `击败 ${item.defeated}/12 · ${item.turns} 回合${
			item.converted ? ` · 感化 ${item.converted}` : ""
		}`,
		hasReplay: Boolean(item.replayV2),
		hasInspect: Boolean(item.log?.length),
		inspectLabel: "旧战报",
		onReplay: () => openReplay(item),
		onInspect: () => openLog(item),
		onDelete: () => onDelete(item),
	})),
);

const GRADE_META = {
	gold: { label: "金牌", color: "#fbbf24" },
	silver: { label: "银牌", color: "#cbd5e1" },
	bronze: { label: "铜牌", color: "#d97706" },
} as const;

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
function openReplay(item: RegicideRecord) {
	if (!item.replayV2) return;
	// rebuildReplay 全程保持 replayMode=true，组件别名随之更新，结算弹窗不会误弹
	if (!game.rebuildReplay(item.replayV2)) return;
	replayCollapsed.value = false;
	started.value = true;
}

function onDelete(item: RegicideRecord) {
	void deleteRecordFlow(
		record.records,
		item,
		"弑君",
		`${item.result === "won" ? "胜利" : `失败 · 止步 ${item.boss}`} · ${formatTime(item.time)}`,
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
	// 兜底：退出回放后若仍残留终局局面，复位置为未开局状态，避免结算弹窗弹到主页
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
	// 点「开始游戏」先进入游戏内设置页，由设置页选择继续存档或开新局
	regicideIndexRef.value?.resetToSetup();
	started.value = true;
}

function exit() {
	// 从结算弹窗返回主页：复位已结束的局面，避免常驻组件的结算弹窗残留
	if (game.finished) game.resetToSetup();
	started.value = false;
}

/** 旧版战报只读查看（老记录才有 log，新记录只保留回放） */
function openLog(item: RegicideRecord) {
	if (!item.log?.length) return;
	logRecord.value = item;
	logShow.value = true;
}

const logSubtitle = computed(() => {
	const item = logRecord.value;
	if (!item) return "";
	const result = item.result === "won" ? "胜利" : "失败";
	return `${formatTime(item.time)} · ${result} · ${item.defeated}/12 · ${item.turns} 回合${
		item.result === "won" ? ` · ${GRADE_META[item.grade].label}` : ""
	}`;
});
</script>

<template>
	<div class="relative min-h-dvh overflow-hidden">
		<div class="page-backdrop" style="--lamp: 167 139 250" aria-hidden="true" />

		<div
			class="relative mx-auto flex min-h-dvh w-full flex-col"
			:class="
				started ? 'max-w-[1180px]' : 'max-w-5xl px-4 py-3 sm:px-5'
			">
			<div v-if="!started" class="mb-2 flex items-center">
				<BackHome />
			</div>

			<main class="flex-1">
				<GameIntro
					v-show="!started"
					:game="regicideGame"
					@start="start">
					<RecordArchive
						:rows="archiveRows"
						title="战绩档案"
						note="按结果汇总弑君对局，支持逐步回放与旧战报查看"
						kpi4-label="累计击败国王"
						group-label="结果"
						hero-label="结果"
						opponent-label="止步头目"
						metric-label="击败国王"
						extra-label="回合"
						show-clear
						:on-clear="() => record.clear()" />
				</GameIntro>

				<section
					v-show="started"
					class="relative"
					:class="replayMode ? 'cursor-not-allowed' : ''">
					<RegicideIndex
						ref="regicideIndexRef"
						:replay-mode="replayMode"
						@exit="replayMode ? closeReplay() : exit()" />

					<ReplayBar
						v-if="replayMode"
						:collapsed="replayCollapsed"
						:index="replayIndex"
						:total="Math.max(0, replayCount - 1)"
						:label="replayLabel"
						accent="#a78bfa"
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
			:title="regicideGame.name"
			:markdown="regicideGame.gameplay" />

		<!-- 旧版战报（只读兼容） -->
		<GameModal
			v-model:show="logShow"
			title="旧版战报（只读）"
			:subtitle="logSubtitle"
			max-width="560px">
			<BattleLog
				v-if="logRecord?.log?.length"
				class="max-h-[62vh]"
				:entries="logRecord.log" />
			<p v-else class="py-6 text-center text-[calc(13px*var(--ui-small-fs))] text-white/30">
				这一局的战报已被清理。
			</p>
		</GameModal>
	</div>
</template>
