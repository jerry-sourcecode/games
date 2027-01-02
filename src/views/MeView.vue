<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import BackHome from "@/components/BackHome.vue";
import BugPanel from "@/cloud/bug-panel.vue";
import CloudPanel from "@/cloud/cloud-panel.vue";
import { useCloudSave } from "@/cloud/store";
import RecordArchive, {
	type ArchiveDeck,
	type ArchiveRow,
} from "@/components/RecordArchive.vue";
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
import { useMkRecord } from "@/mk/data/record";

const router = useRouter();
const cloud = useCloudSave();
const bugShow = ref(false);
const cloudShow = ref(false);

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
	/** 战绩档案结构化字段 */
	group?: string;
	opponent?: string;
	metric?: number | null;
	extraMetric?: number | null;
	rank?: number;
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
				group:
					item.result === "win"
						? "胜利"
						: item.result === "lose"
							? "失败"
							: "平局",
				opponent: item.skills?.length
					? item.skills
							.map((skill) => `${skill.name} ${"I".repeat(skill.level)}`)
							.join(" · ")
					: "未选择技能",
				metric: item.round,
				extraMetric: item.skills?.length ?? 0,
				hasReplay: Boolean(item.replay),
				replayKey: String(item.time),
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
			group: `评价 ${item.grade}`,
			opponent: `${item.turns} 回合`,
			metric: item.score,
			extraMetric: item.upgrades,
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
			group:
				item.result === "won"
					? `胜利 · ${
							item.grade === "gold"
								? "金牌"
								: item.grade === "silver"
									? "银牌"
									: "铜牌"
						}`
					: "失败",
			opponent: item.boss,
			metric: item.defeated,
			extraMetric: item.turns,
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
			group: item.win ? "达成目标" : "未达标",
			opponent: `${item.total} / ${item.target} 分`,
			metric: item.total,
			extraMetric: item.cards,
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
			group: item.aiName,
			opponent: `${item.playerScore} : ${item.aiScore}`,
			metric: item.playerScore,
			extraMetric: item.playerBuildings,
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
		group: item.hero,
		opponent: item.boss,
		metric: item.rounds,
		extraMetric: item.kills,
		rank: item.level,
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
		group: item.hero,
		opponent: item.dictator,
		metric: item.days,
		extraMetric: item.kills,
		rank: item.level,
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
		group: item.hero,
		opponent: item.scion,
		metric: item.rounds,
		extraMetric: item.kills,
		rank: item.rank,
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
			group: item.hero,
			opponent: item.boss,
			metric: item.score,
			extraMetric: item.kills,
			rank: item.level,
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
			group: item.hero,
			opponent: item.villain,
			metric: item.rounds,
			extraMetric: null,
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
				group: scenario ? scenario.title : "标准对局",
				opponent: RESIST_OUTCOME[item.outcome],
				metric: item.vp,
				extraMetric: item.solved,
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

const mkStore = useMkRecord();
const mkGameData = computed<MeGame>(() => {
	const rows = [...mkStore.records].reverse().map((item, index): MeRecord => ({
		key: `mk-${item.id}-${index}`,
		time: item.time,
		win: item.outcome === "win",
		title: `${item.heroName} · ${item.outcome === "win" ? "传奇胜利" : "远征失败"}`,
		detail: `名望 ${item.fame} · Lv.${item.level} · ${item.rounds} 轮`,
		group: item.heroName,
		opponent: item.outcome === "win" ? "传奇胜利" : "远征失败",
		metric: item.fame,
		extraMetric: item.level,
		hasReplay: Boolean(item.replay?.length),
		replayKey: item.id,
		onDelete: () =>
			deleteRecordFlow(
				mkStore.records,
				item,
				"MK",
				`${item.heroName} · ${item.outcome === "win" ? "传奇胜利" : "远征失败"} · 名望 ${item.fame} · ${formatDateTime(item.time)}`,
			),
	}));
	const judged = rows.filter((item) => item.win !== null);
	const wins = judged.filter((item) => item.win).length;
	return {
		id: "mk",
		name: "MK",
		route: "/mk",
		accent: "#D4A84B",
		played: rows.length,
		wins,
		judged: judged.length,
		winRate: rate(wins, judged.length),
		extra: rows.length
			? `最高 ${Math.max(...mkStore.records.map((item) => item.fame))} 名望`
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
	mkGameData.value,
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

const ME_DECKS = computed<ArchiveDeck[]>(() =>
	games.value.map((g) => ({ key: g.id, name: g.name })),
);
const archiveRows = computed<ArchiveRow[]>(() =>
	games.value.flatMap((game) =>
		game.records.map((item) => ({
			key: `${game.id}-${item.key}`,
			time: item.time,
			deck: game.id,
			hero: item.group ?? item.title,
			opponent: item.opponent ?? item.detail,
			win: item.win,
			metric: item.metric ?? null,
			extraMetric: item.extraMetric ?? null,
			rank: item.rank,
			detail: `${item.title} · ${item.detail}`,
			hasReplay: item.hasReplay,
			onReplay: () => openReplay(game, item),
			onDelete: () => item.onDelete(),
		})),
	),
);
const archiveKpi4 = (items: ArchiveRow[]) =>
	String(items.reduce((sum, r) => sum + (r.extraMetric ?? 0), 0));
const archiveContext = (deckKey: string) =>
	games.value.find((g) => g.id === deckKey)?.extra ?? "";

function openGameById(id: string) {
	const game = games.value.find((g) => g.id === id);
	if (game) openGame(game);
}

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
	void cloud.ready();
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

				<!-- Bug 反馈 -->
				<section
					class="surface rise-in mt-5 flex items-center justify-between gap-4 rounded-[22px] px-5 py-4"
					style="animation-delay: 90ms">
					<div class="min-w-0">
						<p
							class="text-[calc(13.5px*var(--ui-small-fs))] font-medium text-bone/85">
							Bug 反馈
						</p>
						<p
							class="mt-1 text-[calc(12px*var(--ui-small-fs))] leading-5 text-bone/40">
							登录后可提交问题；管理员账号 admin 可查看并清除全部反馈。
						</p>
						<p
							class="mt-0.5 text-[calc(11.5px*var(--ui-small-fs))] leading-5 text-bone/30">
							当前账号：{{
								cloud.loggedIn
									? `${cloud.username}${cloud.username === "admin" ? "（管理员）" : ""}`
									: "未登录"
							}}
						</p>
					</div>
					<button
						type="button"
						class="press shrink-0 cursor-pointer rounded-full border border-brass-300/40 bg-brass-300/10 px-3.5 py-1.5 text-[calc(12.5px*var(--ui-small-fs))] font-medium text-brass-100 hover:bg-brass-300/20 focus-visible:ring-2 focus-visible:ring-brass-300/60 focus-visible:outline-none"
						@click="bugShow = true">
						{{
							cloud.loggedIn
								? cloud.username === "admin"
									? "管理 / 提交"
									: "提交反馈"
								: "登录 / 反馈"
						}}
					</button>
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

				<!-- 全站战绩档案 -->
				<section class="rise-in mt-5">
					<RecordArchive
						:rows="archiveRows"
						:decks="ME_DECKS"
						title="全站战绩档案"
						note="按游戏汇总所有对局；点「去游戏」进入对应游戏，点「回放」重看那一局"
						:context-note="archiveContext"
						kpi4-label="累计击败 / 得分"
						:kpi4="archiveKpi4"
						group-label="英雄 / 维度"
						hero-label="英雄 / 维度"
						opponent-label="对手 / 结果"
						metric-label="主要指标"
						extra-label="击败 / 副指标"
						action-label="去游戏"
						:on-action="openGameById" />
				</section>
			</main>
		</div>
		<BugPanel v-model:show="bugShow" @request-login="cloudShow = true" />
		<CloudPanel v-model:show="cloudShow" />
	</div>
</template>
