<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import ChromaGrid from "@/components/ChromaGrid.vue";
import CloudPanel from "@/cloud/cloud-panel.vue";
import { useCloudSave } from "@/cloud/store";
import { habitGame } from "@/habits/data/habitData";
import { ironHelmGame } from "@/ironhelm/data/ironhelmGame";
import { mintworksGame } from "@/mintworks/data/mintworksGame";
import { palmGame } from "@/palm/data/palmGame";
import { regicideGame } from "@/regicide/data/regicideGame";
import { sprawlGame } from "@/sprawl/data/sprawlGame";
import { strongGame } from "@/strong/data/strongGame";

interface GameItem {
	image: string;
	title: string;
	subtitle: string;
	tags?: string[];
	status?: string;
	cta?: string;
	borderColor?: string;
	gradient?: string;
	/** Internal route path. Items without a path are shown as unavailable. */
	url?: string;
}

const router = useRouter();

const games: GameItem[] = [
	{
		image: habitGame.cover,
		title: habitGame.name,
		subtitle: habitGame.tagline,
		tags: habitGame.tags,
		status: habitGame.status,
		cta: "开始游戏",
		borderColor: habitGame.accent,
		gradient: habitGame.gradient,
		url: "/habit",
	},
	{
		image: palmGame.cover,
		title: palmGame.name,
		subtitle: palmGame.tagline,
		tags: palmGame.tags,
		status: palmGame.status,
		cta: "开始游戏",
		borderColor: palmGame.accent,
		gradient: palmGame.gradient,
		url: "/palm",
	},
	{
		image: regicideGame.cover,
		title: regicideGame.name,
		subtitle: regicideGame.tagline,
		tags: regicideGame.tags,
		status: regicideGame.status,
		cta: "开始游戏",
		borderColor: regicideGame.accent,
		gradient: regicideGame.gradient,
		url: "/regicide",
	},
	{
		image: sprawlGame.cover,
		title: sprawlGame.name,
		subtitle: sprawlGame.tagline,
		tags: sprawlGame.tags,
		status: sprawlGame.status,
		cta: "开始游戏",
		borderColor: sprawlGame.accent,
		gradient: sprawlGame.gradient,
		url: "/sprawl",
	},
	{
		image: mintworksGame.cover,
		title: mintworksGame.name,
		subtitle: mintworksGame.tagline,
		tags: mintworksGame.tags,
		status: mintworksGame.status,
		cta: "开始游戏",
		borderColor: mintworksGame.accent,
		gradient: mintworksGame.gradient,
		url: "/mintworks",
	},
	{
		image: strongGame.cover,
		title: strongGame.name,
		subtitle: strongGame.tagline,
		tags: strongGame.tags,
		status: strongGame.status,
		cta: "开始游戏",
		borderColor: strongGame.accent,
		gradient: strongGame.gradient,
		url: "/strong",
	},
	{
		image: ironHelmGame.cover,
		title: ironHelmGame.name,
		subtitle: ironHelmGame.tagline,
		tags: ironHelmGame.tags,
		status: ironHelmGame.status,
		cta: "开始游戏",
		borderColor: ironHelmGame.accent,
		gradient: ironHelmGame.gradient,
		url: "/ironhelm",
	},
];

const playableCount = computed(
	() => games.filter((game) => game.url?.startsWith("/")).length,
);

const openGame = (item: GameItem) => {
	if (item.url?.startsWith("/")) router.push(item.url);
};

/* ---------- 云存档 / 账号 ---------- */

const cloud = useCloudSave();
const cloudShow = ref(false);

// 进首页就先拉一次云端，登录状态与存档在进入游戏前就已同步好
onMounted(() => void cloud.ready());

const cloudDotClass = computed(() => {
	if (!cloud.loggedIn) return "bg-white/30";
	if (cloud.status === "error") return "bg-rose-400";
	if (cloud.status === "syncing") return "bg-amber-300";
	if (cloud.dirty) return "bg-amber-300";
	return "bg-emerald-400";
});
</script>

<template>
	<div class="relative min-h-dvh overflow-hidden">
		<div class="page-backdrop" aria-hidden="true" />

		<div class="relative flex min-h-dvh flex-col">
			<header
				class="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 py-6 sm:px-6 sm:py-7">
				<div class="flex items-center gap-3">
					<span
						class="grid h-10 w-10 place-items-center rounded-2xl border border-brass-400/30 bg-gradient-to-b from-brass-300/[0.16] to-brass-500/[0.04] text-brass-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_10px_24px_-14px_rgba(220,181,107,0.55)]"
						aria-hidden="true">
						<svg
							viewBox="0 0 24 24"
							class="h-[18px] w-[18px]"
							fill="none"
							stroke="currentColor"
							stroke-width="1.6"
							stroke-linejoin="round">
							<rect x="4" y="4" width="16" height="16" rx="3.5" />
							<circle cx="9" cy="9" r="1" fill="currentColor" stroke="none" />
							<circle cx="15" cy="9" r="1" fill="currentColor" stroke="none" />
							<circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
							<circle cx="9" cy="15" r="1" fill="currentColor" stroke="none" />
							<circle cx="15" cy="15" r="1" fill="currentColor" stroke="none" />
						</svg>
					</span>
					<div class="leading-tight">
						<h1
							class="font-display text-[17px] font-semibold tracking-[-0.01em] text-bone">
							游戏广场
						</h1>
						<p class="eyebrow mt-1 text-bone/35">Tabletop Archive</p>
					</div>
				</div>

				<div class="flex items-center gap-2">
					<button
						type="button"
						class="press flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-line bg-white/[0.03] px-3.5 py-1.5 text-[12.5px] whitespace-nowrap text-bone/60 hover:border-line-strong hover:bg-white/[0.06] hover:text-bone focus-visible:ring-2 focus-visible:ring-brass-300/50 focus-visible:outline-none"
						title="我的数据统计与游戏记录"
						@click="router.push('/me')">
						<svg
							viewBox="0 0 24 24"
							class="h-3.5 w-3.5"
							fill="none"
							stroke="currentColor"
							stroke-width="1.7"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true">
							<circle cx="12" cy="8" r="3.4" />
							<path d="M5 19.5c1.4-3.2 4-4.8 7-4.8s5.6 1.6 7 4.8" />
						</svg>
						我的
					</button>
					<button
						type="button"
						class="press flex shrink-0 cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 text-[12.5px] whitespace-nowrap focus-visible:ring-2 focus-visible:ring-brass-300/50 focus-visible:outline-none"
						:class="
							cloud.loggedIn
								? 'border-emerald-400/30 bg-emerald-400/[0.07] text-emerald-100/85 hover:border-emerald-400/55'
								: 'border-line bg-white/[0.03] text-bone/60 hover:border-line-strong hover:bg-white/[0.06] hover:text-bone'
						"
						:title="
							cloud.loggedIn
								? `云存档：${cloud.username}${cloud.status === 'error' ? '（同步失败）' : cloud.dirty ? '（待上传）' : ''}`
								: '登录后把存档、游戏记录与设置同步到云端'
						"
						@click="cloudShow = true">
						<span
							aria-hidden="true"
							class="h-1.5 w-1.5 rounded-full"
							:class="cloudDotClass" />
						<span class="max-w-[9rem] truncate">
							{{
								cloud.loggedIn
									? `您好，${cloud.username}`
									: "登录"
							}}
						</span>
					</button>
				</div>
			</header>

			<main
				class="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-5 pb-14 sm:px-6">
				<section
					class="mx-auto mt-4 mb-10 flex max-w-3xl flex-col items-center text-center sm:mt-8 sm:mb-12">
					<p class="eyebrow rise-in flex items-center gap-3 text-brass-300/80">
						<span class="hairline h-px w-8 rotate-180" aria-hidden="true" />
						Nocturne Tabletop
						<span class="hairline h-px w-8" aria-hidden="true" />
					</p>
					<h2
						class="rise-in font-display mt-5 text-[2rem] leading-[1.2] font-semibold tracking-[-0.03em] text-balance text-bone sm:text-[3.05rem] sm:leading-[1.12]"
						style="animation-delay: 60ms">
						挑一个游戏，<br class="hidden sm:block" />立刻<span
							class="relative inline-block text-brass-300"
							>欢度美妙时光<span
								class="absolute inset-x-0 -bottom-0.5 h-px bg-gradient-to-r from-transparent via-brass-400/80 to-transparent"
								aria-hidden="true" /></span
						>。
					</h2>
					<p
						class="rise-in mt-5 max-w-xl text-[14px] leading-7 text-bone/45"
						style="animation-delay: 120ms">
						{{ playableCount }} 款单人桌游，点开即玩。每一局都会留下记录，随时可以逐步回放。
					</p>
					<div
						class="rise-in eyebrow mt-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-bone/35"
						style="animation-delay: 180ms">
						<span>单人</span>
						<span class="h-3 w-px bg-line-strong" aria-hidden="true" />
						<span>离线可玩</span>
						<span class="h-3 w-px bg-line-strong" aria-hidden="true" />
						<span>逐步回放</span>
						<span class="h-3 w-px bg-line-strong" aria-hidden="true" />
						<span>云存档</span>
					</div>
				</section>

				<div class="relative mx-auto w-full max-w-5xl">
					<div class="mb-4 flex items-center gap-4">
						<span class="eyebrow shrink-0 text-bone/40">Index · 游戏目录</span>
						<span class="hairline flex-1" aria-hidden="true" />
						<span class="eyebrow shrink-0 text-bone/30 tabular-nums">
							01 — {{ String(games.length).padStart(2, "0") }}
						</span>
					</div>
					<ChromaGrid
						:items="games"
						:radius="320"
						:damping="0.45"
						:fade-out="0.6"
						ease="power3.out"
						@select="openGame" />
				</div>
			</main>
		</div>

		<CloudPanel v-model:show="cloudShow" />
	</div>
</template>
