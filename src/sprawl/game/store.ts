import { computed, ref } from "vue";
import { defineStore } from "pinia";
import { shuffle } from "@/utils/utils";
import { CARDS } from "../data/cards";
import { analyze } from "./analyze";
import { scoreCity } from "./score";
import type { PlacedCard } from "./types";

export const SAVE_KEY = "sprawl:save";
const SAVE_VERSION = 2;
/** 单人手牌上限 */
export const HAND_SIZE = 3;

interface Snapshot {
	placed: PlacedCard[];
	deck: number[];
	hand: number[];
	objectives: number[];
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

export const useSprawlGame = defineStore("sprawlGame", () => {
	const placed = ref<PlacedCard[]>([]);
	const deck = ref<number[]>([]);
	const hand = ref<number[]>([]);
	const objectives = ref<number[]>([]);
	const startedAt = ref(0);

	const history = ref<Snapshot[]>([]);

	const analysis = computed(() => analyze(placed.value));
	const score = computed(() =>
		scoreCity(placed.value, objectives.value, analysis.value),
	);
	const running = computed(() => objectives.value.length > 0);
	const finished = computed(
		() => running.value && deck.value.length === 0 && hand.value.length === 0,
	);
	const canUndo = computed(() => history.value.length > 0);
	const turn = computed(() => placed.value.length);

	/**
	 * 某个位置能不能放：新卡占据的 4 个区组格中，
	 * 至少有一格与「卡外」的已存在区组共边。
	 * 允许覆盖已有区组，只要还有一条边贴在城市上。
	 */
	function legalAt(bx: number, by: number): boolean {
		if (!placed.value.length) return bx === 0 && by === 0;
		const cells = footprintOf(bx, by);
		const own = new Set(cells.map((cell) => `${cell.gx},${cell.gy}`));
		for (const cell of cells) {
			for (const [dx, dy] of [
				[0, -1],
				[0, 1],
				[-1, 0],
				[1, 0],
			] as const) {
				const gx = cell.gx + dx;
				const gy = cell.gy + dy;
				if (own.has(`${gx},${gy}`)) continue;
				if (analysis.value.cellAt(gx, gy)) return true;
			}
		}
		return false;
	}

	/** 当前所有可放的位置，供棋盘提示用 */
	const legalPositions = computed(() => {
		if (!placed.value.length) return [{ bx: 0, by: 0 }];
		const out: { bx: number; by: number }[] = [];
		const { minGx, maxGx, minGy, maxGy } = analysis.value;
		for (let bx = minGx - 2; bx <= maxGx; bx += 1) {
			for (let by = minGy - 2; by <= maxGy; by += 1) {
				if (legalAt(bx, by)) out.push({ bx, by });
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
		};
	}

	function restore(state: Snapshot) {
		placed.value = state.placed.map((card) => ({ ...card }));
		deck.value = [...state.deck];
		hand.value = [...state.hand];
		objectives.value = [...state.objectives];
	}

	function newGame() {
		const pool = shuffle(CARDS.map((card) => card.no));
		objectives.value = pool.slice(0, 3);
		const rest = pool.slice(3);
		const start = rest.shift();
		if (start === undefined) return;
		placed.value = [{ cardNo: start, bx: 0, by: 0, flipped: false }];
		deck.value = rest;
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
		if (!hand.value.includes(cardNo)) return false;
		if (!legalAt(bx, by)) return false;

		history.value.push(snapshot());
		placed.value.push({ cardNo, bx, by, flipped });
		hand.value = hand.value.filter((no) => no !== cardNo);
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

	return {
		placed,
		deck,
		hand,
		objectives,
		analysis,
		score,
		running,
		finished,
		canUndo,
		turn,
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
	};
});
