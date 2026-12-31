<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { formatDateTime } from "@/utils/utils";

/** 战绩档案通用数据行 */
export interface ArchiveRow {
	key: string;
	time: number;
	/** 子分类（牌组 / 模组 / 剧本等），用于顶部页签 */
	deck: string;
	/** 汇总维度（英雄 / 模式 / AI / 评价等） */
	hero: string;
	/** 对手 / 头目 / 场景 */
	opponent: string;
	/** true 胜 / false 负 / null 平局或计分 */
	win: boolean | null;
	/** 主指标（轮数 / 回合 / 分数等） */
	metric: number | null;
	/** 副指标（击败 / 得分等） */
	extraMetric: number | null;
	/** 明细文本 */
	detail: string;
	/** 最高通关难度 / 等级（可选） */
	rank?: number;
	hasReplay?: boolean;
	hasInspect?: boolean;
	inspectLabel?: string;
	onReplay?: () => void;
	onInspect?: () => void;
	onDelete?: () => void | Promise<unknown>;
}

export interface ArchiveDeck {
	key: string;
	name: string;
	levelName?: string;
}

const props = withDefaults(
	defineProps<{
		rows: ArchiveRow[];
		decks?: ArchiveDeck[];
		title?: string;
		note?: string;
		contextNote?: string | ((deckKey: string) => string);
		/** 第四张 KPI 卡的标题 */
		kpi4Label?: string;
		kpi4?: (rows: ArchiveRow[]) => string;
		/** 汇总表首列标题 */
		groupLabel?: string;
		heroLabel?: string;
		opponentLabel?: string;
		metricLabel?: string;
		extraLabel?: string;
		/** 最高通关列标题 */
		rankLabel?: string;
		showClear?: boolean;
		onClear?: () => void;
		actionLabel?: string;
		onAction?: (deckKey: string) => void;
	}>(),
	{
		decks: () => [],
		title: "战绩档案",
		note: "",
		contextNote: "",
		kpi4Label: "累计击败",
		groupLabel: "英雄",
		heroLabel: "英雄",
		opponentLabel: "头目",
		metricLabel: "轮数",
		extraLabel: "击败",
		rankLabel: "最高通关难度",
	},
);

const deckList = computed<ArchiveDeck[]>(() =>
	props.decks.length
		? props.decks
		: [...new Set(props.rows.map((r) => r.deck))].map((key) => ({
				key,
				name: key,
			})),
);
const activeDeck = ref(deckList.value[0]?.key ?? "");
watch(
	deckList,
	(list) => {
		if (!list.some((d) => d.key === activeDeck.value))
			activeDeck.value = list[0]?.key ?? "";
	},
	{ immediate: true },
);

const totalGames = computed(() => props.rows.length);
const judged = computed(() => props.rows.filter((r) => r.win !== null));
const totalWins = computed(() => judged.value.filter((r) => r.win === true).length);
const totalLosses = computed(() => judged.value.length - totalWins.value);
const winRate = (w: number, n: number) =>
	n ? `${Math.round((w / n) * 100)}%` : "—";

const kpi4Text = computed(() =>
	props.kpi4
		? props.kpi4(props.rows)
		: String(
				props.rows.reduce((sum, r) => sum + (r.extraMetric ?? 0), 0),
			),
);

function statsOf(rows: ArchiveRow[]) {
	const j = rows.filter((r) => r.win !== null);
	const wins = j.filter((r) => r.win === true).length;
	const maxRank = rows.reduce((m, r) => Math.max(m, r.rank ?? 0), 0);
	return { rows, wins, losses: j.length - wins, judged: j.length, maxRank };
}

const current = computed(() =>
	statsOf(
		props.rows.filter((r) => r.deck === activeDeck.value),
	),
);
const resolvedContextNote = computed(() =>
	typeof props.contextNote === 'function'
		? props.contextNote(activeDeck.value)
		: props.contextNote,
);
const currentMeta = computed(
	() => deckList.value.find((d) => d.key === activeDeck.value),
);

/** 按汇总维度统计当前页签的战绩 */
const groupRows = computed(() => {
	const map = new Map<
		string,
		{
			hero: string;
			games: number;
			wins: number;
			losses: number;
			judged: number;
			extra: number;
			maxRank: number;
		}
	>();
	for (const r of current.value.rows) {
		const entry = map.get(r.hero) ?? {
			hero: r.hero,
			games: 0,
			wins: 0,
			losses: 0,
			judged: 0,
			extra: 0,
			maxRank: 0,
		};
		entry.games += 1;
		if (r.win === true) entry.wins += 1;
		else if (r.win === false) entry.losses += 1;
		else entry.judged += 1;
		entry.extra += r.extraMetric ?? 0;
		entry.maxRank = Math.max(entry.maxRank, r.rank ?? 0);
		map.set(r.hero, entry);
	}
	return [...map.values()].sort(
		(a, b) => b.games - a.games || a.hero.localeCompare(b.hero),
	);
});

const showRank = computed(() => props.rows.some((r) => (r.rank ?? 0) > 0));
const showExtra = computed(() => props.rows.some((r) => r.extraMetric !== null));
const rankText = (rank: number, hasWin: boolean) =>
	rank > 0 && hasWin ? `Lv.${rank}` : "—";
</script>

<template>
	<div class="sr-archive">
		<div class="sr-head">
			<h2 class="sr-title">{{ title }}</h2>
			<p v-if="note" class="sr-sub">{{ note }}</p>
		</div>

		<div class="sr-kpis">
			<div class="sr-kpi">
				<p class="sr-kpi-label">总出征局数</p>
				<p class="sr-kpi-value">{{ totalGames }}</p>
			</div>
			<div class="sr-kpi">
				<p class="sr-kpi-label">总胜 / 总负</p>
				<p class="sr-kpi-value">
					<span class="sr-win">{{ totalWins }}</span>
					<span class="sr-slash">/</span>
					<span class="sr-lose">{{ totalLosses }}</span>
				</p>
			</div>
			<div class="sr-kpi">
				<p class="sr-kpi-label">综合胜率</p>
				<p class="sr-kpi-value">
					{{ winRate(totalWins, judged.length) }}
				</p>
			</div>
			<div class="sr-kpi">
				<p class="sr-kpi-label">{{ kpi4Label }}</p>
				<p class="sr-kpi-value">{{ kpi4Text }}</p>
			</div>
		</div>

		<div
			v-if="deckList.length > 1"
			class="sr-tabs"
			:class="{ 'sr-tabs-many': deckList.length > 4 }">
			<button
				v-for="deck in deckList"
				:key="deck.key"
				type="button"
				class="sr-tab"
				:class="{ 'is-active': activeDeck === deck.key }"
				@click="activeDeck = deck.key">
				<span class="sr-tab-name">{{ deck.name }}</span>
				<span class="sr-tab-meta">
					{{ statsOf(rows.filter((r) => r.deck === deck.key)).wins }}胜
					{{ statsOf(rows.filter((r) => r.deck === deck.key)).losses }}负
					<template v-if="deck.levelName"> · {{ deck.levelName }}</template>
				</span>
			</button>
		</div>

		<div class="sr-context">
			<span class="sr-context-name">{{ currentMeta?.name ?? "全部" }}</span>
			<span v-if="resolvedContextNote" class="sr-context-dot">·</span>
			<span v-if="resolvedContextNote">{{ resolvedContextNote }}</span>
			<span class="sr-context-right">
				局数 <b>{{ current.rows.length }}</b>
				<span class="sr-context-sep">胜率</span>
				<b>{{ winRate(current.wins, current.judged) }}</b>
				<template v-if="showRank">
					<span class="sr-context-sep">最高通关：</span>
					<b>{{ current.wins ? rankText(current.maxRank, true) : "尚未通关" }}</b>
				</template>
				<button
					v-if="actionLabel && onAction"
					type="button"
					class="sr-mini-btn sr-clear-btn"
					@click="onAction(activeDeck)">
					{{ actionLabel }} →
				</button>
				<button
					v-if="showClear && onClear && current.rows.length"
					type="button"
					class="sr-mini-btn sr-clear-btn"
					@click="onClear">
					清空记录
				</button>
			</span>
		</div>

		<div class="sr-table-wrap">
			<table class="sr-table">
				<thead>
					<tr>
						<th>{{ groupLabel }}</th>
						<th class="num">总出征局数</th>
						<th class="num">胜</th>
						<th class="num">负</th>
						<th class="num">胜率</th>
						<th v-if="showRank" class="num">{{ rankLabel }}</th>
						<th v-if="showExtra" class="num">{{ extraLabel }}</th>
					</tr>
				</thead>
				<tbody>
					<tr v-if="!groupRows.length">
						<td :colspan="3 + Number(showRank) + Number(showExtra)" class="sr-empty">
							还没有战绩。完成一局「{{
								currentMeta?.name ?? "游戏"
							}}」后，这里会按{{ groupLabel }}汇总统计。
						</td>
					</tr>
					<tr v-for="row in groupRows" :key="row.hero">
						<td class="sr-hero">{{ row.hero }}</td>
						<td class="num">{{ row.games }}</td>
						<td class="num sr-win">{{ row.wins }}</td>
						<td class="num sr-lose">{{ row.losses }}</td>
						<td class="num">{{ winRate(row.wins, row.judged) }}</td>
						<td v-if="showRank" class="num">
							{{ rankText(row.maxRank, row.wins > 0) }}
						</td>
						<td v-if="showExtra" class="num">{{ row.extra }}</td>
					</tr>
				</tbody>
			</table>
		</div>

		<div v-if="current.rows.length" class="sr-recent">
			<h3 class="sr-recent-title">最近对局</h3>
			<div class="sr-table-wrap">
				<table class="sr-table">
					<thead>
						<tr>
							<th>时间</th>
							<th>{{ heroLabel }}</th>
							<th>{{ opponentLabel }}</th>
							<th class="num">{{ metricLabel }}</th>
							<th v-if="showExtra" class="num">{{ extraLabel }}</th>
							<th>结果</th>
							<th class="num">回放 / 操作</th>
						</tr>
					</thead>
					<tbody>
						<tr v-for="row in current.rows" :key="row.key">
							<td class="sr-time">{{ formatDateTime(row.time) }}</td>
							<td class="sr-hero">{{ row.hero }}</td>
							<td :title="row.detail">{{ row.opponent }}</td>
							<td class="num">
								{{ row.metric === null ? "—" : row.metric }}
							</td>
							<td v-if="showExtra" class="num">
								{{ row.extraMetric === null ? "—" : row.extraMetric }}
							</td>
							<td>
								<span
									:class="
										row.win === true
											? 'sr-win'
											: row.win === false
												? 'sr-lose'
												: 'sr-draw'
									">
									{{
										row.win === true
											? "胜利"
											: row.win === false
												? "失败"
												: "平局"
									}}
								</span>
							</td>
							<td class="num sr-actions">
								<button
									v-if="row.hasInspect && row.onInspect"
									type="button"
									class="sr-mini-btn"
									:title="row.detail"
									@click="row.onInspect()">
									{{ row.inspectLabel ?? "明细" }}
								</button>
								<button
									type="button"
									class="sr-mini-btn"
									:disabled="!row.hasReplay || !row.onReplay"
									:title="
										row.hasReplay && row.onReplay
											? '逐步回放这一局'
											: '这局没有留下回放'
									"
									@click="row.onReplay?.()">
									回放
								</button>
								<button
									v-if="row.onDelete"
									type="button"
									class="sr-mini-btn sr-mini-danger"
									title="删除回放或这条记录"
									@click="row.onDelete()">
									删除
								</button>
							</td>
						</tr>
					</tbody>
				</table>
			</div>
		</div>
	</div>
</template>

<style scoped>
.sr-archive {
	color: #e9e4dc;
	font-size: calc(14px * var(--ui-fs));
}
.sr-head {
	margin-bottom: 1rem;
}
.sr-title {
	font-family: var(--font-serif);
	font-size: calc(22px * var(--ui-fs));
	font-weight: 700;
	color: #f2ead9;
}
.sr-sub {
	margin-top: 0.2rem;
	font-size: calc(13px * var(--ui-small-fs));
	color: rgb(242 234 217 / 0.45);
}
.sr-kpis {
	display: grid;
	grid-template-columns: repeat(4, minmax(0, 1fr));
	gap: 0.65rem;
}
.sr-kpi {
	border: 1px solid rgb(242 234 217 / 0.09);
	border-radius: 8px;
	background: #14181e;
	padding: 0.85rem 1rem 0.95rem;
}
.sr-kpi-label {
	font-size: calc(12.5px * var(--ui-small-fs));
	color: rgb(242 234 217 / 0.46);
}
.sr-kpi-value {
	margin-top: 0.45rem;
	font-size: calc(23px * var(--ui-fs));
	font-weight: 800;
	line-height: 1.1;
	font-variant-numeric: tabular-nums;
	color: #f5f1e8;
}
.sr-win {
	color: #5edc9c;
}
.sr-lose {
	color: #f2717c;
}
.sr-draw {
	color: rgb(242 234 217 / 0.5);
}
.sr-slash {
	margin: 0 0.25rem;
	color: rgb(242 234 217 / 0.4);
	font-weight: 400;
}
.sr-tabs {
	display: grid;
	grid-template-columns: repeat(3, minmax(0, 1fr));
	gap: 0.65rem;
	margin-top: 1rem;
}
.sr-tabs-many {
	grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
}
.sr-tab {
	border: 1px solid rgb(242 234 217 / 0.12);
	border-radius: 8px;
	background: #14181e;
	padding: 0.8rem 1rem;
	text-align: left;
	cursor: pointer;
	transition:
		border-color 150ms ease,
		background-color 150ms ease;
}
.sr-tab:hover {
	border-color: rgb(232 178 82 / 0.45);
}
.sr-tab.is-active {
	border-color: #e8a83c;
	background: linear-gradient(180deg, #2b241a, #201b15);
	box-shadow: inset 0 0 0 1px rgb(232 168 60 / 0.15);
}
.sr-tab-name {
	display: block;
	font-size: calc(15px * var(--ui-fs));
	font-weight: 700;
	color: #f2ead9;
}
.sr-tab-meta {
	display: block;
	margin-top: 0.3rem;
	font-size: calc(12px * var(--ui-small-fs));
	color: rgb(242 234 217 / 0.45);
	font-variant-numeric: tabular-nums;
}
.sr-context {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 0.45rem;
	margin-top: 1rem;
	border: 1px solid rgb(242 234 217 / 0.06);
	border-radius: 8px;
	background: #0d1014;
	padding: 0.65rem 1rem;
	font-size: calc(13px * var(--ui-small-fs));
	color: rgb(242 234 217 / 0.48);
}
.sr-context-name {
	color: #f2ead9;
	font-weight: 700;
}
.sr-context-dot {
	color: rgb(242 234 217 / 0.3);
}
.sr-context-right {
	margin-left: auto;
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 0.4rem;
}
.sr-context-right b {
	color: #f2ead9;
	font-variant-numeric: tabular-nums;
}
.sr-context-sep {
	margin-left: 0.65rem;
}
.sr-table-wrap {
	margin-top: 1rem;
	overflow-x: auto;
	border: 1px solid rgb(242 234 217 / 0.09);
	border-radius: 8px;
	background: #0d1014;
}
.sr-table {
	width: 100%;
	border-collapse: collapse;
	text-align: left;
	font-size: calc(13.5px * var(--ui-small-fs));
}
.sr-table th {
	padding: 0.75rem 1rem;
	color: rgb(242 234 217 / 0.55);
	font-weight: 600;
	white-space: nowrap;
	border-bottom: 1px solid rgb(242 234 217 / 0.12);
}
.sr-table td {
	padding: 0.8rem 1rem;
	border-bottom: 1px solid rgb(242 234 217 / 0.06);
	white-space: nowrap;
}
.sr-table tbody tr:last-child td {
	border-bottom: none;
}
.sr-table tbody tr:nth-child(even) {
	background: rgb(255 255 255 / 0.018);
}
.sr-table .num {
	text-align: right;
	font-variant-numeric: tabular-nums;
}
.sr-hero {
	font-weight: 600;
	color: #f2ead9;
}
.sr-time {
	color: rgb(242 234 217 / 0.5);
}
.sr-empty {
	padding: 1.5rem 1rem !important;
	color: rgb(242 234 217 / 0.38);
	text-align: center !important;
}
.sr-recent {
	margin-top: 1.35rem;
}
.sr-recent-title {
	font-size: calc(15px * var(--ui-fs));
	font-weight: 700;
	color: #f5c96a;
}
.sr-actions {
	display: flex;
	justify-content: flex-end;
	gap: 0.4rem;
}
.sr-mini-btn {
	border: 1px solid rgb(232 178 82 / 0.32);
	border-radius: 6px;
	background: rgb(232 168 60 / 0.08);
	color: #f5c96a;
	padding: 0.15rem 0.6rem;
	font-size: calc(12px * var(--ui-small-fs));
	cursor: pointer;
}
.sr-mini-btn:hover:not(:disabled) {
	background: rgb(232 168 60 / 0.18);
}
.sr-mini-btn:disabled {
	opacity: 0.3;
	cursor: not-allowed;
}
.sr-mini-danger {
	border-color: rgb(242 234 217 / 0.18);
	background: rgb(242 234 217 / 0.04);
	color: rgb(242 234 217 / 0.55);
}
.sr-mini-danger:hover {
	border-color: rgb(242 113 124 / 0.5) !important;
	color: #f2717c !important;
}
.sr-clear-btn {
	margin-left: 0.5rem;
}
@media (max-width: 720px) {
	.sr-kpis {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
	.sr-tabs {
		grid-template-columns: 1fr;
	}
	.sr-tabs-many {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
}
</style>
