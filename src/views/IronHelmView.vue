<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import BackHome from "@/components/BackHome.vue";
import ReplayBar from "@/components/ReplayBar.vue";
import GameIntro from "@/components/GameIntro.vue";
import GameRules from "@/components/GameRules.vue";
import { ironHelmGame } from "@/ironhelm/data/ironhelmGame";
import { useIronHelmRecord } from "@/ironhelm/data/record";
import type { RecordItem } from "@/ironhelm/game/types";
import IronHelmIndex from "@/ironhelm/ironhelm-index.vue";
import { useIronHelmGame } from "@/ironhelm/game/store";
import { deleteRecordFlow } from "@/utils/recordActions";

const started = ref(false);
const playing = ref(false);

const game = useIronHelmGame();
const record = useIronHelmRecord();

/** 最新一局排在最前 */
const rows = computed(() => [...record.records].reverse());

/* ---------- 回放 ---------- */

/** 直接读 store 的 replayMode 作为唯一真相源，避免两份状态不同步 */
const replayMode = computed(() => game.replayMode);
const replayCollapsed = ref(false);
const replayCount = computed(() => game.replayFrames.length);
const replayIndex = computed(() => game.replayIndex);
const replayLabel = computed(() => {
	const next = game.replayFrames[replayIndex.value + 1];
	return next ? `下一步：${next.label}` : "本局结束";
});

/** 从记录进入回放（重建是异步的：内部要跑完掷骰/战斗/剧情流程） */
async function openReplay(item: RecordItem) {
	if (!item.replayV2) return;
	const ok = await game.rebuildReplay(item.replayV2);
	if (!ok) return;
	replayCollapsed.value = false;
	started.value = true;
}

function onDelete(item: RecordItem) {
	void deleteRecordFlow(
		record.records,
		item,
		"铁盔",
		`${item.hero} 对阵 ${item.boss} · ${formatTime(item.time)}`,
	);
}

function replayStep(delta: number) {
	game.showReplayFrame(replayIndex.value + delta);
}

function replayGoto(index: number) {
	game.showReplayFrame(index);
}

function closeReplay() {
	game.exitReplay();
	replayCollapsed.value = false;
	playing.value = false;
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
	if (item) void openReplay(item);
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
	// 点「开始游戏」先进入选人/设置页；存档在设置页里选择继续
	game.backToSetup();
	started.value = true;
}

function exit() {
	started.value = false;
}

/** 结算分数用色区分档位 */
function scoreTone(score: number) {
	if (score >= 60) return "#fbbf24";
	if (score >= 35) return "#cbd5e1";
	if (score > 0) return "#d97706";
	return "rgb(255 255 255 / 0.3)";
}
</script>

<template>
	<div class="relative min-h-dvh overflow-hidden">
		<div class="page-backdrop" style="--lamp: 245 158 11" aria-hidden="true" />

		<div
			class="relative mx-auto flex min-h-dvh w-full flex-col"
			:class="
				playing ? 'max-w-[1320px]' : started ? 'max-w-[1180px]' : 'max-w-5xl px-4 py-3 sm:px-5'
			">
			<div v-if="!started" class="mb-2 flex items-center">
				<BackHome />
			</div>

			<main class="flex-1">
				<GameIntro
					v-show="!started"
					:game="ironHelmGame"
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
								<div
									class="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] px-2.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))]">
									<span
										class="grid h-5 w-5 shrink-0 place-items-center rounded-md border text-[calc(11.5px*var(--ui-small-fs))] font-semibold"
										:class="
											item.win
												? 'border-emerald-400/35 bg-emerald-500/12 text-emerald-200'
												: 'border-rose-400/30 bg-rose-500/10 text-rose-200'
										">
										{{ item.win ? "胜" : "负" }}
									</span>
									<span
										class="shrink-0 text-white/35 tabular-nums">
										{{ formatTime(item.time) }}
									</span>
									<span
										class="shrink-0 text-white/60 tabular-nums">
										{{ item.hero }}
									</span>
									<span
										class="shrink-0 text-white/30 tabular-nums">
										第 {{ item.level }} 层 · {{ item.kills }} 杀
									</span>
									<span
										class="ml-auto shrink-0 font-semibold tabular-nums"
										:style="{ color: scoreTone(item.score) }">
										{{ item.score }} 分
									</span>
									<span
										class="min-w-0 max-w-[22%] shrink-0 truncate text-[calc(11.5px*var(--ui-small-fs))] text-white/25">
										{{ item.boss }}
									</span>
								</div>
								<button
									type="button"
									class="shrink-0 rounded-lg border px-2 py-1.5 text-[calc(13px*var(--ui-small-fs))] transition-colors focus-visible:ring-2 focus-visible:ring-amber-300/40 focus-visible:outline-none"
									:class="
										item.replayV2
											? 'cursor-pointer border-amber-300/35 bg-amber-300/[0.10] text-amber-200/80 hover:bg-amber-300/20'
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
					<IronHelmIndex
						:replay-mode="replayMode"
						@playing="playing = $event"
						@exit="replayMode ? closeReplay() : exit()" />

					<ReplayBar
						v-if="replayMode"
						:collapsed="replayCollapsed"
						:index="replayIndex"
						:total="Math.max(0, replayCount - 1)"
						:label="replayLabel"
						accent="#f59e0b"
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
			:title="ironHelmGame.name"
			:markdown="ironHelmGame.gameplay" />
	</div>
</template>
