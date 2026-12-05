import {
	cardBlocks,
	cardRoads,
	getCard,
	monsterBlocks,
	PORT_BLOCK,
	siteBlocks,
	waterBlocks,
} from "../data/cards";
import type { BlockIndex, PlacedCard, Port, Zone } from "./types";

export interface BlockCell {
	gx: number;
	gy: number;
	zone: Zone;
	/** 这个格位最上层的那张卡在 placed 里的下标 */
	cardIndex: number;
	block: BlockIndex;
}

export interface BlockGroup {
	zone: Zone;
	cells: BlockCell[];
}

/** 道路的一端 */
export interface RoadEnd {
	/** 端点所贴的区组 */
	zone: Zone;
	/** 端点是否落在城市边缘（卡边外侧没有区组） */
	atEdge: boolean;
	gx: number;
	gy: number;
}

export interface Road {
	/** 途经区组，按顺序排列 */
	path: Zone[];
	/** 可见长度：沿途经过的区组数 */
	length: number;
	/** 两端的描述；环路为空 */
	ends: RoadEnd[];
	loop: boolean;
	/** 途经的区组格 */
	cells: { gx: number; gy: number }[];
	/** 涉及的城市卡编号 */
	cardNos: number[];
}

export interface LineStat {
	/** 绝对格位坐标 */
	index: number;
	count: number;
	zones: Record<Zone, number>;
}

/** 棋盘上的一块海滩 */
export interface BeachOnBoard {
	cardIndex: number;
	cardNo: number;
	/** 海朝向哪一边 */
	side: "N" | "S" | "E" | "W";
	cityCells: { gx: number; gy: number }[];
	waterCells: { gx: number; gy: number }[];
}

/** 棋盘上的一个施工区组 */
export interface SiteOnBoard {
	cardIndex: number;
	cardNo: number;
	gx: number;
	gy: number;
	zone: Zone;
	/** 是否已经被别的卡盖住（＝完工） */
	covered: boolean;
}

/** 棋盘上的破坏王 */
export interface MonsterOnBoard {
	cardIndex: number;
	cardNo: number;
	/** 怪兽所在区组 */
	gx: number;
	gy: number;
	zone: Zone;
	/** 整张卡占据的 4 格，任何卡都不能压在这里 */
	cells: { gx: number; gy: number }[];
}

export interface Analysis {
	/** 当前可见（未被覆盖）的区组 */
	cells: BlockCell[];
	minGx: number;
	maxGx: number;
	minGy: number;
	maxGy: number;
	width: number;
	height: number;
	cellAt: (gx: number, gy: number) => BlockCell | null;
	/** 该格位是不是海水 */
	waterAt: (gx: number, gy: number) => boolean;
	/** 全部海格 */
	waterCells: { gx: number; gy: number }[];
	/** 棋盘上的海滩卡 */
	beaches: BeachOnBoard[];
	/** 棋盘上的施工区组 */
	sites: SiteOnBoard[];
	/** 棋盘上的破坏王 */
	monsters: MonsterOnBoard[];
	/** 格点 → 接在那里的路口朝向（用于判断道路会不会接通） */
	portDirs: Map<string, Side[]>;
	groups: Record<Zone, BlockGroup[]>;
	largest: Record<Zone, number>;
	totals: Record<Zone, number>;
	rows: LineStat[];
	cols: LineStat[];
	quads: { gx: number; gy: number; zone: Zone }[];
	roads: Road[];
	/** 每张卡被盖住的区组数，与 placed 顺序一致 */
	coveredByCard: number[];
	/** 被盖住的区组总数 */
	covered: number;
}

type Side = "T" | "B" | "L" | "R";

/** 路口在卡内的相对位置、朝向、朝外相邻区组 */
const PORT_GEOM: Record<
	Port,
	{ ox: number; oy: number; dir: Side; outDx: number; outDy: number }
> = {
	T0: { ox: 0.5, oy: 0, dir: "T", outDx: 0, outDy: -1 },
	T1: { ox: 1.5, oy: 0, dir: "T", outDx: 1, outDy: -1 },
	B0: { ox: 0.5, oy: 2, dir: "B", outDx: 0, outDy: 2 },
	B1: { ox: 1.5, oy: 2, dir: "B", outDx: 1, outDy: 2 },
	L0: { ox: 0, oy: 0.5, dir: "L", outDx: -1, outDy: 0 },
	L1: { ox: 0, oy: 1.5, dir: "L", outDx: -1, outDy: 1 },
	R0: { ox: 2, oy: 0.5, dir: "R", outDx: 2, outDy: 0 },
	R1: { ox: 2, oy: 1.5, dir: "R", outDx: 2, outDy: 1 },
};

const OPPOSITE_DIR: Record<Side, Side> = { T: "B", B: "T", L: "R", R: "L" };

/** 卡内局部区组对应的格位 */
export function blockCellOf(card: PlacedCard, block: BlockIndex) {
	return {
		gx: card.bx + (block % 2),
		gy: card.by + (block < 2 ? 0 : 1),
	};
}

/**
 * 海滩卡的海朝向哪一边。
 *
 * 海总是占满卡的一整行/列，所以只看卡自身的几何就够了，
 * 不受「城市区组是否被压住」影响。
 */
export function beachSide(
	cardNo: number,
	flipped = false,
): "N" | "S" | "E" | "W" {
	const water = waterBlocks(getCard(cardNo), flipped);
	const first = water[0] ?? 0;
	const flat = water.every((block) => Math.floor(block / 2) === Math.floor(first / 2));
	if (flat) return first < 2 ? "N" : "S";
	return first % 2 === 0 ? "W" : "E";
}

const EMPTY_ZONES = (): Record<Zone, number> => ({ R: 0, C: 0, I: 0, P: 0 });

/**
 * 把一组已放置的卡推导成完整的城市分析结果。
 * 后放的卡会盖住先放的卡：被覆盖的区组不再计入城市，压住的路段也会断开。
 */
export function analyze(placed: PlacedCard[]): Analysis {
	// 每个格位的最上层归属
	const owner = new Map<string, number>();
	placed.forEach((card, cardIndex) => {
		for (let block = 0; block < 4; block += 1) {
			const { gx, gy } = blockCellOf(card, block as BlockIndex);
			owner.set(`${gx},${gy}`, cardIndex);
		}
	});

	const coveredByCard = placed.map(() => 0);
	let covered = 0;

	const waterCells: { gx: number; gy: number }[] = [];
	const waterSet = new Set<string>();
	const beaches: BeachOnBoard[] = [];
	const sites: SiteOnBoard[] = [];
	const monsters: MonsterOnBoard[] = [];

	const cardsCells = placed.map((card, cardIndex) => {
		const blocks = cardBlocks(card);
		const water = new Set(waterBlocks(getCard(card.cardNo), card.flipped));
		const cells: (BlockCell | null)[] = [];
		const cityCells: { gx: number; gy: number }[] = [];
		const ownWater: { gx: number; gy: number }[] = [];

		for (let block = 0; block < 4; block += 1) {
			const index = block as BlockIndex;
			const { gx, gy } = blockCellOf(card, index);

			// 海格：不是城市区组，也不计入覆盖
			if (water.has(index)) {
				cells.push(null);
				ownWater.push({ gx, gy });
				waterCells.push({ gx, gy });
				waterSet.add(`${gx},${gy}`);
				continue;
			}

			// 与是否被覆盖无关，先记下这张卡自己的城市区组位置
			cityCells.push({ gx, gy });

			if (owner.get(`${gx},${gy}`) === cardIndex) {
				cells.push({
					gx,
					gy,
					zone: blocks[block]!,
					cardIndex,
					block: index,
				});
			} else {
				cells.push(null);
				coveredByCard[cardIndex] = (coveredByCard[cardIndex] ?? 0) + 1;
				covered += 1;
			}
		}

		if (ownWater.length) {
			beaches.push({
				cardIndex,
				cardNo: card.cardNo,
				side: beachSide(card.cardNo, card.flipped),
				cityCells,
				waterCells: ownWater,
			});
		}

		const site = siteBlocks(getCard(card.cardNo), card.flipped);
		if (site !== null) {
			const { gx, gy } = blockCellOf(card, site);
			sites.push({
				cardIndex,
				cardNo: card.cardNo,
				gx,
				gy,
				zone: blocks[site]!,
				covered: owner.get(`${gx},${gy}`) !== cardIndex,
			});
		}

		const monster = monsterBlocks(getCard(card.cardNo), card.flipped);
		if (monster !== null) {
			const { gx, gy } = blockCellOf(card, monster);
			monsters.push({
				cardIndex,
				cardNo: card.cardNo,
				gx,
				gy,
				zone: blocks[monster]!,
				cells: [0, 1, 2, 3].map((index) =>
					blockCellOf(card, index as BlockIndex),
				),
			});
		}

		return cells;
	});

	const cells: BlockCell[] = [];
	for (const list of cardsCells) {
		for (const cell of list) if (cell) cells.push(cell);
	}

	const byPos = new Map<string, BlockCell>();
	for (const cell of cells) byPos.set(`${cell.gx},${cell.gy}`, cell);

	const cellAt = (gx: number, gy: number): BlockCell | null =>
		byPos.get(`${gx},${gy}`) ?? null;

	const waterAt = (gx: number, gy: number): boolean =>
		waterSet.has(`${gx},${gy}`);

	const gxList = cells.map((cell) => cell.gx);
	const gyList = cells.map((cell) => cell.gy);
	const minGx = gxList.length ? Math.min(...gxList) : 0;
	const maxGx = gxList.length ? Math.max(...gxList) : -1;
	const minGy = gyList.length ? Math.min(...gyList) : 0;
	const maxGy = gyList.length ? Math.max(...gyList) : -1;

	/* ---------- 连通组 ---------- */

	const groups: Record<Zone, BlockGroup[]> = { R: [], C: [], I: [], P: [] };
	const totals = EMPTY_ZONES();
	for (const cell of cells) totals[cell.zone] += 1;

	const visited = new Set<string>();
	for (const cell of cells) {
		const key = `${cell.gx},${cell.gy}`;
		if (visited.has(key)) continue;
		const group: BlockGroup = { zone: cell.zone, cells: [] };
		const queue: BlockCell[] = [cell];
		visited.add(key);
		while (queue.length) {
			const current = queue.pop()!;
			group.cells.push(current);
			for (const [dx, dy] of [
				[0, -1],
				[0, 1],
				[-1, 0],
				[1, 0],
			] as const) {
				const next = cellAt(current.gx + dx, current.gy + dy);
				if (!next || next.zone !== cell.zone) continue;
				const nextKey = `${next.gx},${next.gy}`;
				if (visited.has(nextKey)) continue;
				visited.add(nextKey);
				queue.push(next);
			}
		}
		groups[cell.zone].push(group);
	}

	const largest = EMPTY_ZONES();
	for (const zone of ["R", "C", "I", "P"] as const) {
		largest[zone] = groups[zone].reduce(
			(max, group) => Math.max(max, group.cells.length),
			0,
		);
	}

	/* ---------- 行列统计 ---------- */

	const rowZones = new Map<number, Record<Zone, number>>();
	const colZones = new Map<number, Record<Zone, number>>();
	for (const cell of cells) {
		const row = rowZones.get(cell.gy) ?? EMPTY_ZONES();
		row[cell.zone] += 1;
		rowZones.set(cell.gy, row);
		const col = colZones.get(cell.gx) ?? EMPTY_ZONES();
		col[cell.zone] += 1;
		colZones.set(cell.gx, col);
	}

	const toLine = ([index, zones]: [number, Record<Zone, number>]): LineStat => ({
		index,
		count: zones.R + zones.C + zones.I + zones.P,
		zones,
	});
	const rows = [...rowZones.entries()].sort((a, b) => a[0] - b[0]).map(toLine);
	const cols = [...colZones.entries()].sort((a, b) => a[0] - b[0]).map(toLine);

	/* ---------- 2x2 同型窗口 ---------- */

	const quads: { gx: number; gy: number; zone: Zone }[] = [];
	for (const cell of cells) {
		const right = cellAt(cell.gx + 1, cell.gy);
		const down = cellAt(cell.gx, cell.gy + 1);
		const diagonal = cellAt(cell.gx + 1, cell.gy + 1);
		if (!right || !down || !diagonal) continue;
		if (
			cell.zone === right.zone &&
			cell.zone === down.zone &&
			cell.zone === diagonal.zone
		) {
			quads.push({ gx: cell.gx, gy: cell.gy, zone: cell.zone });
		}
	}

	/* ---------- 路网 ---------- */

	interface GraphEdge {
		a: string;
		b: string;
		kind: "road" | "link";
	}

	const edges: GraphEdge[] = [];
	const adjacency = new Map<string, number[]>();
	const pushEdge = (edge: GraphEdge) => {
		const index = edges.push(edge) - 1;
		for (const node of [edge.a, edge.b]) {
			const list = adjacency.get(node);
			if (list) list.push(index);
			else adjacency.set(node, [index]);
		}
	};

	const visibleBlock = (cardIndex: number, block: BlockIndex) =>
		Boolean(cardsCells[cardIndex]?.[block]);

	placed.forEach((card, cardIndex) => {
		for (const road of cardRoads(card)) {
			const chain: { id: string; kind: "port" | "block"; block: BlockIndex }[] =
				[{ id: `${cardIndex}:p${road.from}`, kind: "port", block: PORT_BLOCK[road.from] }];
			for (const block of road.blocks) {
				chain.push({ id: `${cardIndex}:b${block}`, kind: "block", block });
			}
			chain.push({
				id: `${cardIndex}:p${road.to}`,
				kind: "port",
				block: PORT_BLOCK[road.to],
			});

			for (let i = 0; i + 1 < chain.length; i += 1) {
				const from = chain[i]!;
				const to = chain[i + 1]!;
				if (!visibleBlock(cardIndex, from.block)) continue;
				if (!visibleBlock(cardIndex, to.block)) continue;
				pushEdge({ a: from.id, b: to.id, kind: "road" });
			}
		}
	});

	// 跨卡连接：同一格点、朝向相对的两个路口相连
	const portsByPoint = new Map<
		string,
		{ id: string; dir: Side }[]
	>();
	placed.forEach((card, cardIndex) => {
		const used = new Set<Port>();
		for (const road of cardRoads(card)) {
			for (const port of [road.from, road.to]) {
				if (used.has(port)) continue;
				used.add(port);
				if (!visibleBlock(cardIndex, PORT_BLOCK[port])) continue;
				const geom = PORT_GEOM[port];
				const key = `${card.bx + geom.ox},${card.by + geom.oy}`;
				const list = portsByPoint.get(key) ?? [];
				list.push({ id: `${cardIndex}:p${port}`, dir: geom.dir });
				portsByPoint.set(key, list);
			}
		}
	});

	for (const list of portsByPoint.values()) {
		for (const left of list) {
			for (const right of list) {
				if (left === right) continue;
				if (OPPOSITE_DIR[left.dir] !== right.dir) continue;
				// 每一对只记一次
				if (left.dir !== "T" && left.dir !== "L") continue;
				pushEdge({ a: left.id, b: right.id, kind: "link" });
			}
		}
	}

	/** 格点 → 接在那里的路口朝向 */
	const portDirs = new Map<string, Side[]>();
	for (const [key, list] of portsByPoint) {
		portDirs.set(
			key,
			list.map((item) => item.dir),
		);
	}

	const otherNode = (edge: GraphEdge, node: string) =>
		edge.a === node ? edge.b : edge.a;

	const parseNode = (node: string) => {
		const [cardText, tag] = node.split(":") as [string, string];
		return { cardIndex: Number(cardText), tag };
	};

	const usedRoads = new Set<number>();
	const roads: Road[] = [];

	edges.forEach((edge, edgeIndex) => {
		if (edge.kind !== "road" || usedRoads.has(edgeIndex)) return;

		const componentSet = new Set<number>([edgeIndex]);
		const componentNodes = new Set<string>();
		const queue = [edgeIndex];
		while (queue.length) {
			const currentIndex = queue.pop()!;
			const current = edges[currentIndex]!;
			for (const node of [current.a, current.b]) {
				if (componentNodes.has(node)) continue;
				componentNodes.add(node);
				for (const nextIndex of adjacency.get(node) ?? []) {
					if (componentSet.has(nextIndex)) continue;
					componentSet.add(nextIndex);
					queue.push(nextIndex);
				}
			}
		}
		for (const index of componentSet) {
			if (edges[index]?.kind === "road") usedRoads.add(index);
		}

		const degree = (node: string) =>
			(adjacency.get(node) ?? []).filter((index) => componentSet.has(index))
				.length;
		const endNodes = [...componentNodes].filter((node) => degree(node) === 1);
		const loop = endNodes.length === 0;

		// 沿链行走，得到有序节点
		const seen = new Set<number>();
		const startNode = endNodes[0] ?? [...componentNodes][0]!;
		const walk: string[] = [startNode];
		let cursor = startNode;
		let incoming: number | undefined;
		for (let guard = 0; guard < 4096; guard += 1) {
			const candidates = (adjacency.get(cursor) ?? []).filter(
				(index) => index !== incoming && !seen.has(index),
			);
			const nextIndex = candidates[0];
			if (nextIndex === undefined) break;
			seen.add(nextIndex);
			const next = edges[nextIndex]!;
			incoming = nextIndex;
			cursor = otherNode(next, cursor);
			walk.push(cursor);
			if (cursor === startNode) break;
		}

		const path: Zone[] = [];
		const cellsOfRoad: { gx: number; gy: number }[] = [];
		const cardNos = new Set<number>();
		let length = 0;
		for (const node of walk) {
			const { cardIndex, tag } = parseNode(node);
			if (!tag.startsWith("b")) continue;
			const block = Number(tag.slice(1)) as BlockIndex;
			const cell = cardsCells[cardIndex]?.[block];
			if (!cell) continue;
			length += 1;
			path.push(cell.zone);
			cellsOfRoad.push({ gx: cell.gx, gy: cell.gy });
			cardNos.add(placed[cardIndex]?.cardNo ?? 0);
		}

		const ends: RoadEnd[] = endNodes.map((node) => {
			const { cardIndex, tag } = parseNode(node);
			const card = placed[cardIndex];
			if (!card) return { zone: "P", atEdge: false, gx: 0, gy: 0 };
			if (tag.startsWith("b")) {
				const block = Number(tag.slice(1)) as BlockIndex;
				const cell = cardsCells[cardIndex]?.[block];
				return {
					zone: cell?.zone ?? "P",
					atEdge: false,
					gx: cell?.gx ?? 0,
					gy: cell?.gy ?? 0,
				};
			}
			const port = tag.slice(1) as Port;
			const geom = PORT_GEOM[port];
			const cell = cardsCells[cardIndex]?.[PORT_BLOCK[port]];
			return {
				zone: cell?.zone ?? "P",
				atEdge: !cellAt(card.bx + geom.outDx, card.by + geom.outDy),
				gx: cell?.gx ?? 0,
				gy: cell?.gy ?? 0,
			};
		});

		roads.push({
			path,
			length,
			ends,
			loop,
			cells: cellsOfRoad,
			cardNos: [...cardNos],
		});
	});

	return {
		cells,
		minGx,
		maxGx,
		minGy,
		maxGy,
		width: Math.max(0, maxGx - minGx + 1),
		height: Math.max(0, maxGy - minGy + 1),
		cellAt,
		waterAt,
		waterCells,
		beaches,
		sites,
		monsters,
		portDirs,
		groups,
		largest,
		totals,
		rows,
		cols,
		quads,
		roads,
		coveredByCard,
		covered,
	};
}

/** 区组格是否贴着城市边缘（某个正交方向没有区组） */
export function isEdgeCell(analysis: Analysis, gx: number, gy: number): boolean {
	return (
		!analysis.cellAt(gx, gy - 1) ||
		!analysis.cellAt(gx, gy + 1) ||
		!analysis.cellAt(gx - 1, gy) ||
		!analysis.cellAt(gx + 1, gy)
	);
}

/** 候选卡的路口是否已经和现有道路接通（施工区域「关门歇业」用） */
export function roadWouldConnect(
	analysis: Analysis,
	card: PlacedCard,
): boolean {
	for (const road of cardRoads(card)) {
		for (const port of [road.from, road.to]) {
			const geom = PORT_GEOM[port];
			const key = `${card.bx + geom.ox},${card.by + geom.oy}`;
			const dirs = analysis.portDirs.get(key) ?? [];
			if (dirs.includes(OPPOSITE_DIR[geom.dir])) return true;
		}
	}
	return false;
}

/** 候选卡的所有道路端口是否都接到已有道路（道路工程「完美连接」用） */
export function allPortsConnected(
	analysis: Analysis,
	card: PlacedCard,
): boolean {
	let ports = 0;
	for (const road of cardRoads(card)) {
		for (const port of [road.from, road.to]) {
			ports += 1;
			const geom = PORT_GEOM[port];
			const key = `${card.bx + geom.ox},${card.by + geom.oy}`;
			const dirs = analysis.portDirs.get(key) ?? [];
			if (!dirs.includes(OPPOSITE_DIR[geom.dir])) return false;
		}
	}
	return ports > 0;
}

/** 该区组是否与水格正交相邻（即贴着水岸） */
export function isBeachAdjacent(
	analysis: Analysis,
	gx: number,
	gy: number,
): boolean {
	return (
		analysis.waterAt(gx, gy - 1) ||
		analysis.waterAt(gx, gy + 1) ||
		analysis.waterAt(gx - 1, gy) ||
		analysis.waterAt(gx + 1, gy)
	);
}

/** 所有贴着水岸的区组 */
export function beachAdjacentCells(analysis: Analysis): BlockCell[] {
	return analysis.cells.filter((cell) =>
		isBeachAdjacent(analysis, cell.gx, cell.gy),
	);
}

/** 水岸线围出的可建造范围（含端点）；没设限的方向为 ±Infinity */
export interface ShoreBounds {
	minGx: number;
	maxGx: number;
	minGy: number;
	maxGy: number;
}

/**
 * 由场上已有的海滩卡推出水岸线。
 *
 * 海格所在的那一整行/列就是水岸线的外侧，之后的卡牌不能越过它继续向外铺，
 * 所以限制是「整条线」而不是那两个海格。
 */
export function shoreBounds(analysis: Analysis): ShoreBounds {
	const bounds: ShoreBounds = {
		minGx: -Infinity,
		maxGx: Infinity,
		minGy: -Infinity,
		maxGy: Infinity,
	};
	for (const beach of analysis.beaches) {
		const gxs = beach.waterCells.map((cell) => cell.gx);
		const gys = beach.waterCells.map((cell) => cell.gy);
		if (beach.side === "E") {
			bounds.maxGx = Math.min(bounds.maxGx, Math.min(...gxs) - 1);
		} else if (beach.side === "W") {
			bounds.minGx = Math.max(bounds.minGx, Math.max(...gxs) + 1);
		} else if (beach.side === "N") {
			bounds.minGy = Math.max(bounds.minGy, Math.max(...gys) + 1);
		} else {
			bounds.maxGy = Math.min(bounds.maxGy, Math.min(...gys) - 1);
		}
	}
	return bounds;
}

/** 区组格 → 所在道路的索引 */
export function cellRoadIndex(analysis: Analysis): Map<string, number> {
	const map = new Map<string, number>();
	analysis.roads.forEach((road, index) => {
		for (const cell of road.cells) map.set(`${cell.gx},${cell.gy}`, index);
	});
	return map;
}

/** 区组格是否位于城市角落（两个正交方向同时为空） */
export function isCornerCell(analysis: Analysis, gx: number, gy: number): boolean {
	const up = Boolean(analysis.cellAt(gx, gy - 1));
	const down = Boolean(analysis.cellAt(gx, gy + 1));
	const left = Boolean(analysis.cellAt(gx - 1, gy));
	const right = Boolean(analysis.cellAt(gx + 1, gy));
	return (!up && !left) || (!up && !right) || (!down && !left) || (!down && !right);
}

/** 四邻域中已存在的区组 */
export function neighbors4(
	analysis: Analysis,
	gx: number,
	gy: number,
): BlockCell[] {
	return (
		[
			[0, -1],
			[0, 1],
			[-1, 0],
			[1, 0],
		] as const
	)
		.map(([dx, dy]) => analysis.cellAt(gx + dx, gy + dy))
		.filter((cell): cell is BlockCell => cell !== null);
}

/** 对角四邻域中已存在的区组 */
export function neighborsDiagonal(
	analysis: Analysis,
	gx: number,
	gy: number,
): BlockCell[] {
	return (
		[
			[-1, -1],
			[1, -1],
			[-1, 1],
			[1, 1],
		] as const
	)
		.map(([dx, dy]) => analysis.cellAt(gx + dx, gy + dy))
		.filter((cell): cell is BlockCell => cell !== null);
}

/** 城市里所有可见区组 */
export function allCells(analysis: Analysis): BlockCell[] {
	return analysis.cells;
}

export { getCard };
