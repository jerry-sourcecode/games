import { computed, ref } from "vue";
import { defineStore } from "pinia";
import { shuffle } from "@/utils/utils";
import {
	BEACH_CARDS,
	CARDS,
	CZ_BASE,
	CZ_CARDS,
	getCard,
	isBeachCard,
	isCzCard,
	isMonsterCard,
	isRoadworkCard,
	MONSTER_CARDS,
	POI_CARDS,
	ROADWORK_CARDS,
	waterBlocks,
} from "../data/cards";
import { getCzObjective } from "../data/czObjectives";
import { allPortsConnected, analyze, beachSide, shoreBounds } from "./analyze";
import { scoreCity } from "./score";
import type { BlockIndex, PlacedCard } from "./types";

export const SAVE_KEY = "sprawl:save";
/** 扩展开关（独立于存档，切换后下一局生效） */
export const SETTINGS_KEY = "sprawl:settings";
const SAVE_VERSION = 5;
/** 单人手牌上限 */
export const HAND_SIZE = 3;

interface Snapshot {
	placed: PlacedCard[];
	deck: number[];
	hand: number[];
	objectives: number[];
	/** 海滩目标卡编号（1~4），未启用时为 0 */
	beachObjective: number;
	/** 施工区域任务卡编号（1~4），未启用时为 0 */
	czObjective: number;
	/** 还没打出的工程订单卡编号（401~404），未启用或已完成时为 0 */
	roadworkNo: number;
}

interface SaveFile extends Snapshot {
	version: number;
	savedAt: number;
	startedAt: number;
}

/** 一张卡占据的四个区组格 */
export function footprintOf(bx: number, by: number) {
	return [
		{ gx: bx, gy: by },
		{ gx: bx + 1, gy: by },
		{ gx: bx, gy: by + 1 },
		{ gx: bx + 1, gy: by + 1 },
	];
}

function isNumArray(value: unknown): value is number[] {
	return Array.isArray(value) && value.every((item) => Number.isInteger(item));
}

function isPlacedArray(value: unknown): value is PlacedCard[] {
	return (
		Array.isArray(value) &&
		value.every(
			(item: unknown) =>
				Boolean(item) &&
				typeof item === "object" &&
				Number.isInteger((item as PlacedCard).cardNo) &&
				Number.isInteger((item as PlacedCard).bx) &&
				Number.isInteger((item as PlacedCard).by) &&
				typeof (item as PlacedCard).flipped === "boolean",
		)
	);
}

/** 开局 1 张起始卡 + 3 张手牌，再抽 2 张之前不出现扩展卡 */
const DECK_MIN_INDEX = 6;

/** 把扩展卡插到牌库靠后的位置，避免一开局就被迫处理它们 */
function insertLate(deck: number[], nos: number[]): number[] {
	const out = [...deck];
	for (const no of nos) {
		const min = Math.min(DECK_MIN_INDEX, out.length);
		const at = min + Math.floor(Math.random() * (out.length - min + 1));
		out.splice(at, 0, no);
	}
	return out;
}

export const useSprawlGame = defineStore("sprawlGame", () => {
	const placed = ref<PlacedCard[]>([]);
	const deck = ref<number[]>([]);
	const hand = ref<number[]>([]);
	const objectives = ref<number[]>([]);
	/** 海滩目标卡编号（1~4）；0 表示这一局没启用海滩扩展 */
	const beachObjective = ref(0);
	/** 施工区域任务卡编号（1~4）；0 表示这一局没启用施工区域 */
	const czObjective = ref(0);
	/** 下一局是否加入海滩扩展 */
	const beachEnabled = ref(false);
	/** 下一局是否加入施工区域扩展 */
	const czEnabled = ref(false);
	/** 下一局是否加入破坏王扩展 */
	const monsterEnabled = ref(false);
	/** 下一局是否加入道路工程扩展 */
	const roadworkEnabled = ref(false);
	/** 下一局是否加入名胜扩展 */
	const poiEnabled = ref(false);
	/** 本局的工程订单卡编号（401~404）；0 表示没有 */
	const roadworkNo = ref(0);
	const startedAt = ref(0);

	const history = ref<Snapshot[]>([]);

	const analysis = computed(() => analyze(placed.value));
	/** 工程订单是否还没打出 */
	const roadworkPlayed = computed(
		() =>
			roadworkNo.value > 0 &&
			placed.value.some((card) => card.cardNo === roadworkNo.value),
	);
	/** 还没完成的工程订单（用于罚分） */
	const roadworkPending = computed(() =>
		roadworkPlayed.value ? 0 : roadworkNo.value,
	);
	const score = computed(() =>
		scoreCity(
			placed.value,
			objectives.value,
			analysis.value,
			beachObjective.value || null,
			czObjective.value || null,
			roadworkPending.value,
		),
	);
	const running = computed(() => objectives.value.length > 0);
	/** 牌库空了、手牌却全都放不下（例如任务卡限制太苛刻），此时只能收局 */
	const stuck = computed(() => {
		if (deck.value.length > 0 || !hand.value.length) return false;
		const { minGx, maxGx, minGy, maxGy } = analysis.value;
		for (const cardNo of hand.value) {
			for (let bx = minGx - 2; bx <= maxGx; bx += 1) {
				for (let by = minGy - 2; by <= maxGy; by += 1) {
					if (legalAt(cardNo, bx, by, false)) return false;
					if (legalAt(cardNo, bx, by, true)) return false;
				}
			}
		}
		return true;
	});
	const finished = computed(
		() =>
			running.value &&
			deck.value.length === 0 &&
			(hand.value.length === 0 || stuck.value),
	);
	const canUndo = computed(() => history.value.length > 0);
	const turn = computed(() => placed.value.length);
	/** 本局一共要放几张卡 */
	const totalCards = computed(
		() => placed.value.length + deck.value.length + hand.value.length,
	);
	/** 手上有海滩卡 / 破坏王（或任务卡要求立刻打出工地卡）时必须先打它 */
	const forcedCard = computed(() => {
		const beach = hand.value.find(isBeachCard);
		if (beach !== undefined) return beach;
		const monster = hand.value.find(isMonsterCard);
		if (monster !== undefined) return monster;
		if (czObjective.value && getCzObjective(czObjective.value).forced) {
			return hand.value.find(isCzCard) ?? null;
		}
		return null;
	});

	/** 破坏王必须盖住「上一张牌」；海滩卡含水格无法被覆盖，因此跳过它们 */
	const monsterTarget = computed<PlacedCard | null>(() => {
		for (let index = placed.value.length - 1; index >= 0; index -= 1) {
			const card = placed.value[index]!;
			if (isBeachCard(card.cardNo)) continue;
			return card;
		}
		return null;
	});

	/**
	 * 某个位置能不能放。
	 *
	 * - 海滩卡的水岸线永久生效：之后的卡牌不能越过这条线向外铺，海格本身也不可侵占；
	 * - 新卡至少有一格与「卡外」的已存在区组共边（可以同时覆盖已有区组）；
	 * - 海滩卡的整片海必须落在城市包围盒外侧、且就在海朝向的那一侧，
	 *   也就是只能海朝外贴着城市边缘铺，不能斜靠在角落把海甩向别的方向；
	 * - 施工区域卡还要满足本局任务卡的额外限制；
	 * - 破坏王只能整张盖住「上一张牌」，而且它一旦打出就再也不能被任何卡覆盖；
	 * - 道路工程的工程订单要求所有道路端口都接到已有道路。
	 */
	function legalAt(
		cardNo: number,
		bx: number,
		by: number,
		flipped = false,
	): boolean {
		if (isMonsterCard(cardNo)) {
			const target = monsterTarget.value;
			return (
				target !== null && bx === target.bx && by === target.by
			);
		}
		if (!baseLegalAt(cardNo, bx, by, flipped)) return false;
		if (isRoadworkCard(cardNo)) {
			// 工程订单要求所有道路端口都接到已有道路
			return allPortsConnected(analysis.value, { cardNo, bx, by, flipped });
		}
		return placementIssue(cardNo, bx, by, flipped) === null;
	}

	/** 只看基础规则（海、水岸线、贴边、破坏王免疫）的落子判定 */
	function baseLegalAt(
		cardNo: number,
		bx: number,
		by: number,
		flipped = false,
	): boolean {
		if (!placed.value.length) return bx === 0 && by === 0;
		const current = analysis.value;
		const cells = footprintOf(bx, by);

		// 破坏王的 4 格永远不可被覆盖
		for (const beast of current.monsters) {
			for (const cell of beast.cells) {
				if (cells.some((own) => own.gx === cell.gx && own.gy === cell.gy)) {
					return false;
				}
			}
		}

		const beach = isBeachCard(cardNo);
		const water = beach
			? new Set(
					waterBlocks(getCard(cardNo), flipped).map(
						(block) => `${bx + (block % 2)},${by + (block < 2 ? 0 : 1)}`,
					),
				)
			: new Set<string>();

		const shore = shoreBounds(current);
		for (const cell of cells) {
			if (current.waterAt(cell.gx, cell.gy)) return false;
			if (water.has(`${cell.gx},${cell.gy}`)) continue;
			if (
				cell.gx < shore.minGx ||
				cell.gx > shore.maxGx ||
				cell.gy < shore.minGy ||
				cell.gy > shore.maxGy
			) {
				return false;
			}
		}

		if (beach) {
			// 海必须整片落在城市外侧的那一边：只有「海朝外」才允许落子，
			// 否则海滩卡可以斜靠在城市右边而把海甩向别的方向，水岸线就形同虚设
			const side = beachSide(cardNo, flipped);
			const { minGx, maxGx, minGy, maxGy } = current;
			for (const cell of water) {
				const [gx, gy] = cell.split(",").map(Number) as [number, number];
				const outside =
					side === "E"
						? gx > maxGx
						: side === "W"
							? gx < minGx
							: side === "N"
								? gy < minGy
								: gy > maxGy;
				if (!outside) return false;
			}
		}

		const own = new Set(cells.map((cell) => `${cell.gx},${cell.gy}`));
		for (const cell of cells) {
			// 海格不是区组，不能作为「贴边」的依据
			if (water.has(`${cell.gx},${cell.gy}`)) continue;
			for (const [dx, dy] of [
				[0, -1],
				[0, 1],
				[-1, 0],
				[1, 0],
			] as const) {
				const gx = cell.gx + dx;
				const gy = cell.gy + dy;
				if (own.has(`${gx},${gy}`)) continue;
				if (current.cellAt(gx, gy)) return true;
			}
		}
		return false;
	}

	/** 施工区域任务卡带来的额外放置限制；返回不满足的原因，null 表示可以放 */
	function placementIssue(
		cardNo: number,
		bx: number,
		by: number,
		flipped: boolean,
	): string | null {
		if (!czObjective.value || !isCzCard(cardNo)) return null;
		const check = getCzObjective(czObjective.value).placementIssue;
		if (!check) return null;
		return check({
			analysis: analysis.value,
			card: { cardNo, bx, by, flipped },
		});
	}

	/** 当前所有可放的位置，供棋盘提示用 */
	const legalPositions = computed(() => {
		if (!placed.value.length) return [{ bx: 0, by: 0 }];
		const cardNo = forcedCard.value ?? hand.value[0] ?? 1;
		const out: { bx: number; by: number }[] = [];
		const { minGx, maxGx, minGy, maxGy } = analysis.value;
		for (let bx = minGx - 2; bx <= maxGx; bx += 1) {
			for (let by = minGy - 2; by <= maxGy; by += 1) {
				if (legalAt(cardNo, bx, by)) out.push({ bx, by });
			}
		}
		return out;
	});

	function snapshot(): Snapshot {
		return {
			placed: placed.value.map((card) => ({ ...card })),
			deck: [...deck.value],
			hand: [...hand.value],
			objectives: [...objectives.value],
			beachObjective: beachObjective.value,
			czObjective: czObjective.value,
			roadworkNo: roadworkNo.value,
		};
	}

	function restore(state: Snapshot) {
		placed.value = state.placed.map((card) => ({ ...card }));
		deck.value = [...state.deck];
		hand.value = [...state.hand];
		objectives.value = [...state.objectives];
		beachObjective.value = state.beachObjective ?? 0;
		czObjective.value = state.czObjective ?? 0;
		roadworkNo.value = state.roadworkNo ?? 0;
	}

	function newGame() {
		const pool = shuffle(CARDS.map((card) => card.no));
		objectives.value = pool.slice(0, 3);
		const rest = pool.slice(3);

		let lateCards: number[] = [];
		if (beachEnabled.value) {
			// 1 张海滩卡当第 4 个目标，其余 3 张插到牌库靠后的位置
			const beachPool = shuffle(BEACH_CARDS.map((card) => card.no));
			const objectiveCard = beachPool[0];
			beachObjective.value = objectiveCard ? objectiveCard - 100 : 0;
			lateCards.push(...beachPool.slice(1));
		} else {
			beachObjective.value = 0;
		}

		if (czEnabled.value) {
			// 同理：1 张当任务卡，其余 3 张插到牌库靠后的位置
			const czPool = shuffle(CZ_CARDS.map((card) => card.no));
			const taskCard = czPool[0];
			czObjective.value = taskCard ? taskCard - CZ_BASE : 0;
			lateCards.push(...czPool.slice(1));
		} else {
			czObjective.value = 0;
		}

		// 破坏王洗进牌库（不进起手手牌）
		if (monsterEnabled.value) {
			lateCards.push(...MONSTER_CARDS.map((card) => card.no));
		}

		// 道路工程：随机 1 张当工程订单，不进牌库
		roadworkNo.value = roadworkEnabled.value
			? shuffle(ROADWORK_CARDS.map((card) => card.no))[0] ?? 0
			: 0;

		// 名胜：取代普通起始卡
		const poiStart = poiEnabled.value
			? shuffle(POI_CARDS.map((card) => card.no))[0]
			: undefined;
		const start = poiStart ?? rest.shift();
		if (start === undefined) return;
		placed.value = [{ cardNo: start, bx: 0, by: 0, flipped: false }];
		deck.value = insertLate(shuffle(rest), lateCards);
		hand.value = deck.value.splice(0, HAND_SIZE);
		history.value = [];
		startedAt.value = Date.now();
		save();
	}

	/** 落子；成功返回 true */
	function place(
		cardNo: number,
		bx: number,
		by: number,
		flipped: boolean,
	): boolean {
		// 工程订单不在手牌里，而是随时可以用一次行动打出
		const forced = forcedCard.value;
		const isOrder = cardNo === roadworkPending.value;
		if (isOrder) {
			// 有必须立刻打出的卡时，本回合的行动已经被它占住
			if (forced !== null) return false;
		} else {
			if (!hand.value.includes(cardNo)) return false;
			// 海滩卡 / 破坏王 / 任务卡要求立刻打出的工地卡必须先打
			if (forced !== null && cardNo !== forced) return false;
		}
		if (!legalAt(cardNo, bx, by, flipped)) return false;

		history.value.push(snapshot());
		placed.value.push({ cardNo, bx, by, flipped });
		if (!isOrder) {
			hand.value = hand.value.filter((no) => no !== cardNo);
		}
		// 打完工程卡同样结束这一个行动，照常补 1 张
		const drawn = deck.value.shift();
		if (drawn !== undefined) hand.value.push(drawn);
		save();
		return true;
	}

	function undo() {
		const previous = history.value.pop();
		if (!previous) return;
		restore(previous);
		save();
	}

	function save() {
		const payload: SaveFile = {
			version: SAVE_VERSION,
			savedAt: Date.now(),
			startedAt: startedAt.value,
			...snapshot(),
		};
		try {
			localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
		} catch {
			// 忽略写入失败
		}
	}

	function readSave(): SaveFile | null {
		try {
			const raw = localStorage.getItem(SAVE_KEY);
			if (!raw) return null;
			const parsed: unknown = JSON.parse(raw);
			if (!parsed || typeof parsed !== "object") return null;
			const file = parsed as Partial<SaveFile>;
			if (file.version !== SAVE_VERSION) return null;
			if (
				!isPlacedArray(file.placed) ||
				!isNumArray(file.deck) ||
				!isNumArray(file.hand) ||
				!isNumArray(file.objectives)
			) {
				return null;
			}
			if (file.objectives.length !== 3) return null;
			return file as SaveFile;
		} catch {
			return null;
		}
	}

	function hasSave(): boolean {
		return readSave() !== null;
	}

	function load(): boolean {
		const file = readSave();
		if (!file) return false;
		restore(file);
		startedAt.value = file.startedAt ?? Date.now();
		history.value = [];
		return true;
	}

	function clearSave() {
		try {
			localStorage.removeItem(SAVE_KEY);
		} catch {
			// 忽略
		}
	}

	/* ---------- 设置 ---------- */

	function loadSettings() {
		try {
			const raw = localStorage.getItem(SETTINGS_KEY);
			if (!raw) return;
			const parsed: unknown = JSON.parse(raw);
			if (parsed && typeof parsed === "object") {
				const settings = parsed as {
					beach?: boolean;
					cz?: boolean;
					monster?: boolean;
					roadwork?: boolean;
					poi?: boolean;
				};
				beachEnabled.value = Boolean(settings.beach);
				czEnabled.value = Boolean(settings.cz);
				monsterEnabled.value = Boolean(settings.monster);
				roadworkEnabled.value = Boolean(settings.roadwork);
				poiEnabled.value = Boolean(settings.poi);
			}
		} catch {
			// 忽略
		}
	}

	function saveSettings() {
		try {
			localStorage.setItem(
				SETTINGS_KEY,
				JSON.stringify({
					beach: beachEnabled.value,
					cz: czEnabled.value,
					monster: monsterEnabled.value,
					roadwork: roadworkEnabled.value,
					poi: poiEnabled.value,
				}),
			);
		} catch {
			// 忽略
		}
	}

	function setBeachEnabled(value: boolean) {
		beachEnabled.value = value;
		saveSettings();
	}

	function setCzEnabled(value: boolean) {
		czEnabled.value = value;
		saveSettings();
	}

	function setMonsterEnabled(value: boolean) {
		monsterEnabled.value = value;
		saveSettings();
	}

	function setRoadworkEnabled(value: boolean) {
		roadworkEnabled.value = value;
		saveSettings();
	}

	function setPoiEnabled(value: boolean) {
		poiEnabled.value = value;
		saveSettings();
	}

	loadSettings();

	return {
		placed,
		deck,
		hand,
		objectives,
		beachObjective,
		czObjective,
		beachEnabled,
		czEnabled,
		monsterEnabled,
		roadworkEnabled,
		poiEnabled,
		roadworkNo,
		roadworkPlayed,
		roadworkPending,
		analysis,
		score,
		running,
		stuck,
		finished,
		canUndo,
		turn,
		totalCards,
		forcedCard,
		monsterTarget,
		placementIssue,
		legalAt,
		legalPositions,
		startedAt,
		newGame,
		place,
		undo,
		hasSave,
		load,
		save,
		clearSave,
		setBeachEnabled,
		setCzEnabled,
		setMonsterEnabled,
		setRoadworkEnabled,
		setPoiEnabled,
	};
});
