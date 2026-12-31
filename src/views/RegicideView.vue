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

const started = ref(false);

const record = useRegicideRecord();
const game = useRegicideGame();
/** RegicideIndex 常驻实例，用于普通开局前复位到设置页 */
const regicideIndexRef = ref<InstanceType<typeof RegicideIndex> | null>(null);

const logShow = ref(false);
const logRecord = ref<RegicideRecord | null>(null);

/** 最新一局排在最前 */
const rows = computed(() => [...record.records].reverse());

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
					<div
						class="rounded-2xl border border-white/10 bg-white/[0.025] p-3">
						<div class="flex items-center justify-between gap-2">
							<p class="text-[calc(12px*var(--ui-small-fs))] text-white/35">
								最近 {{ rows.length }} 局 · 按时间倒序
							</p>
							<button
								v-if="rows.length"
								type="button"
								class="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[calc(12px*var(--ui-small-fs))] text-white/45 transition-colors hover:border-rose-400/40 hover:text-rose-200 focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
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
									class="flex min-w-0 flex-1 items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left text-[calc(12.5px*var(--ui-small-fs))] transition-colors focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
									:class="
										item.log?.length
											? 'cursor-pointer border-white/[0.07] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.05]'
											: 'cursor-default border-white/[0.05] bg-white/[0.01]'
									"
									:disabled="!item.log?.length"
									:title="
										item.log?.length
											? '查看旧版战报（只读）'
											: '这一局没有旧版战报'
									"
									@click="openLog(item)">
									<span
										class="grid h-5 w-5 shrink-0 place-items-center rounded-md border text-[calc(11.5px*var(--ui-small-fs))] font-semibold"
										:class="
											item.result === 'won'
												? 'border-emerald-400/35 bg-emerald-500/12 text-emerald-200'
												: 'border-rose-400/30 bg-rose-500/10 text-rose-200'
										">
										{{ item.result === "won" ? "胜" : "负" }}
									</span>
									<span
										class="shrink-0 text-white/35 tabular-nums">
										{{ formatTime(item.time) }}
									</span>
									<span
										class="shrink-0 text-white/60 tabular-nums">
										{{ item.defeated }}/12
									</span>
									<span
										class="shrink-0 text-white/30 tabular-nums">
										{{ item.turns }} 回合
									</span>
									<span
										v-if="item.result === 'won'"
										class="shrink-0 text-[calc(11.5px*var(--ui-small-fs))] font-medium"
										:style="{
											color: GRADE_META[item.grade].color,
										}">
										{{ GRADE_META[item.grade].label }}
									</span>
									<span
										class="ml-auto min-w-0 truncate text-[calc(11.5px*var(--ui-small-fs))] text-white/25">
										{{ item.boss }}
									</span>
									<span
										v-if="item.log?.length"
										class="shrink-0 rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[calc(11px*var(--ui-small-fs))] text-white/45">
										旧战报
									</span>
								</button>
								<button
									type="button"
									class="shrink-0 rounded-lg border px-2 py-1.5 text-[calc(12px*var(--ui-small-fs))] transition-colors focus-visible:ring-2 focus-visible:ring-violet-300/40 focus-visible:outline-none"
									:class="
										item.replayV2
											? 'cursor-pointer border-violet-300/35 bg-violet-300/[0.10] text-violet-200/80 hover:bg-violet-300/20'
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
							class="py-7 text-center text-[calc(12.5px*var(--ui-small-fs))] text-white/25">
							还没有对局记录，打完一局会出现在这里。
						</p>
					</div>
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
