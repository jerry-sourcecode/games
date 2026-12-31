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

const started = ref(false);

const game = useMintGame();
const record = useMintRecord();

const logShow = ref(false);
const logRecord = ref<MintRecord | null>(null);

/** 最新一局排在最前 */
const rows = computed(() => [...record.records].reverse());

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
			class="relative mx-auto flex min-h-dvh w-full flex-col"
			:class="started ? 'max-w-[1280px]' : 'max-w-5xl px-4 py-3 sm:px-5'">
			<div v-if="!started" class="mb-2 flex items-center">
				<BackHome />
			</div>

			<main class="flex-1">
				<GameIntro v-show="!started" :game="mintworksGame" @start="start">
					<div
						class="rounded-2xl border border-white/10 bg-white/[0.025] p-3">
						<div class="flex items-center justify-between gap-2">
							<p
								class="text-[calc(13.5px*var(--ui-small-fs))] text-white/35">
								最近 {{ rows.length }} 局 · 按时间倒序
							</p>
							<button
								v-if="rows.length"
								type="button"
								class="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[calc(13.5px*var(--ui-small-fs))] text-white/45 transition-colors hover:border-rose-400/40 hover:text-rose-200 focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
								@click="record.clear()">
								清空记录
							</button>
						</div>

						<ul
							v-if="rows.length"
							class="mt-2 flex max-h-[268px] flex-col gap-1 overflow-y-auto pr-1">
							<li
								v-for="item in rows"
								:key="item.id"
								class="flex items-center gap-1">
								<button
									type="button"
									class="flex min-w-0 flex-1 items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left text-[calc(14px*var(--ui-fs))] transition-colors focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
									:class="
										item.log?.length
											? 'cursor-pointer border-white/[0.07] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.05]'
											: 'cursor-default border-white/[0.05] bg-white/[0.01]'
									"
									:disabled="!item.log?.length"
									:title="
										item.log?.length
											? '查看旧版行动记录（只读）'
											: '这一局没有旧版行动记录'
									"
									@click="openLog(item)">
									<span
										class="grid h-5 w-5 shrink-0 place-items-center rounded-md border text-[calc(13px*var(--ui-small-fs))] font-semibold"
										:class="RESULT_META[item.result].className">
										{{ RESULT_META[item.result].label }}
									</span>
									<span
										class="shrink-0 text-white/35 tabular-nums">
										{{ formatTime(item.time) }}
									</span>
									<span
										class="shrink-0 text-white/60 tabular-nums">
										{{ item.playerScore }}—{{ item.aiScore }}
									</span>
									<span
										class="shrink-0 text-white/30 tabular-nums">
										{{ item.rounds }} 轮
									</span>
									<span
										class="ml-auto min-w-0 truncate text-[calc(13px*var(--ui-small-fs))] text-white/25">
										{{ item.aiName }}
									</span>
									<span
										v-if="item.log?.length"
										class="shrink-0 rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[calc(12.5px*var(--ui-small-fs))] text-white/45">
										旧记录
									</span>
								</button>
								<button
									type="button"
									class="shrink-0 rounded-lg border px-2 py-1.5 text-[calc(13px*var(--ui-small-fs))] transition-colors focus-visible:ring-2 focus-visible:ring-emerald-300/40 focus-visible:outline-none"
									:class="
										item.replayV2
											? 'cursor-pointer border-emerald-300/35 bg-emerald-300/[0.10] text-emerald-200/80 hover:bg-emerald-300/20'
											: 'cursor-not-allowed border-white/10 bg-white/[0.02] text-white/25'
									"
									:disabled="!item.replayV2"
									:title="
										item.replayV2
											? '逐步回放这一局'
											: '这局没有留下回放'
									"
									@click="openReplay(item)">
									回放
								</button>
								<button
									type="button"
									class="shrink-0 rounded-lg border border-white/10 px-2 py-1.5 text-[calc(12px*var(--ui-small-fs))] text-bone/40 transition-colors hover:border-rose-400/40 hover:text-rose-200 focus-visible:ring-2 focus-visible:ring-brass-300/50 focus-visible:outline-none"
									title="删除回放或这条记录"
									@click="onDelete(item)">
									删除
								</button>
							</li>
						</ul>

						<p
							v-else
							class="py-7 text-center text-[calc(14px*var(--ui-fs))] text-white/25">
							还没有对局记录，打完一局会出现在这里。
						</p>
					</div>
				</GameIntro>

				<section
					v-show="started"
					class="relative"
					:class="replayMode ? 'cursor-not-allowed' : ''">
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
