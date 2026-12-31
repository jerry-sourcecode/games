<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import BackHome from "@/components/BackHome.vue";
import { formatDateTime } from "@/utils/utils";
import { deleteRecordFlow } from "@/utils/recordActions";
import {
	hoverPreviewEnabled,
	setHoverPreviewEnabled,
} from "@/utils/hoverPreview";
import { useFontScale } from "@/utils/fontScale";
import {
	showFontScaleButton,
	setShowFontScaleButton,
	showRulesButton,
	setShowRulesButton,
} from "@/utils/uiPrefs";
import { useHabitsRecord } from "@/habits/data/gameRecord";
import { usePalmRecord, type PalmGrade } from "@/palm/data/palmRecord";
import { useRegicideRecord } from "@/regicide/data/regicideRecord";
import { useSprawlRecord } from "@/sprawl/data/sprawlRecord";
import { useMintRecord } from "@/mintworks/data/record";
import { useIronHelmRecord } from "@/ironhelm/data/record";
import { useStrongRecord } from "@/strong/data/strongRecord";
import { useTmbRecord } from "@/strong/tmb/data/record";
import { useTgtRecord } from "@/strong/tgt/data/record";
import { useMarvelRecord } from "@/marvel/data/record";
import {
	useResistRecord,
	type ResistRecord,
} from "@/resist/data/record";
import { SCENARIO_BY_ID } from "@/resist/data/scenarios";

const router = useRouter();

const habitStore = useHabitsRecord();
const palmStore = usePalmRecord();
const regicideStore = useRegicideRecord();
const sprawlStore = useSprawlRecord();
const mintStore = useMintRecord();
const ironStore = useIronHelmRecord();
const strongStore = useStrongRecord();
const tmbStore = useTmbRecord();
const tgtStore = useTgtRecord();
const marvelStore = useMarvelRecord();
const resistStore = useResistRecord();

/** 一条可在「我的」里展示的战绩（时间倒序） */
interface MeRecord {
	key: string;
	time: number;
	/** true 胜 / false 负 / null 无胜负判定（如棕榈岛按分数评价） */
	win: boolean | null;
	title: string;
	detail: string;
	hasReplay: boolean;
	/** 回放定位键（缺省用 time）；新增游戏优先传记录 id */
	replayKey?: string;
	/** 打开删除确认：可选仅删回放，或删除整条记录 */
	onDelete: () => Promise<boolean>;
}

interface MeGame {
	id: string;
	name: string;
	route: string;
	accent: string;
	played: number;
	wins: number;
	/** 计入胜率分母的局数（排除无胜负判定 / 平局等） */
	judged: number;
	winRate: number | null;
	/** 胜率之外补充展示的一句话统计 */
	extra: string;
	records: MeRecord[];
}

function rate(wins: number, judged: number): number | null {
	return judged > 0 ? Math.round((wins / judged) * 100) : null;
}

const GRADE_ORDER: Record<PalmGrade, number> = {
	S: 5,
	A: 4,
	B: 3,
	C: 2,
	D: 1,
	"—": 0,
};

/* ---------- 各游戏统计 ---------- */

const habitGame = computed<MeGame>(() => {
	const rows = [...habitStore.result]
		.sort((a, b) => b.time - a.time)
		.map((item, index): MeRecord => {
			const win =
				item.result === "win"
					? true
					: item.result === "lose"
						? false
						: null;
			return {
				key: `habit-${item.time}-${index}`,
				time: item.time,
				win,
				title:
					item.result === "win"
						? "胜利"
						: item.result === "lose"
							? "失败"
							: "平局",
				detail: `第 ${item.round} 轮${
					item.skills?.length
						? ` · ${item.skills
								.map((skill) => `${skill.name} ${"I".repeat(skill.level)}`)
								.join(" · ")}`
						: ""
				}`,
				hasReplay: false,
				onDelete: () =>
					deleteRecordFlow(
						habitStore.result,
						item,
						"习惯",
						`${item.result === "win" ? "胜利" : item.result === "lose" ? "失败" : "平局"} · ${formatDateTime(item.time)}`,
					),
			};
		});
	const judged = rows.filter((item) => item.win !== null);
	const wins = judged.filter((item) => item.win).length;
	return {
		id: "habit",
		name: "习惯",
		route: "/habit",
		accent: "#34d399",
		played: rows.length,
		wins,
		judged: judged.length,
		winRate: rate(wins, judged.length),
		extra: rows.length ? `最近一局：${rows[0]!.title}` : "",
		records: rows,
	};
});

const palmGame = computed<MeGame>(() => {
	const rows = [...palmStore.records]
		.sort((a, b) => b.time - a.time)
		.map((item, index): MeRecord => ({
			key: `palm-${item.time}-${index}`,
			time: item.time,
			win: null,
			title: `${item.score} 分 · 评价 ${item.grade}`,
			detail: `${item.turns} 回合 · 升级 ${item.upgrades} 次`,
			hasReplay: Boolean(item.replayV2 || item.replay),
			onDelete: () =>
				deleteRecordFlow(
					palmStore.records,
					item,
					"棕榈岛",
					`${item.score} 分 · 评价 ${item.grade} · ${formatDateTime(item.time)}`,
				),
		}));
	const total = rows.length;
	const avg = total
		? Math.round(
				(palmStore.records.reduce((sum, item) => sum + item.score, 0) /
					total) *
					10,
			) / 10
		: 0;
	const best = palmStore.records.reduce<PalmGrade>(
		(bestGrade, item) =>
			GRADE_ORDER[item.grade] > GRADE_ORDER[bestGrade] ? item.grade : bestGrade,
		"—",
	);
	return {
		id: "palm",
		name: "棕榈岛",
		route: "/palm",
		accent: "#38bdf8",
		played: rows.length,
		wins: 0,
		judged: 0,
		winRate: null,
		extra: total ? `平均 ${avg} 分 · 最高评价 ${best}` : "",
		records: rows,
	};
});

const regicideGame = computed<MeGame>(() => {
	const rows = [...regicideStore.records]
		.sort((a, b) => b.time - a.time)
		.map((item, index): MeRecord => ({
			key: `regicide-${item.id}-${index}`,
			time: item.time,
			win: item.result === "won",
			title:
				item.result === "won"
					? `胜利 · ${
							item.grade === "gold"
								? "金牌"
								: item.grade === "silver"
									? "银牌"
									: "铜牌"
						}`
					: `失败 · 止步 ${item.boss}`,
			detail: `击败 ${item.defeated}/12 · ${item.turns} 回合${
				item.converted ? ` · 感化 ${item.converted}` : ""
			}`,
			hasReplay: Boolean(item.replayV2 || item.log?.length),
			onDelete: () =>
				deleteRecordFlow(
					regicideStore.records,
					item,
					"弑君",
					`${item.result === "won" ? "胜利" : `失败 · 止步 ${item.boss}`} · ${formatDateTime(item.time)}`,
				),
		}));
	const wins = rows.filter((item) => item.win).length;
	return {
		id: "regicide",
		name: "弑君",
		route: "/regicide",
		accent: "#a78bfa",
		played: rows.length,
		wins,
		judged: rows.length,
		winRate: rate(wins, rows.length),
		extra: rows.length
			? `最远击败 ${Math.max(...regicideStore.records.map((item) => item.defeated))}/12`
			: "",
		records: rows,
	};
});

const sprawlGame = computed<MeGame>(() => {
	const rows = [...sprawlStore.records]
		.sort((a, b) => b.time - a.time)
		.map((item, index): MeRecord => ({
			key: `sprawl-${item.time}-${index}`,
			time: item.time,
			win: item.win,
			title: `${item.total} / ${item.target} 分 · ${item.win ? "达成目标" : "未达标"}`,
			detail: `${item.cards} 张卡${
				item.beachName ? ` · 海滩` : ""
			}${item.czName ? ` · 施工区域` : ""}${item.monsterDetail ? " · 破坏王" : ""}`,
			hasReplay: Boolean(item.replayV2),
			onDelete: () =>
				deleteRecordFlow(
					sprawlStore.records,
					item,
					"无限都市",
					`${item.total} / ${item.target} 分 · ${formatDateTime(item.time)}`,
				),
		}));
	const wins = rows.filter((item) => item.win).length;
	return {
		id: "sprawl",
		name: "无限都市",
		route: "/sprawl",
		accent: "#fbbf24",
		played: rows.length,
		wins,
		judged: rows.length,
		winRate: rate(wins, rows.length),
		extra: rows.length
			? `最高 ${Math.max(...sprawlStore.records.map((item) => item.total))} 分`
			: "",
		records: rows,
	};
});

const mintGame = computed<MeGame>(() => {
	const rows = [...mintStore.records]
		.sort((a, b) => b.time - a.time)
		.map((item, index): MeRecord => ({
			key: `mint-${item.id}-${index}`,
			time: item.time,
			win: item.result === "win",
			title: `${
				item.result === "win"
					? "胜利"
					: item.result === "lose"
						? "失败"
						: "平局"
			} · ${item.playerScore} : ${item.aiScore}`,
			detail: `${item.aiName} · ${item.rounds} 轮 · 建筑 ${item.playerBuildings} : ${item.aiBuildings}`,
			hasReplay: Boolean(item.replayV2 || item.log?.length),
			onDelete: () =>
				deleteRecordFlow(
					mintStore.records,
					item,
					"薄荷工厂",
					`${item.playerScore} : ${item.aiScore} · ${formatDateTime(item.time)}`,
				),
		}));
	const wins = rows.filter((item) => item.win).length;
	return {
		id: "mintworks",
		name: "薄荷工厂",
		route: "/mintworks",
		accent: "#34d399",
		played: rows.length,
		wins,
		judged: rows.length,
		winRate: rate(wins, rows.length),
		extra: rows.length
			? `最高 ${Math.max(...mintStore.records.map((item) => item.playerScore))} 分`
			: "",
		records: rows,
	};
});

const strongGame = computed<MeGame>(() => {
	const solar: MeRecord[] = strongStore.records.map((item, index) => ({
		key: `solar-${item.time}-${index}`,
		time: item.time,
		win: item.win,
		title: `${item.win ? "胜利" : "失败"} · ${item.hero} 对阵 ${item.boss}`,
		detail: `太阳哨兵 · ${item.rounds} 轮 · 击败 ${item.kills}${
			item.level ? ` · 等级 ${item.level}` : ""
		}${item.task ? ` · 任务：${item.task}` : ""}`,
		hasReplay: Boolean(item.replayV2),
		onDelete: () =>
			deleteRecordFlow(
				strongStore.records,
				item,
				"20 强 · 太阳哨兵",
				`${item.hero} 对阵 ${item.boss} · ${formatDateTime(item.time)}`,
			),
	}));
	const tmb: MeRecord[] = tmbStore.records.map((item, index) => ({
		key: `tmb-${item.time}-${index}`,
		time: item.time,
		win: item.win,
		title: `${item.win ? "胜利" : "失败"} · ${item.hero} 对阵 ${item.dictator}`,
		detail: `骸骨险境 · ${item.days} 天 · 击败 ${item.kills} · 独裁者遭遇 ${item.dictatorEncounters}${
			item.level ? ` · 等级 ${item.level}` : ""
		}`,
		hasReplay: Boolean(item.replayV2),
		onDelete: () =>
			deleteRecordFlow(
				tmbStore.records,
				item,
				"20 强 · 骸骨险境",
				`${item.hero} 对阵 ${item.dictator} · ${formatDateTime(item.time)}`,
			),
	}));
	const tgt: MeRecord[] = tgtStore.records.map((item, index) => ({
		key: `tgt-${item.time}-${index}`,
		time: item.time,
		win: item.win,
		title: `${item.win ? "胜利" : "失败"} · ${item.hero} 对阵 ${item.scion}`,
		detail: `崇高胜利 · ${item.rounds} 轮 · 击败 ${item.kills} · 竞争者 ${item.primus}/3${
			item.rank ? ` · Rank ${item.rank}` : ""
		}`,
		hasReplay: Boolean(item.replayV2),
		onDelete: () =>
			deleteRecordFlow(
				tgtStore.records,
				item,
				"20 强 · 崇高胜利",
				`${item.hero} 对阵 ${item.scion} · ${formatDateTime(item.time)}`,
			),
	}));
	const rows = [...solar, ...tmb, ...tgt].sort((a, b) => b.time - a.time);
	const wins = rows.filter((item) => item.win).length;
	const moduleCount = [
		solar.length ? `太阳哨兵 ${solar.length}` : "",
		tmb.length ? `骸骨险境 ${tmb.length}` : "",
		tgt.length ? `崇高胜利 ${tgt.length}` : "",
	]
		.filter(Boolean)
		.join(" · ");
	return {
		id: "strong",
		name: "20 强",
		route: "/strong",
		accent: "#f59e0b",
		played: rows.length,
		wins,
		judged: rows.length,
		winRate: rate(wins, rows.length),
		extra: moduleCount,
		records: rows,
	};
});

const ironGame = computed<MeGame>(() => {
	const rows = [...ironStore.records]
		.sort((a, b) => b.time - a.time)
		.map((item, index): MeRecord => ({
			key: `iron-${item.id}-${index}`,
			time: item.time,
			win: item.win,
			title: `${item.win ? "胜利" : "失败"} · ${item.hero} 对阵 ${item.boss}`,
			detail: `等级 ${item.level} · ${item.turns} 回合 · ${item.score} 分`,
			hasReplay: Boolean(item.replayV2),
			onDelete: () =>
				deleteRecordFlow(
					ironStore.records,
					item,
					"铁盔",
					`${item.hero} 对阵 ${item.boss} · ${formatDateTime(item.time)}`,
				),
		}));
	const wins = rows.filter((item) => item.win).length;
	return {
		id: "ironhelm",
		name: "铁盔",
		route: "/ironhelm",
		accent: "#f59e0b",
		played: rows.length,
		wins,
		judged: rows.length,
		winRate: rate(wins, rows.length),
		extra: rows.length
			? `最高 ${Math.max(...ironStore.records.map((item) => item.score))} 分`
			: "",
		records: rows,
	};
});

const marvelGame = computed<MeGame>(() => {
	const rows = [...marvelStore.records]
		.sort((a, b) => b.time - a.time)
		.map((item): MeRecord => ({
			key: `marvel-${item.id}`,
			time: item.time,
			win: item.win,
			title: `${item.win ? "胜利" : "失败"} · ${item.hero} 对阵 ${item.villain}`,
			detail: `${item.rounds} 回合${item.expert ? " · 专家" : ""}${
				item.reason ? ` · ${item.reason}` : ""
			}`,
			hasReplay: Boolean(item.replay),
			replayKey: item.id,
			onDelete: () =>
				deleteRecordFlow(
					marvelStore.records,
					item,
					"漫威群英传",
					`${item.hero} 对阵 ${item.villain} · ${formatDateTime(item.time)}`,
				),
		}));
	const wins = rows.filter((item) => item.win).length;
	const avgRounds = rows.length
		? Math.round(
				(marvelStore.records.reduce((sum, item) => sum + item.rounds, 0) /
					rows.length) *
					10,
			) / 10
		: 0;
	return {
		id: "marvel",
		name: "漫威群英传",
		route: "/marvel",
		accent: "#E23636",
		played: rows.length,
		wins,
		judged: rows.length,
		winRate: rate(wins, rows.length),
		extra: rows.length ? `平均 ${avgRounds} 回合` : "",
		records: rows,
	};
});

const RESIST_OUTCOME: Record<ResistRecord["outcome"], string> = {
	epic: "史诗胜利",
	major: "重大胜利",
	victory: "胜利",
	minor: "小胜",
	draw: "平局",
	"scenario-win": "达成剧本胜利",
	defeat: "抵抗失败",
};

const resistGame = computed<MeGame>(() => {
	const rows = [...resistStore.records]
		.sort((a, b) => b.time - a.time)
		.map((item, index): MeRecord => {
			const scenario = item.scenarioId
				? SCENARIO_BY_ID[item.scenarioId]
				: undefined;
			return {
				key: `resist-${item.id}-${index}`,
				time: item.time,
				win:
					item.outcome === "defeat"
						? false
						: item.outcome === "draw"
							? null
							: true,
				title: `${RESIST_OUTCOME[item.outcome]}${scenario ? ` · ${scenario.title}` : ""}`,
				detail: `${item.vp} 胜利点 · ${item.rounds} 轮 · 完成 ${item.solved}/${item.failed + item.solved}${
					scenario ? ` · ${scenario.code}` : ""
				}`,
				hasReplay: Boolean(item.replay),
				replayKey: item.id,
				onDelete: () =>
					deleteRecordFlow(
						resistStore.records,
						item,
						"抵抗！",
						`${RESIST_OUTCOME[item.outcome]} · ${item.vp} 胜利点 · ${formatDateTime(item.time)}`,
					),
			};
		});
	const judged = rows.filter((item) => item.win !== null);
	const wins = judged.filter((item) => item.win).length;
	return {
		id: "resist",
		name: "抵抗！",
		route: "/resist",
		accent: "#E0705A",
		played: rows.length,
		wins,
		judged: judged.length,
		winRate: rate(wins, judged.length),
		extra: rows.length
			? `最高 ${Math.max(...resistStore.records.map((item) => item.vp))} 胜利点`
			: "",
		records: rows,
	};
});

/* 顺序与游戏广场保持一致 */
const games = computed<MeGame[]>(() => [
	habitGame.value,
	palmGame.value,
	regicideGame.value,
	sprawlGame.value,
	mintGame.value,
	strongGame.value,
	ironGame.value,
	marvelGame.value,
	resistGame.value,
]);

const totalPlayed = computed(() =>
	games.value.reduce((sum, game) => sum + game.played, 0),
);
const totalJudged = computed(() =>
	games.value.reduce((sum, game) => sum + game.judged, 0),
);
const totalWins = computed(() =>
	games.value.reduce(
		(sum, game) => sum + (game.winRate !== null ? game.wins : 0),
		0,
	),
);
const overallRate = computed(() => rate(totalWins.value, totalJudged.value));

function openReplay(game: MeGame, record: MeRecord) {
	if (!record.hasReplay) return;
	void router.push({
		path: game.route,
		query: { replay: record.replayKey ?? String(record.time) },
	});
}

function openGame(game: MeGame) {
	void router.push(game.route);
}

/* ---------- 显示偏好：默认字号 / 全屏 / 全局按钮开关 ---------- */
const fontScale = useFontScale();
const isFullscreen = ref(false);

function syncFullscreen() {
	isFullscreen.value = Boolean(document.fullscreenElement);
}

onMounted(() => {
	syncFullscreen();
	document.addEventListener("fullscreenchange", syncFullscreen);
});
onBeforeUnmount(() => {
	document.removeEventListener("fullscreenchange", syncFullscreen);
});

async function toggleFullscreen() {
	try {
		if (document.fullscreenElement) await document.exitFullscreen();
		else await document.documentElement.requestFullscreen();
	} catch {
		/* 浏览器不支持或拒绝时保持现状 */
	}
	syncFullscreen();
}
</script>

<template>
	<div class="relative min-h-dvh overflow-hidden">
		<div class="page-backdrop" aria-hidden="true" />

		<div
			class="relative mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-5 py-4 sm:px-6 sm:py-5">
			<div class="mb-2 flex items-center">
				<BackHome />
			</div>

			<main class="flex-1 pb-12">
				<header class="rise-in mt-4 mb-7 sm:mt-5">
					<p class="eyebrow flex items-center gap-2.5 text-brass-300/75">
						<span class="hairline h-px w-6 rotate-180" aria-hidden="true" />
						Player Dossier
					</p>
					<h1
						class="font-display mt-3 text-[2rem] leading-none font-semibold tracking-[-0.03em] text-bone sm:text-[2.4rem]">
						我的
					</h1>
					<p class="mt-3 text-[calc(13px*var(--ui-small-fs))] leading-6 text-bone/45">
						游玩数据统计与各游戏记录；点「回放」可重看那一局，点「删除」可仅清除回放或删掉整条记录。
					</p>
				</header>

				<!-- 总览：一条三格的规格带 -->
				<section
					class="surface rise-in grid grid-cols-1 divide-y divide-line overflow-hidden rounded-[22px] sm:grid-cols-3 sm:divide-x sm:divide-y-0"
					style="animation-delay: 70ms">
					<div class="relative px-5 py-4 sm:px-6 sm:py-5">
						<p class="eyebrow text-bone/35">Played · 已玩局数</p>
						<p
							class="font-display mt-2 text-[2.1rem] leading-none font-semibold tracking-[-0.02em] text-bone tabular-nums">
							{{ totalPlayed }}
						</p>
					</div>
					<div class="relative px-5 py-4 sm:px-6 sm:py-5">
						<p class="eyebrow text-emerald-200/60">Victories · 胜利局数</p>
						<p
							class="font-display mt-2 text-[2.1rem] leading-none font-semibold tracking-[-0.02em] text-emerald-300 tabular-nums">
							{{ totalWins }}
						</p>
					</div>
					<div class="relative px-5 py-4 sm:px-6 sm:py-5">
						<p class="eyebrow text-brass-300/70">Win Rate · 总胜率</p>
						<p
							class="font-display mt-2 text-[2.1rem] leading-none font-semibold tracking-[-0.02em] text-brass-200 tabular-nums">
							{{ overallRate === null ? "—" : `${overallRate}%` }}
						</p>
						<p
							v-if="totalJudged !== totalPlayed"
							class="mt-1.5 text-[calc(11px*var(--ui-small-fs))] text-bone/30">
							按有胜负判定的 {{ totalJudged }} 局计算
						</p>
					</div>
				</section>

				<!-- 显示偏好：默认字号 / 全屏 / 全局按钮开关 -->
				<section
					class="surface rise-in mt-5 divide-y divide-line rounded-[22px] px-5"
					style="animation-delay: 100ms">
					<div class="flex items-center justify-between gap-4 py-4">
						<div class="min-w-0">
							<p
								class="text-[calc(13.5px*var(--ui-small-fs))] font-medium text-bone/85">
								默认字号
							</p>
							<p
								class="mt-1 text-[calc(12px*var(--ui-small-fs))] leading-5 text-bone/40">
								全站字号基准（默认 120%），≤13.5px 小字额外 ×1.2；点击百分比可恢复 120%。
							</p>
						</div>
						<div
							class="flex shrink-0 items-center gap-1 rounded-full border border-line bg-white/[0.03] px-2 py-1">
							<button
								type="button"
								class="press grid h-6 w-6 cursor-pointer place-items-center rounded-full text-[calc(13px*var(--ui-small-fs))] text-bone/60 hover:bg-white/[0.08] hover:text-bone disabled:cursor-not-allowed disabled:opacity-30"
								:disabled="fontScale.percent.value <= 85"
								title="缩小字号"
								@click="fontScale.decrease()">
								−
							</button>
							<button
								type="button"
								class="press min-w-11 cursor-pointer text-center text-[calc(11.5px*var(--ui-small-fs))] font-medium text-brass-200/80 tabular-nums hover:text-brass-100"
								title="恢复 100%"
								@click="fontScale.reset()">
								{{ fontScale.percent.value }}%
							</button>
							<button
								type="button"
								class="press grid h-6 w-6 cursor-pointer place-items-center rounded-full text-[calc(13px*var(--ui-small-fs))] text-bone/60 hover:bg-white/[0.08] hover:text-bone disabled:cursor-not-allowed disabled:opacity-30"
								:disabled="fontScale.percent.value >= 150"
								title="放大字号"
								@click="fontScale.increase()">
								＋
							</button>
						</div>
					</div>

					<div class="flex items-center justify-between gap-4 py-4">
						<div class="min-w-0">
							<p
								class="text-[calc(13.5px*var(--ui-small-fs))] font-medium text-bone/85">
								全屏模式
							</p>
							<p
								class="mt-1 text-[calc(12px*var(--ui-small-fs))] leading-5 text-bone/40">
								进入或退出浏览器全屏，进入游戏后继续保持。
							</p>
						</div>
						<button
							type="button"
							class="press shrink-0 cursor-pointer rounded-full border border-brass-300/40 bg-brass-300/10 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] font-medium text-brass-100 hover:bg-brass-300/20 focus-visible:ring-2 focus-visible:ring-brass-300/60 focus-visible:outline-none"
							@click="toggleFullscreen">
							{{ isFullscreen ? "退出全屏" : "进入全屏" }}
						</button>
					</div>

					<div class="flex items-center justify-between gap-4 py-4">
						<div class="min-w-0">
							<p
								class="text-[calc(13.5px*var(--ui-small-fs))] font-medium text-bone/85">
								悬浮大图预览
							</p>
							<p
								class="mt-1 text-[calc(12px*var(--ui-small-fs))] leading-5 text-bone/40">
								桌面端鼠标悬停在带放大镜的卡图上时，在屏幕左侧显示放大预览；点放大镜仍可全屏查看。
							</p>
						</div>
						<button
							type="button"
							role="switch"
							:aria-checked="hoverPreviewEnabled"
							aria-label="悬浮大图预览"
							class="press relative h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-brass-300/60 focus-visible:outline-none"
							:class="
								hoverPreviewEnabled
									? 'border-brass-300/70 bg-brass-300/85'
									: 'border-line-strong bg-white/[0.06]'
							"
							@click="setHoverPreviewEnabled(!hoverPreviewEnabled)">
							<span
								class="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full transition-all duration-200"
								:class="
									hoverPreviewEnabled
										? 'left-[calc(100%-1.125rem)] bg-[#14110a]'
										: 'left-1 bg-bone/60'
								"
								aria-hidden="true" />
						</button>
					</div>

					<div class="flex items-center justify-between gap-4 py-4">
						<div class="min-w-0">
							<p
								class="text-[calc(13.5px*var(--ui-small-fs))] font-medium text-bone/85">
								全局「字体」调整按钮
							</p>
							<p
								class="mt-1 text-[calc(12px*var(--ui-small-fs))] leading-5 text-bone/40">
								展示右下角悬浮的 Aa 字号按钮；关闭后仍可在「我的」调整默认字号。
							</p>
						</div>
						<button
							type="button"
							role="switch"
							:aria-checked="showFontScaleButton"
							aria-label="全局字体调整按钮"
							class="press relative h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-brass-300/60 focus-visible:outline-none"
							:class="
								showFontScaleButton
									? 'border-brass-300/70 bg-brass-300/85'
									: 'border-line-strong bg-white/[0.06]'
							"
							@click="setShowFontScaleButton(!showFontScaleButton)">
							<span
								class="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full transition-all duration-200"
								:class="
									showFontScaleButton
										? 'left-[calc(100%-1.125rem)] bg-[#14110a]'
										: 'left-1 bg-bone/60'
								"
								aria-hidden="true" />
						</button>
					</div>

					<div class="flex items-center justify-between gap-4 py-4">
						<div class="min-w-0">
							<p
								class="text-[calc(13.5px*var(--ui-small-fs))] font-medium text-bone/85">
								展示规则按钮
							</p>
							<p
								class="mt-1 text-[calc(12px*var(--ui-small-fs))] leading-5 text-bone/40">
								展示各游戏左下角悬浮的「规则」入口。
							</p>
						</div>
						<button
							type="button"
							role="switch"
							:aria-checked="showRulesButton"
							aria-label="展示规则按钮"
							class="press relative h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-brass-300/60 focus-visible:outline-none"
							:class="
								showRulesButton
									? 'border-brass-300/70 bg-brass-300/85'
									: 'border-line-strong bg-white/[0.06]'
							"
							@click="setShowRulesButton(!showRulesButton)">
							<span
								class="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full transition-all duration-200"
								:class="
									showRulesButton
										? 'left-[calc(100%-1.125rem)] bg-[#14110a]'
										: 'left-1 bg-bone/60'
								"
								aria-hidden="true" />
						</button>
					</div>
				</section>

				<!-- 各游戏战绩 -->
				<section class="mt-5 grid gap-4 lg:grid-cols-2">
					<article
						v-for="(game, gi) in games"
						:key="game.id"
						class="surface rise-in relative flex min-w-0 flex-col overflow-hidden rounded-[22px] p-5"
						:style="{
							animationDelay: `${120 + gi * 55}ms`,
						}">
						<!-- 顶部游戏强调线 -->
						<span
							class="pointer-events-none absolute inset-x-0 top-0 h-px"
							:style="{
								background: `linear-gradient(90deg, ${game.accent}cc, ${game.accent}22 45%, transparent 80%)`,
							}"
							aria-hidden="true" />

						<div class="flex items-center justify-between gap-3">
							<div class="flex min-w-0 items-center gap-2.5">
								<span
									class="font-mono text-[calc(10px*var(--ui-small-fs))] tracking-[0.14em] text-bone/25 tabular-nums">
									{{ String(gi + 1).padStart(2, "0") }}
								</span>
								<span
									class="h-4 w-px bg-line-strong"
									aria-hidden="true" />
								<h2
									class="font-display truncate text-[calc(17px*var(--ui-fs))] font-semibold tracking-[-0.01em] text-bone/95">
									{{ game.name }}
								</h2>
							</div>
							<button
								type="button"
								class="press group inline-flex shrink-0 cursor-pointer items-center gap-1 text-[calc(12px*var(--ui-small-fs))] text-bone/45 hover:text-bone focus-visible:ring-2 focus-visible:ring-brass-300/50 focus-visible:outline-none"
								@click="openGame(game)">
								去游戏
								<span
									aria-hidden="true"
									class="transition-transform duration-300 group-hover:translate-x-0.5">
									→
								</span>
							</button>
						</div>

						<div
							class="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[calc(12px*var(--ui-small-fs))]">
							<span class="text-bone/70 tabular-nums">
								{{ game.played }} 局
							</span>
							<span
								v-if="game.winRate !== null"
								class="inline-flex items-center gap-1.5 text-emerald-200/85 tabular-nums">
								<span
									class="h-1 w-1 rounded-full bg-emerald-300"
									aria-hidden="true" />
								胜 {{ game.wins }} · 胜率 {{ game.winRate }}%
							</span>
							<span
								v-else-if="game.played"
								class="inline-flex items-center gap-1.5 text-sky-200/80">
								<span
									class="h-1 w-1 rounded-full bg-sky-300"
									aria-hidden="true" />
								计分游戏
							</span>
							<span
								v-if="game.extra"
								class="text-[calc(11.5px*var(--ui-small-fs))] text-bone/35 tabular-nums">
								{{ game.extra }}
							</span>
						</div>

						<ul
							v-if="game.records.length"
							class="mt-4 flex max-h-72 flex-col overflow-y-auto pr-1">
							<li
								v-for="item in game.records"
								:key="item.key"
								class="flex items-center gap-2.5 border-t border-line py-2.5 first:border-t-0 first:pt-1">
								<span
									class="grid h-5 w-5 shrink-0 place-items-center rounded-md border text-[calc(10.5px*var(--ui-small-fs))] font-semibold"
									:class="
										item.win === true
											? 'border-emerald-400/35 bg-emerald-500/12 text-emerald-200'
											: item.win === false
												? 'border-rose-400/30 bg-rose-500/10 text-rose-200'
												: 'border-line bg-white/[0.04] text-bone/45'
									">
									{{
										item.win === true
											? "胜"
											: item.win === false
												? "负"
												: "记"
									}}
								</span>
								<div class="min-w-0 flex-1">
									<p
										class="truncate text-[calc(12.5px*var(--ui-small-fs))] text-bone/80">
										{{ item.title }}
									</p>
									<p
										class="mt-0.5 truncate text-[calc(11px*var(--ui-small-fs))] text-bone/30">
										{{ formatDateTime(item.time) }} ·
										{{ item.detail }}
									</p>
								</div>
								<button
									v-if="item.hasReplay"
									type="button"
									class="press shrink-0 cursor-pointer rounded-full border px-2.5 py-1 text-[calc(11.5px*var(--ui-small-fs))] transition-colors focus-visible:ring-2 focus-visible:ring-brass-300/50 focus-visible:outline-none"
									:style="{
										color: game.accent,
										borderColor: `${game.accent}55`,
										backgroundColor: `${game.accent}14`,
									}"
									title="逐步回放这一局"
									@click="openReplay(game, item)">
									回放
								</button>
								<span
									v-else
									class="shrink-0 rounded-full border border-line px-2.5 py-1 text-[calc(11.5px*var(--ui-small-fs))] text-bone/20"
									title="这局没有留下回放">
									无回放
								</span>
								<button
									type="button"
									class="press shrink-0 cursor-pointer rounded-full border border-line px-2 py-1 text-[calc(11.5px*var(--ui-small-fs))] text-bone/35 transition-colors hover:border-rose-400/40 hover:text-rose-200 focus-visible:ring-2 focus-visible:ring-brass-300/50 focus-visible:outline-none"
									title="删除回放或这条记录"
									@click="item.onDelete()">
									删除
								</button>
							</li>
						</ul>
						<p
							v-else
							class="mt-4 rounded-xl border border-dashed border-line px-3 py-5 text-center text-[calc(12px*var(--ui-small-fs))] text-bone/25">
							还没有对局记录
						</p>
					</article>
				</section>
			</main>
		</div>
	</div>
</template>
