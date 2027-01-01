<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from "vue";
import { useRouter } from "vue-router";
import BugPanel from "@/cloud/bug-panel.vue";
import CloudPanel from "@/cloud/cloud-panel.vue";
import { useCloudSave } from "@/cloud/store";
import { habitGame } from "@/habits/data/habitData";
import { ironHelmGame } from "@/ironhelm/data/ironhelmGame";
import { marvelGame } from "@/marvel/data/marvelGame";
import { mintworksGame } from "@/mintworks/data/mintworksGame";
import { palmGame } from "@/palm/data/palmGame";
import { regicideGame } from "@/regicide/data/regicideGame";
import { resistGame } from "@/resist/data/resistGame";
import { sprawlGame } from "@/sprawl/data/sprawlGame";
import { strongGame } from "@/strong/data/strongGame";

interface GameItem {
	image: string;
	title: string;
	subtitle: string;
	tags?: string[];
	status?: string;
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
		url: "/habit",
	},
	{
		image: palmGame.cover,
		title: palmGame.name,
		subtitle: palmGame.tagline,
		tags: palmGame.tags,
		status: palmGame.status,
		url: "/palm",
	},
	{
		image: regicideGame.cover,
		title: regicideGame.name,
		subtitle: regicideGame.tagline,
		tags: regicideGame.tags,
		status: regicideGame.status,
		url: "/regicide",
	},
	{
		image: sprawlGame.cover,
		title: sprawlGame.name,
		subtitle: sprawlGame.tagline,
		tags: sprawlGame.tags,
		status: sprawlGame.status,
		url: "/sprawl",
	},
	{
		image: mintworksGame.cover,
		title: mintworksGame.name,
		subtitle: mintworksGame.tagline,
		tags: mintworksGame.tags,
		status: mintworksGame.status,
		url: "/mintworks",
	},
	{
		image: strongGame.cover,
		title: strongGame.name,
		subtitle: strongGame.tagline,
		tags: strongGame.tags,
		status: strongGame.status,
		url: "/strong",
	},
	{
		image: ironHelmGame.cover,
		title: ironHelmGame.name,
		subtitle: ironHelmGame.tagline,
		tags: ironHelmGame.tags,
		status: ironHelmGame.status,
		url: "/ironhelm",
	},
	{
		image: marvelGame.cover,
		title: marvelGame.name,
		subtitle: marvelGame.tagline,
		tags: marvelGame.tags,
		status: marvelGame.status,
		url: "/marvel",
	},
	{
		image: resistGame.cover,
		title: resistGame.name,
		subtitle: resistGame.tagline,
		tags: resistGame.tags,
		status: resistGame.status,
		url: "/resist",
	},
];

const playableCount = computed(
	() => games.filter((game) => game.url?.startsWith("/")).length,
);

/* ---------- 封面舞台：列表里指向哪一款，左侧就立起哪一盒 ---------- */

const selected = ref(0);
const selectedGame = computed(() => games[selected.value] ?? games[0]!);

function select(index: number) {
	selected.value = index;
}

const openGame = (item: GameItem) => {
	if (item.url?.startsWith("/")) void router.push(item.url);
};

/* ---------- 入场：滚动到哪，段落就在哪出现 ---------- */

const rootRef = useTemplateRef<HTMLElement>("rootRef");
let observer: IntersectionObserver | undefined;

onMounted(() => {
	const root = rootRef.value;
	if (!root) return;
	const targets = Array.from(
		root.querySelectorAll<HTMLElement>("[data-reveal]"),
	);
	const reduce = window.matchMedia(
		"(prefers-reduced-motion: reduce)",
	).matches;

	if (reduce || !("IntersectionObserver" in window)) {
		targets.forEach((el) => el.classList.add("is-in"));
		return;
	}

	root.classList.add("reveal-ready");
	observer = new IntersectionObserver(
		(entries) => {
			for (const entry of entries) {
				if (!entry.isIntersecting) continue;
				entry.target.classList.add("is-in");
				observer?.unobserve(entry.target);
			}
		},
		{ rootMargin: "0px 0px -6% 0px", threshold: 0.06 },
	);
	targets.forEach((el) => observer?.observe(el));
});

onBeforeUnmount(() => {
	observer?.disconnect();
	observer = undefined;
});

/* ---------- 云存档 / 账号 ---------- */

const cloud = useCloudSave();
const cloudShow = ref(false);
const bugShow = ref(false);

onMounted(() => void cloud.ready());

const cloudDotClass = computed(() => {
	if (!cloud.loggedIn) return "bg-white/30";
	if (cloud.status === "error") return "bg-rose-400";
	if (cloud.status === "syncing" || cloud.dirty) return "bg-amber-300";
	return "bg-emerald-400";
});
</script>

<template>
	<div ref="rootRef" class="home">
		<div class="split">
			<!-- 左半屏：黄铜灯下立着一盒正在选中的桌游，滚动时不动 -->
			<aside class="stage" aria-label="当前选中的桌游封面">
				<div class="stage-inner">
					<div class="stage-covers">
						<img
							v-for="(game, i) in games"
							:key="game.title"
							:src="game.image"
							:alt="`${game.title} 封面`"
							class="stage-cover"
							:class="{ 'is-active': i === selected }"
							:aria-hidden="i !== selected"
							decoding="async"
							width="640"
							height="640" />
					</div>
					<p class="stage-caption" aria-live="polite">
						<span class="stage-name"
							>《{{ selectedGame.title }}》</span
						>
						<span class="stage-sep" aria-hidden="true">·</span>
						<span>{{ selectedGame.status ?? "已上线" }}</span>
					</p>
				</div>
			</aside>

			<!-- 右半屏：一条安静的文字栏 -->
			<main class="read">
				<header class="top">
					<RouterLink to="/" class="brand">游戏广场</RouterLink>
					<nav class="top-nav" aria-label="账户">
						<RouterLink to="/me" class="nav-link">我的</RouterLink>
						<button
							type="button"
							class="nav-link nav-button"
							title="提交 Bug 反馈；管理员可查看与清除"
							@click="bugShow = true">
							Bug反馈
						</button>
						<button
							type="button"
							class="nav-link nav-button"
							:title="
								cloud.loggedIn
									? `云存档：${cloud.username}`
									: '登录后把存档、游戏记录与设置同步到云端'
							"
							@click="cloudShow = true">
							<span
								class="dot"
								:class="cloudDotClass"
								aria-hidden="true" />
							{{ cloud.loggedIn ? cloud.username : "登录" }}
						</button>
					</nav>
				</header>

				<section class="hero">
					<h1 class="hero-title" data-reveal>
						挑一个游戏，<br />立刻欢度美妙时光。
					</h1>
				</section>

				<section class="index" aria-labelledby="index-title">
					<div class="section-head" data-reveal>
						<h2 id="index-title" class="section-title">全部桌游</h2>
						<p class="section-note">
							共 {{ games.length }} 款，全部可离线游玩。
						</p>
					</div>

					<ul class="list">
						<li
							v-for="(game, i) in games"
							:key="game.title"
							data-reveal
							:style="{ '--d': `${40 + i * 45}ms` }">
							<a
								:href="game.url"
								class="row"
								:class="{ 'is-active': i === selected }"
								@mouseenter="select(i)"
								@focus="select(i)"
								@click.prevent="openGame(game)">
								<img
									:src="game.image"
									alt=""
									class="row-thumb"
									width="64"
									height="64"
									loading="lazy"
									decoding="async" />
								<span class="row-main">
									<span class="row-title">{{
										game.title
									}}</span>
									<span class="row-sub">{{
										game.subtitle
									}}</span>
									<span
										v-if="game.tags?.length"
										class="row-tags">
										{{ game.tags.join(" · ") }}
									</span>
								</span>
								<span class="row-side">
									<span class="row-status">
										<span
											class="row-status-dot"
											aria-hidden="true" />
										{{ game.status }}
									</span>
									<span class="row-go" aria-hidden="true"
										>→</span
									>
								</span>
							</a>
						</li>
					</ul>
				</section>
			</main>
		</div>

		<CloudPanel v-model:show="cloudShow" />
		<BugPanel v-model:show="bugShow" @request-login="cloudShow = true" />
	</div>
</template>

<style scoped>
.home {
	--ink: #07080a;
	--field: #0d0f14;
	--tone: #15181f;
	--bone: #f2efe7;
	--soft: rgb(242 239 231 / 0.7);
	--mute: rgb(242 239 231 / 0.56);
	--brass: #dcb56b;
	--brass-hi: #eed08f;
	--ease: cubic-bezier(0.22, 0.8, 0.24, 1);

	min-height: 100dvh;
	background: var(--ink);
	color: var(--bone);
	font-family: var(--font-display);
}

.split {
	display: grid;
	grid-template-columns: minmax(0, 1fr);
}

/* ---------- 左半屏：封面舞台 ---------- */

.stage {
	background: var(--field);
	padding: 36px 20px 30px;
}

.stage-inner {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 18px;
	max-width: 480px;
	margin: 0 auto;
}

.stage-covers {
	position: relative;
	width: min(68vw, 420px);
	aspect-ratio: 1 / 1;
}

.stage-cover {
	position: absolute;
	inset: 0;
	width: 100%;
	height: 100%;
	object-fit: cover;
	opacity: 0;
	transform: scale(1.02);
	transition:
		opacity 0.9s ease,
		transform 0.9s var(--ease);
	pointer-events: none;
}

.stage-cover.is-active {
	opacity: 1;
	transform: scale(1);
}

.stage-caption {
	margin: 0;
	font-size: calc(14px * var(--ui-fs));
	letter-spacing: 0.01em;
	color: var(--soft);
	text-align: center;
}

.stage-name {
	color: var(--bone);
	font-weight: 600;
}

.stage-sep {
	margin: 0 6px;
	color: var(--mute);
}

.stage-note {
	display: none;
	margin: 0;
	font-size: calc(14px * var(--ui-fs));
	line-height: 1.6;
	color: var(--mute);
	text-align: center;
	max-width: 30ch;
	text-wrap: balance;
}

/* ---------- 右半屏：文字栏 ---------- */

.read {
	min-width: 0;
	padding: 22px 20px 56px;
}

.top {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 16px;
}

.brand {
	color: var(--bone);
	font-size: 22px;
	font-weight: 650;
	letter-spacing: 0.01em;
	text-decoration: none;
}

.top-nav {
	display: flex;
	align-items: center;
	gap: 22px;
}

.nav-link {
	display: inline-flex;
	align-items: center;
	gap: 7px;
	color: var(--soft);
	font-size: calc(14px * var(--ui-fs));
	text-decoration: none;
	transition: color 0.2s ease;
}

.nav-link:hover {
	color: var(--bone);
}

.nav-button {
	padding: 0;
	border: 0;
	background: none;
	cursor: pointer;
	font: inherit;
	font-size: calc(14px * var(--ui-fs));
}

.dot {
	width: 6px;
	height: 6px;
	border-radius: 999px;
}

.hero {
	padding-top: 64px;
}

.hero-title {
	margin: 0;
	font-size: clamp(2.25rem, 9.3vw, 3.4rem);
	line-height: 1.12;
	font-weight: 700;
	letter-spacing: -0.028em;
	color: var(--bone);
}

.hero-lead {
	margin: 22px 0 0;
	max-width: 34ch;
	font-size: calc(17px * var(--ui-fs));
	line-height: 1.75;
	color: var(--soft);
	text-wrap: balance;
}

.hero-actions {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 14px 26px;
	margin-top: 30px;
}

.btn-solid {
	display: inline-flex;
	align-items: center;
	gap: 10px;
	min-height: 50px;
	padding: 12px 22px;
	border: 0;
	background: var(--brass);
	color: #14110a;
	font: inherit;
	font-size: calc(17px * var(--ui-fs));
	font-weight: 650;
	letter-spacing: 0.01em;
	cursor: pointer;
	transition:
		background-color 0.2s ease,
		transform 0.16s var(--ease);
}

.btn-solid:hover {
	background: var(--brass-hi);
}

.btn-solid:active {
	transform: scale(0.97);
}

.btn-solid span {
	transition: transform 0.25s var(--ease);
}

.btn-solid:hover span {
	transform: translateX(3px);
}

.text-link {
	color: var(--soft);
	font-size: calc(14px * var(--ui-fs));
	text-decoration: none;
	transition: color 0.2s ease;
}

.text-link:hover {
	color: var(--bone);
	text-decoration: underline;
	text-underline-offset: 4px;
}

.section-head {
	display: flex;
	align-items: baseline;
	justify-content: space-between;
	gap: 12px 24px;
	flex-wrap: wrap;
}

.section-title {
	margin: 0;
	font-size: 32px;
	line-height: 1.2;
	font-weight: 650;
	letter-spacing: -0.015em;
	color: var(--bone);
}

.section-note {
	margin: 0;
	font-size: calc(14px * var(--ui-fs));
	color: var(--mute);
}

.index {
	padding-top: 76px;
}

.list {
	margin: 26px 0 0;
	padding: 0;
	list-style: none;
	display: flex;
	flex-direction: column;
	gap: 2px;
}

.row {
	display: grid;
	grid-template-columns: 64px minmax(0, 1fr) auto;
	align-items: center;
	gap: 18px;
	padding: 14px 16px;
	color: inherit;
	text-decoration: none;
	background: transparent;
	transition: background-color 0.28s ease;
}

.row.is-active {
	background: var(--tone);
}

.row-thumb {
	display: block;
	width: 64px;
	height: 64px;
	object-fit: cover;
}

.row-main {
	display: flex;
	flex-direction: column;
	gap: 3px;
	min-width: 0;
}

.row-title {
	font-size: 22px;
	line-height: 1.25;
	font-weight: 650;
	letter-spacing: -0.01em;
	color: var(--bone);
}

.row-sub {
	font-size: calc(14px * var(--ui-fs));
	line-height: 1.55;
	color: var(--soft);
	display: -webkit-box;
	-webkit-line-clamp: 1;
	-webkit-box-orient: vertical;
	overflow: hidden;
}

.row-tags {
	font-size: calc(14px * var(--ui-fs));
	line-height: 1.5;
	color: var(--mute);
}

.row-side {
	display: flex;
	flex-direction: column;
	align-items: flex-end;
	gap: 8px;
	padding-left: 4px;
}

.row-status {
	display: inline-flex;
	align-items: center;
	gap: 6px;
	font-size: calc(14px * var(--ui-fs));
	white-space: nowrap;
	color: var(--soft);
}

.row-status-dot {
	width: 6px;
	height: 6px;
	background: var(--brass);
}

.row-go {
	font-size: 18px;
	color: var(--mute);
	opacity: 0;
	transform: translateX(-4px);
	transition:
		opacity 0.25s ease,
		transform 0.25s var(--ease);
}

.row.is-active .row-go {
	opacity: 1;
	transform: none;
	color: var(--brass);
}

/* ---------- 焦点与入场 ---------- */

.home a:focus-visible,
.home button:focus-visible {
	outline: 2px solid var(--brass-hi);
	outline-offset: 3px;
}

.reveal-ready [data-reveal] {
	opacity: 0;
	transform: translateY(20px);
	transition:
		opacity 0.7s var(--ease),
		transform 0.7s var(--ease);
	transition-delay: var(--d, 0ms);
}

.reveal-ready [data-reveal].is-in {
	opacity: 1;
	transform: none;
}

/* ---------- 手机：列表行给文字让出空间，状态让位给封面与简介 ---------- */

@media (max-width: 639px) {
	.row {
		grid-template-columns: 56px minmax(0, 1fr) auto;
		gap: 14px;
		padding: 12px 12px;
	}

	.row-thumb {
		width: 56px;
		height: 56px;
	}

	.row-status {
		display: none;
	}

	.row-go {
		opacity: 1;
		transform: none;
	}

	.row.is-active .row-go {
		color: var(--brass);
	}
}

/* ---------- 平板 / 桌面：左右分屏，左侧钉住 ---------- */

@media (min-width: 1024px) {
	.split {
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
	}

	.stage {
		position: sticky;
		top: 0;
		height: 100svh;
		padding: 0 48px;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.stage-inner {
		gap: 22px;
		max-width: none;
		width: 100%;
	}

	.stage-covers {
		width: min(64%, 400px);
	}

	.stage-caption {
		font-size: calc(14px * var(--ui-fs));
	}

	.stage-note {
		display: block;
	}

	.read {
		padding: 40px 40px 88px;
	}

	.hero {
		padding-top: 96px;
	}

	.hero-title {
		font-size: clamp(2.3rem, 4.6vw, 4.2rem);
	}

	.index {
		padding-top: 110px;
	}
}

@media (min-width: 1440px) {
	.stage {
		padding: 0 64px;
	}

	.stage-covers {
		width: 420px;
	}

	.read {
		padding: 44px 56px 96px;
	}
}

@media (prefers-reduced-motion: reduce) {
	.stage-cover,
	.row,
	.row-go,
	.btn-solid,
	.btn-solid span {
		transition: none;
	}

	.reveal-ready [data-reveal] {
		opacity: 1;
		transform: none;
		transition: none;
	}
}
</style>
