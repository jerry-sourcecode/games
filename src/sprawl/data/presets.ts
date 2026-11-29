import { analyze } from "../game/analyze";
import { scoreCity } from "../game/score";
import type { PlacedCard } from "../game/types";

export interface SelfCheck {
	name: string;
	placed: PlacedCard[];
	objectives: number[];
	/** 海滩目标卡编号（1~4），不填表示没启用扩展 */
	beach?: number;
	/** 施工区域任务卡编号（1~4），不填表示没启用扩展 */
	cz?: number;
	/** 期望值，key 形如 base.blockTotal / obj.1 / beach / cz / info.water */
	expect: Record<string, number>;
	/** 期望的区组网格，每行一串区组字母 */
	expectGrid?: string[];
}

/**
 * 只用两张卡就能覆盖大部分判定：
 * 行列为 4x2，四邻域、对角、边缘、角落、道路端口对齐全都能验证。
 */
export const SELF_CHECKS: SelfCheck[] = [
	{
		name: "两张卡并排",
		placed: [
			{ cardNo: 1, bx: 0, by: 0, flipped: false },
			{ cardNo: 2, bx: 2, by: 0, flipped: false },
		],
		objectives: [3, 4, 7],
		expect: {
			"base.blockTotal": 4,
			"base.roadCount": 4,
			"base.total": 0,
			"obj.1": -4,
			"obj.3": -4,
			"obj.4": -8,
			"obj.7": -4,
			"obj.8": 1,
			"obj.10": 2,
			"obj.12": 1,
			"obj.16": 2,
			"obj.17": 4,
			"obj.18": 6,
		},
		expectGrid: ["CPIC", "IRPR"],
	},
	{
		name: "单卡旋转 180°",
		placed: [{ cardNo: 1, bx: 0, by: 0, flipped: true }],
		objectives: [3],
		expect: {
			"base.blockTotal": 4,
			"base.roadCount": 2,
			"obj.3": -2,
		},
		expectGrid: ["RI", "PC"],
	},
	{
		name: "两张卡上下叠放（道路跨卡连通）",
		placed: [
			{ cardNo: 2, bx: 0, by: 0, flipped: false },
			{ cardNo: 2, bx: 0, by: 2, flipped: false },
		],
		objectives: [11, 12, 16],
		expect: {
			"base.blockTotal": 4,
			"base.roadCount": 3,
			"obj.3": -4,
			"obj.11": 2,
			"obj.12": 2,
			"obj.16": 2,
			"obj.18": 6,
		},
		expectGrid: ["IC", "PR", "IC", "PR"],
	},
	{
		name: "错位覆盖（压住一个区组并把路截断）",
		placed: [
			{ cardNo: 1, bx: 0, by: 0, flipped: false },
			{ cardNo: 2, bx: 1, by: 1, flipped: false },
		],
		objectives: [1, 3],
		expect: {
			"base.blockTotal": 5,
			"base.roadCount": 4,
			"info.covered": 1,
			"obj.1": -2,
			"obj.3": -4,
		},
		expectGrid: ["CP.", "IIC", ".PR"],
	},
	{
		name: "海滩卡贴在城西（海朝西侧外）",
		placed: [
			{ cardNo: 1, bx: 0, by: 0, flipped: false },
			{ cardNo: 101, bx: -2, by: 0, flipped: false },
		],
		objectives: [3],
		beach: 3,
		expect: {
			"info.water": 2,
			"info.covered": 0,
			// 半岛：只有一条水岸线时不得分
			"beach": 0,
		},
		expectGrid: ["CCP", "RIR"],
	},
	{
		name: "海滩卡贴在城东（旋转后海朝东侧外）",
		placed: [
			{ cardNo: 1, bx: 0, by: 0, flipped: false },
			{ cardNo: 101, bx: 2, by: 0, flipped: true },
		],
		objectives: [3],
		beach: 4,
		expect: {
			"info.water": 2,
			// 海滨区：只有 (2,0) 的住宅贴水
			"beach": 1,
		},
		expectGrid: ["CPR", "IRC"],
	},
	{
		name: "施工区域：1 个工地未完工",
		placed: [
			{ cardNo: 1, bx: 0, by: 0, flipped: false },
			{ cardNo: 201, bx: 1, by: 1, flipped: false },
		],
		objectives: [3],
		cz: 1,
		expect: {
			"info.openSites": 1,
			// 夷为平地：1 行 + 1 列
			"cz": -2,
		},
	},
	{
		name: "施工区域：工地被盖住即完工",
		placed: [
			{ cardNo: 1, bx: 0, by: 0, flipped: false },
			{ cardNo: 201, bx: 1, by: 1, flipped: false },
			{ cardNo: 2, bx: 1, by: 1, flipped: false },
		],
		objectives: [3],
		cz: 2,
		expect: {
			"info.openSites": 0,
			"cz": 0,
		},
	},
	{
		name: "施工区域：两个工地未完工",
		placed: [
			{ cardNo: 1, bx: 0, by: 0, flipped: false },
			{ cardNo: 201, bx: 1, by: 1, flipped: false },
			{ cardNo: 202, bx: 3, by: 1, flipped: false },
		],
		objectives: [3],
		cz: 2,
		expect: {
			"info.openSites": 2,
			// 突然拆除：每个 -2
			"cz": -4,
		},
	},
];

/** 运行自检，返回失败项 */
export function runSelfChecks(): { name: string; failures: string[] }[] {
	return SELF_CHECKS.map((check) => {
		const analysis = analyze(check.placed);
		const score = scoreCity(
			check.placed,
			check.objectives,
			analysis,
			check.beach,
			check.cz,
		);
		const actual: Record<string, number> = {
			"base.blockTotal": score.base.blockTotal,
			"base.roadCount": score.base.roadCount,
			"base.total": score.base.total,
			"info.covered": analysis.covered,
			"info.water": analysis.waterCells.length,
			"info.openSites": analysis.sites.filter((site) => !site.covered).length,
			"beach": score.beach?.score ?? 0,
			"cz": score.cz?.score ?? 0,
			...Object.fromEntries(
				score.objectives.map((item) => [`obj.${item.no}`, item.score]),
			),
		};
		// 期望里出现但没被纳入本局目标的目标卡，单独求值
		for (const key of Object.keys(check.expect)) {
			const match = /^obj\.(\d+)$/.exec(key);
			if (!match) continue;
			if (key in actual) continue;
			const no = Number(match[1]);
			const single = scoreCity(check.placed, [no], analysis);
			actual[key] = single.objectives[0]?.score ?? 0;
		}

		const failures: string[] = [];
		for (const [key, want] of Object.entries(check.expect)) {
			const got = actual[key];
			if (got !== want) failures.push(`${key}: 期望 ${want}，实际 ${got}`);
		}

		if (check.expectGrid) {
			const rows: string[] = [];
			for (let gy = analysis.minGy; gy <= analysis.maxGy; gy += 1) {
				let text = "";
				for (let gx = analysis.minGx; gx <= analysis.maxGx; gx += 1) {
					text += analysis.cellAt(gx, gy)?.zone ?? ".";
				}
				rows.push(text);
			}
			const want = check.expectGrid;
			if (rows.length !== want.length) {
				failures.push(`网格行数：期望 ${want.length}，实际 ${rows.length}`);
			} else {
				rows.forEach((row, index) => {
					if (row !== want[index]) {
						failures.push(`第 ${index + 1} 行：期望 ${want[index]}，实际 ${row}`);
					}
				});
			}
		}
		return { name: check.name, failures };
	});
}
