import { ENEMY_BY_ID, SITE_BY_ID, TERRAIN_META } from "./enemies";
import type { HexDef, TerrainType } from "./types";

interface HexSeed {
	/** 相对板块中心的轴向偏移 */
	q: number;
	r: number;
	terrain: TerrainType;
	site?: string;
	enemy?: string;
	/** 守军/增援敌人 id（击败主敌人后上场） */
	garrison?: string;
}

export interface TileBlueprint {
	id: string;
	name: string;
	/** 板块类型：起始（沿海） / 乡村（绿背） / 核心（棕背，含城市） */
	kind: "start" | "country" | "core";
	center: HexSeed;
	/** 6 个环绕格，顺序与 HEX_DIRS 一致 */
	ring: [HexSeed, HexSeed, HexSeed, HexSeed, HexSeed, HexSeed];
}

/** 六边形轴向邻接方向 */
export const HEX_DIRS: ReadonlyArray<readonly [number, number]> = [
	[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1],
];

export function hexKey(q: number, r: number): string {
	return `${q},${r}`;
}

export function hexDistance(a: { q: number; r: number }, b: { q: number; r: number }): number {
	const dq = a.q - b.q;
	const dr = a.r - b.r;
	return (Math.abs(dq) + Math.abs(dq + dr) + Math.abs(dr)) / 2;
}

export function areAdjacent(a: { q: number; r: number }, b: { q: number; r: number }): boolean {
	return hexDistance(a, b) === 1;
}

/** 单格定义：[地形, 站点 id?, 敌人 id?, 守军 id?]（数组顺序与 HEX_DIRS 对应） */
type CellSpec = [terrain: TerrainType, site?: string, enemy?: string, garrison?: string];

function makeSeed(spec: CellSpec, q: number, r: number): HexSeed {
	return { q, r, terrain: spec[0], site: spec[1], enemy: spec[2], garrison: spec[3] };
}

function makeTile(
	id: string,
	name: string,
	kind: TileBlueprint["kind"],
	center: CellSpec,
	ring: readonly [CellSpec, CellSpec, CellSpec, CellSpec, CellSpec, CellSpec],
): TileBlueprint {
	const seeds = ring.map((c, i) => makeSeed(c, HEX_DIRS[i]![0], HEX_DIRS[i]![1]));
	return {
		id,
		name,
		kind,
		center: makeSeed(center, 0, 0),
		ring: seeds as TileBlueprint["ring"],
	};
}

/**
 * 起始板块（7 格）：沿海营地。
 * 左下（西 / 西南）两面环海（湖泊不可步行），中心传送门 + 村庄、绿晶矿与两只一阶野怪。
 */
export const START_TILE: TileBlueprint = makeTile(
	"tile-start",
	"起始海岸",
	"start",
	["plain"],
	[
		["forest", undefined, "orc-marauder"], // 东：森林 · 兽人掠夺者
		["hills", "green-mine"],               // 东北：丘陵 · 绿晶矿
		["plain"],                             // 北：平原
		["water"],                             // 西：海岸湖泊
		["water"],                             // 西南：海岸湖泊
		["village", "village"],                // 东南：村庄
	],
);

/** 地图板块库：每张板块为 7 格（中心 + 6 环绕），覆盖全部地形与各类站点 */
export const TILE_BLUEPRINTS: Record<string, TileBlueprint> = {
	/* ---------------- 乡村板块（绿背，6 张） ---------------- */
	"tile-meadow": makeTile(
		"tile-meadow",
		"翠野丘陵",
		"country",
		["hills", "red-mine"],
		[
			["forest", undefined, "scavenger-wolf"],
			["plain", "dungeon"],
			["hills"],
			["swamp", undefined, "bog-shaman"],
			["water"],
			["village", "village"],
		],
	),
	"tile-forest": makeTile(
		"tile-forest",
		"幽深密林",
		"country",
		["forest", "monastery"],
		[
			["forest", undefined, "orc-marauder"],
			["hills", "green-mine"],
			["mountain"],
			["forest"],
			["plain", undefined, "goblin-skirmisher"],
			["ruin", "ruin"],
		],
	),
	"tile-lake": makeTile(
		"tile-lake",
		"镜湖湿地",
		"country",
		["water"],
		[
			["forest", undefined, "scavenger-wolf"],
			["village", "village"],
			["hills", "blue-mine"],
			["swamp"],
			["water"],
			["plain", undefined, "goblin-skirmisher"],
		],
	),
	"tile-desert": makeTile(
		"tile-desert",
		"黄沙戈壁",
		"country",
		["desert", "white-mine"],
		[
			["desert", undefined, "goblin-skirmisher"],
			["hills"],
			["desert"],
			["plain", "tomb"],
			["mountain"],
			["ruin", "watchtower"],
		],
	),
	"tile-highland": makeTile(
		"tile-highland",
		"险峰高地",
		"country",
		["mountain"],
		[
			["hills", undefined, "shadow-stalker"],
			["mountain"],
			["forest", "red-mine"],
			["plain"],
			["hills"],
			["ruin", "mage-tower"],
		],
	),
	"tile-marsh": makeTile(
		"tile-marsh",
		"雾沼荒村",
		"country",
		["swamp", undefined, "bog-shaman"],
		[
			["swamp"],
			["forest", "monster-den"],
			["village", "village"],
			["plain"],
			["water"],
			["hills", "green-mine"],
		],
	),
	/* ---------------- 核心板块（棕背，2 张；古城固定压在牌堆最底） ---------------- */
	"tile-core-wild": makeTile(
		"tile-core-wild",
		"边陲荒原",
		"core",
		["hills", undefined, "cave-bear"],
		[
			["mountain"],
			["swamp", undefined, "venom-serpent"],
			["ruin", "altar"],
			["desert", "white-mine"],
			["forest", undefined, "flame-golem"],
			["plain"],
		],
	),
	"tile-city": makeTile(
		"tile-city",
		"亚特兰蒂斯遗址",
		"core",
		["city", "city"],
		[
			["plain", undefined, "red-drake"],
			["hills", "blue-mine"],
			["desert", undefined, "blood-lord", "keep-garrison"],
			["desert", "white-mine"],
			["village", "village"],
			["water"],
		],
	),
};

/** 乡村板块 id（6 张） */
export const COUNTRY_TILE_IDS: string[] = [
	"tile-meadow",
	"tile-forest",
	"tile-lake",
	"tile-desert",
	"tile-highland",
	"tile-marsh",
];

/** 核心板块 id：边陲荒原在前，古城压底（必然最后一张翻出） */
export const CORE_TILE_IDS: string[] = ["tile-core-wild", "tile-city"];

function toHex(seed: HexSeed, cq: number, cr: number): HexDef {
	const q = cq + seed.q;
	const r = cr + seed.r;
	return {
		id: hexKey(q, r),
		q,
		r,
		terrain: seed.terrain,
		revealed: true,
		cost: TERRAIN_META[seed.terrain].cost,
		site: seed.site ? SITE_BY_ID[seed.site] : undefined,
		enemy: seed.enemy ? ENEMY_BY_ID[seed.enemy] : undefined,
		garrison: seed.garrison,
		cleared: false,
	};
}

/** 起始板块（已展示） */
export function buildMap(): HexDef[] {
	return [
		toHex(START_TILE.center, 0, 0),
		...START_TILE.ring.map((h) => toHex(h, 0, 0)),
	];
}

function shuffle<T>(arr: T[]): T[] {
	const out = [...arr];
	for (let i = out.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[out[i], out[j]] = [out[j]!, out[i]!];
	}
	return out;
}

/** 在 (cq,cr) 放置一张板块，返回它的 7 个地块 */
export function placeTile(tileId: string, cq: number, cr: number): HexDef[] {
	const bp = TILE_BLUEPRINTS[tileId] ?? START_TILE;
	return [
		toHex(bp.center, cq, cr),
		...bp.ring.map((h) => toHex(h, cq, cr)),
	];
}

/**
 * 板块格位：每张板块是 7 格「六边形花」，在六边形网格上按完美铺砌格位交错拼接
 * （中心坐标满足 q + 3r ≡ 0 (mod 7)），相邻板块不重叠也无缝隙。
 * 起始板块位于左下角 (0,0)；只允许向 +a=(3,-1)（右）与 +b=(2,-3)（右上）两个格位延伸，
 * 整体呈三角形向右上展开。
 */
export const SLOT_DIRS: ReadonlyArray<readonly [number, number]> = [
	[3, -1],
	[2, -3],
];

/** 开局在地图上直接翻开的板块数（沿海起始板块 + 2 张乡村板块） */
export const INITIAL_REVEALED = 1 + SLOT_DIRS.length;

/**
 * 开局地图：
 * - 沿海起始板块固定在左下角；
 * - 从洗好的乡村牌堆顶翻出 2 张，分别拼在右侧 (3,-1) 与右上 (2,-3)，三张组成三角形；
 * - 牌堆剩余：其余乡村板块（洗匀）在前，核心板块在后（边陲荒原 → 古城压底）。
 */
export function setupMap(): { hexes: HexDef[]; deck: string[] } {
	const order = shuffle([...COUNTRY_TILE_IDS]);
	const hexes = buildMap();
	SLOT_DIRS.forEach(([q, r], i) => {
		hexes.push(...placeTile(order[i]!, q, r));
	});
	const deck = [...shuffle(order.slice(SLOT_DIRS.length)), ...CORE_TILE_IDS];
	return { hexes, deck };
}

/** 板块内 7 格的偏移：中心 + 6 环绕 */
const TILE_OFFSETS: ReadonlyArray<readonly [number, number]> = [
	[0, 0],
	...HEX_DIRS,
];

/** 7 个格偏移对应的模 7 余数（f(q,r)=q+3r mod 7），一格恰好对应一个余数 */
const OFFSET_BY_MOD: ReadonlyArray<readonly [number, number]> = (() => {
	const arr: Array<readonly [number, number]> = new Array(7);
	for (const o of TILE_OFFSETS) {
		const m = (((o[0] + 3 * o[1]) % 7) + 7) % 7;
		arr[m] = o;
	}
	return arr;
})();

/** 求某格所属板块的中心坐标 */
export function tileCenterOfCell(q: number, r: number): { q: number; r: number } {
	const m = (((q + 3 * r) % 7) + 7) % 7;
	const o = OFFSET_BY_MOD[m]!;
	return { q: q - o[0], r: r - o[1] };
}

/** 某板块格位（中心）包含的 7 格 id */
export function tileCellIds(cq: number, cr: number): string[] {
	return TILE_OFFSETS.map(([dq, dr]) => hexKey(cq + dq, cr + dr));
}

/**
 * 以英雄所在格为邻，返回可放置新板块的中心坐标：
 * - 只向 +a / +b 两个格位方向延伸（左下角起始，向右上呈三角形展开）；
 * - 板块必须与英雄所在格相邻（新板块至少有一格紧贴英雄格）；
 * - 该格位 7 格全部为空（板块按完美铺砌格位拼接，互不重叠，因此翻开一张不会挤占其他方向的格位）。
 */
export function exploreCenters(
	hero: { q: number; r: number },
	existingIds: Set<string>,
): { q: number; r: number }[] {
	const c0 = tileCenterOfCell(hero.q, hero.r);
	const neighborSlots = HEX_DIRS.map(([dq, dr]) =>
		tileCenterOfCell(hero.q + dq, hero.r + dr),
	);
	const out: { q: number; r: number }[] = [];
	for (const [dq, dr] of SLOT_DIRS) {
		const c = { q: c0.q + dq, r: c0.r + dr };
		const touches = neighborSlots.some((n) => n.q === c.q && n.r === c.r);
		if (!touches) continue;
		if (tileCellIds(c.q, c.r).every((id) => !existingIds.has(id))) out.push(c);
	}
	return out;
}
