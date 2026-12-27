/**
 * 《漫威群英传》反派剧本注册表
 *
 * 单一数据源：开局构建（主线密谋 / 遭遇牌库）、可选剧本列表、默认模组推荐都从这里读取。
 * 基础包 3 个剧本已登记；扩展包剧本在阶段 2 逐个接入时追加到 EXPANSION_SCENARIOS
 * （数据就绪但引擎未支持的剧本可先以 playable=false 登记，不进入可选列表）。
 *
 * 字段说明见 game/types.ts 的 ScenarioDef：
 *   - stages         主线密谋阶段（按推进顺序）与每阶段威胁阈值
 *   - encounterSets  剧本专属遭遇组（CardDef.set，由引擎自动追加 standard / expert）
 *   - modularSets    可选模组组 id（不含 standard / expert）
 *   - recommendedModular 开局默认推荐的模组组
 *   - mechanics      该剧本需要的引擎专属机制标签（阶段 2 排期与实现对照用）
 */

import type { ScenarioDef } from "../game/types";

/** 基础包模组遭遇组 id（与 cards.ts 的 MODULAR_SETS 对应） */
export const CORE_MODULAR_IDS = [
    "bomb-scare",
    "masters-of-evil",
    "under-attack",
    "legions-of-hydra",
    "the-doomsday-chair",
];

/** 基础包 3 个反派剧本 */
export const CORE_SCENARIOS: ScenarioDef[] = [
    {
        id: "klaw",
        name: "克劳",
        source: "core",
        villainId: "klaw-villain-klaw",
        stages: [
            { mainSchemeId: "klaw-main_scheme-underground-distribution", maxThreat: 6 },
            { mainSchemeId: "klaw-main_scheme-secret-rendezvous", maxThreat: 8 },
        ],
        encounterSets: ["klaw"],
        modularSets: CORE_MODULAR_IDS,
        recommendedModular: "masters-of-evil",
        mechanics: ["side-scheme-setup", "multi-main-scheme"],
        playable: true,
    },
    {
        id: "rhino",
        name: "犀牛人",
        source: "core",
        villainId: "rhino-villain-rhino",
        stages: [{ mainSchemeId: "rhino-main_scheme-the-break-in", maxThreat: 7 }],
        encounterSets: ["rhino"],
        modularSets: CORE_MODULAR_IDS,
        recommendedModular: "bomb-scare",
        mechanics: ["attachment-armor-pool"],
        playable: true,
    },
    {
        id: "ultron",
        name: "奥创",
        source: "core",
        villainId: "ultron-villain-ultron",
        stages: [
            { mainSchemeId: "ultron-main_scheme-the-crimson-cowl", maxThreat: 3 },
            { mainSchemeId: "ultron-main_scheme-assault-on-norad", maxThreat: 10 },
            { mainSchemeId: "ultron-main_scheme-countdown-to-oblivion", maxThreat: 5 },
        ],
        encounterSets: ["ultron"],
        modularSets: CORE_MODULAR_IDS,
        recommendedModular: "under-attack",
        mechanics: ["drone-tokens", "multi-main-scheme"],
        playable: true,
    },
];

/**
 * 扩展包剧本（阶段 2 接入：每条登记后把 playable 置 true 即进入可选列表）
 * 备注（素材分组）：
 *   交叉骨 crossbones、吸收人 absorbing-man、模仿大师 taskmaster、佐拉 zola、
 *   红骷髅 red-skull（红骷髅战役 5 连战）、拆迁组 wrecking-crew（4 反派同场）、
 *   康 kang（多形态）、绿魔 risky-business / mutagen-formula（双剧本）、乌木喉 ebony-maw。
 */
/** 扩展包可选模组组（按 EXPANSION_MODULAR_SETS） */
export const EXPANSION_MODULAR_IDS = [
    "hydra-assault",
    "hydra-patrol",
    "weap-master",
    "a-mess-of-things",
    "power-drain",
    "running-interference",
    "goblin-gimmicks",
    "anachronauts",
    "temporal",
    "mot",
];

/** 第一批接入引擎的扩展包剧本 */
export const EXPANSION_SCENARIOS: ScenarioDef[] = [
    {
        id: "crossbones",
        name: "交叉骨",
        source: "expansion",
        villainId: "crossbones-villain-crossbones",
        stages: [
            { mainSchemeId: "crossbones-main-scheme-attack-on-mount-athena", maxThreat: 3 },
            { mainSchemeId: "crossbones-main-scheme-the-infinity-stone", maxThreat: 6 },
            { mainSchemeId: "crossbones-main-scheme-the-infinity-stone-2", maxThreat: 6 },
        ],
        encounterSets: ["crossbones"],
        modularSets: EXPANSION_MODULAR_IDS,
        recommendedModular: "hydra-assault",
        mechanics: ["experimental-weapons", "weapon-attachments", "multi-main-scheme"],
        playable: true,
    },
    {
        id: "absorbing-man",
        name: "吸收人",
        source: "expansion",
        villainId: "absorbing-man-villain-absorbing-man",
        stages: [
            { mainSchemeId: "absorbing-man-main-scheme-none-shall-pass", maxThreat: 12 },
        ],
        encounterSets: ["absorbing-man"],
        modularSets: EXPANSION_MODULAR_IDS,
        recommendedModular: "hydra-patrol",
        mechanics: ["environment-traits", "delay-counters", "setup-reveal-environment"],
        playable: true,
    },
];

/** 全部已登记剧本（核心 + 扩展） */
export const SCENARIOS: ScenarioDef[] = [...CORE_SCENARIOS, ...EXPANSION_SCENARIOS];

/** 可在选择界面使用的剧本 */
export const PLAYABLE_SCENARIOS: ScenarioDef[] = SCENARIOS.filter((s) => s.playable);

export const findScenario = (id: string): ScenarioDef | null =>
    SCENARIOS.find((s) => s.id === id) ?? null;

export const findScenarioByVillain = (villainId: string): ScenarioDef | null =>
    SCENARIOS.find((s) => s.villainId === villainId) ?? null;

/** 剧本遭遇牌库的牌集列表（不含 standard / expert；modularId 为空则不加入模组组） */
export function scenarioEncounterSets(
    scenario: ScenarioDef,
    modularId = "",
    expert = false,
): string[] {
    return [
        ...scenario.encounterSets,
        "standard",
        modularId,
        ...(expert ? ["expert"] : []),
    ].filter(Boolean);
}
