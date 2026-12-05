import type { DieColor, DieFace, DieState } from "./types";

/**
 * 基础游戏的骰子：组成、面值与图标。
 * 所有《20 强》模组共用同一批骰子，骰面图暂时仍放在太阳哨兵目录下。
 */
export const DICE_ART_DIR = "/20strong/SolarSentinels";

/** 每种颜色的骰面构成：命中面越多越强，每颗骰子恰好一个暴击面 */
export const DIE_FACES: Record<DieColor, DieFace[]> = {
	yellow: ["hit", "crit", "miss", "miss", "miss", "miss"],
	green: ["hit", "hit", "crit", "miss", "miss", "miss"],
	blue: ["hit", "hit", "hit", "crit", "miss", "miss"],
	purple: ["hit", "hit", "hit", "hit", "crit", "miss"],
	red: ["hit", "hit", "hit", "hit", "hit", "crit"],
};

/** 骰池构成：17 颗战斗骰 */
export const DICE_POOL: DieColor[] = [
	...Array<DieColor>(4).fill("yellow"),
	...Array<DieColor>(4).fill("green"),
	...Array<DieColor>(4).fill("blue"),
	...Array<DieColor>(4).fill("purple"),
	"red",
];

export const DIE_META: Record<
	DieColor,
	{ label: string; hits: number; chip: string; border: string; bg: string }
> = {
	yellow: {
		label: "黄",
		hits: 2,
		chip: "bg-yellow-400 text-yellow-950",
		border: "border-yellow-300/60",
		bg: "#ead138",
	},
	green: {
		label: "绿",
		hits: 3,
		chip: "bg-green-400 text-green-950",
		border: "border-green-300/60",
		bg: "#5d9335",
	},
	blue: {
		label: "蓝",
		hits: 4,
		chip: "bg-sky-400 text-sky-950",
		border: "border-sky-300/60",
		bg: "#397ce9",
	},
	purple: {
		label: "紫",
		hits: 5,
		chip: "bg-fuchsia-400 text-fuchsia-950",
		border: "border-fuchsia-300/60",
		bg: "#7745d1",
	},
	red: {
		label: "红",
		hits: 6,
		chip: "bg-rose-500 text-white",
		border: "border-rose-300/70",
		bg: "#c11256",
	},
};

/** 骰面图标：h = 命中，ch = 暴击，miss = 未命中 */
export function dieFaceImage(color: DieColor, face: DieFace) {
	const suffix = face === "hit" ? "h" : face === "crit" ? "ch" : "miss";
	return `${DICE_ART_DIR}/d-${color}-${suffix}.webp`;
}

/** 命中 1 伤，暴击 2 伤，未命中 0 伤 */
export function damageOf(face: DieFace | null): number {
	if (face === "crit") return 2;
	if (face === "hit") return 1;
	return 0;
}

/** 造一副全新的 17 颗战斗骰 */
export function createPool(): DieState[] {
	return DICE_POOL.map((color, index) => ({
		id: `${color}-${index}`,
		color,
		face: null,
		used: false,
	}));
}

/** 掷一批骰子（就地改写 face） */
export function rollDice(dice: DieState[]) {
	for (const die of dice) {
		const faces = DIE_FACES[die.color];
		die.face = faces[Math.floor(Math.random() * faces.length)] ?? "miss";
		die.used = false;
	}
}

/** 一批骰子的伤害总和 */
export function totalDamage(dice: DieState[]): number {
	return dice.reduce((sum, die) => sum + damageOf(die.face), 0);
}

/** 按颜色分组计数 */
export function countByColor(dice: DieState[]): Record<DieColor, number> {
	const out: Record<DieColor, number> = {
		yellow: 0,
		green: 0,
		blue: 0,
		purple: 0,
		red: 0,
	};
	for (const die of dice) out[die.color] += 1;
	return out;
}

/** 洗牌 */
export function shuffle<T>(list: T[]): T[] {
	const out = [...list];
	for (let i = out.length - 1; i > 0; i -= 1) {
		const j = Math.floor(Math.random() * (i + 1));
		[out[i], out[j]] = [out[j]!, out[i]!];
	}
	return out;
}
