<script setup lang="ts">
import { computed, h, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import BackHome from "@/components/BackHome.vue";
import GameIntro from "@/components/GameIntro.vue";
import GameRules from "@/components/GameRules.vue";
import { NDataTable } from "naive-ui";
import StrongIndex from "@/strong/strong-index.vue";
import TmbIndex from "@/strong/tmb/tmb-index.vue";
import TgtIndex from "@/strong/tgt/tgt-index.vue";
import { strongGame } from "@/strong/data/strongGame";
import { useStrongRecord } from "@/strong/data/strongRecord";
import { useTmbRecord } from "@/strong/tmb/data/record";
import { useTgtRecord } from "@/strong/tgt/data/record";
import { useStrongGame } from "@/strong/game/store";
import { useTmbGame } from "@/strong/tmb/game/store";
import { useTgtGame } from "@/strong/tgt/game/store";
import { useCloudSave } from "@/cloud/store";
import { formatDateTime } from "@/utils/utils";
import { deleteRecordFlow } from "@/utils/recordActions";

const started = ref(false);
/** 进入游戏后先选模组：solar = 太阳哨兵，tmb = 骸骨险境，tgt = 崇高胜利 */
const moduleId = ref<"solar" | "tmb" | "tgt" | null>(null);
/** 模组内部是否已进入对局（选择英雄时允许整页滚动） */
const playing = ref(false);
const strongRecord = useStrongRecord();
const tmbRecord = useTmbRecord();
const tgtRecord = useTgtRecord();
const cloud = useCloudSave();
const strongGameStore = useStrongGame();
const tmbGameStore = useTmbGame();
const tgtGameStore = useTgtGame();

type StrongModule = "solar" | "tmb" | "tgt";

/* ---------- 回放 ---------- */
/** 当前正在回放的模组（null = 不在回放） */
const replayModule = ref<StrongModule | null>(null);
const replayCollapsed = ref(false);

function storeOf(module: StrongModule) {
	if (module === "solar") return strongGameStore;
	if (module === "tmb") return tmbGameStore;
	return tgtGameStore;
}

const replayStore = computed(() =>
	replayModule.value ? storeOf(replayModule.value) : null,
);
const replayActive = computed(() => Boolean(replayStore.value?.replayMode));
const replayFrames = computed(() => replayStore.value?.replayFrames ?? []);
const replayIndex = computed(() => replayStore.value?.replayIndex ?? 0);
const replayLabel = computed(() => {
	const frames = replayFrames.value;
	const next = frames[replayIndex.value + 1];
	if (next) return `下一步：${next.label}`;
	return "本局结束";
});
const replayTotal = computed(() => Math.max(0, replayFrames.value.length - 1));
const replayProgress = computed(() => {
	const total = replayTotal.value;
	if (total <= 0) return "0%";
	return `${(replayIndex.value / total) * 100}%`;
});
const MODULE_NAMES: Record<StrongModule, string> = {
	solar: "太阳哨兵",
	tmb: "骸骨险境",
	tgt: "崇高胜利",
};
const replayModuleName = computed(() =>
	replayModule.value ? MODULE_NAMES[replayModule.value] : "",
);
/** 回放或对局进行中都占满视口高度，三栏各自内部滚动 */
const inGame = computed(() => playing.value || replayActive.value);

function replayStep(delta: number) {
	const next = replayIndex.value + delta;
	if (next < 0 || next > replayTotal.value) return;
	replayStore.value?.showReplayFrame(next);
}

function replayGoto(index: number) {
	const total = replayTotal.value;
	const clamped = Math.min(Math.max(0, index), total);
	if (clamped === replayIndex.value) return;
	replayStore.value?.showReplayFrame(clamped);
}

/** 回放进度条与收起胶囊共用的步数文本 */

/** 回放快捷键：← 上一步、→ 下一步、Esc 退出回放 */
function onReplayKeydown(event: KeyboardEvent) {
	if (!replayActive.value || event.defaultPrevented) return;
	const target = event.target as HTMLElement | null;
	if (
		target &&
		(target.tagName === "INPUT" ||
			target.tagName === "TEXTAREA" ||
			target.isContentEditable)
	) {
		return;
	}
	if (event.key === "ArrowLeft") {
		event.preventDefault();
		replayStep(-1);
	} else if (event.key === "ArrowRight") {
		event.preventDefault();
		replayStep(1);
	} else if (event.key === "Escape") {
		// 大图查看优先：Esc 先关大图（由模组组件处理），再按一次才退出回放
		if (document.querySelector("[data-zoom-overlay]")) return;
		event.preventDefault();
		closeReplay();
	}
}

async function openReplay(
	module: StrongModule,
	record: { replayV2?: unknown },
) {
	if (!record.replayV2) return;
	const game = storeOf(module);
	const rebuild = game.rebuildReplay as (replay: unknown) => Promise<boolean>;
	const ok = await rebuild(record.replayV2);
	if (!ok) return;
	replayModule.value = module;
	moduleId.value = module;
	started.value = true;
	playing.value = true;
	replayCollapsed.value = false;
}

/** 退出回放，回到记录列表 */
function closeReplay() {
	replayStore.value?.exitReplay();
	replayModule.value = null;
	moduleId.value = null;
	started.value = false;
	playing.value = false;
	replayCollapsed.value = false;
}

const route = useRoute();
const router = useRouter();

// 从「我的」页面点回放进入：按记录时间定位并自动开始回放
onMounted(() => {
	window.addEventListener("keydown", onReplayKeydown);
	const raw = route.query.replay;
	if (typeof raw !== "string" || !raw) return;
	const target = Number(raw);
	const found = combinedRecords.value.find(
		(row) => row.time === target && row.replayV2,
	);
	if (found) void openReplay(found.moduleKey, found);
	void router.replace({ path: route.path });
});

onUnmounted(() => {
	window.removeEventListener("keydown", onReplayKeydown);
});

/** 两个模组的战绩合到一张表里，按时间倒序 */
interface CombinedRecord {
	key: string;
	time: number;
	module: string;
	moduleKey: StrongModule;
	hero: string;
	boss: string;
	/** 太阳哨兵是轮数，骸骨险境是天数 */
	length: number;
	kills: number;
	win: boolean;
	extra: string;
	replayV2?: unknown;
}

const combinedRecords = computed<CombinedRecord[]>(() => {
	const rows: CombinedRecord[] = [
		...strongRecord.records.map((item, index) => ({
			key: `solar-${item.time}-${index}`,
			time: item.time,
			module: "太阳哨兵",
			moduleKey: "solar" as const,
			replayV2: item.replayV2,
			hero: item.hero,
			boss: item.boss,
			length: item.rounds,
			kills: item.kills,
			win: item.win,
			extra: [
				item.level ? `等级 ${item.level}` : "",
				item.task ? `任务：${item.task}` : "",
			]
				.filter(Boolean)
				.join(" · "),
		})),
		...tmbRecord.records.map((item, index) => ({
			key: `tmb-${item.time}-${index}`,
			time: item.time,
			module: "骸骨险境",
			moduleKey: "tmb" as const,
			replayV2: item.replayV2,
			hero: item.hero,
			boss: item.dictator,
			length: item.days,
			kills: item.kills,
			win: item.win,
			extra: `独裁者遭遇 ${item.dictatorEncounters}`,
		})),
		...tgtRecord.records.map((item, index) => ({
			key: `tgt-${item.time}-${index}`,
			time: item.time,
			module: "崇高胜利",
			moduleKey: "tgt" as const,
			replayV2: item.replayV2,
			hero: item.hero,
			boss: item.scion,
			length: item.rounds,
			kills: item.kills,
			win: item.win,
			extra: `头目影响 ${item.influence}`,
		})),
	];
	return rows.sort((a, b) => b.time - a.time);
});

function onDelete(row: CombinedRecord) {
	const list =
		row.moduleKey === "solar"
			? strongRecord.records
			: row.moduleKey === "tmb"
				? tmbRecord.records
				: tgtRecord.records;
	const item = list.find((entry) => entry.time === row.time);
	if (!item) return;
	void deleteRecordFlow(
		list,
		item,
		`20 强 · ${row.module}`,
		`${row.hero} 对阵 ${row.boss} · ${formatDateTime(row.time)}`,
	);
}

/** 从模组内退出到游戏主页（玩法介绍） */
function backToHome() {
	moduleId.value = null;
	playing.value = false;
	started.value = false;
}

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
			const accent =
				row.module === "骸骨险境"
					? {
							color: "#e4a0b0",
							bg: "rgba(244, 63, 94, 0.12)",
							border: "rgba(244, 63, 94, 0.32)",
						}
					: row.module === "崇高胜利"
						? {
								color: "#8fd5c0",
								bg: "rgba(45, 212, 191, 0.12)",
								border: "rgba(45, 212, 191, 0.32)",
							}
						: {
								color: "#f0c670",
								bg: "rgba(240, 180, 41, 0.12)",
								border: "rgba(240, 180, 41, 0.32)",
							};
			return h(
				"span",
				{
					style: {
						display: "inline-flex",
						alignItems: "center",
						padding: "2px 9px",
						borderRadius: "999px",
						fontSize: "12px",
						color: accent.color,
						backgroundColor: accent.bg,
						border: `1px solid ${accent.border}`,
					},
				},
				row.module,
			);
		},
	},
	{ title: "英雄", key: "hero" },
	{ title: "头目", key: "boss" },
	{ title: "轮数", key: "length" },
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
						color: win ? "#34d399" : "#f87171",
						backgroundColor: win
							? "rgba(52, 211, 153, 0.1)"
							: "rgba(248, 113, 113, 0.1)",
						border: `1px solid ${
							win
								? "rgba(52, 211, 153, 0.3)"
								: "rgba(248, 113, 113, 0.3)"
						}`,
					},
				},
				h("span", win ? "胜利" : "失败"),
			);
		},
	},
	{
		title: "回放",
		key: "replay",
		render(row: CombinedRecord) {
			const canReplay = Boolean(row.replayV2);
			return h(
				"button",
				{
					type: "button",
					disabled: !canReplay,
					class: "press",
					title: canReplay ? "逐步回放这一局" : "这局没有留下回放",
					onClick: () => {
						if (canReplay) void openReplay(row.moduleKey, row);
					},
					style: {
						padding: "2px 10px",
						borderRadius: "6px",
						fontSize: "12px",
						cursor: canReplay ? "pointer" : "not-allowed",
						opacity: canReplay ? 1 : 0.35,
						color: "#eed08f",
						backgroundColor: canReplay
							? "rgba(220, 181, 107, 0.12)"
							: "rgba(148, 163, 184, 0.06)",
						border: canReplay
							? "1px solid rgba(220, 181, 107, 0.34)"
							: "1px solid rgba(148, 163, 184, 0.15)",
					},
				},
				"回放",
			);
		},
	},
	{
		title: "操作",
		key: "delete",
		render(row: CombinedRecord) {
			return h(
				"button",
				{
					type: "button",
					class: "press",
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

/** 局内规则默认跳到当前模组对应的章节 */
const rulesSection = computed(() => moduleId.value ?? "general");
</script>

<template>
	<div
		class="relative"
		:class="
			inGame
				? 'overflow-hidden lg:h-dvh'
				: 'min-h-dvh overflow-hidden'
		">
		<div class="page-backdrop" style="--lamp: 240 180 41" aria-hidden="true" />

		<div
			class="relative mx-auto flex w-full flex-col"
			:class="
				inGame
					? 'max-w-7xl px-1.5 pt-3 pb-3 sm:px-2.5 lg:h-full lg:min-h-0 lg:pb-0'
					: started
						? 'min-h-dvh max-w-6xl px-5 py-3 sm:px-6'
						: 'min-h-dvh max-w-5xl px-5 py-3 sm:px-6'
			">
			<div class="mb-2 flex shrink-0 items-center gap-3">
				<BackHome />
			</div>
			<main class="min-h-0 flex-1">
				<GameIntro
					v-if="!started"
					:game="strongGame"
					@start="started = true">
					<p
						v-if="!combinedRecords.length"
						class="text-[calc(13px*var(--ui-small-fs))] text-white/35">
						还没有战绩。两个模组的对局记录都会汇总在这里。
					</p>
					<NDataTable
						v-else
						:columns="recordColumns"
						:data="combinedRecords" />
				</GameIntro>

				<section v-else-if="!moduleId" class="relative">
					<div
						class="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
						<h1
							class="text-[calc(19px*var(--ui-fs))] font-semibold">
							选择模组
						</h1>
						<div class="mt-4 grid gap-3 sm:grid-cols-3">
							<button
								type="button"
								class="press group flex flex-col gap-1.5 rounded-2xl border border-white/10 bg-white/[0.035] p-4 text-left hover:border-amber-300/45 hover:bg-amber-300/[0.06] focus-visible:ring-2 focus-visible:ring-amber-300/50 focus-visible:outline-none"
								@click="moduleId = 'solar'">
								<span
									class="text-[calc(17px*var(--ui-fs))] font-semibold tracking-[-0.01em] text-amber-100">
									太阳哨兵
								</span>
								<span
									class="text-[calc(13px*var(--ui-small-fs))] leading-relaxed text-white/45">
									孤军直面三叠冲突牌堆，在太阳熄灭前击败头目。
								</span>
							</button>
							<button
								type="button"
								class="press group flex flex-col gap-1.5 rounded-2xl border border-white/10 bg-white/[0.035] p-4 text-left hover:border-rose-300/45 hover:bg-rose-300/[0.06] focus-visible:ring-2 focus-visible:ring-rose-300/50 focus-visible:outline-none"
								@click="moduleId = 'tmb'">
								<span
									class="text-[calc(17px*var(--ui-fs))] font-semibold tracking-[-0.01em] text-rose-100">
									骸骨险境
								</span>
								<span
									class="text-[calc(13px*var(--ui-small-fs))] leading-relaxed text-white/45">
									穿过遭遇牌堆与独裁者的阴影，撑过一天又一天。
								</span>
							</button>
							<button
								type="button"
								class="press group flex flex-col gap-1.5 rounded-2xl border border-white/10 bg-white/[0.035] p-4 text-left hover:border-teal-300/45 hover:bg-teal-300/[0.06] focus-visible:ring-2 focus-visible:ring-teal-300/50 focus-visible:outline-none"
								@click="moduleId = 'tgt'">
								<span
									class="text-[calc(17px*var(--ui-fs))] font-semibold tracking-[-0.01em] text-teal-100">
									崇高胜利
								</span>
								<span
									class="text-[calc(13px*var(--ui-small-fs))] leading-relaxed text-white/45">
									在星裔与竞争者的环伺下登上火山，完成崇高胜利。
								</span>
							</button>
						</div>
						<div class="mt-4 flex justify-end">
							<button
								type="button"
								class="press rounded-full border border-white/10 bg-white/5 px-4 py-1.5 text-[calc(13px*var(--ui-small-fs))] text-white/55 hover:border-white/25 hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
								@click="backToHome">
								返回游戏主页
							</button>
						</div>
					</div>
				</section>
				<section
					v-else
					class="relative"
					:class="inGame ? 'h-full' : ''">
					<StrongIndex
						v-if="moduleId === 'solar'"
						:replay-mode="replayModule === 'solar'"
						@playing="playing = $event"
						@exit="backToHome" />
					<TmbIndex
						v-else-if="moduleId === 'tmb'"
						:replay-mode="replayModule === 'tmb'"
						@playing="playing = $event"
						@exit="backToHome" />
					<TgtIndex
						v-else
						:replay-mode="replayModule === 'tgt'"
						@playing="playing = $event"
						@exit="backToHome" />
				</section>
			</main>
		</div>

		<!-- 回放控制条 -->
		<Transition name="replay-bar">
			<div
				v-if="replayActive && !replayCollapsed"
				class="fixed inset-x-0 bottom-3 z-[80] mx-auto w-[min(94vw,720px)] cursor-default select-none sm:bottom-4">
			<div
				class="flex flex-col gap-2 rounded-2xl border border-amber-300/20 bg-[#0b0804]/95 px-3 py-2.5 shadow-[0_24px_70px_-28px_rgba(0,0,0,0.95)] backdrop-blur-md sm:px-4 sm:py-3">
				<!-- 第一行：状态与下一步说明 -->
				<div class="flex min-w-0 items-center gap-2 sm:gap-2.5">
					<span
						class="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-amber-300/30 bg-amber-300/10 px-2 py-0.5 text-[calc(11px*var(--ui-small-fs))] font-medium tracking-[0.14em] text-amber-200">
						<span
							class="h-1.5 w-1.5 rounded-full bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.9)]" />
						回放
					</span>
					<span
						class="hidden shrink-0 text-[calc(12px*var(--ui-small-fs))] text-amber-200/55 sm:inline">
						{{ replayModuleName }}
					</span>
					<span
						class="min-w-0 flex-1 truncate text-[calc(12.5px*var(--ui-small-fs))] text-white/70"
						:title="replayLabel">
						{{ replayLabel }}
					</span>
					<span
						class="shrink-0 rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[calc(11px*var(--ui-small-fs))] text-white/55 tabular-nums">
						{{ replayIndex }} / {{ replayTotal }}
					</span>
					<button
						type="button"
						class="press shrink-0 cursor-pointer rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[calc(11px*var(--ui-small-fs))] text-white/45 transition-colors hover:border-white/25 hover:text-white focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
						title="暂时收起回放窗口，方便查看画面"
						@click="replayCollapsed = true">
						收起 ▾
					</button>
				</div>
				<!-- 第二行：时间轴 + 步进 -->
				<div class="flex items-center gap-1.5 sm:gap-2">
					<button
						type="button"
						class="press flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1.5 text-[calc(12px*var(--ui-small-fs))] text-white/75 transition-colors hover:border-white/25 hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-amber-300/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:border-white/10 disabled:hover:bg-white/[0.06]"
						title="上一步（←）"
						:disabled="replayIndex <= 0"
						@click="replayStep(-1)">
						<span aria-hidden="true">←</span>
						<span class="hidden sm:inline">上一步</span>
					</button>
					<input
						type="range"
						class="replay-range min-w-0 flex-1"
						:style="{ '--replay-progress': replayProgress }"
						min="0"
						:max="replayTotal"
						:value="replayIndex"
						aria-label="回放进度"
						:title="`第 ${replayIndex} 步 / 共 ${replayTotal} 步`"
						@input="
							replayGoto(
								Number(
									($event.target as HTMLInputElement).value,
								),
							)
						" />
					<button
						type="button"
						class="press flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1.5 text-[calc(12px*var(--ui-small-fs))] text-white/75 transition-colors hover:border-white/25 hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-amber-300/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:border-white/10 disabled:hover:bg-white/[0.06]"
						title="下一步（→）"
						:disabled="replayIndex >= replayTotal"
						@click="replayStep(1)">
						<span class="hidden sm:inline">下一步</span>
						<span aria-hidden="true">→</span>
					</button>
					<span class="mx-0.5 hidden h-5 w-px shrink-0 bg-white/10 sm:block" />
					<button
						type="button"
						class="press shrink-0 cursor-pointer rounded-full bg-amber-300 px-3 py-1.5 text-[calc(12px*var(--ui-small-fs))] font-semibold text-[#141006] transition-colors hover:bg-amber-200 focus-visible:ring-2 focus-visible:ring-amber-200/60 focus-visible:outline-none"
						title="退出回放（Esc）"
						@click="closeReplay">
						退出回放
					</button>
				</div>
			</div>
		</div>
		</Transition>
		<Transition name="replay-bar">
			<button
				v-if="replayActive && replayCollapsed"
				type="button"
				class="press fixed right-4 bottom-4 z-[80] flex cursor-pointer items-center gap-2 rounded-full border border-amber-300/30 bg-[#0b0804]/95 px-4 py-2 text-[calc(12px*var(--ui-small-fs))] text-white/70 shadow-[0_20px_60px_-30px_rgba(0,0,0,0.9)] backdrop-blur-md hover:border-amber-300/60 hover:text-white focus-visible:ring-2 focus-visible:ring-amber-300/50 focus-visible:outline-none"
				title="展开回放窗口"
				@click="replayCollapsed = false">
				<span
					class="h-1.5 w-1.5 rounded-full bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.9)]" />
				<span class="tracking-[0.12em] text-amber-300/75">回放</span>
				<span class="tabular-nums text-white/45">
					{{ replayIndex }} / {{ replayTotal }}
				</span>
				<span class="text-amber-200/80">展开 ▴</span>
			</button>
		</Transition>

		<GameRules
			v-if="started && !replayActive"
			:title="strongGame.name"
			:pdfs="strongGame.rulePdfs"
			:default-pdf-id="rulesSection" />
	</div>
</template>
