<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import BackHome from "@/components/BackHome.vue";
import GameIntro from "@/components/GameIntro.vue";
import SprawlScoreDetail from "@/sprawl/component/SprawlScoreDetail.vue";
import {
	detailOfRecord,
	useSprawlRecord,
	type SprawlRecord,
} from "@/sprawl/data/sprawlRecord";
import { sprawlGame } from "@/sprawl/data/sprawlGame";
import { useSprawlGame } from "@/sprawl/game/store";
import SprawlIndex from "@/sprawl/sprawl-index.vue";

const started = ref(false);
const resumable = ref(false);
/** 正在复盘的记录 */
const review = ref<SprawlRecord | null>(null);

const game = useSprawlGame();
const record = useSprawlRecord();

const reviewDetail = computed(() =>
	review.value ? detailOfRecord(review.value) : null,
);

onMounted(() => {
	resumable.value = game.hasSave();
});

const introGame = computed(() =>
	resumable.value
		? { ...sprawlGame, cta: { label: "继续游戏" } }
		: sprawlGame,
);

/** 最新一局排在最前 */
const rows = computed(() => [...record.records].reverse());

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
	if (!(resumable.value && game.load())) game.newGame();
	started.value = true;
}

function exit() {
	started.value = false;
	resumable.value = game.hasSave();
}
</script>

<template>
	<div class="relative min-h-dvh overflow-hidden">
		<div class="pointer-events-none absolute inset-0">
			<div
				class="absolute -top-40 left-1/2 h-[560px] w-[900px] -translate-x-1/2 rounded-full bg-amber-500/10 blur-[130px]" />
			<div class="absolute inset-0 bg-grid-fade" />
		</div>

		<div
			class="relative mx-auto flex min-h-dvh w-full flex-col"
			:class="started ? 'max-w-none' : 'max-w-5xl px-4 py-3 sm:px-5'">
			<div v-if="!started" class="mb-2 flex items-center">
				<BackHome />
			</div>

			<main class="flex-1">
				<GameIntro v-if="!started" :game="introGame" @start="start">
					<div
						class="rounded-2xl border border-white/10 bg-white/[0.025] p-3">
						<div class="flex items-center justify-between gap-2">
							<p class="text-[11px] text-white/35">
								最近 {{ rows.length }} 局 · 按时间倒序
							</p>
							<button
								v-if="rows.length"
								type="button"
								class="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-white/45 transition-colors hover:border-rose-400/40 hover:text-rose-200 focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
								@click="record.clear()">
								清空记录
							</button>
						</div>

						<ul
							v-if="rows.length"
							class="mt-2 flex max-h-[268px] flex-col gap-1 overflow-y-auto pr-1">
							<li v-for="item in rows" :key="item.time">
								<button
									type="button"
									class="flex w-full items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left text-[11.5px] transition-colors focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none"
									:class="
										detailOfRecord(item)
											? 'cursor-pointer border-white/[0.07] bg-white/[0.02] hover:border-white/25 hover:bg-white/[0.05]'
											: 'cursor-default border-white/[0.07] bg-white/[0.02]'
									"
									:disabled="!detailOfRecord(item)"
									:title="
										detailOfRecord(item)
											? '查看这一局的分数明细'
											: '这一局的明细已不可用'
									"
									@click="review = item">
									<span
										class="grid h-5 w-5 shrink-0 place-items-center rounded-md border text-[10.5px] font-semibold"
										:class="
											item.win
												? 'border-emerald-400/35 bg-emerald-500/12 text-emerald-200'
												: 'border-rose-400/30 bg-rose-500/10 text-rose-200'
										">
										{{ item.win ? "达" : "未" }}
									</span>
									<span
										class="shrink-0 text-white/35 tabular-nums">
										{{ formatTime(item.time) }}
									</span>
									<span
										class="shrink-0 font-medium text-white/75 tabular-nums">
										{{ item.total }} / {{ item.target }}
									</span>
									<span
										class="shrink-0 text-white/30 tabular-nums">
										{{ item.cards }} 张
									</span>
									<span class="ml-auto flex shrink-0 items-center gap-1">
										<span
											v-for="no in item.objectives"
											:key="no"
											class="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-white/45 tabular-nums">
											#{{ no }}
										</span>
										<span
											v-if="detailOfRecord(item)"
											class="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-white/45">
											复盘
										</span>
									</span>
								</button>
							</li>
						</ul>

						<p
							v-else
							class="py-7 text-center text-[11.5px] text-white/25">
							还没有对局记录，建完一座城市会出现在这里。
						</p>
					</div>
				</GameIntro>

				<section v-else class="relative">
					<SprawlIndex @exit="exit" />
				</section>
			</main>
		</div>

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
							<h2 class="text-[15px] font-semibold text-white">本局复盘</h2>
							<p class="mt-1 text-[11px] text-white/35">
								{{ formatTime(review.time) }} · {{ review.cards }}
								张卡
							</p>
						</div>
						<span
							class="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold"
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
						<p v-else class="py-3 text-center text-[11px] text-white/30">
							这条记录产生于旧版本，没有保存分数明细。
						</p>
					</div>

					<div class="mt-4 flex justify-end">
						<button
							type="button"
							class="rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-[11.5px] text-white/60 hover:text-white"
							@click="review = null">
							关闭
						</button>
					</div>
				</div>
			</div>
		</Teleport>
	</div>
</template>
