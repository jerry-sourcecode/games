<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import BackHome from "@/components/BackHome.vue";
import ReplayBar from "@/components/ReplayBar.vue";
import GameIntro from "@/components/GameIntro.vue";
import GameRules from "@/components/GameRules.vue";
import SprawlScoreDetail from "@/sprawl/component/SprawlScoreDetail.vue";
import {
	detailOfRecord,
	useSprawlRecord,
	type SprawlRecord,
} from "@/sprawl/data/sprawlRecord";
import { sprawlGame } from "@/sprawl/data/sprawlGame";
import { useSprawlGame } from "@/sprawl/game/store";
import SprawlIndex from "@/sprawl/sprawl-index.vue";
import { deleteRecordFlow } from "@/utils/recordActions";
import RecordArchive, { type ArchiveRow } from "@/components/RecordArchive.vue";

const started = ref(false);
const resumable = ref(false);
/** 是否显示开局设置页 */
const setupOpen = ref(false);
/** 弹窗里待选的扩展 */
const pickBeach = ref(false);
const pickCz = ref(false);
const pickMonster = ref(false);
const pickRoadwork = ref(false);
const pickPoi = ref(false);
/** 正在复盘的记录 */
const review = ref<SprawlRecord | null>(null);

const game = useSprawlGame();
const record = useSprawlRecord();

/* ---------- 回放 ---------- */
/**
 * 是否处于回放模式。直接读 store 的 replayMode 作为唯一真相源：
 * rebuildReplay / exitReplay / newGame / load 都会同步它，避免组件与 store
 * 两份状态不同步导致新局残留 pointer-events-none、所有牌都点不动。
 */
const replayMode = computed(() => game.replayMode);
/** 回放控制条是否暂时收起，收成右下角一个小胶囊，避免挡住画面 */
const replayCollapsed = ref(false);
/** SprawlIndex 常驻实例，用于普通开局前复位 */
const sprawlIndexRef = ref<InstanceType<typeof SprawlIndex> | null>(null);
/** 当前回放帧数 / 下标 / 描述（Pinia 自动解包 ref） */
const replayCount = computed(() => game.replayFrames.length);
const replayIndex = computed(() => game.replayIndex);
/** 顶部显示「下一步将要做什么」 */
const replayLabel = computed(() => {
	const next = game.replayFrames[replayIndex.value + 1];
	return next ? `下一步：${next.label}` : "本局结束";
});

/** 从记录进入回放 */
function openReplay(item: SprawlRecord) {
	if (!item.replayV2) return;
	// rebuildReplay 内部全程保持 store.replayMode=true，组件别名随之更新，
	// 因此 finished watch 在末帧触发时看到的就是回放态，不会误弹结算。
	if (!game.rebuildReplay(item.replayV2)) return;
	replayCollapsed.value = false;
	setupOpen.value = false;
	started.value = true;
}

function onDelete(item: SprawlRecord) {
	void deleteRecordFlow(
		record.records,
		item,
		"无限都市",
		`${item.total} / ${item.target} 分 · ${formatTime(item.time)}`,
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
	replayCollapsed.value = false;
	started.value = false;
	setupOpen.value = false;
	resumable.value = game.hasSave();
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

const reviewDetail = computed(() =>
	review.value ? detailOfRecord(review.value) : null,
);

/** 最新一局排在最前 */
const rows = computed(() => [...record.records].reverse());

const archiveRows = computed<ArchiveRow[]>(() =>
	rows.value.map((item) => ({
		key: `sprawl-${item.time}`,
		time: item.time,
		deck: "无限都市",
		hero: item.win ? "达成目标" : "未达标",
		opponent: `${item.total} / ${item.target} 分`,
		win: item.win,
		metric: item.total,
		extraMetric: item.cards,
		detail: `${item.total} / ${item.target} 分 · ${item.cards} 张卡${
			item.beachName ? ` · ${item.beachName}` : ""
		}${item.czName ? ` · ${item.czName}` : ""}`,
		hasReplay: Boolean(item.replayV2),
		hasInspect: Boolean(detailOfRecord(item)),
		inspectLabel: "明细",
		onReplay: () => openReplay(item),
		onInspect: () => {
			review.value = item;
		},
		onDelete: () => onDelete(item),
	})),
);
const archiveKpi4 = (items: ArchiveRow[]) =>
	String(items.reduce((m, r) => Math.max(m, r.metric ?? 0), 0));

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
	resumable.value = game.hasSave();
	pickBeach.value = game.beachEnabled;
	pickCz.value = game.czEnabled;
	pickMonster.value = game.monsterEnabled;
	pickRoadwork.value = game.roadworkEnabled;
	pickPoi.value = game.poiEnabled;
	setupOpen.value = true;
}

/** 继续上次没打完的那一局 */
function resume() {
	if (!game.load()) return;
	setupOpen.value = false;
	started.value = true;
}

/** 按设置页选好的扩展开新局 */
function startNew() {
	game.setBeachEnabled(pickBeach.value);
	game.setCzEnabled(pickCz.value);
	game.setMonsterEnabled(pickMonster.value);
	game.setRoadworkEnabled(pickRoadwork.value);
	game.setPoiEnabled(pickPoi.value);
	game.newGame();
	setupOpen.value = false;
	started.value = true;
}

function exit() {
	started.value = false;
	setupOpen.value = false;
	resumable.value = game.hasSave();
}

/** 从游戏内「退出 → 返回设置」回到开局设置页 */
function backToSetup() {
	started.value = false;
	start();
}
</script>

<template>
	<div class="relative min-h-dvh overflow-hidden">
		<div class="page-backdrop" style="--lamp: 245 181 66" aria-hidden="true" />

		<div
			class="relative mx-auto flex min-h-dvh w-full flex-col"
			:class="started ? 'max-w-none' : 'max-w-5xl px-4 py-3 sm:px-5'">
			<div v-if="!started" class="mb-2 flex items-center">
				<BackHome />
			</div>

			<main class="flex-1">
				<GameIntro v-show="!started && !setupOpen" :game="sprawlGame" @start="start">
					<RecordArchive
						:rows="archiveRows"
						title="战绩档案"
						note="按结果汇总无限都市对局，支持回放与分数明细"
						kpi4-label="最高得分"
						:kpi4="archiveKpi4"
						group-label="结果"
						hero-label="结果"
						opponent-label="目标分"
						metric-label="总分"
						extra-label="卡牌数"
						show-clear
						:on-clear="() => record.clear()" />
				</GameIntro>

				<!-- 开局设置 -->
				<div v-show="setupOpen && !started" class="mx-auto max-w-3xl px-1 py-2">
					<div
						class="rounded-3xl border border-white/10 bg-white/[0.03] p-5 sm:p-6">
					<h2 class="text-[calc(16px*var(--ui-fs))] font-semibold text-white">开新的一局</h2>
					<p class="mt-1 text-[calc(12.5px*var(--ui-small-fs))] leading-6 text-white/40">
						两个扩展都是可选的，可以同时开启。<template v-if="resumable">
							在这里开始新局会覆盖上次的进度。</template>
					</p>

					<div v-if="resumable" class="mt-4">
						<button
							type="button"
							class="group flex w-full items-center gap-3 rounded-2xl border border-amber-300/40 bg-amber-300/[0.08] px-4 py-3 text-left transition-colors hover:border-amber-300/80 hover:bg-amber-300/[0.14] focus-visible:ring-2 focus-visible:ring-amber-300/60 focus-visible:outline-none"
							@click="resume">
							<span class="min-w-0 flex-1">
								<span class="block text-[calc(14px*var(--ui-fs))] font-medium text-white/85">
									继续上次进度
								</span>
								<span class="mt-0.5 block text-[calc(12px*var(--ui-small-fs))] text-white/35">
									接着打没拼完的那座城市
								</span>
							</span>
							<span class="text-[calc(17px*var(--ui-fs))] text-amber-200/60 group-hover:text-amber-200">
								→
							</span>
						</button>
					</div>

					<div class="mt-4 flex flex-col gap-2">
						<button
							type="button"
							class="relative overflow-hidden rounded-2xl border px-4 py-3 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none"
							:class="
								pickBeach
									? 'border-sky-300/70 bg-sky-400/[0.1] focus-visible:ring-sky-300/60'
									: 'border-white/12 bg-white/[0.02] hover:border-white/25 focus-visible:ring-white/40'
							"
							:aria-pressed="pickBeach"
							@click="pickBeach = !pickBeach">
							<span
								v-if="pickBeach"
								class="absolute top-0 right-0 rounded-bl-xl bg-sky-400 px-2 py-0.5 text-[calc(10.5px*var(--ui-small-fs))] font-semibold text-[#04120c]">
								已选
							</span>
							<span class="block min-w-0 pr-10">
								<span class="block text-[calc(14px*var(--ui-fs))] font-medium text-white/85">
									海滩扩展
								</span>
								<span class="mt-0.5 block text-[calc(12px*var(--ui-small-fs))] leading-5 text-white/35">
									+3 张海滩卡、+1 条海滩计分条件；水岸线会封死城市向外的去路
								</span>
							</span>
						</button>

						<button
							type="button"
							class="relative overflow-hidden rounded-2xl border px-4 py-3 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none"
							:class="
								pickCz
									? 'border-amber-300/70 bg-amber-400/[0.1] focus-visible:ring-amber-300/60'
									: 'border-white/12 bg-white/[0.02] hover:border-white/25 focus-visible:ring-white/40'
							"
							:aria-pressed="pickCz"
							@click="pickCz = !pickCz">
							<span
								v-if="pickCz"
								class="absolute top-0 right-0 rounded-bl-xl bg-amber-400 px-2 py-0.5 text-[calc(10.5px*var(--ui-small-fs))] font-semibold text-[#1a1204]">
								已选
							</span>
							<span class="block min-w-0 pr-10">
								<span class="block text-[calc(14px*var(--ui-fs))] font-medium text-white/85">
									施工区域
								</span>
								<span class="mt-0.5 block text-[calc(12px*var(--ui-small-fs))] leading-5 text-white/35">
									+3 张工地卡与 1 张任务卡；每个没盖掉的工地都会扣分
								</span>
							</span>
						</button>

						<button
							type="button"
							class="relative overflow-hidden rounded-2xl border px-4 py-3 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none"
							:class="
								pickMonster
									? 'border-rose-300/70 bg-rose-400/[0.1] focus-visible:ring-rose-300/60'
									: 'border-white/12 bg-white/[0.02] hover:border-white/25 focus-visible:ring-white/40'
							"
							:aria-pressed="pickMonster"
							@click="pickMonster = !pickMonster">
							<span
								v-if="pickMonster"
								class="absolute top-0 right-0 rounded-bl-xl bg-rose-400 px-2 py-0.5 text-[calc(10.5px*var(--ui-small-fs))] font-semibold text-[#1a0407]">
								已选
							</span>
							<span class="block min-w-0 pr-10">
								<span class="block text-[calc(14px*var(--ui-fs))] font-medium text-white/85">
									破坏王
								</span>
								<span class="mt-0.5 block text-[calc(12px*var(--ui-small-fs))] leading-5 text-white/35">
									+1 张破坏王洗进牌库；抽到必须立刻盖住上一张牌，之后不可再被覆盖
								</span>
							</span>
						</button>

						<button
							type="button"
							class="relative overflow-hidden rounded-2xl border px-4 py-3 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none"
							:class="
								pickRoadwork
									? 'border-amber-300/70 bg-amber-400/[0.1] focus-visible:ring-amber-300/60'
									: 'border-white/12 bg-white/[0.02] hover:border-white/25 focus-visible:ring-white/40'
							"
							:aria-pressed="pickRoadwork"
							@click="pickRoadwork = !pickRoadwork">
							<span
								v-if="pickRoadwork"
								class="absolute top-0 right-0 rounded-bl-xl bg-amber-400 px-2 py-0.5 text-[calc(10.5px*var(--ui-small-fs))] font-semibold text-[#1a1204]">
								已选
							</span>
							<span class="block min-w-0 pr-10">
								<span class="block text-[calc(14px*var(--ui-fs))] font-medium text-white/85">
									道路工程
								</span>
								<span class="mt-0.5 block text-[calc(12px*var(--ui-small-fs))] leading-5 text-white/35">
									开局发 1 张工程订单；所有道路都接上才能打出，不打完扣 1~3 分
								</span>
							</span>
						</button>

						<button
							type="button"
							class="relative overflow-hidden rounded-2xl border px-4 py-3 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none"
							:class="
								pickPoi
									? 'border-yellow-300/70 bg-yellow-400/[0.1] focus-visible:ring-yellow-300/60'
									: 'border-white/12 bg-white/[0.02] hover:border-white/25 focus-visible:ring-white/40'
							"
							:aria-pressed="pickPoi"
							@click="pickPoi = !pickPoi">
							<span
								v-if="pickPoi"
								class="absolute top-0 right-0 rounded-bl-xl bg-yellow-400 px-2 py-0.5 text-[calc(10.5px*var(--ui-small-fs))] font-semibold text-[#1a1204]">
								已选
							</span>
							<span class="block min-w-0 pr-10">
								<span class="block text-[calc(14px*var(--ui-fs))] font-medium text-white/85">
									名胜
								</span>
								<span class="mt-0.5 block text-[calc(12px*var(--ui-small-fs))] leading-5 text-white/35">
									用名胜卡取代起始卡；金边街区周围每有一张同型卡 +1（最多 +8）
								</span>
							</span>
						</button>
					</div>

					<div class="mt-4 flex items-center justify-between gap-2">
						<span class="text-[calc(12px*var(--ui-small-fs))] text-white/30 tabular-nums">
							{{
								15 +
								(pickBeach ? 3 : 0) +
								(pickCz ? 3 : 0) +
								(pickMonster ? 1 : 0) +
								(pickPoi ? 1 : 0)
							}}
							张卡<template v-if="pickRoadwork"> + 1 张工程订单</template>
						</span>
						<div class="flex items-center gap-2">
							<button
								type="button"
								class="rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/60 hover:text-white"
								@click="setupOpen = false">
								返回游戏主页
							</button>
							<button
								type="button"
								class="rounded-full bg-emerald-400 px-4 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] font-semibold text-[#04120c] transition-transform hover:-translate-y-0.5"
								@click="startNew">
								开始游戏
							</button>
						</div>
					</div>

					</div>
				</div>

				<section
					v-show="started"
					class="relative"
					:class="replayMode ? 'cursor-not-allowed' : ''">
					<SprawlIndex
						ref="sprawlIndexRef"
						:replay-mode="replayMode"
						@exit="replayMode ? closeReplay() : exit()"
						@setup="backToSetup" />

					<ReplayBar
						v-if="replayMode"
						:collapsed="replayCollapsed"
						:index="replayIndex"
						:total="Math.max(0, replayCount - 1)"
						:label="replayLabel"
						accent="#f5b942"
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
			:title="sprawlGame.name"
			:sections="sprawlGame.gameplaySections" />


		<!-- 复盘 -->
		<Teleport to="body">
			<div
				v-if="review"
				class="fixed inset-0 z-[90] grid place-items-center overflow-y-auto bg-black/80 px-3 py-6 backdrop-blur-sm"
				role="dialog"
				aria-modal="true"
				@click.self="review = null">
				<div
					class="w-[min(94vw,440px)] rounded-3xl border border-white/10 bg-[#0b0710] p-5 shadow-[0_40px_100px_-40px_rgba(0,0,0,0.95)]">
					<div class="flex items-baseline justify-between gap-3">
						<div class="min-w-0">
							<h2 class="text-[calc(16px*var(--ui-fs))] font-semibold text-white">本局复盘</h2>
							<p class="mt-1 text-[calc(12px*var(--ui-small-fs))] text-white/35">
								{{ formatTime(review.time) }} · {{ review.cards }}
								张卡
							</p>
						</div>
						<span
							class="shrink-0 rounded-full px-2.5 py-1 text-[calc(12px*var(--ui-small-fs))] font-semibold"
							:class="
								review.win
									? 'bg-emerald-400/15 text-emerald-200'
									: 'bg-rose-500/15 text-rose-200'
							">
							{{ review.win ? "达成目标" : "未达标" }}
						</span>
					</div>

					<div
						class="mt-3 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-3">
						<SprawlScoreDetail
							v-if="reviewDetail"
							:detail="reviewDetail" />
						<p v-else class="py-3 text-center text-[calc(12px*var(--ui-small-fs))] text-white/30">
							这条记录产生于旧版本，没有保存分数明细。
						</p>
					</div>

					<div class="mt-4 flex justify-end">
						<button
							type="button"
							class="rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/60 hover:text-white"
							@click="review = null">
							关闭
						</button>
					</div>
				</div>
			</div>
		</Teleport>
	</div>
</template>
