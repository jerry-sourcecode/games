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
    {
        id: "taskmaster",
        name: "模仿大师",
        source: "expansion",
        villainId: "taskmaster-villain-taskmaster",
        stages: [
            { mainSchemeId: "taskmaster-main-scheme-hunting-down-heroes-2", maxThreat: 12 },
        ],
        encounterSets: ["taskmaster"],
        modularSets: EXPANSION_MODULAR_IDS,
        recommendedModular: "weap-master",
        mechanics: ["captured-allies", "hydra-patrol-setup", "hero-form-punish"],
        playable: true,
    },
    {
        id: "red-skull",
        name: "红骷髅",
        source: "expansion",
        villainId: "red-skull-villain-red-skull",
        stages: [
            { mainSchemeId: "red-skull-main-scheme-the-rise-of-the-red-skull", maxThreat: 8 },
            { mainSchemeId: "red-skull-main-scheme-new-world-hydra", maxThreat: 12 },
        ],
        encounterSets: ["red-skull"],
        modularSets: EXPANSION_MODULAR_IDS,
        recommendedModular: "hydra-assault",
        mechanics: ["side-scheme-deck", "villain-attack-per-side-scheme", "multi-main-scheme"],
        playable: true,
    },
    {
        id: "zola",
        name: "佐拉",
        source: "expansion",
        villainId: "zola-villain-zola",
        stages: [
            { mainSchemeId: "zola-main-scheme-the-island-of-dr-zola", maxThreat: 6 },
            { mainSchemeId: "zola-main-scheme-the-mad-doctor-2", maxThreat: 8 },
        ],
        encounterSets: ["zola"],
        modularSets: EXPANSION_MODULAR_IDS,
        recommendedModular: "hydra-assault",
        mechanics: ["test-counters", "setup-side-schemes", "multi-main-scheme"],
        playable: true,
    },
    {
        id: "risky-business",
        name: "绿魔",
        source: "expansion",
        villainId: "risky-business-villain-norman-osborn",
        stages: [
            { mainSchemeId: "risky-business-main-scheme-hostile-takeover-2", maxThreat: 7 },
            { mainSchemeId: "risky-business-main-scheme-corporate-acquisition-2", maxThreat: 10 },
        ],
        encounterSets: ["risky-business"],
        modularSets: EXPANSION_MODULAR_IDS,
        recommendedModular: "goblin-gimmicks",
        mechanics: ["environment-flip", "notoriety-madness-counters", "multi-main-scheme"],
        playable: true,
    },
    /* ---- 第五批：剩余 3 个剧本（单人适配版） ---- */
    {
        id: "kang",
        name: "康",
        source: "expansion",
        villainId: "exp-kang-villain-kang-the-conqueror",
        stages: [
            { mainSchemeId: "kang-main-scheme-the-chronopolis", maxThreat: 1 },
            { mainSchemeId: "kang-main-scheme-the-chronopolis-2", maxThreat: 12 },
            { mainSchemeId: "kang-main-scheme-the-master-of-time", maxThreat: 1 },
            { mainSchemeId: "kang-main-scheme-the-master-of-time-3", maxThreat: 1 },
            { mainSchemeId: "kang-main-scheme-the-realm-of-rama-tut", maxThreat: 1 },
            { mainSchemeId: "kang-main-scheme-the-realm-of-rama-tut-2", maxThreat: 7 },
            { mainSchemeId: "kang-main-scheme-kangs-wrath", maxThreat: 1 },
            { mainSchemeId: "kang-main-scheme-kangs-wrath-2", maxThreat: 1 },
        ],
        encounterSets: ["kang"],
        modularSets: EXPANSION_MODULAR_IDS,
        recommendedModular: "temporal",
        mechanics: ["time-zones", "multi-villain-forms", "multi-main-scheme"],
        playable: true,
    },
    {
        id: "mutagen-formula",
        name: "绿魔（人体强化药剂公式）",
        source: "expansion",
        villainId: "risky-business-villain-green-goblin-3",
        stages: [
            { mainSchemeId: "mutagen-formula-main-scheme-unleashing-the-mutagen", maxThreat: 1 },
            { mainSchemeId: "mutagen-formula-main-scheme-unleashing-the-mutagen-2", maxThreat: 7 },
            { mainSchemeId: "mutagen-formula-main-scheme-mutagen-cloud", maxThreat: 1 },
            { mainSchemeId: "mutagen-formula-main-scheme-unleashing-the-mutagen-3", maxThreat: 11 },
        ],
        encounterSets: ["mutagen-formula"],
        modularSets: EXPANSION_MODULAR_IDS,
        recommendedModular: "goblin-gimmicks",
        mechanics: ["goblin-minions", "stage-scaling", "multi-main-scheme"],
        playable: true,
    },
    {
        id: "wrecking-crew",
        name: "拆迁组",
        source: "expansion",
        villainId: "mutagen-formula-villain-green-goblin",
        stages: [
            { mainSchemeId: "wrecking-crew-main-scheme-breakout", maxThreat: 1 },
            { mainSchemeId: "wrecking-crew-main-scheme-breakout-2", maxThreat: 12 },
        ],
        encounterSets: [
            "wrecking-crew",
            "wrecker",
            "piledriver",
            "bulldozer",
            "thunderball",
        ],
        modularSets: EXPANSION_MODULAR_IDS,
        recommendedModular: "a-mess-of-things",
        mechanics: ["four-villains", "villain-side-schemes", "current-villain-token"],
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
