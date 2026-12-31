/**
 * 《漫威群英传》游戏状态（基础款全卡完整规则版）
 *
 * 对局范围：5 位官方英雄 × 3 位反派，官方基础包 190 张卡 + 民间玩家牌 11 张（共 233 张实体卡 + 虚拟爪牙）。民间玩家牌为火风暴 / 神奇女侠系列，源素材不含对应身份卡，暂不提供可选英雄；其点燃 / 亚马逊机制保留在卡池与引擎中：
 *  - 玩家牌：盟友 / 事件 / 升级 / 支援 / 资源 / 重担（含响应、打断类事件）
 *  - 遭遇牌：反派组 + 标准组（+ 专家组）+ 自选模组组（5 组）+ 劲敌组
 *  - 反派：犀牛人（装甲）、克劳（增效 / 多重密谋 / 附属）、奥创（无人机 / 环境）
 *
 * 回合流程：
 *  玩家阶段：任意次行动（出牌、基础攻击 / 化解、盟友行动、牌面能力、恢复、每轮 1 次变换身份）
 *  反派阶段：
 *   0. 结算重担；结算加速标记 / 加速图标；凶险图标追加遭遇牌
 *   1. 翻开遭遇牌（1 + 凶险图标；涌动连锁；响应牌自动结算，打断牌弹窗询问是否打出）
 *   2. 反派激活：英雄身份 → 攻击（翻 1 张增效牌并结算 ★增效）；第二身份 → 密谋（不翻增效牌）
 *   3. 爪牙激活：英雄身份 → 攻击（翻 1 张增效牌并结算 ★增效）；第二身份 → 密谋（不翻增效牌）
 *   4. 回合结束：重整、抽至手牌上限、清除本轮标记
 */

import { computed, markRaw, ref, shallowRef } from "vue";
import { defineStore } from "pinia";
import {
    ALL_CARDS,
    CARDS,
    buildEncounterDeck,
    findCard,
    findHeroSetup,
    findVillainSetup,
} from "../data/cards";
import {
    ATTACHMENT_DISMISS_COST,
    ATTACHMENT_DISMISS_COSTS,
    RESOURCE_LABEL,
    ALLY_ABILITIES,
    ALLY_COUNTERS,
    ALLY_ENTER_EFFECTS,
    CARD_ABILITIES,
    COUNTER_CARDS,
    DRONE_ID,
    EVENT_EFFECTS,
    EVENT_NEEDS,
    HERO_ABILITIES,
    MINION_REVEAL_EFFECTS,
    PASSIVE_BONUS,
    REACTIVE_EVENTS,
    SIDE_SCHEME_EXTRA,
    TOUGH_ALLIES,
    VIRTUAL_CARDS,
    type AbilityDef,
    type Effect,
    type ResourceCost,
} from "./effects";
import {
    STATUS_LABEL,
    dealDamage,
    heal,
    makeRng,
    removeThreat,
    shuffle,
    type Rng,
} from "./engine";
import { playSound, type SoundKey } from "./sound";
import type {
    BoostContext,
    LogEntry,
    MarvelRecord,
    MarvelReplay,
    MarvelReplayFrame,
    MarvelSnapshot,
    PendingDefense,
    RevealInfo,
    RevealKind,
} from "./snapshot";
import { useMarvelRecord } from "../data/record";
import { findScenarioByVillain } from "../data/scenarios";
import type {
    ExpansionCond,
    ExpansionCtx,
    ExpansionEffect,
    HeroHooks,
    ScenarioHooks,
} from "./expansion";
import * as EX from "./expansionRules";
import type {
    CardDef,
    CharacterState,
    Phase,
    PlayerStep,
    ResourceType,
    SchemeState,
    StatusKind,
} from "./types";

/** 常见卡牌 / 附属 id */
const SUIT_ATTACHMENT = "rhino-attachment-armored-rhino-suit";
const VIBRANIUM_ARMOR = "under-attack-attachment-vibranium-armor";
const COSMIC_FLIGHT = "captain-marvel-upgrade-cosmic-flight";
const ENERGY_CHANNEL = "captain-marvel-upgrade-energy-channel";
const WEBBED_UP = "spider-man-upgrade-webbed-up";
const SPIDER_TRACER = "spider-man-upgrade-spider-tracer";
const GENETIC = "she-hulk-nemesis-attachment-genetically-enhanced";
const BIOMECH = "the-doomsday-chair-attachment-biomechanical-upgrades";
const INTERROGATION = "core-support-interrogation-room";
const SUPERHUMAN_STRENGTH = "she-hulk-upgrade-superhuman-strength";
const ADVANCED_DRONE = "ultron-minion-advanced-ultron-drone";
const UPGRADED_DRONES = "ultron-attachment-upgraded-drones";
const KILLMONGER = "black-panther-nemesis-minion-killmonger";
const HYDRA_SOLDIER = "legions-of-hydra-minion-hydra-soldier";
const HYDRA_MADAME = "legions-of-hydra-minion-madame-hydra";
const TITANIA = "she-hulk-nemesis-minion-titania";
const VULTURE = "spider-man-nemesis-minion-vulture";
const IMMORTAL_KLAW = "klaw-side_scheme-the-immortal-klaw";
const LEGIONS_SCHEME = "legions-of-hydra-side_scheme-legions-of-hydra";
/** 正义力量：支付正义（黄色）卡牌时，本卡牌产生的资源数量翻倍 */
const POWER_OF_JUSTICE = "core-resource-the-power-of-justice";
const BOMB_SCARE_SCHEME = "bomb-scare-side_scheme-bomb-scare";
const HIGHWAY_ROBBERY = "spider-man-nemesis-side_scheme-highway-robbery";
const NICK_FURY = "core-ally-nick-fury";
const HAWKEYE = "core-ally-hawkeye";
const BLACK_WIDOW = "core-ally-black-widow";
const DAREDEVIL = "core-ally-daredevil";
const HULK_ALLY = "core-ally-hulk";
const JESSICA_JONES = "core-ally-jessica-jones";
const HELLCAT = "she-hulk-ally-hellcat";
const WAR_MACHINE = "iron-man-ally-war-machine";
const VISION = "core-ally-vision";
const BLACK_CAT = "spider-man-ally-black-cat";
const IRON_MAN_HERO = "iron-man-hero-iron-man";
const SHE_HULK_HERO = "she-hulk-hero-she-hulk";
const SHE_HULK_ALTER = "she-hulk-alter_ego-jennifer-walters";
const BLACK_PANTHER_HERO = "black-panther-hero-black-panther";
const CAPTAIN_MARVEL_HERO = "captain-marvel-hero-captain-marvel";
const SPIDER_MAN_HERO = "spider-man-hero-spider-man";
const CAPTAIN_MARVEL_SET = "captain-marvel";
/** 民间玩家牌（火风暴 / 神奇女侠系列）相关卡牌 id 与规则常量 */
const ATOMIC_RECONSTRUCTION = "firestorm-upgrade-atomic-reconstruction";
const FLAME_ENERGY = "firestorm-upgrade-flame-energy";
const LASSO_OF_TRUTH = "wonder-woman-upgrade-lasso-of-truth";
const DEMIGOD_PHYSIQUE = "wonder-woman-upgrade-demigod-physique";
const STEVE_TREVOR = "wonder-woman-ally-steve-trevor";
const AMAZON_TRAIT = "亚马逊";
/** 点燃标记上限（「核能火焰」：一名角色最多 3 个；原子重建 +1） */
const IGNITE_CAP = 3;

/** 具有「★增效」延迟效果（需在本次激活结束时按结果结算）的遭遇牌 */
const BOOST_DELAYED_IDS = new Set([
    "captain-marvel-nemesis-treachery-kree-manipulator",
    "iron-man-nemesis-treachery-electric-whip-attack",
    "klaw-treachery-sonic-boom",
    "spider-man-nemesis-treachery-sweeping-swoop",
]);

export type { LogEntry };
export interface DefenderOption {
    key: string;
    kind: "hero" | "ally";
    name: string;
    /** 防御力：可抵消本次攻击的伤害量（盟友没有防御值时为 0，将承受全部伤害） */
    defense: number;
    detail: string;
}

/** 卡牌效果需要玩家选择目标时的候选项 */
export interface TargetOption {
    /** "hero" / "villain" / 爪牙 uid / "main" / 支线密谋 uid / "discard-ally:N" / 盟友 uid */
    key: string;
    kind: "hero" | "villain" | "minion" | "main" | "side" | "ally";
    label: string;
    detail?: string;
    /** 可选：需要展示卡图的卡牌 id（如弃牌堆中的盟友） */
    cardId?: string;
    /** 暂时不可选（如资源不足支付该盟友的印刷费用） */
    disabled?: boolean;
}

/** 等待玩家选择目标的请求（攻击 / 化解类效果：即使只有一个可选目标也必须让玩家点选） */
export interface TargetRequest {
    /** 弹窗顶部小字，默认「选择目标」 */
    eyebrow?: string;
    title: string;
    hint?: string;
    /** 是否允许取消（放弃当前操作并回滚到操作前状态） */
    cancellable?: boolean;
    /**
     * 目标选择的界面形式：默认 "modal"（列表弹窗）；
     * "board" 表示直接在牌桌上高亮可选目标并点选（与基础攻击 / 化解目标一致）
     */
    presentation?: "modal" | "board";
    /** 牌桌点选时目标按钮的文案（如「治疗 2」） */
    actionLabel?: string;
    /** 决策弹窗中需要展示的卡牌（如「是否打出【X】」）：提供放大镜与悬浮大图 */
    cardId?: string;
    /** 多选模式：牌桌点选多个目标（点击切换选中，确认后一次性返回全部选择） */
    multi?: boolean;
    /** 多选校验：所选卡牌合计需包含的不同资源图标种类数（支付 N 个不同类型资源） */
    minDistinctTypes?: number;
    options: TargetOption[];
}

/** 紧急联络：玩家选定弃牌堆盟友后，需要手动挑选资源支付其印刷费用的请求（音波轰鸣共用） */
export interface RevivePayRequest {
    /** 弃牌堆中的盟友卡 id / 触发结算的卡牌 id */
    cardId: string;
    name: string;
    /** 印刷费用 / 需支付的费用 */
    cost: number;
    /** 费用需含的资源图标（如音波轰鸣：能量 + 精神 + 物理） */
    icons?: ResourceType[];
    /** 支付弹层动作描述（未传时按紧急联络文案） */
    action?: string;
    /** 不可取消（必须完成支付，取消会放弃整个结算） */
    noCancel?: boolean;
}

/** 查看牌库顶若干张并选 1 张加入手牌（如钢铁侠第二身份「未来学家」） */
export interface TopPickRequest {
    /** 牌库顶的牌（按牌库顺序，最多 n 张） */
    cards: string[];
}

let uidSeq = 0;
const nextUid = (prefix: string) => `${prefix}-${(uidSeq += 1)}`;

/** 卡牌定义：233 张实体卡 + 虚拟爪牙（奥创无人机） */
export function cardOf(id: string): CardDef | null {
    return findCard(id) ?? VIRTUAL_CARDS[id] ?? null;
}

/** 支付选择里「已生成资源」代币前缀：每个待用资源视作一张可选虚拟牌 */
const GEN_TOKEN_PREFIX = "@gen:";

/** 构造第 index 个已生成资源在支付选择中的代币 */
export function genToken(index: number): string {
    return `${GEN_TOKEN_PREFIX}${index}`;
}

/** 从卡面文字中解析「回击N / 反击N」 */
function retaliateOf(text: string): number {
    const m = /(?:回击|反击)\s*(\d+)/.exec(text);
    return m ? Number(m[1]) : 0;
}

/** 无条件「涌动」判定（不包含「本卡牌获得涌动」这类条件句） */
function unconditionalSurge(card: CardDef): boolean {
    return card.text.includes("涌动。") && !card.text.includes("获得涌动");
}

/* ------------------------------------------------------------ 扩展包效果表并入基础表 */

Object.assign(EVENT_EFFECTS, EX.EXPANSION_EVENT_EFFECTS);
Object.assign(REACTIVE_EVENTS, EX.EXPANSION_REACTIVE_EVENTS);
Object.assign(EVENT_NEEDS, EX.EXPANSION_EVENT_NEEDS);
Object.assign(ALLY_ENTER_EFFECTS, EX.EXPANSION_ALLY_ENTER_EFFECTS);
Object.assign(PASSIVE_BONUS, EX.EXPANSION_PASSIVE_BONUS);
Object.assign(COUNTER_CARDS, EX.EXPANSION_COUNTER_CARDS);
Object.assign(HERO_ABILITIES, EX.EXPANSION_HERO_ABILITIES);
Object.assign(CARD_ABILITIES, EX.EXPANSION_CARD_ABILITIES);
Object.assign(ALLY_ABILITIES, EX.EXPANSION_ALLY_ABILITIES);
Object.assign(MINION_REVEAL_EFFECTS, EX.EXPANSION_MINION_REVEAL);
Object.assign(ATTACHMENT_DISMISS_COSTS, EX.EXPANSION_ATTACHMENT_DISMISS);
for (const id of EX.EXPANSION_TOUGH_ALLIES) TOUGH_ALLIES.add(id);

export const useMarvelGame = defineStore("marvel", () => {
    /* ---------------------------------------------------------- 状态：对局 */

    const phase = ref<Phase>("setup");
    const step = ref<PlayerStep>("action");
    const round = ref(1);
    const seed = ref(1);
    let rng: Rng = makeRng(1);

    const result = ref<"win" | "lose" | null>(null);
    const loseReason = ref("");
    const log = ref<LogEntry[]>([]);

    /** 本局模组组 / 专家模式（用于重开与展示） */
    const modularId = ref("");
    const expert = ref(false);

    /* ---------------------------------------------------------- 状态：英雄 */

    const heroId = ref("");
    const alterEgoId = ref("");
    const isHero = ref(false);
    const hp = ref(0);
    const status = ref<StatusKind[]>([]);
    const heroExhausted = ref(false);
    const flipUsed = ref(false);

    const deck = ref<string[]>([]);
    const hand = ref<string[]>([]);
    const discard = ref<string[]>([]);
    const allies = ref<CharacterState[]>([]);
    const upgrades = ref<string[]>([]);
    const supports = ref<string[]>([]);

    /** 指示物 / 使用次数（按 cardId） */
    const uses = ref<Record<string, number>>({});
    /** 横置状态（key: "s:<cardId>" 支援 / "u:<cardId>" 升级） */
    const tapped = ref<Record<string, boolean>>({});
    /** 本轮一次标记：heroAbility / jenniferShield / ally:<uid>:<abilityId> */
    const flags = ref<Record<string, boolean>>({});
    /** 整局一次性标记（劲敌组是否已加入 / 已登场等） */
    const story = ref<Record<string, boolean>>({});
    /** 下一张牌费用减免（浮空母舰） */
    const discount = ref(0);
    /** 已生成、待下一次支付使用的资源图标（科学家 / 蛛网发射器 / 小辣椒等；用任意图标可当任意类型） */
    const pendingResources = ref<ResourceType[]>([]);
    /** 尚未结算的重担卡（抽到即置于面前，反派阶段开始时结算） */
    const obligations = ref<string[]>([]);
    /** 主线密谋上的加速标记 */
    const acceleration = ref(0);
    /** 本环节获得「空中」特性（火箭铁靴） */
    const aerialTurn = ref(false);
    /** 本张牌支付时使用的资源类型（用于 ifPaidEnergy / ifPaidMental / ifPaidPhysical） */
    const lastPaid = ref<ResourceType[]>([]);

    /* ---------------------------------------------------------- 状态：反派 */

    const villainId = ref("");
    const villainHp = ref(0);
    const villainMaxHp = ref(0);
    const villainStatus = ref<StatusKind[]>([]);
    const attachments = ref<string[]>([]);
    /** 犀牛人装甲剩余可吸收伤害 */
    const armorPool = ref(0);
    /** 附属 → 爪牙 uid（基因强化 / 生物机械升级；"" 表示等待下一个爪牙） */
    const attachTarget = ref<Record<string, string>>({});

    const mainSchemes = ref<SchemeState[]>([]);
    const mainSchemeIndex = ref(0);
    const sideSchemes = ref<SchemeState[]>([]);
    const minions = ref<CharacterState[]>([]);

    const encounterDeck = ref<string[]>([]);
    const encounterDiscard = ref<string[]>([]);
    const lastRevealed = ref<string | null>(null);
    /** 等待玩家确认的翻开卡牌（遭遇牌 / 增效牌 / 绿巨人牌库顶翻开后暂停，点确认后继续） */
    const pendingReveal = ref<RevealInfo | null>(null);
    /** 等待玩家选择防御者的攻击（反派 / 爪牙；选定后才翻开增效牌并结算） */
    const pendingDefense = ref<PendingDefense | null>(null);
    /** 等待玩家选择攻击 / 化解目标的卡牌效果（必须点选，只有一个目标时也弹出） */
    const pendingTarget = ref<TargetRequest | null>(null);
    /** 多选目标模式：已点选的 key 列表（确认前可反复切换） */
    const pendingPicks = ref<string[]>([]);
    /** 多选目标模式：确认校验失败的提示 */
    const pickError = ref("");
    /** 等待玩家挑选资源支付弃牌堆盟友印刷费用（紧急联络） */
    const pendingRevivePay = ref<RevivePayRequest | null>(null);
    /** 等待玩家从牌库顶若干张牌中选择 1 张加入手牌（如钢铁侠第二身份「未来学家」） */
    const pendingTopPick = ref<TopPickRequest | null>(null);
    /** 当前敌人激活的增效上下文（★增效 立即 / 延迟效果） */
    const boostCtx = ref<BoostContext | null>(null);

    /** 点燃标记（key: "villain" | 爪牙 uid → 数量；火风暴「核能火焰」） */
    const ignite = ref<Record<string, number>>({});
    /** 玩家升级附属到的敌人（cardId → "villain" | 爪牙 uid，如原子重建 / 真言套锁） */
    const upgradeTargets = ref<Record<string, string>>({});

    /* ---------------------------------------------------------- 状态：扩展剧本 */
    const scenarioId = ref("");
    const scenarioState = ref<Record<string, number | boolean | string>>({});
    const environments = ref<string[]>([]);
    const specialDeck = ref<string[]>([]);
    const specialDiscard = ref<string[]>([]);
    /** 布鲁诺·卡雷利收起的牌（随存档保存） */
    const brunoStored = ref<string[]>([]);
    /** 鹰眼箭袋附属的箭矢事件（随存档保存） */
    const quiverArrows = ref<string[]>([]);
    /** 当前正在结算的事件 id（用于判断攻击事件是否触发回击） */
    let currentEventId = "";
    /** 本次遭遇牌结算是否触发涌动（供扩展遭遇牌效果表返回） */
    let surgeFlag = false;
    /** 本次事件由「变大！ / 缩小」提供的临时加成 */
    let eventBonusAttack = 0;
    let eventBonusThwart = 0;

    /* ---------------------------------------------------------- 存档 / 回放状态 */

    const SAVE_KEY = "marvel:save";
    const SAVE_VERSION = 1;

    /** 是否正在回放（回放中不接受操作、不记录、不自动存档） */
    const replayMode = ref(false);
    /** 当前回放的帧列表 */
    const replayFrames = shallowRef<MarvelReplayFrame[]>([]);
    const replayIndex = ref(0);
    /** 最近一局结算后生成的记录（用于「保存本局回放」补写） */
    const lastRecord = shallowRef<MarvelRecord | null>(null);
    /** 本局实时记录的帧（正常对局时累积） */
    let recordedFrames: MarvelReplayFrame[] = [];
    /** 上一帧局面签名，避免无变化操作重复记录 */
    let lastFrameSig = "";
    /** 回放时的完整日志（按帧的 logLen 截取前缀） */
    let replayLog: LogEntry[] = [];
    /** 已存在的存档（savedAt），无存档为 null；用于选人页显示「继续上次存档」 */
    const saveMeta = ref<{ savedAt: number } | null>(readSaveMeta());
    /** 可撤回的帧深度（recordedFrames 长度，用于界面响应式判断能否撤回） */
    const undoDepth = ref(0);
    /** 每次撤回自增，供界面清理选中态等临时状态 */
    const undoNonce = ref(0);
    /** 是否可撤回上一步操作：回放中 / 结算后 / 等待决策（翻牌、防御、选目标、支付）时不可撤回 */
    const canUndo = computed(() => {
        if (replayMode.value) return false;
        if (result.value !== null) return false;
        if (
            pendingReveal.value ||
            pendingDefense.value ||
            pendingTarget.value ||
            pendingRevivePay.value ||
            pendingTopPick.value
        ) {
            return false;
        }
        return undoDepth.value > 1;
    });

    function readSaveMeta(): { savedAt: number } | null {
        try {
            if (typeof localStorage === "undefined") return null;
            const raw = localStorage.getItem(SAVE_KEY);
            if (!raw) return null;
            const data = JSON.parse(raw);
            if (
                data?.version !== SAVE_VERSION ||
                !data.state ||
                !data.state.heroId ||
                data.state.phase === "setup" ||
                data.state.result !== null ||
                // 旧存档可能来自已移除的民间身份卡（火风暴 / 神奇女侠）
                !findHeroSetup(data.state.heroId) ||
                !cardOf(data.state.alterEgoId)
            ) {
                return null;
            }
            return { savedAt: Number(data.savedAt) || 0 };
        } catch {
            return null;
        }
    }

    function clone<T>(value: T): T {
        return JSON.parse(JSON.stringify(value)) as T;
    }

    /* ---------------------------------------------------------- 日志 */

    function pushLog(text: string, tone: LogEntry["tone"] = "info") {
        log.value = [...log.value.slice(-199), { text, tone }];
    }

    /** 播放游戏音效（回放中静默；音频文件位于 /sound/） */
    function sfx(key: SoundKey) {
        if (replayMode.value) return;
        playSound(key);
    }

    /* ---------------------------------------------------------- 点燃标记 / 民间英雄辅助 */

    /** 是否带有「亚马逊」特性（神奇女侠系列牌） */
    function isAmazonCard(id: string): boolean {
        return (cardOf(id)?.traits ?? []).includes(AMAZON_TRAIT);
    }

    function enemyExists(key: string): boolean {
        if (key === "villain") return villainHp.value > 0;
        return minions.value.some((m) => m.uid === key);
    }

    function enemyName(key: string): string {
        if (key === "villain") return villainCard.value?.name ?? "反派";
        const m = minions.value.find((x) => x.uid === key);
        return m ? (cardOf(m.cardId)?.name ?? "爪牙") : "敌人";
    }

    /** 点燃标记上限：通常 3 个；被「原子重建」附属的角色 +1 */
    function igniteCapOf(key: string): number {
        return IGNITE_CAP + (upgradeTargets.value[ATOMIC_RECONSTRUCTION] === key ? 1 : 0);
    }

    function addIgnite(key: string, n: number): number {
        if (n <= 0 || result.value !== null || !enemyExists(key)) return 0;
        const cur = ignite.value[key] ?? 0;
        const cap = igniteCapOf(key);
        const next = Math.min(cap, cur + n);
        if (next <= cur) {
            pushLog(`【${enemyName(key)}】已达到点燃标记上限（${cap} 个）`, "info");
            return 0;
        }
        ignite.value = { ...ignite.value, [key]: next };
        pushLog(
            `【${enemyName(key)}】获得 ${next - cur} 个点燃标记（共 ${next}/${cap}）`,
            "bad",
        );
        return next - cur;
    }

    function removeIgnite(key: string, n = 1): number {
        const cur = ignite.value[key] ?? 0;
        if (cur <= 0) return 0;
        const next = Math.max(0, cur - n);
        const copy = { ...ignite.value };
        if (next > 0) copy[key] = next;
        else delete copy[key];
        ignite.value = copy;
        return cur - next;
    }

    function clearIgniteFor(key: string) {
        if (!(key in ignite.value)) return;
        const copy = { ...ignite.value };
        delete copy[key];
        ignite.value = copy;
    }

    /**
     * 原子重建：被附属角色攻击火风暴时，可移除 1 个点燃标记，把本次伤害降为 2（每轮 1 次）。
     * 返回修正后的伤害值。
     */
    function applyAtomicReduction(attacker: string, amount: number): number {
        if (amount <= 2 || result.value !== null) return amount;
        if (!isHero.value) return amount;
        if (!upgrades.value.includes(ATOMIC_RECONSTRUCTION)) return amount;
        if ((upgradeTargets.value[ATOMIC_RECONSTRUCTION] ?? "villain") !== attacker) {
            return amount;
        }
        if (flags.value.atomicReduction) return amount;
        if ((ignite.value[attacker] ?? 0) <= 0) return amount;
        flags.value.atomicReduction = true;
        removeIgnite(attacker, 1);
        pushLog(
            `原子重建：移除【${enemyName(attacker)}】1 个点燃标记，本次伤害由 ${amount} 降低为 2`,
            "good",
        );
        return 2;
    }

    /** 火焰能量：一名敌人攻击你之后，横置火焰能量 → 攻击者获得 1 个点燃标记 */
    function triggerFlameEnergy(attacker: string) {
        if (result.value !== null) return;
        if (!upgrades.value.includes(FLAME_ENERGY)) return;
        if (tapped.value[`u:${FLAME_ENERGY}`]) return;
        if (!enemyExists(attacker)) return;
        tapped.value[`u:${FLAME_ENERGY}`] = true;
        pushLog("火焰能量：横置火焰能量，攻击者获得 1 个点燃标记", "good");
        addIgnite(attacker, 1);
    }

    /** 真言套锁（按卡面文字）：被附属反派攻击 → 弃掉此牌并困惑反派；密谋 → 弃掉此牌并击晕反派 */
    function triggerLasso(kind: "attack" | "scheme"): boolean {
        if (result.value !== null) return false;
        if (!upgrades.value.includes(LASSO_OF_TRUTH)) return false;
        if ((upgradeTargets.value[LASSO_OF_TRUTH] ?? "villain") !== "villain") {
            return false;
        }
        if (villainHp.value <= 0) return false;
        removeCardFromPlay(LASSO_OF_TRUTH);
        discard.value.push(LASSO_OF_TRUTH);
        const status: StatusKind = kind === "attack" ? "confused" : "stunned";
        const name = kind === "attack" ? "困惑" : "击晕";
        const when = kind === "attack" ? "被附属反派攻击" : "被附属反派密谋";
        if (addVillainStatus(status)) {
            pushLog(
                `真言套锁：${when}，弃掉此牌并${name}反派（下一次${kind === "attack" ? "密谋" : "攻击"}无效）`,
                "good",
            );
        } else {
            pushLog(`真言套锁：${when}，弃掉此牌（反派已处于${name}状态）`, "info");
        }
        return true;
    }

    /** 核能火焰（火风暴特殊卡）：反派阶段结束时，点燃角色受到等量伤害并移除 1 个标记 */
    function resolveIgniteEndOfVillainPhase() {
        if (result.value !== null) return;
        const entries = Object.entries(ignite.value).filter(([, n]) => n > 0);
        if (!entries.length) return;
        pushLog("核能火焰：反派阶段结束，结算点燃标记", "bad");
        for (const [key, marks] of entries) {
            if (result.value !== null) break;
            if (!enemyExists(key)) {
                clearIgniteFor(key);
                continue;
            }
            pushLog(
                `核能火焰：【${enemyName(key)}】有 ${marks} 个点燃标记，受到 ${marks} 点伤害`,
                "bad",
            );
            if (key === "villain") damageVillain(marks);
            else {
                const m = minions.value.find((x) => x.uid === key);
                if (m) damageMinion(m, marks);
            }
            if (result.value !== null) break;
            if (enemyExists(key)) removeIgnite(key, 1);
        }
    }

    /* ---------------------------------------------------------- 派生：英雄 */

    function bonusOf(key: keyof NonNullable<(typeof PASSIVE_BONUS)[string]>): number {
        let total = 0;
        for (const id of upgrades.value) {
            total += PASSIVE_BONUS[id]?.[key] ?? 0;
        }
        return total;
    }

    const heroCard = computed(() => (heroId.value ? cardOf(heroId.value) : null));
    const alterEgoCard = computed(() =>
        alterEgoId.value ? cardOf(alterEgoId.value) : null,
    );
    const formCard = computed(() => (isHero.value ? heroCard.value : alterEgoCard.value));
    const heroName = computed(() => heroCard.value?.name ?? "");
    const alterEgoName = computed(() => alterEgoCard.value?.name ?? "");
    const formName = computed(() => formCard.value?.name ?? "");
    const heroSet = computed(() => heroCard.value?.set ?? "");

    /** 是否拥有「空中」特性：宇宙飞行升级，或火箭铁靴本环节赋予 */
    const hasAerial = computed(
        () =>
            isHero.value &&
            (upgrades.value.includes(COSMIC_FLIGHT) || aerialTurn.value),
    );

    const maxHp = computed(() => (heroCard.value?.hp ?? 10) + bonusOf("hp"));
    const attackStat = computed(() => {
        let a = (heroCard.value?.attack ?? 0) + bonusOf("attack");
        if (flags.value.avengersAssemble) a += 1;
        if (flags.value.toMeMyXMen) a += 1;
        return a;
    });
    const thwartStat = computed(() => {
        let t = (heroCard.value?.thwart ?? 0) + bonusOf("thwart");
        if (flags.value.avengersAssemble) t += 1;
        if (flags.value.toMeMyXMen) t += 1;
        return t;
    });
    const defenseStat = computed(() => {
        let d = (heroCard.value?.defense ?? 0) + bonusOf("defense");
        if (flags.value.toMeMyXMen) d += 1;
        // 惊奇队长的头盔：拥有空中特性时再 +1（共 +2）
        if (
            hasAerial.value &&
            upgrades.value.includes("captain-marvel-upgrade-captain-marvels-helmet")
        ) {
            d += 1;
        }
        return d;
    });
    const recoverStat = computed(() => alterEgoCard.value?.recover ?? 0);
    const techUpgrades = computed(
        () =>
            upgrades.value.filter((id) => {
                const c = cardOf(id);
                return c?.kind === "upgrade" && (c.text ?? "").includes("科技");
            }).length,
    );

    /** 当前身份的手牌上限（钢铁侠：每个科技升级 +1，最多 7） */
    const handSize = computed(() => {
        const card = formCard.value;
        const base = card?.handSize ?? 5;
        if (isHero.value && heroId.value === IRON_MAN_HERO) {
            return Math.min(7, base + techUpgrades.value);
        }
        return base;
    });

    /* ---------------------------------------------------------- 派生：反派 */

    const villainCard = computed(() => (villainId.value ? cardOf(villainId.value) : null));
    const villainAttackStat = computed(
        () =>
            (villainCard.value?.attack ?? 0) +
            (SCENARIO_HOOKS[scenarioId.value]?.villainAttackBonus?.(expansionCtx()) ?? 0),
    );
    const villainSchemeStat = computed(
        () =>
            (villainCard.value?.scheme ?? 0) +
            (SCENARIO_HOOKS[scenarioId.value]?.villainSchemeBonus?.(expansionCtx()) ?? 0),
    );

    /** 盟友上限（基础 3，复仇者大厦 / 三叉戟大楼 / 虚无知地 +1） */
    const allyLimit = computed(() => {
        let limit = 3;
        if (supports.value.includes(EX.AVENGERS_TOWER)) {
            const allAvenger = allies.value.every((a) =>
                (cardOf(a.cardId)?.traits ?? []).includes("复仇者"),
            );
            if (allAvenger) limit += 1;
        }
        if (supports.value.includes("valk-support-leadership-training")) limit += 1;
        if (supports.value.includes("stld-support-knowhere")) limit += 1;
        return limit;
    });

    const currentMain = computed(() => mainSchemes.value[mainSchemeIndex.value] ?? null);
    const mainSchemeCard = computed(() =>
        currentMain.value ? cardOf(currentMain.value.cardId) : null,
    );

    /** 主线密谋是否受保护（危机图标支线密谋 / 「无法移除」阶段） */
    const canThwartMain = computed(() => {
        if (!currentMain.value) return false;
        if (mainSchemeCard.value?.text.includes("无法移除")) return false;
        return !sideSchemes.value.some((s) =>
            (cardOf(s.cardId)?.text ?? "").includes("危机图标"),
        );
    });

    /** 场上带「加速图标」的支线密谋数 */
    const accelIconCount = computed(
        () =>
            sideSchemes.value.filter((s) =>
                (cardOf(s.cardId)?.text ?? "").includes("加速图标"),
            ).length,
    );

    /** 当前总加速 = 加速标记 + 加速图标（反派环节开始时对主线密谋放置等量威胁） */
    const totalAcceleration = computed(
        () => acceleration.value + accelIconCount.value,
    );

    const defenders = computed<DefenderOption[]>(() => {
        const out: DefenderOption[] = [];
        if (isHero.value && !heroExhausted.value) {
            out.push({
                key: "hero",
                kind: "hero",
                name: heroName.value,
                defense: defenseStat.value,
                detail: `生命 ${hp.value}/${maxHp.value}`,
            });
        }
        for (const ally of allies.value) {
            if (ally.exhausted) continue;
            out.push({
                key: ally.uid,
                kind: "ally",
                name: cardOf(ally.cardId)?.name ?? "盟友",
                defense: cardOf(ally.cardId)?.defense ?? 0,
                detail: `生命 ${ally.hp}/${ally.maxHp}`,
            });
        }
        return out;
    });

    const heroAbility = computed<AbilityDef | null>(
        () => HERO_ABILITIES[formCard.value?.id ?? ""] ?? null,
    );
    const heroAbilityReason = computed<string | null>(() => {
        const ab = heroAbility.value;
        if (!ab) return "当前身份没有可用能力";
        if (phase.value !== "player" || result.value !== null) return "当前不能行动";
        if (pendingTarget.value) return "正在选择目标，暂不可行动";
        if (flags.value.heroAbility) return "本轮已使用";
        const cost = ab.cost ?? 0;
        if (cost > 0 && !canAutoPay(cost, ab.costIcons)) {
            return costShortReason(cost, ab.costIcons);
        }
        if (ab.needHand && hand.value.length === 0) return "手牌不足";
        return null;
    });

    /* ---------------------------------------------------------- 资源 */

    /** 卡牌印刷的资源图标（卡图左下角）：每个图标 1 点资源 */
    function resourceTypesOf(id: string): ResourceType[] {
        return cardOf(id)?.resources ?? [];
    }

    /**
     * 是否为正义（黄色）卡牌：优先读 aspect；基础包数据里正义卡统一记为 basic，
     * 但卡面正文末尾保留了「正义」属性字样，作为兜底识别。
     */
    function isJusticeCard(card: CardDef | null | undefined): boolean {
        if (!card) return false;
        if (card.aspect === "justice") return true;
        return /(?:^|\n)\s*正义\s*$/.test(card.text ?? "");
    }

    /**
     * 某张牌在本次支付中实际能产生的资源图标：
     * 支付正义（黄色）卡牌时，「正义力量」的 1 点任意资源翻倍为 2 点。
     */
    function resourceIconsFor(
        id: string,
        payingForId?: string,
    ): ResourceType[] {
        const base = resourceTypesOf(id);
        if (
            id === POWER_OF_JUSTICE &&
            payingForId &&
            isJusticeCard(cardOf(payingForId))
        ) {
            return [...base, ...base];
        }
        return base;
    }

    /** 一张牌能产生的资源点数 = 卡图左下角印刷的资源图标个数 */
    function cardValue(id: string): number {
        return resourceTypesOf(id).length;
    }

    /** 本次支付中一张牌实际产生的资源点数（含正义力量翻倍） */
    function cardValueFor(id: string, payingForId?: string): number {
        return resourceIconsFor(id, payingForId).length;
    }

    function hasPrintedResource(id: string): boolean {
        return resourceTypesOf(id).length > 0;
    }

    /** 资源图标中文串，如「能量、精神」 */
    function iconsText(icons: ResourceType[]): string {
        return icons.map((t) => RESOURCE_LABEL[t] ?? t).join("、");
    }

    /**
     * 一组资源图标能否支付某笔费用：总点数 ≥ amount，且 required 中每个指定类型
     * 都能被同类型图标或「任意」图标覆盖（任意图标可充当任一类型）。
     */
    function iconsCover(
        icons: ResourceType[],
        amount: number,
        required?: ResourceType[],
    ): boolean {
        if (amount <= 0) return true;
        if (icons.length < amount) return false;
        if (!required || required.length === 0) return true;
        const have = { energy: 0, mental: 0, physical: 0, wild: 0 };
        for (const t of icons) have[t] += 1;
        const need = { energy: 0, mental: 0, physical: 0, wild: 0 };
        for (const t of required) need[t] += 1;
        let shortage = 0;
        for (const t of ["energy", "mental", "physical"] as const) {
            shortage += Math.max(0, need[t] - have[t]);
        }
        let wild = have.wild;
        if (shortage > wild) return false;
        wild -= shortage;
        return need.wild <= wild;
    }

    /**
     * 自动凑够 need 点资源（含已生成资源 pendingResources）：
     * 在候选手牌中选出满足指定资源图标、浪费最少、张数更少的组合；手牌较少时直接枚举子集。
     */
    function autoPickResources(
        ids: string[],
        need: number,
        required?: ResourceType[],
        payingForId?: string,
    ): string[] {
        if (need <= 0) return [];
        const bonus = pendingResources.value;
        if (iconsCover(bonus, need, required)) return [];
        const iconLists = ids.map((id) => resourceIconsFor(id, payingForId));
        const count = ids.length;
        if (count > 16) {
            // 极端情况（手牌极多）退化为从小到大贪心，避免枚举无法快速处理
            const order = ids
                .map((id, i) => ({ id, icons: iconLists[i] ?? [] }))
                .sort((a, b) => a.icons.length - b.icons.length);
            const picked: string[] = [];
            let pool = [...bonus];
            for (const it of order) {
                picked.push(it.id);
                pool = [...pool, ...it.icons];
                if (iconsCover(pool, need, required)) return picked;
            }
            return [];
        }
        let bestMask = -1;
        let bestWaste = Infinity;
        let bestCount = Infinity;
        const total = 1 << count;
        for (let mask = 1; mask < total; mask += 1) {
            let icons = [...bonus];
            let used = 0;
            for (let i = 0; i < count; i += 1) {
                if (mask & (1 << i)) {
                    icons = icons.concat(iconLists[i] ?? []);
                    used += 1;
                }
            }
            if (!iconsCover(icons, need, required)) continue;
            const waste = icons.length - need;
            if (waste < bestWaste || (waste === bestWaste && used < bestCount)) {
                bestMask = mask;
                bestWaste = waste;
                bestCount = used;
            }
        }
        if (bestMask < 0) return [];
        const picked: string[] = [];
        for (let i = 0; i < count; i += 1) {
            if (bestMask & (1 << i)) picked.push(ids[i]!);
        }
        return picked;
    }

    /** 可用资源 = 手牌印刷资源 + 已生成待用资源 */
    const resourcesAvailable = computed(
        () =>
            hand.value.reduce((sum, id) => sum + cardValue(id), 0) +
            pendingResources.value.length,
    );

    /**
     * 面向某张待支付卡牌（或能力来源牌）的可用资源：
     * 若支付目标为正义卡，手牌中的「正义力量」按翻倍后的点数计入。
     */
    function resourcesAvailableFor(payingForId?: string): number {
        return (
            hand.value.reduce(
                (sum, id) => sum + cardValueFor(id, payingForId),
                0,
            ) + pendingResources.value.length
        );
    }

    /** 当前手牌 + 已生成资源能否自动支付 amount 点费用（含指定图标要求） */
    function canAutoPay(
        amount: number,
        required?: ResourceType[],
        excludeId?: string,
        payingForId?: string,
    ): boolean {
        if (amount <= 0) return true;
        const icons = [...pendingResources.value];
        for (const id of hand.value) {
            if (id === excludeId) continue;
            icons.push(...resourceIconsFor(id, payingForId));
        }
        return iconsCover(icons, amount, required);
    }

    /** 费用不足时的提示（含指定图标要求） */
    function costShortReason(
        amount: number,
        required?: ResourceType[],
    ): string {
        const extra =
            required && required.length ? `，需含 ${iconsText(required)}` : "";
        return `资源不足（需要 ${amount} 点${extra}）`;
    }

    /** 复仇者大厦：本轮下一个复仇者盟友费用 -1 */
    function towerDiscountFor(id: string): number {
        const c = cardOf(id);
        return flags.value.avengersTowerDiscount &&
            c?.kind === "ally" &&
            (c.traits ?? []).includes("复仇者")
            ? 1
            : 0;
    }

    /** 展示用费用（含下一张牌减免） */
    function cardCost(id: string): number {
        const base = cardOf(id)?.cost ?? 0;
        const extra = hasHeroPack()?.costDiscount?.(expansionCtx(), id) ?? 0;
        return Math.max(0, base - discount.value - extra - towerDiscountFor(id));
    }

    function removeOneFromHand(id: string) {
        const idx = hand.value.indexOf(id);
        if (idx >= 0) hand.value.splice(idx, 1);
    }

    interface PayOutcome {
        /** 被弃置支付的手牌 */
        used: string[];
        /** 本次实际消耗的已生成资源图标 */
        bonus: ResourceType[];
    }

    /**
     * 支付资源并返回明细：
     * - chosen 为玩家自选列表，可含手牌 id 与已生成资源代币（genToken(i)）：
     *   每个已生成资源视作一张可选虚拟牌，未选中的保留在 pendingResources 中；
     * - chosen 未传时自动凑足：已生成资源全部优先参与，不足部分从手牌补足。
     * required 为本次费用必须包含的资源图标（如 ["energy"]）。不足返回 null。
     */
    function payResourcesEx(
        amount: number,
        excludeId?: string,
        chosen?: string[],
        required?: ResourceType[],
        payingForId?: string,
    ): PayOutcome | null {
        if (amount <= 0) return { used: [], bonus: [] };
        const pending = pendingResources.value;
        if (chosen) {
            const pool = hand.value.filter((id) => id !== excludeId);
            const used: string[] = [];
            const bonusIdx: number[] = [];
            for (const token of chosen) {
                if (token.startsWith(GEN_TOKEN_PREFIX)) {
                    const idx = Number(token.slice(GEN_TOKEN_PREFIX.length));
                    if (
                        !Number.isInteger(idx) ||
                        idx < 0 ||
                        idx >= pending.length
                    )
                        return null;
                    if (!bonusIdx.includes(idx)) bonusIdx.push(idx);
                    continue;
                }
                const idx = pool.indexOf(token);
                if (idx < 0) return null;
                pool.splice(idx, 1);
                used.push(token);
            }
            bonusIdx.sort((a, b) => a - b);
            const bonus = bonusIdx.map((i) => pending[i]!);
            const icons = [
                ...bonus,
                ...used.flatMap((id) => resourceIconsFor(id, payingForId)),
            ];
            if (!iconsCover(icons, amount, required)) return null;
            for (let k = bonusIdx.length - 1; k >= 0; k -= 1) {
                pending.splice(bonusIdx[k]!, 1);
            }
            for (const id of used) {
                removeOneFromHand(id);
                discard.value.push(id);
            }
            return { used, bonus };
        }
        const available = hand.value.filter((id) => id !== excludeId);
        const used = autoPickResources(
            available,
            amount,
            required,
            payingForId,
        );
        const bonus = [...pending];
        const icons = [
            ...bonus,
            ...used.flatMap((id) => resourceIconsFor(id, payingForId)),
        ];
        if (!iconsCover(icons, amount, required)) return null;
        for (const id of used) {
            removeOneFromHand(id);
            discard.value.push(id);
        }
        pendingResources.value = [];
        return { used, bonus };
    }

    /** 支付资源，返回被弃置的手牌 id；不足返回 null */
    function payResources(
        amount: number,
        excludeId?: string,
        chosen?: string[],
        required?: ResourceType[],
        payingForId?: string,
    ): string[] | null {
        const out = payResourcesEx(
            amount,
            excludeId,
            chosen,
            required,
            payingForId,
        );
        return out ? out.used : null;
    }

    /** 随机弃掉 n 张手牌，返回被弃掉的卡牌 */
    function discardRandom(n: number): string[] {
        const out: string[] = [];
        for (let i = 0; i < n; i += 1) {
            if (!hand.value.length) break;
            const idx = Math.floor(rng() * hand.value.length);
            const [id] = hand.value.splice(idx, 1);
            if (id) {
                discard.value.push(id);
                out.push(id);
            }
        }
        return out;
    }

    /* ---------------------------------------------------------- 抽牌 / 牌库 */

    function takeTopDeckCard(): string | null {
        if (!deck.value.length) {
            if (!discard.value.length) return null;
            deck.value = shuffle(discard.value, rng);
            discard.value = [];
            pushLog("牌库耗尽，弃牌堆洗回牌库", "info");
        }
        return deck.value.shift() ?? null;
    }

    function drawOne(): boolean {
        const id = takeTopDeckCard();
        if (!id) return false;
        const card = cardOf(id);
        if (card?.kind === "obligation") {
            if (!obligations.value.includes(id)) {
                obligations.value = [...obligations.value, id];
                pushLog(
                    `抽到重担【${card.name}】，置于你面前（反派阶段开始时结算）`,
                    "bad",
                );
            } else {
                discard.value.push(id);
            }
            return true;
        }
        hand.value.push(id);
        sfx("card");
        return true;
    }

    function drawCards(n: number) {
        for (let i = 0; i < n; i += 1) {
            if (!drawOne()) break;
        }
    }

    function drawToHandSize() {
        let guard = 0;
        while (hand.value.length < handSize.value && guard < 80) {
            guard += 1;
            if (!drawOne()) break;
        }
    }

    /** 弃掉牌库顶 n 张牌，返回被弃掉的卡牌 id 列表 */
    function millCards(n: number): string[] {
        const out: string[] = [];
        for (let i = 0; i < n; i += 1) {
            const id = takeTopDeckCard();
            if (!id) break;
            discard.value.push(id);
            out.push(id);
        }
        if (out.length > 0) pushLog(`弃掉牌库顶 ${out.length} 张牌`, "info");
        return out;
    }

    /* ---------------------------------------------------------- 状态卡 */

    function addVillainStatus(kind: StatusKind) {
        if (villainStatus.value.includes(kind)) return false;
        villainStatus.value = [...villainStatus.value, kind];
        return true;
    }

    function addHeroStatus(kind: StatusKind) {
        if (status.value.includes(kind)) return false;
        status.value = [...status.value, kind];
        return true;
    }

    function addMinionStatus(minion: CharacterState, kind: StatusKind): boolean {
        if (minion.status.includes(kind)) return false;
        minion.status = [...minion.status, kind];
        return true;
    }

    /* ---------------------------------------------------------- 伤害 / 治疗 */

    /** 英雄承受伤害（攻击伤害会询问是否打出倒翻筋斗；宇宙飞行会询问是否弃掉防止 3 点） */
    function heroTakesDamage(amount: number, opts?: { attack?: boolean }): number {
        if (amount <= 0 || result.value !== null) return 0;
        if (
            opts?.attack &&
            askInterruptCard(
                "spider-man-event-backflip",
                0,
                `你将承受 ${amount} 点攻击伤害。打出【倒翻筋斗】可防止本次全部攻击伤害。`,
                "防止本次全部伤害",
            )
        ) {
            pushLog("倒翻筋斗：防止了本次全部攻击伤害", "good");
            return 0;
        }
        askDamageInterruptCards();
        let left = amount;
        if (
            isHero.value &&
            upgrades.value.includes(COSMIC_FLIGHT) &&
            left > 0 &&
            askInterrupt({
                title: "是否发动【宇宙飞行】的打断？",
                hint: `惊奇队长将承受 ${left} 点伤害。发动【宇宙飞行】可弃掉该牌并防止其中 3 点伤害。`,
                cardId: COSMIC_FLIGHT,
                actionLabel: "发动【宇宙飞行】",
                actionDetail: "弃牌防止 3 点",
                skipLabel: "不发动",
                skipDetail: "保留升级",
            })
        ) {
            upgrades.value = upgrades.value.filter((id) => id !== COSMIC_FLIGHT);
            discard.value.push(COSMIC_FLIGHT);
            delete tapped.value[`u:${COSMIC_FLIGHT}`];
            delete uses.value[COSMIC_FLIGHT];
            left = Math.max(0, left - 3);
            pushLog(`宇宙飞行：弃掉并防止 3 点伤害（剩余 ${left}）`, "good");
        }
        if (flags.value.shieldBlock) {
            flags.value.shieldBlock = false;
            heroExhausted.value = true;
            pushLog("盾牌格挡：防止本次全部伤害", "good");
            return 0;
        }
        if (flags.value.wiggleRoom) {
            flags.value.wiggleRoom = false;
            left = Math.max(0, left - 3);
            drawCards(1);
            pushLog(`腾挪余地：防止 3 点伤害（剩余 ${left}），抽 1 张牌`, "good");
        }
        if (left <= 0) return 0;
        if (isHero.value && upgrades.value.includes(EX.CAP_HELMET) && hp.value - left <= 0) {
            removeCardFromPlay(EX.CAP_HELMET, true);
            discard.value.push(EX.CAP_HELMET);
            hp.value = 1;
            pushLog("美国队长的头盔：改为将生命设为 1 并弃掉头盔", "good");
            return 0;
        }
        const before = hp.value;
        const res = dealDamage(hp.value, status.value, left);
        hp.value = res.hp;
        status.value = res.status;
        if (res.absorbed) {
            pushLog("英雄的不屈抵消了这次伤害", "info");
            return 0;
        }
        const dealt = before - res.hp;
        if (dealt > 0 && boostCtx.value) boostCtx.value.heroDamaged += dealt;
        pushLog(`英雄受到 ${dealt} 点伤害（剩余 ${hp.value}/${maxHp.value}）`, "bad");
        checkEnd();
        return dealt;
    }

    function removeCardFromPlay(cardId: string, keepUses = false) {
        if (supports.value.includes(cardId)) {
            supports.value = supports.value.filter((id) => id !== cardId);
            delete tapped.value[`s:${cardId}`];
            if (!keepUses) delete uses.value[cardId];
        }
        if (upgrades.value.includes(cardId)) {
            upgrades.value = upgrades.value.filter((id) => id !== cardId);
            delete tapped.value[`u:${cardId}`];
            if (!keepUses) delete uses.value[cardId];
            if (hp.value > maxHp.value) hp.value = maxHp.value;
        }
        if (upgradeTargets.value[cardId] !== undefined) {
            const copy = { ...upgradeTargets.value };
            delete copy[cardId];
            upgradeTargets.value = copy;
        }
    }

    /** 盟友受到伤害；返回实际造成的伤害。attacker 非空表示死于敌人攻击（用于盟友的阵亡响应） */
    function damageAlly(
        ally: CharacterState,
        amount: number,
        label = "受到",
        attacker?: string,
    ): number {
        if (amount <= 0 || result.value !== null) return 0;
        if (!allies.value.some((a) => a.uid === ally.uid)) return 0;
        const before = ally.hp;
        const res = dealDamage(ally.hp, ally.status, amount);
        ally.hp = res.hp;
        ally.status = res.status;
        const name = cardOf(ally.cardId)?.name ?? "盟友";
        if (res.absorbed) {
            pushLog(`【${name}】的不屈抵消了本次伤害`, "info");
            return 0;
        }
        const dealt = before - ally.hp;
        if (dealt > 0 && boostCtx.value) boostCtx.value.damagedAllies.push(ally.uid);
        pushLog(`【${name}】${label} ${dealt} 点伤害（剩余 ${ally.hp}）`, "bad");
        if (ally.hp <= 0) defeatAlly(ally.uid, attacker);
        return dealt;
    }

    /** 盟友被击败；attacker 非空表示被该敌人的攻击击败（史蒂夫·特雷弗响应） */
    function defeatAlly(uid: string, attacker?: string) {
        const idx = allies.value.findIndex((a) => a.uid === uid);
        if (idx < 0) return;
        const [ally] = allies.value.splice(idx, 1);
        if (!ally) return;
        discard.value.push(ally.cardId);
        delete uses.value[ally.cardId];
        pushLog(`盟友【${cardOf(ally.cardId)?.name}】被击败`, "bad");
        // 红匕首：被击败时，你可以支付 2 个不同类型资源 → 对 1 个敌人造成 2 点伤害并回到手牌
        if (
            ally.cardId === "ms-marvel-ally-red-dagger" &&
            canPayDistinctTypes(2) &&
            result.value === null &&
            askInterrupt({
                eyebrow: "红匕首",
                title: "是否发动【红匕首】的返回效果？",
                hint: "红匕首被击败时，你可以支付 2 个不同类型的资源 → 对 1 个敌人造成 2 点伤害，然后将红匕首返回手牌。",
                cardId: "ms-marvel-ally-red-dagger",
                actionLabel: "支付 2 个不同类型资源",
                actionDetail: "随后手动挑选资源牌",
                skipLabel: "不发动",
                skipDetail: "红匕首留在弃牌堆",
            })
        ) {
            const paid = payDistinctTypes(2);
            if (paid && result.value === null) {
                const key = askEnemyTarget("红匕首：造成 2 点伤害", "伤害 2");
                if (key) damageTargetByKey(key, 2);
                const di = discard.value.lastIndexOf(ally.cardId);
                if (di >= 0) discard.value.splice(di, 1);
                hand.value.push(ally.cardId);
                pushLog("红匕首：支付 2 个不同类型资源，造成 2 点伤害并返回手牌", "good");
            }
        }
        // 史蒂夫·特雷弗：被攻击后弃置时，对攻击者造成 2 点伤害并移除一张密谋上的 2 点威胁
        if (ally.cardId === STEVE_TREVOR && attacker && result.value === null) {
            pushLog(
                "史蒂夫·特雷弗：被攻击后弃置，对攻击者造成 2 点伤害并移除密谋上的 2 点威胁",
                "good",
            );
            if (attacker === "villain") {
                if (villainHp.value > 0) damageVillain(2);
            } else {
                const m = minions.value.find((x) => x.uid === attacker);
                if (m) damageMinion(m, 2);
            }
            if (result.value === null) removeThreatFromScheme(2);
        }
    }

    /** 使盟友进场（默认已横置） */
    function enterAlly(cardId: string, exhausted = true) {
        const card = cardOf(cardId);
        if (!card) return;
        const hpMax = card.hp ?? 1;
        const tough = TOUGH_ALLIES.has(cardId) || card.text.includes("坚韧");
        const ally: CharacterState = {
            cardId,
            uid: nextUid("ally"),
            hp: hpMax,
            maxHp: hpMax,
            exhausted,
            status: tough ? ["tough"] : [],
            upgrades: [],
        };
        allies.value = [...allies.value, ally];
        const counters = ALLY_COUNTERS[cardId];
        if (counters) uses.value[cardId] = counters;
        pushLog(`【${card.name}】进入场上${exhausted ? "（已横置）" : ""}`, "good");
        const effects = ALLY_ENTER_EFFECTS[cardId];
        if (effects?.length) applyEffects(effects);
        if (result.value !== null) return;

        // 尼克·弗瑞：进场后由玩家三选一（移除 2 点威胁 / 抽 3 张 / 对 1 个敌人造成 4 点伤害）
        if (cardId === NICK_FURY) {
            const hasThreatTarget =
                (canThwartMain.value &&
                    !!currentMain.value &&
                    currentMain.value.threat > 0) ||
                sideSchemes.value.some((s) => s.threat > 0);
            const hasEnemyTarget = enemyTargetOptions().length > 0;
            const choice = gateTarget({
                eyebrow: "进场效果",
                title: "尼克·弗瑞：选择一项",
                hint: "移除 1 个密谋上的 2 点威胁、抽取 3 张卡牌、或对 1 个敌人造成 4 点伤害。本轮结束时若尼克·弗瑞仍在场上，将其弃掉。",
                cardId: NICK_FURY,
                options: [
                    {
                        key: "threat",
                        kind: "main",
                        label: "移除 1 个密谋上的 2 点威胁",
                        detail: hasThreatTarget ? "威胁 -2" : "没有可移除的威胁",
                        disabled: !hasThreatTarget,
                    },
                    {
                        key: "draw",
                        kind: "main",
                        label: "抽取 3 张卡牌",
                        detail: "抽 3 张",
                    },
                    {
                        key: "damage",
                        kind: "villain",
                        label: "对 1 个敌人造成 4 点伤害",
                        detail: hasEnemyTarget ? "伤害 4" : "场上没有敌人",
                        disabled: !hasEnemyTarget,
                    },
                ],
            });
            if (choice === "threat") {
                const key = askSchemeTarget("移除 2 点威胁", false, "选择要移除威胁的密谋", "化解 2");
                if (key) {
                    removeThreatByKey(key, 2);
                    pushLog("尼克·弗瑞：移除 1 个密谋上的 2 点威胁", "good");
                }
            } else if (choice === "damage") {
                const key = askEnemyTarget("对 1 个敌人造成 4 点伤害", "伤害 4");
                if (key) {
                    damageTargetByKey(key, 4);
                    pushLog("尼克·弗瑞：对 1 个敌人造成 4 点伤害", "good");
                }
            } else {
                pushLog("尼克·弗瑞：抽取 3 张牌", "good");
                drawCards(3);
            }
        }
        checkEnd();
    }

    function defeatMinion(uid: string) {
        const idx = minions.value.findIndex((m) => m.uid === uid);
        if (idx < 0) return;
        const [minion] = minions.value.splice(idx, 1);
        if (!minion) return;
        const card = cardOf(minion.cardId);
        const name = card?.name ?? "爪牙";
        pushLog(`爪牙【${name}】被击败`, "good");
        // 附着在此爪牙上的附属随其弃掉
        for (const [att, target] of Object.entries(attachTarget.value)) {
            if (target === minion.uid) {
                attachments.value = attachments.value.filter((a) => a !== att);
                encounterDiscard.value.push(att);
                delete attachTarget.value[att];
                pushLog(`附属【${cardOf(att)?.name}】随爪牙被弃掉`, "info");
            }
        }
        // 点燃标记与玩家升级附属随爪牙离场清理
        clearIgniteFor(minion.uid);
        for (const [cid, target] of Object.entries(upgradeTargets.value)) {
            if (target !== minion.uid) continue;
            if (cid === SPIDER_TRACER) continue;
            if (upgrades.value.includes(cid)) {
                removeCardFromPlay(cid);
                discard.value.push(cid);
                pushLog(
                    `升级【${cardOf(cid)?.name}】随目标离场进入弃牌堆`,
                    "info",
                );
            }
        }
        if (minion.cardId === DRONE_ID) {
            // 正面朝下的无人机：其牌回到拥有者（玩家）的弃牌堆
            for (const c of minion.upgrades) discard.value.push(c);
        } else {
            encounterDiscard.value.push(minion.cardId);
        }

        // 高级奥创无人机：被击败时牌库顶成为新无人机
        if (minion.cardId === ADVANCED_DRONE) {
            pushLog("高级奥创无人机：牌库顶卡牌成为新的无人机与你交战", "bad");
            spawnDrone(1);
        }
        // 九头蛇士兵：击败时发放 1 张遭遇牌
        if (minion.cardId === HYDRA_SOLDIER && result.value === null) {
            pushLog("九头蛇士兵：发放 1 张遭遇卡", "bad");
            revealEncounterCard();
        }
        // 蜘蛛追踪器：仅当「被附属的爪牙」被击败时触发
        const tracerTarget = upgradeTargets.value[SPIDER_TRACER];
        if (
            result.value === null &&
            upgrades.value.includes(SPIDER_TRACER) &&
            (tracerTarget === undefined || tracerTarget === minion.uid)
        ) {
            removeCardFromPlay(SPIDER_TRACER);
            discard.value.push(SPIDER_TRACER);
            pushLog(
                `蜘蛛追踪器：被附属的【${name}】被击败，移除 1 个密谋上的 3 点威胁`,
                "good",
            );
            removeThreatFromScheme(3);
        }
        // 审讯室
        if (
            result.value === null &&
            supports.value.includes(INTERROGATION) &&
            !tapped.value[`s:${INTERROGATION}`]
        ) {
            tapped.value[`s:${INTERROGATION}`] = true;
            pushLog("审讯室：移除 1 点威胁", "good");
            removeThreatFromScheme(1);
        }
        checkEnd();
    }

    function damageMinion(
        minion: CharacterState,
        amount: number,
        fromUpgrade?: string,
    ) {
        if (amount <= 0 || result.value !== null) return;
        if (!minions.value.some((m) => m.uid === minion.uid)) return;
        const card = cardOf(minion.cardId);
        const name = card?.name ?? "爪牙";
        // 克尔芒戈：无法受到来自黑豹升级的伤害
        if (
            minion.cardId === KILLMONGER &&
            fromUpgrade?.startsWith("black-panther-upgrade-")
        ) {
            pushLog(`【${name}】无法受到来自黑豹升级的伤害`, "info");
            return;
        }
        // 九头蛇夫人：九头蛇军团在场时无法受到伤害
        if (
            minion.cardId === HYDRA_MADAME &&
            sideSchemes.value.some((s) => s.cardId === LEGIONS_SCHEME)
        ) {
            pushLog(`【${name}】受九头蛇军团保护，无法受到伤害`, "info");
            return;
        }
        const before = minion.hp;
        const res = dealDamage(minion.hp, minion.status, amount);
        if (res.absorbed) {
            minion.hp = res.hp;
            minion.status = res.status;
            pushLog(`【${name}】的不屈抵消了这次伤害`, "info");
            return;
        }
        // 生物机械升级：将被击败时改为治疗所有伤害并弃掉该附属
        if (
            res.hp <= 0 &&
            attachments.value.includes(BIOMECH) &&
            attachTarget.value[BIOMECH] === minion.uid
        ) {
            minion.hp = minion.maxHp;
            minion.status = res.status;
            attachments.value = attachments.value.filter((a) => a !== BIOMECH);
            encounterDiscard.value.push(BIOMECH);
            delete attachTarget.value[BIOMECH];
            pushLog(
                `生物机械升级：治疗【${name}】所有伤害并弃掉本附属`,
                "bad",
            );
            return;
        }
        minion.hp = res.hp;
        minion.status = res.status;
        pushLog(
            `对【${name}】造成 ${before - minion.hp} 点伤害（剩余 ${minion.hp}）`,
            "good",
        );
        if (minion.hp <= 0) defeatMinion(minion.uid);
    }

    /** 反派治疗 n 点伤害，返回实际治疗量 */
    function healVillainBy(amount: number): number {
        if (amount <= 0) return 0;
        const before = villainHp.value;
        villainHp.value = heal(villainHp.value, villainMaxHp.value, amount);
        return villainHp.value - before;
    }

    function checkEnd(): boolean {
        if (result.value !== null) {
            if (phase.value !== "gameover") phase.value = "gameover";
            return true;
        }
        if (villainHp.value <= 0) {
            const sid = scenarioId.value;
            const stage = Number(scenarioState.value.villainStage ?? 1);
            if (sid === "crossbones" && stage < 3) {
                scenarioState.value = { ...scenarioState.value, villainStage: stage + 1 };
                villainHp.value = villainMaxHp.value;
                villainStatus.value = [];
                attachments.value = [];
                pushLog(`击败交叉骨第 ${stage} 阶段，进入第 ${stage + 1} 阶段！`, "good");
                advanceMainScheme();
                checkEnd();
                return false;
            }
            if (sid === "absorbing-man" && stage < 2) {
                scenarioState.value = { ...scenarioState.value, villainStage: 2 };
                villainHp.value = villainMaxHp.value;
                villainStatus.value = [];
                mainSchemes.value = [{
                    cardId: "absorbing-man-main-scheme-none-shall-pass-2",
                    uid: "main-0",
                    threat: 0,
                    maxThreat: 12,
                }];
                mainSchemeIndex.value = 0;
                pushLog("击败吸收人第 I 形态：主线密谋切换为【栏路恶虎 1B】，吸收人第 II 形态进场", "good");
                checkEnd();
                return false;
            }
            result.value = "win";
            phase.value = "gameover";
            pushLog(`击败 ${villainCard.value?.name}，胜利！`, "good");
            recordResult();
            return true;
        }
        if (hp.value <= 0) {
            result.value = "lose";
            phase.value = "gameover";
            loseReason.value = "英雄生命归零";
            pushLog("失败：英雄生命归零", "bad");
            recordResult();
            return true;
        }
        return false;
    }

    function damageVillain(amount: number) {
        if (amount <= 0 || result.value !== null) return;
        const v = villainCard.value;
        if (!v) return;
        let left = amount;
        if (
            armorPool.value > 0 &&
            attachments.value.includes(SUIT_ATTACHMENT)
        ) {
            const absorbed = Math.min(armorPool.value, left);
            armorPool.value -= absorbed;
            left -= absorbed;
            pushLog(
                `犀牛人装甲吸收了 ${absorbed} 点伤害（剩余装甲 ${armorPool.value}）`,
                "info",
            );
            if (armorPool.value <= 0) {
                attachments.value = attachments.value.filter((id) => id !== SUIT_ATTACHMENT);
                encounterDiscard.value.push(SUIT_ATTACHMENT);
                pushLog("犀牛人装甲被摧毁", "good");
            }
        }
        if (left <= 0) return;
        const before = villainHp.value;
        const res = dealDamage(before, villainStatus.value, left);
        villainHp.value = res.hp;
        villainStatus.value = res.status;
        if (res.absorbed) {
            pushLog(`${v.name} 的不屈抵消了这次伤害`, "info");
            return;
        }
        const dealt = before - res.hp;
        pushLog(
            `对 ${v.name} 造成 ${dealt} 点伤害（剩余生命 ${villainHp.value}/${villainMaxHp.value}）`,
            "good",
        );
        // 振金护甲：反派承受伤害后获得不屈
        if (
            dealt > 0 &&
            attachments.value.includes(VIBRANIUM_ARMOR) &&
            addVillainStatus("tough")
        ) {
            pushLog("振金护甲：反派获得 1 张不屈状态", "bad");
        }
        checkEnd();
    }

    /* ---------------------------------------------------------- 威胁 / 密谋 */

    function removeThreatFromMain(amount: number) {
        const m = currentMain.value;
        if (!m || amount <= 0) return;
        if ((mainSchemeCard.value?.text ?? "").includes("无法移除")) {
            pushLog("主线密谋上的威胁无法被移除", "bad");
            return;
        }
        const before = m.threat;
        m.threat = removeThreat(m.threat, amount);
        pushLog(
            `主线密谋威胁 -${before - m.threat}（当前 ${m.threat}/${m.maxThreat}）`,
            "good",
        );
    }

    function removeThreatFromSide(scheme: SchemeState, amount: number) {
        if (amount <= 0) return;
        const before = scheme.threat;
        scheme.threat = removeThreat(scheme.threat, amount);
        pushLog(
            `【${cardOf(scheme.cardId)?.name}】威胁 -${before - scheme.threat}（剩余 ${scheme.threat}）`,
            "good",
        );
        if (scheme.threat <= 0) defeatSideScheme(scheme.uid);
    }

    /** 移除一个密谋上的威胁：由玩家点选密谋（主线受保护或没有密谋时提示） */
    function removeThreatFromScheme(amount: number) {
        if (amount <= 0) return;
        const key = askSchemeTarget(`移除 ${amount} 点威胁`, false, undefined, `移除 ${amount}`);
        if (key) removeThreatByKey(key, amount);
        else if (currentMain.value) pushLog("主线密谋受保护，无法移除威胁", "bad");
    }

    function removeThreatFromSideOnly(amount: number) {
        if (amount <= 0) return;
        const key = askSchemeTarget(`移除 ${amount} 点威胁`, true, "选择支线密谋", `移除 ${amount}`);
        if (key) removeThreatByKey(key, amount);
        else pushLog("场上没有支线密谋", "info");
    }

    function addThreatToSide(scheme: SchemeState, amount: number, source: string) {
        if (amount <= 0 || result.value !== null) return;
        if (!sideSchemes.value.includes(scheme)) return;
        const schemeName = cardOf(scheme.cardId)?.name ?? "支线密谋";
        let n = amount;
        // 珍妮佛·沃尔特斯：每轮防止 1 点威胁（第二身份；询问是否发动）
        if (
            askJennifer(
                `支线密谋【${schemeName}】将放置 ${n} 点威胁。发动后可防止其中 1 点威胁（每轮仅限一次）。`,
            )
        ) {
            n = Math.max(0, n - 1);
        }
        if (n <= 0) return;
        // 责任越大：英雄身份打断，密谋将要放置威胁时询问是否改为英雄承受伤害
        if (
            isHero.value &&
            askInterruptCard(
                "core-event-great-responsibility",
                0,
                `支线密谋【${schemeName}】将放置 ${n} 点威胁（当前 ${scheme.threat}）。打出【责任越大】可防止这些威胁，改为英雄承受 ${n} 点伤害。`,
                `改受 ${n} 点伤害`,
            )
        ) {
            pushLog(
                `责任越大：防止 ${n} 点威胁，改为英雄承受 ${n} 点伤害`,
                "bad",
            );
            heroTakesDamage(n);
            return;
        }
        scheme.threat += n;
        pushLog(
            `${source}：【${schemeName}】威胁 +${n}（当前 ${scheme.threat}）`,
            "bad",
        );
    }

    function addThreatToMain(amount: number, source: string) {
        const m = currentMain.value;
        if (!m || result.value !== null || amount <= 0) return;
        let n = amount;
        // 珍妮佛·沃尔特斯：每轮防止 1 点威胁（第二身份；询问是否发动）
        if (
            askJennifer(
                `主线密谋将放置 ${n} 点威胁。发动后可防止其中 1 点威胁（每轮仅限一次）。`,
            )
        ) {
            n = Math.max(0, n - 1);
        }
        if (n <= 0) return;
        // 责任越大：英雄身份打断，主线密谋将要放置威胁时询问是否改为英雄承受伤害
        if (
            isHero.value &&
            askInterruptCard(
                "core-event-great-responsibility",
                0,
                `主线密谋将放置 ${n} 点威胁（当前 ${m.threat}/${m.maxThreat}）。打出【责任越大】可防止这些威胁，改为英雄承受 ${n} 点伤害。`,
                `改受 ${n} 点伤害`,
            )
        ) {
            pushLog(
                `责任越大：防止 ${n} 点威胁，改为英雄承受 ${n} 点伤害`,
                "bad",
            );
            heroTakesDamage(n);
            return;
        }
        m.threat += n;
        pushLog(`${source}：主线密谋威胁 +${n}（${m.threat}/${m.maxThreat}）`, "bad");
        if (m.threat >= m.maxThreat) advanceMainScheme();
    }

    /** 克劳主线密谋「翻开时」：从遭遇牌库弃掉卡牌，直到弃掉 1 个爪牙，将其放置进场与起始玩家交战 */
    function klawDiscardUntilMinion(label: string) {
        let guard = 0;
        while (result.value === null && guard++ < 40) {
            const cid = drawEncounterCard();
            if (!cid) break;
            const card = cardOf(cid);
            if (card?.kind === "minion") {
                putMinionIntoPlay(cid);
                pushLog(`${label}：弃掉【${card.name}】并将其放置进场，与起始玩家交战`, "bad");
                return;
            }
            encounterDiscard.value.push(cid);
            pushLog(`${label}：从遭遇牌库弃掉【${card?.name ?? cid}】`, "info");
        }
    }

    function onMainSchemeAdvance() {
        const set = villainCard.value?.set;
        if (set === "ultron") {
            spawnDrone(1);
        } else if (set === "klaw") {
            klawDiscardUntilMinion("秘密会面（2B）翻开时");
        }
    }

    function advanceMainScheme() {
        const m = currentMain.value;
        if (!m) return;
        const card = cardOf(m.cardId);
        if (mainSchemeIndex.value < mainSchemes.value.length - 1) {
            pushLog(`主线密谋【${card?.name}】推进到下一阶段`, "bad");
            mainSchemeIndex.value += 1;
            const next = currentMain.value;
            if (next) next.threat = 0;
            onMainSchemeAdvance();
            hasScenarioHook()?.onMainSchemeAdvance?.(expansionCtx());
        } else {
            result.value = "lose";
            phase.value = "gameover";
            loseReason.value = `主线密谋【${card?.name}】完成，反派获胜`;
            pushLog(`失败：${loseReason.value}`, "bad");
            recordResult();
        }
    }

    function defeatSideScheme(uid: string) {
        const idx = sideSchemes.value.findIndex((s) => s.uid === uid);
        if (idx < 0) return;
        const [scheme] = sideSchemes.value.splice(idx, 1);
        if (!scheme) return;
        encounterDiscard.value.push(scheme.cardId);
        pushLog(`支线密谋【${cardOf(scheme.cardId)?.name}】被化解`, "good");
        // 公路抢劫：扣下的手牌归还
        if (scheme.stashed?.length) {
            for (const c of scheme.stashed) hand.value.push(c);
            pushLog(`公路抢劫：归还 ${scheme.stashed.length} 张正面朝下的手牌`, "info");
        }
        // 不死者克劳：失去 +10 生命
        if (scheme.cardId === IMMORTAL_KLAW) {
            villainMaxHp.value = Math.max(0, villainMaxHp.value - 10);
            villainHp.value = Math.min(villainHp.value, villainMaxHp.value);
            pushLog("不死者克劳被击败：克劳失去 10 点生命值", "good");
            checkEnd();
        }
    }

    /* ---------------------------------------------------------- 遭遇区 */

    function takeMinionFromEncounter(pred: (id: string) => boolean): string | null {
        const inPlay = new Set(minions.value.map((m) => m.cardId));
        const match = (id: string) =>
            cardOf(id)?.kind === "minion" && pred(id) && !inPlay.has(id);
        let idx = encounterDeck.value.findIndex(match);
        if (idx >= 0) return encounterDeck.value.splice(idx, 1)[0] ?? null;
        idx = encounterDiscard.value.findIndex(match);
        if (idx >= 0) return encounterDiscard.value.splice(idx, 1)[0] ?? null;
        const found = CARDS.find(
            (c) => c.official && c.kind === "minion" && pred(c.id) && !inPlay.has(c.id),
        );
        return found?.id ?? null;
    }

    /** 生成奥创无人机：取牌库顶 1 张牌正面朝下作为无人机 */
    function spawnDrone(count = 1) {
        if (result.value !== null) return;
        const upgraded = attachments.value.includes("ultron-attachment-upgraded-drones");
        const hp = 1 + (upgraded ? 1 : 0);
        for (let i = 0; i < count; i += 1) {
            const src = takeTopDeckCard();
            const drone: CharacterState = {
                cardId: DRONE_ID,
                uid: nextUid("drone"),
                hp,
                maxHp: hp,
                exhausted: false,
                status: [],
                upgrades: src ? [src] : [],
            };
            minions.value = [...minions.value, drone];
            pushLog(
                `奥创生成 1 个无人机爪牙与你交战${src ? `（你的牌库顶【${cardOf(src)?.name}】正面朝下成为无人机）` : ""
                }`,
                "bad",
            );
        }
    }

    function putMinionIntoPlay(cardId: string) {
        if (result.value !== null) return;
        const card = cardOf(cardId);
        if (!card) return;
        const hpMax = card.hp ?? 1;
        const tough = card.text.includes("坚韧");
        const minion: CharacterState = {
            cardId,
            uid: nextUid("minion"),
            hp: hpMax,
            maxHp: hpMax,
            exhausted: false,
            status: tough ? ["tough"] : [],
            upgrades: [],
        };
        minions.value = [...minions.value, minion];

        // 等待目标的基因强化 / 生物机械升级
        for (const [att, target] of Object.entries(attachTarget.value)) {
            if (
                target === "" &&
                (att === GENETIC || att === BIOMECH) &&
                attachments.value.includes(att)
            ) {
                attachTarget.value[att] = minion.uid;
                if (att === GENETIC) {
                    minion.maxHp += 3;
                    minion.hp += 3;
                    pushLog(`基因强化：【${card.name}】得到 +3 生命值`, "bad");
                }
            }
        }

        pushLog(
            `爪牙【${card.name}】进场（${card.attack ?? 0} 攻击 / ${minion.hp} 生命 / ${card.scheme ?? 0} 密谋）`,
            "bad",
        );

        const reveal = MINION_REVEAL_EFFECTS[cardId];
        if (reveal?.length) applyEffects(reveal);
        if (result.value !== null) return;

        // 九头蛇炸弹手：翻开时由玩家二选一
        if (cardId === "bomb-scare-minion-hydra-bomber") {
            const choice = gateTarget({
                eyebrow: "翻开时",
                title: "九头蛇炸弹手：选择一项",
                hint: "承受 2 点伤害，或在主线密谋上放置 1 点威胁。",
                cardId,
                options: [
                    {
                        key: "damage",
                        kind: "main",
                        label: "承受 2 点伤害",
                        detail: "生命 -2",
                    },
                    {
                        key: "threat",
                        kind: "main",
                        label: "在主线密谋上放置 1 点威胁",
                        detail: "威胁 +1",
                    },
                ],
            });
            if (choice === "damage") {
                pushLog("九头蛇炸弹手：选择承受 2 点伤害", "bad");
                heroTakesDamage(2);
            } else {
                pushLog("九头蛇炸弹手：选择在主线密谋上放置 1 点威胁", "bad");
                addThreatToMain(1, "九头蛇炸弹手");
            }
            if (result.value !== null) return;
        }

        // 鹰眼响应：爪牙进场后
        if (
            allies.value.some((a) => a.cardId === HAWKEYE) &&
            (uses.value[HAWKEYE] ?? 0) > 0 &&
            minions.value.some((m) => m.uid === minion.uid)
        ) {
            uses.value[HAWKEYE] = (uses.value[HAWKEYE] ?? 0) - 1;
            pushLog(`鹰眼：移除 1 个箭矢指示物，对【${card.name}】造成 2 点伤害`, "good");
            damageMinion(minion, 2);
            if (result.value !== null) return;
        }

        // 迅击：进场后立即攻击
        if (
            card.text.includes("迅击") &&
            minions.value.some((m) => m.uid === minion.uid) &&
            result.value === null
        ) {
            pushLog(`【${card.name}】迅击：立即攻击你`, "bad");
            minionStrike(minion, "迅击");
        }
        checkEnd();
    }

    /** 支线密谋进场（含各自「翻开时」） */
    function putSideSchemeIntoPlay(cardId: string) {
        if (result.value !== null) return;
        const card = cardOf(cardId);
        if (!card) return;
        const extraReveal = EX.EXPANSION_SIDE_SCHEME_REVEAL[cardId];
        if (extraReveal) applyEffects(extraReveal);
        let threat = (card.schemeValue ?? 1) + (SIDE_SCHEME_EXTRA[cardId] ?? 0);
        let note = "";
        const stashed: string[] = [];

        if (cardId === HIGHWAY_ROBBERY) {
            if (hand.value.length) {
                const i = Math.floor(rng() * hand.value.length);
                const [c] = hand.value.splice(i, 1);
                if (c) {
                    stashed.push(c);
                    note = "1 张随机手牌被扣在此处";
                }
            }
        } else if (cardId === IMMORTAL_KLAW) {
            villainMaxHp.value += 10;
            villainHp.value += 10;
            note = "克劳得到 +10 生命值";
        } else if (cardId === LEGIONS_SCHEME) {
            if (!minions.value.some((m) => m.cardId === HYDRA_MADAME)) {
                const id = takeMinionFromEncounter((cid) => cid === HYDRA_MADAME);
                if (id) putMinionIntoPlay(id);
                if (result.value !== null) return;
            }
            const hydra = minions.value.filter((m) => {
                const c = cardOf(m.cardId);
                return c?.set === "legions-of-hydra" || (c?.text ?? "").includes("九头蛇");
            }).length;
            threat += 2 * hydra;
            note = `九头蛇敌人 ${hydra} 个`;
        } else if (cardId === "masters-of-evil-side_scheme-the-masters-of-evil") {
            const id = takeMinionFromEncounter(
                (cid) => cardOf(cid)?.set === "masters-of-evil",
            );
            if (id) putMinionIntoPlay(id);
            if (result.value !== null) return;
        } else if (cardId === "the-doomsday-chair-side_scheme-the-doomsday-chair") {
            if (!minions.value.some((m) => m.cardId === "the-doomsday-chair-minion-m-o-d-o-k")) {
                const id = takeMinionFromEncounter(
                    (cid) => cid === "the-doomsday-chair-minion-m-o-d-o-k",
                );
                if (id) putMinionIntoPlay(id);
                if (result.value !== null) return;
            }
        } else if (cardId === "ultron-side_scheme-drone-factory") {
            spawnDrone(1);
            const drones = minions.value.filter((m) => m.cardId === DRONE_ID).length;
            threat += drones;
            note = `场上无人机 ${drones} 个`;
        } else if (cardId === "ultron-side_scheme-ultrons-imperative") {
            spawnDrone(2);
        } else if (cardId === "ultron-side_scheme-invasive-ai") {
            millCards(3);
        } else if (cardId === "under-attack-side_scheme-under-attack") {
            const choice = gateTarget({
                eyebrow: "翻开时",
                title: "大举进攻：选择一项",
                hint: "在此放置 2 点威胁，或对你英雄造成 3 点伤害。",
                cardId,
                options: [
                    {
                        key: "threat",
                        kind: "main",
                        label: "在此放置 2 点威胁",
                        detail: `威胁 +2（共 ${threat + 2}）`,
                    },
                    {
                        key: "damage",
                        kind: "main",
                        label: "对你英雄造成 3 点伤害",
                        detail: `生命 ${hp.value}/${maxHp.value}`,
                    },
                ],
            });
            if (choice === "damage") {
                pushLog("大举进攻：选择承受 3 点伤害", "bad");
                heroTakesDamage(3);
            } else {
                threat += 2;
                note = "选择在此放置 2 点额外威胁";
            }
            if (result.value !== null) return;
        }

        // 珍妮佛·沃尔特斯：防止 1 点威胁（每轮一次；询问是否发动）
        if (
            threat > 0 &&
            askJennifer(
                `支线密谋【${card.name}】将放置 ${threat} 点威胁。发动后可防止其中 1 点威胁（每轮仅限一次）。`,
            )
        ) {
            threat -= 1;
        }

        sideSchemes.value = [
            ...sideSchemes.value,
            {
                cardId,
                uid: nextUid("side"),
                threat,
                maxThreat: threat,
                stashed: stashed.length ? stashed : undefined,
            },
        ];
        pushLog(
            `支线密谋【${card.name}】进场（威胁 ${threat}${note ? `；${note}` : ""}）`,
            "bad",
        );
        if (card.text.includes("危机图标")) {
            pushLog(`【${card.name}】在场时，无法移除主线密谋上的威胁`, "bad");
        }
        if (card.text.includes("凶险图标")) {
            pushLog(`【${card.name}】在场时，反派环节额外发放 1 张遭遇牌`, "bad");
        }
        if (card.text.includes("加速图标")) {
            pushLog(`【${card.name}】在场时，反派环节开始时主线密谋 +1 威胁`, "bad");
        }
    }

    function attachCard(cardId: string) {
        const card = cardOf(cardId);
        if (!card) return;
        attachments.value = [...attachments.value, cardId];
        pushLog(`附属【${card.name}】进入反派区域`, "bad");
        if (cardId === SUIT_ATTACHMENT) {
            armorPool.value = 5;
            pushLog("犀牛人装甲可吸收 5 点伤害", "info");
        }
        if (cardId === UPGRADED_DRONES) {
            for (const m of minions.value) {
                if (m.cardId === DRONE_ID) {
                    m.maxHp += 1;
                    m.hp += 1;
                }
            }
            pushLog(
                "无人机升级：场上每个正面朝下的无人机得到 +1 攻击、+1 生命值",
                "bad",
            );
        }
        if (cardId === GENETIC) {
            // 附加到哪个爪牙由玩家选择（即使只有 1 个也点选）
            const opts: TargetOption[] = minions.value.map((m) => ({
                key: m.uid,
                kind: "minion" as const,
                label: `爪牙【${cardOf(m.cardId)?.name ?? "爪牙"}】`,
                detail: `生命 ${m.hp}/${m.maxHp}`,
                cardId: m.cardId,
            }));
            const key = opts.length
                ? gateTarget({
                      eyebrow: "翻开时",
                      title: "基因强化：选择要附加的爪牙",
                      hint: "点击选择 1 个爪牙，该爪牙获得 +3 生命。",
                      options: opts,
                  })
                : "";
            const strong = minions.value.find((m) => m.uid === key);
            if (strong) {
                strong.maxHp += 3;
                strong.hp += 3;
                attachTarget.value = { ...attachTarget.value, [cardId]: strong.uid };
                pushLog(
                    `基因强化：附加到【${cardOf(strong.cardId)?.name}】（+3 生命）`,
                    "bad",
                );
            } else {
                attachTarget.value = { ...attachTarget.value, [cardId]: "" };
            }
        }
        if (cardId === BIOMECH) {
            const free = minions.value.filter(
                (m) => !Object.values(attachTarget.value).includes(m.uid),
            );
            const opts: TargetOption[] = free.map((m) => ({
                key: m.uid,
                kind: "minion" as const,
                label: `爪牙【${cardOf(m.cardId)?.name ?? "爪牙"}】`,
                detail: `生命 ${m.hp}/${m.maxHp}`,
                cardId: m.cardId,
            }));
            const key = opts.length
                ? gateTarget({
                      eyebrow: "翻开时",
                      title: "生物机械升级：选择要附加的爪牙",
                      hint: "点击选择 1 个未被其他附属占用的爪牙。",
                      options: opts,
                  })
                : "";
            const strong = minions.value.find((m) => m.uid === key);
            if (strong) {
                attachTarget.value = { ...attachTarget.value, [cardId]: strong.uid };
                pushLog(
                    `生物机械升级：附加到【${cardOf(strong.cardId)?.name}】`,
                    "bad",
                );
            } else {
                attachTarget.value = { ...attachTarget.value, [cardId]: "" };
            }
        }
    }

    function drawEncounterCard(): string | null {
        if (!encounterDeck.value.length) {
            if (!encounterDiscard.value.length) return null;
            encounterDeck.value = shuffle(encounterDiscard.value, rng);
            encounterDiscard.value = [];
        }
        return encounterDeck.value.shift() ?? null;
    }

    /** 黑寡妇打断：询问是否横置并支付 1 点精神资源，取消翻开的遭遇牌 */
    function askBlackWidow(cardName: string): boolean {
        const bw = allies.value.find((a) => a.cardId === BLACK_WIDOW);
        if (!bw || bw.exhausted) return false;
        if (result.value !== null) return false;
        if (!canAutoPay(1, ["mental"])) return false;
        const yes = askInterrupt({
            eyebrow: "打断（化解）",
            title: "是否发动【黑寡妇】的打断？",
            hint: `即将结算遭遇牌【${cardName}】。横置黑寡妇并花费 1 点精神资源，可取消该牌效果并将其弃掉，随后再翻开另一张遭遇牌。`,
            cardId: BLACK_WIDOW,
            actionLabel: "发动【黑寡妇】",
            actionDetail: "横置 + 1 精神",
            skipLabel: "不发动",
            skipDetail: "保留黑寡妇",
        });
        if (!yes) return false;
        if (payResources(1, undefined, undefined, ["mental"]) === null) return false;
        bw.exhausted = true;
        return true;
    }

    /** 立即翻开并结算 1 张（含涌动连锁）遭遇牌 */
    function revealEncounterCard() {
        let chain = 0;
        let again = true;
        // 上一张牌因「涌动」额外翻牌时，下一张牌的名称后标注「涌动」
        let bySurge = false;
        while (again && result.value === null && chain < 8) {
            again = false;
            const id = drawEncounterCard();
            if (!id) {
                pushLog("遭遇牌库已空，跳过翻牌", "info");
                break;
            }
            const card = cardOf(id);
            if (!card) continue;
            lastRevealed.value = id;
            gateRevealPause(id, "encounter", undefined, bySurge);
            pushLog(
                `翻开遭遇牌【${card.name}】${bySurge ? "（涌动）" : ""}`,
                "bad",
            );
            bySurge = false;

            if (askBlackWidow(card.name)) {
                encounterDiscard.value.push(id);
                pushLog(`黑寡妇：取消【${card.name}】并将其弃掉`, "good");
                chain += 1;
                again = result.value === null;
                if (again && chain < 8) pushLog("黑寡妇：从遭遇牌库翻开另一张卡牌", "info");
                continue;
            }

            let surge = unconditionalSurge(card);
            if (EX.EXPANSION_TREACHERY_EFFECTS[id]) {
                surgeFlag = false;
                applyEffects(EX.EXPANSION_TREACHERY_EFFECTS[id]);
                encounterDiscard.value.push(id);
                surge = surge || surgeFlag;
            } else if (card.kind === "treachery") {
                if (
                    isHero.value &&
                    askInterruptCard(
                        "spider-man-event-enhanced-spider-sense",
                        1,
                        `翻开诡计【${card.name}】。打出【强化蜘蛛感应】（费用 1）可取消其“翻开时”效果。`,
                        "取消翻牌效果",
                    )
                ) {
                    pushLog(`强化蜘蛛感应：取消【${card.name}】的“翻开时”效果`, "good");
                    encounterDiscard.value.push(id);
                    if (surge) {
                        chain += 1;
                        again = result.value === null;
                        bySurge = true;
                        if (again) pushLog("涌动：再翻开 1 张遭遇牌", "bad");
                    }
                    continue;
                }
                if (
                    isHero.value &&
                    askInterruptCard(
                        "core-event-get-behind-me",
                        1,
                        `翻开诡计【${card.name}】。打出【到我身后！】（费用 1）可取消其“翻开时”效果，改为反派攻击你。`,
                        "取消效果 → 反派攻击",
                    )
                ) {
                    pushLog(`到我身后！：取消【${card.name}】的“翻开时”效果，改为反派攻击你`, "good");
                    encounterDiscard.value.push(id);
                    villainStrikes("到我身后！");
                    if (result.value !== null) break;
                    if (surge) {
                        chain += 1;
                        again = result.value === null;
                        bySurge = true;
                        if (again) pushLog("涌动：再翻开 1 张遭遇牌", "bad");
                    }
                    continue;
                }
                const tSurge = resolveTreachery(id);
                encounterDiscard.value.push(id);
                surge = surge || tSurge;
            } else if (card.kind === "minion") {
                putMinionIntoPlay(id);
            } else if (card.kind === "side_scheme") {
                putSideSchemeIntoPlay(id);
            } else if (card.kind === "attachment") {
                if (card.id === GENETIC && !minions.value.length) surge = true;
                attachCard(id);
            } else if (card.kind === "environment") {
                putEnvironmentIntoPlay(id);
            } else {
                encounterDiscard.value.push(id);
            }

            if (result.value !== null) break;
            if (surge) {
                chain += 1;
                again = result.value === null;
                bySurge = true;
                if (again) pushLog("涌动：再翻开 1 张遭遇牌", "bad");
            }
        }
    }

    /* ---------------------------------------------------------- 响应 / 打断事件 */

    /** 自动打出响应事件（从手牌弃掉并支付费用） */
    function tryReactive(id: string, cost: number): boolean {
        if (result.value !== null) return false;
        if (!(id in REACTIVE_EVENTS)) return false;
        if (!hand.value.includes(id)) return false;
        if (cost > 0) {
            if (payResources(cost, id, undefined, undefined, id) === null)
                return false;
        }
        removeOneFromHand(id);
        discard.value.push(id);
        pushLog(`响应：打出【${cardOf(id)?.name}】`, "good");
        return true;
    }

    /**
     * 通用打断询问：弹出窗口让玩家选择是否发动某个打断效果。
     * 返回 true 表示玩家选择发动，false 表示不发动（或当前不可用）。
     */
    function askInterrupt(req: {
        eyebrow?: string;
        title: string;
        hint: string;
        /** 需要展示的卡牌（供放大镜 / 悬浮大图查看） */
        cardId?: string;
        actionLabel: string;
        actionDetail?: string;
        skipLabel?: string;
        skipDetail?: string;
    }): boolean {
        if (result.value !== null) return false;
        const choice = gateTarget({
            eyebrow: req.eyebrow ?? "打断",
            title: req.title,
            hint: req.hint,
            cardId: req.cardId,
            options: [
                {
                    key: "play",
                    kind: "main",
                    label: req.actionLabel,
                    detail: req.actionDetail,
                },
                {
                    key: "skip",
                    kind: "main",
                    label: req.skipLabel ?? "不打出",
                    detail: req.skipDetail ?? "保留手牌",
                },
            ],
        });
        return choice === "play";
    }

    /**
     * 打断牌：满足触发条件时不自动打出，而是弹出窗口让玩家选择是否打出。
     * 选择打出则支付费用、弃掉该牌并返回 true；不打出 / 无法支付返回 false。
     */
    function askInterruptCard(
        id: string,
        cost: number,
        hint: string,
        actionDetail?: string,
        eyebrow?: string,
    ): boolean {
        if (result.value !== null) return false;
        if (!(id in REACTIVE_EVENTS)) return false;
        if (!hand.value.includes(id)) return false;
        if (cost > 0 && !canAutoPay(cost, undefined, id, id)) return false;
        const name = cardOf(id)?.name ?? id;
        const yes = askInterrupt({
            eyebrow,
            title: `是否打出【${name}】？`,
            hint,
            cardId: id,
            actionLabel: `打出【${name}】`,
            actionDetail,
            skipLabel: "不打出",
            skipDetail: "保留手牌",
        });
        if (!yes) return false;
        if (cost > 0) {
            if (payResources(cost, id, undefined, undefined, id) === null)
                return false;
        }
        removeOneFromHand(id);
        discard.value.push(id);
        pushLog(`打断：打出【${name}】`, "good");
        return true;
    }

    /**
     * 打断牌【应急】：每一次密谋将要放置威胁时都询问玩家是否打出。
     */
    function askEmergency(schemeLabel: string, amount: number): number {
        if (result.value !== null || amount <= 0) return amount;
        const played = askInterruptCard(
            "core-event-emergency",
            0,
            `${schemeLabel}将放置 ${amount} 点威胁。打出【应急】可使本次放置的威胁 -1。`,
            "威胁 -1",
            "打断（化解）",
        );
        if (!played) return amount;
        const reduced = Math.max(0, amount - 1);
        pushLog(
            `应急：本次密谋放置的威胁 -1（${reduced} 点）`,
            "good",
        );
        return reduced;
    }

    /**
     * 珍妮佛·沃尔特斯（第二身份）打断：每轮仅限一次，
     * 威胁将要放置到密谋上时询问是否发动，防止其中 1 点威胁。
     */
    function askJennifer(hint: string): boolean {
        if (result.value !== null) return false;
        if (isHero.value || heroId.value !== SHE_HULK_HERO) return false;
        if (flags.value.jenniferShield) return false;
        const yes = askInterrupt({
            title: "是否发动【珍妮佛·沃尔特斯】的打断？",
            hint,
            cardId: alterEgoId.value,
            actionLabel: "防止 1 点威胁",
            actionDetail: "每轮一次",
            skipLabel: "不发动",
            skipDetail: "保留本次机会",
        });
        if (!yes) return false;
        flags.value.jenniferShield = true;
        pushLog("珍妮佛·沃尔特斯：防止了 1 点威胁", "good");
        return true;
    }

    /* ---------------------------------------------------------- 反派攻击 / 爪牙攻击 */

    function villainRetaliate(): number {
        const v = villainCard.value;
        if (!v) return 0;
        let ret = retaliateOf(v.text);
        for (const id of attachments.value) {
            ret = Math.max(ret, retaliateOf(cardOf(id)?.text ?? ""));
        }
        return ret;
    }

    function triggerSpiderSense() {
        if (isHero.value && heroId.value === SPIDER_MAN_HERO) {
            if (
                askInterrupt({
                    title: "是否发动【蜘蛛感应】的打断？",
                    hint: "反派对你发动攻击。发动【蜘蛛感应】可抽 1 张牌。",
                    cardId: SPIDER_MAN_HERO,
                    actionLabel: "发动【蜘蛛感应】",
                    actionDetail: "抽 1 张牌",
                    skipLabel: "不发动",
                    skipDetail: "不抽牌",
                })
            ) {
                pushLog("蜘蛛感应：反派发动攻击时抽 1 张牌", "good");
                drawCards(1);
            }
        }
    }

    /* ---------------------------------------------------------- 增效牌 / ★增效 */

    function beginBoostCtx(kind: BoostContext["kind"], owner: string) {
        const ctx: BoostContext = {
            kind,
            owner,
            extra: 0,
            undefended: false,
            heroDamaged: 0,
            damagedAllies: [],
            delayed: [],
        };
        boostCtx.value = ctx;
        return ctx;
    }

    /** 同步敌人激活：结束后按本次激活结果结算 ★增效 延迟效果 */
    function withBoost<T>(kind: BoostContext["kind"], owner: string, run: () => T): T {
        const prev = boostCtx.value;
        const ctx = beginBoostCtx(kind, owner);
        let paused = false;
        try {
            return run();
        } catch (e) {
            // 翻开增效牌 / 等待防御选择 / 等待目标选择而暂停时：不能提前结算本次激活的延迟效果
            if (
                e === REVEAL_PAUSE ||
                e === DEFENSE_PAUSE ||
                e === TARGET_PAUSE ||
                e === REVIVE_PAY_PAUSE ||
                e === TOP_PICK_PAUSE
            )
                paused = true;
            throw e;
        } finally {
            boostCtx.value = prev;
            if (!paused) resolveDelayedBoosts(ctx);
        }
    }

    /** 结束当前激活（反派攻击等待防御选择后异步结束），结算 ★增效 延迟效果 */
    function finishBoostCtx() {
        const ctx = boostCtx.value;
        if (!ctx) return;
        boostCtx.value = null;
        resolveDelayedBoosts(ctx);
    }

    /** 翻 baseCount + 本次激活额外张数的增效牌，返回增效图标合计 */
    function drawBoosts(owner: string, baseCount: number): number {
        const ctx = boostCtx.value;
        let total = 0;
        let drawn = 0;
        let guard = 0;
        while (guard < 20) {
            guard += 1;
            if (result.value !== null) break;
            if (boostCtx.value !== ctx) break;
            if (drawn >= baseCount + (ctx?.extra ?? 0)) break;
            total += drawBoostCard(owner);
            drawn += 1;
        }
        return total;
    }

    /** 翻 1 张遭遇牌作为增效牌：弃掉、写日志、结算其 ★增效（牌库空 = 0） */
    function drawBoostCard(owner: string): number {
        const id = drawEncounterCard();
        if (!id) {
            pushLog(`${owner}：遭遇牌库已空，无法翻开增效牌`, "info");
            return 0;
        }
        const card = cardOf(id);
        const b = boostValueOf(id);
        // 增效牌与遭遇牌一样：先放大展示（写明引发者），玩家确认后再弃掉并结算 ★增效
        gateRevealPause(id, "boost", owner);
        encounterDiscard.value.push(id);
        pushLog(
            `增效牌：${owner} 翻开【${card?.name ?? id}】` +
            (b > 0 ? `（增效 +${b}）` : "（无增效图标 +0）"),
            b > 0 ? "bad" : "info",
        );
        const ctx = boostCtx.value;
        if (ctx) {
            if (BOOST_DELAYED_IDS.has(id)) ctx.delayed.push(id);
            resolveBoostOnFlip(id);
        }
        return b;
    }

    /** ★增效 即时效果（翻开增效牌时立即结算） */
    function resolveBoostOnFlip(id: string) {
        if (result.value !== null) return;
        const card = cardOf(id);
        if (!card) return;
        const name = card.name;
        const note = (text: string, tone: LogEntry["tone"] = "bad") =>
            pushLog(`增效·${name}：${text}`, tone);
        switch (id) {
            case "black-panther-nemesis-treachery-heart-shaped-herb":
            case "masters-of-evil-minion-tiger-shark": {
                if (addVillainStatus("tough")) note("反派获得 1 张不屈状态");
                else note("反派已处于不屈状态", "info");
                break;
            }
            case "klaw-minion-weapons-runner": {
                if (minions.value.some((m) => m.cardId === id)) break;
                const di = encounterDiscard.value.lastIndexOf(id);
                if (di >= 0) encounterDiscard.value.splice(di, 1);
                note("将武器偷运者放置进场，与你交战");
                putMinionIntoPlay(id);
                break;
            }
            case "masters-of-evil-minion-melter": {
                note("横置你控制的每个盟友");
                for (const a of allies.value) a.exhausted = true;
                break;
            }
            case "masters-of-evil-minion-radioactive-man": {
                const dropped = discardRandom(1);
                if (dropped.length) {
                    note(
                        `随机弃掉你的手牌【${dropped
                            .map((x) => cardOf(x)?.name ?? x)
                            .join("、")}】`,
                    );
                } else {
                    note("没有手牌可弃", "info");
                }
                break;
            }
            case "masters-of-evil-minion-whirlwind": {
                note("对每位英雄造成 1 点伤害");
                heroTakesDamage(1);
                break;
            }
            case "she-hulk-nemesis-treachery-titanias-fury": {
                const ctx2 = boostCtx.value;
                if (ctx2) {
                    ctx2.extra += 1;
                    note("本次激活中额外翻 1 张增效牌");
                }
                break;
            }
            case "ultron-treachery-android-efficiency": {
                const paid = payResources(1, undefined, undefined, ["energy"]);
                if (paid !== null) {
                    note(
                        `选择花费 1 点能量资源（弃掉【${paid
                            .map((x) => cardOf(x)?.name ?? x)
                            .join("、")}】）`,
                    );
                } else {
                    note("无法支付能量资源，改为将你牌库顶的卡牌作为无人机与你交战");
                    spawnDrone(1);
                }
                break;
            }
            case "ultron-treachery-repair-sequence": {
                const drones = minions.value.filter((m) => m.cardId === DRONE_ID).length;
                if (drones <= 0) {
                    note("没有与你交战的无人机，未治疗伤害", "info");
                    break;
                }
                const healed = healVillainBy(drones);
                note(
                    `每有 1 个无人机治疗 1 点（${drones} 个）→ ${villainCard.value?.name ?? "反派"
                    } 治疗 ${healed} 点伤害${healed < drones ? "（生命值已满）" : ""}`,
                    healed > 0 ? "bad" : "info",
                );
                break;
            }
            case "under-attack-treachery-concussive-blast": {
                note("对你控制的每个角色造成 1 点伤害");
                heroTakesDamage(1);
                for (const a of [...allies.value]) {
                    if (result.value !== null) break;
                    if (allies.value.some((x) => x.uid === a.uid)) {
                        damageAlly(a, 1, "受到增效伤害");
                    }
                }
                break;
            }
            default:
                break;
        }
    }

    /** ★增效 延迟效果（在本次激活结束时按结果结算） */
    function resolveDelayedBoosts(ctx: BoostContext) {
        if (result.value !== null) return;
        for (const id of ctx.delayed) {
            if (result.value !== null) break;
            switch (id) {
                case "captain-marvel-nemesis-treachery-kree-manipulator":
                    if (ctx.kind === "villainAttack" && ctx.undefended) {
                        pushLog(
                            "增效·克里操纵器：反派攻击无人防御，主线密谋威胁 +1",
                            "bad",
                        );
                        addThreatToMain(1, "克里操纵器（增效）");
                    }
                    break;
                case "iron-man-nemesis-treachery-electric-whip-attack":
                    if (ctx.kind === "villainAttack" && ctx.undefended) {
                        const pick = upgrades.value[upgrades.value.length - 1];
                        if (pick) {
                            removeCardFromPlay(pick);
                            discard.value.push(pick);
                            pushLog(
                                `增效·电鞭攻击：反派攻击无人防御，弃掉升级【${cardOf(pick)?.name}】`,
                                "bad",
                            );
                        } else {
                            pushLog(
                                "增效·电鞭攻击：反派攻击无人防御，但没有可弃掉的升级",
                                "info",
                            );
                        }
                    }
                    break;
                case "klaw-treachery-sonic-boom":
                    if (ctx.heroDamaged > 0) {
                        heroExhausted.value = true;
                        pushLog(
                            "增效·音波轰鸣：本次激活对你造成了伤害，横置你的英雄",
                            "bad",
                        );
                    }
                    break;
                case "spider-man-nemesis-treachery-sweeping-swoop": {
                    const hitHero = ctx.heroDamaged > 0;
                    const hitAllies = [...new Set(ctx.damagedAllies)]
                        .map((uid) => allies.value.find((a) => a.uid === uid))
                        .filter((a): a is CharacterState => Boolean(a));
                    if (!hitHero && !hitAllies.length) break;
                    if (hitHero && addHeroStatus("stunned")) {
                        pushLog(
                            "增效·猛禽俯冲：本次激活对英雄造成伤害，击晕你的英雄",
                            "bad",
                        );
                    }
                    for (const a of hitAllies) {
                        if (addMinionStatus(a, "stunned")) {
                            pushLog(
                                `增效·猛禽俯冲：本次激活对【${cardOf(a.cardId)?.name}】造成伤害，击晕该角色`,
                                "bad",
                            );
                        }
                    }
                    break;
                }
                default:
                    break;
            }
        }
    }

    /**
     * 翻开反派本次攻击的增效牌（克劳额外 1 张共 2 张，其余 1 张），返回增效合计。
     * 官方时序：玩家先决定是否防御，之后再翻开增效牌并加到本次攻击上。
     */
    function revealVillainAttackBoost(): number {
        const v = villainCard.value;
        if (!v) return 0;
        const baseCount = v.set === "klaw" ? 2 : 1;
        const boost = drawBoosts(`${v.name} 攻击`, baseCount);
        if (boost > 0) {
            pushLog(
                `增效牌合计：${v.name} 攻击 +${boost}（共 ${(v.attack ?? 0) + boost} 点）`,
                "info",
            );
        }
        return boost;
    }

    /** 不经防御选择的额外反派攻击：直接翻开增效牌并计算总伤害 */
    function villainAttackDamage(): number {
        const v = villainCard.value;
        if (!v) return 0;
        return (v.attack ?? 0) + revealVillainAttackBoost();
    }

    /** 增效图标数：读图计数的 boost 字段（未收录的卡视为 0） */
    function boostValueOf(id: string): number {
        return cardOf(id)?.boost ?? 0;
    }

    /** 蛛网缠身：反派将要攻击时改为弃掉本牌并击晕反派 */
    function villainWouldAttack(): boolean {
        if (!upgrades.value.includes(WEBBED_UP)) return false;
        removeCardFromPlay(WEBBED_UP);
        discard.value.push(WEBBED_UP);
        addVillainStatus("stunned");
        pushLog("蛛网缠身：反派被击晕，本次攻击取消", "good");
        return true;
    }

    /** 反派攻击某人（非战斗步骤的额外攻击也走这里） */
    function villainStrikes(label: string, attackBonus = 0): number {
        if (result.value !== null) return 0;
        const v = villainCard.value;
        if (!v) return 0;
        // 击晕：反派将要攻击时取消本次攻击并移除击晕（与爪牙 / 反派阶段一致）
        if (villainStatus.value.includes("stunned")) {
            villainStatus.value = villainStatus.value.filter(
                (s) => s !== "stunned",
            );
            pushLog(`${v.name} 被击晕，${label}无效`, "good");
            return 0;
        }
        if (villainWouldAttack()) return 0;
        triggerLasso("attack");
        return withBoost("villainAttack", `${v.name} ${label}`, () => {
            triggerSpiderSense();
            triggerNovaInterrupt("villain", `${v.name} ${label}`);
            // 这类额外攻击不经过防御选择，按无人防御结算
            if (boostCtx.value) boostCtx.value.undefended = true;
            const dmg = applyAtomicReduction("villain", villainAttackDamage() + attackBonus);
            pushLog(`${label}：${v.name} 攻击你（${dmg} 点）`, "bad");
            const dealt = heroTakesDamage(dmg, { attack: true });
            if (
                dealt > 0 &&
                attachments.value.includes("klaw-attachment-sonic-converter")
            ) {
                if (addHeroStatus("stunned")) {
                    pushLog("音波转换器：英雄被击晕", "bad");
                }
            }
            triggerFlameEnergy("villain");
            afterVillainAttack(dealt, true);
            checkEnd();
            return dealt;
        });
    }

    function afterVillainAttack(dealt: number, heroWasAttacked: boolean) {
        if (result.value !== null) return;
        if (boostCtx.value?.undefended && scenarioId.value === "absorbing-man") {
            const heavy = delayCount() >= 5;
            for (const env of [...environments.value]) {
                if (result.value !== null) return;
                const name = cardOf(env)?.name ?? env;
                if (env.includes("abandoned-facility")) {
                    const need = heavy ? 2 : 1;
                    let discarded = 0;
                    for (let i = 0; i < need; i += 1) {
                        const candidates = hand.value.filter((id) => resourceTypesOf(id).length > 0);
                        if (!candidates.length) break;
                        const key = gateTarget({
                            eyebrow: "强制响应",
                            title: `${name}：弃掉手牌中 1 个资源图标`,
                            hint: `选择 1 张印刷有资源的卡牌弃掉（共需 ${need} 张）`,
                            cardId: env,
                            options: candidates.map((id) => ({
                                key: id,
                                kind: "main" as const,
                                label: cardOf(id)?.name ?? id,
                                detail: iconsText(resourceTypesOf(id)),
                                cardId: id,
                            })),
                        });
                        const idx = hand.value.indexOf(key);
                        if (idx < 0) break;
                        const [cid] = hand.value.splice(idx, 1);
                        if (cid) {
                            discard.value.push(cid);
                            discarded += 1;
                        }
                    }
                    pushLog(`${name}：弃掉手牌中 ${discarded} 个资源图标`, "bad");
                } else if (env.includes("dense-forest")) {
                    heroTakesDamage(heavy ? 2 : 1);
                } else if (env.includes("rocky-outcrop")) {
                    const before = villainHp.value;
                    villainHp.value = heal(villainHp.value, villainMaxHp.value, heavy ? 2 : 1);
                    pushLog(`${name}：吸收人治疗 ${villainHp.value - before} 点伤害`, "bad");
                } else if (env.includes("snowy-hillside")) {
                    addThreatToMain(heavy ? 2 : 1, name);
                }
            }
        }
        const v = villainCard.value;
        if (!v) return;
        // 回击（黑豹 / 美国队长的盾牌等）：被攻击后对攻击者造成伤害
        const retaliate = heroRetaliateValue();
        if (heroWasAttacked && retaliate > 0) {
            pushLog(`英雄回击 ${retaliate}`, "good");
            damageVillain(retaliate);
            if (result.value !== null) return;
        }
        // 奥创强制响应：由玩家选择 主线密谋 +1 威胁 或 生成 1 个无人机
        if (v.set === "ultron" && result.value === null && villainHp.value > 0) {
            const choice = gateTarget({
                eyebrow: "强制响应",
                title: `${v.name}：选择一项`,
                hint: "在主线密谋上放置 1 点威胁，或将你牌库顶的 1 张卡牌正面朝下放置进场，将其作为一个无人机爪牙与你交战。",
                cardId: v.id,
                options: [
                    {
                        key: "threat",
                        kind: "main",
                        label: "在主线密谋上放置 1 点威胁",
                        detail: `威胁 ${currentMain.value?.threat ?? 0}/${currentMain.value?.maxThreat ?? 0}`,
                    },
                    {
                        key: "drone",
                        kind: "main",
                        label: "生成 1 个无人机爪牙",
                        detail: "牌库顶正面朝下",
                    },
                ],
            });
            if (choice === "drone") {
                pushLog("奥创强制响应：生成 1 个无人机爪牙", "bad");
                spawnDrone(1);
            } else {
                pushLog("奥创强制响应：在主线密谋上放置 1 点威胁", "bad");
                addThreatToMain(1, "奥创");
            }
        }
    }

    function minionAttackOf(minion: CharacterState): number {
        const card = cardOf(minion.cardId);
        if (!card) return 0;
        if (minion.cardId === TITANIA) return minion.hp;
        let atk = card.attack ?? 0;
        if (
            minion.cardId === DRONE_ID &&
            attachments.value.includes("ultron-attachment-upgraded-drones")
        ) {
            atk += 1;
        }
        return atk;
    }

    function minionSchemeOf(minion: CharacterState): number {
        return cardOf(minion.cardId)?.scheme ?? 0;
    }

    /** 爪牙攻击后 / 密谋后的强制响应 */
    function afterMinionAttack(minion: CharacterState, kind: "attack" | "scheme") {
        if (result.value !== null) return;
        switch (minion.cardId) {
            case "masters-of-evil-minion-radioactive-man":
                if (kind === "attack") {
                    discardRandom(1);
                    pushLog("辐射人：随机弃掉你 1 张手牌", "bad");
                }
                break;
            case "masters-of-evil-minion-tiger-shark":
                if (kind === "attack" && addMinionStatus(minion, "tough")) {
                    pushLog("虎鲨：获得 1 张不屈状态", "bad");
                }
                break;
            case HYDRA_MADAME: {
                const legions = sideSchemes.value.find((s) => s.cardId === LEGIONS_SCHEME);
                if (legions) {
                    legions.threat += 2;
                    pushLog(
                        `九头蛇夫人：九头蛇军团威胁 +2（当前 ${legions.threat}）`,
                        "bad",
                    );
                }
                break;
            }
            case "captain-marvel-nemesis-minion-yon-rogg-2": {
                const psyche = sideSchemes.value.find(
                    (s) => s.cardId === "captain-marvel-nemesis-side_scheme-the-psyche-magnitron",
                );
                if (psyche) {
                    psyche.threat += 1;
                    pushLog(`勇·罗格：精神磁控管威胁 +1（当前 ${psyche.threat}）`, "bad");
                }
                break;
            }
            default:
                break;
        }
    }

    function minionStrike(minion: CharacterState, label = "攻击") {
        if (result.value !== null) return;
        if (!minions.value.some((m) => m.uid === minion.uid)) return;
        const card = cardOf(minion.cardId);
        const name = card?.name ?? "爪牙";
        if (minion.status.includes("stunned")) {
            minion.status = minion.status.filter((s) => s !== "stunned");
            pushLog(`【${name}】被击晕，${label}无效`, "good");
            return;
        }
        const baseDmg = minionAttackOf(minion);
        triggerNovaInterrupt(minion.uid, `【${name}】${label}`);
        // 官方时序：先由玩家决定是否防御（英雄 / 就绪盟友 / 不防御），之后再翻开增效牌
        let choice = "none";
        if (defenders.value.length > 0) {
            choice = gateDefense({
                kind: "minion",
                damage: baseDmg,
                uid: minion.uid,
                label,
            });
        }
        if (choice === "hero") askDefenseInterruptCards(`【${name}】${label}`);
        if (result.value !== null) return;
        if (!minions.value.some((m) => m.uid === minion.uid)) return;
        // 爪牙攻击翻开 1 张增效牌并结算 ★增效
        withBoost("minionAttack", `【${name}】${label}`, () => {
            const boost = drawBoosts(`【${name}】${label}`, 1);
            resolveMinionAttack(minion, label, choice, baseDmg + boost, boost);
        });
    }

    /** 英雄回击：本角色被爪牙攻击后，对进行攻击的爪牙造成伤害 */
    function heroRetaliate(minion: CharacterState) {
        if (result.value !== null) return;
        const ret = heroRetaliateValue();
        if (ret <= 0) return;
        if (!minions.value.some((m) => m.uid === minion.uid)) return;
        pushLog(`英雄回击 ${ret}`, "good");
        damageMinion(minion, ret);
    }

    /** 结算一次爪牙攻击（已翻开增效牌）：按防御选择把伤害打给英雄 / 盟友 / 英雄承受 */
    function resolveMinionAttack(
        minion: CharacterState,
        label: string,
        choice: string,
        damage: number,
        boost: number,
    ) {
        if (result.value !== null) return;
        sfx("attack");
        const name = cardOf(minion.cardId)?.name ?? "爪牙";
        let resolved: "hero" | "ally" | "none" = "none";
        let targetAlly: CharacterState | null = null;
        if (choice === "hero" && isHero.value && !heroExhausted.value) {
            resolved = "hero";
        } else if (choice !== "none" && choice !== "hero") {
            const a = allies.value.find((x) => x.uid === choice && !x.exhausted);
            if (a) {
                resolved = "ally";
                targetAlly = a;
            }
        }
        if (boostCtx.value) {
            // 本次爪牙攻击没有人宣言防御 / 选择不防御
            boostCtx.value.undefended = resolved === "none";
        }
        const withBoostNote = boost > 0 ? `，含增效 +${boost}` : "";

        if (resolved === "hero") {
            heroExhausted.value = true;
            const defense = defenseStat.value + (flags.value.expertDefense ? 3 : 0);
            flags.value.expertDefense = false;
            const reduced = applyAtomicReduction(
                minion.uid,
                Math.max(0, damage - defense),
            );
            pushLog(
                `【${name}】${label}（${damage} 点${withBoostNote}）`,
                "bad",
            );
            pushLog(
                `${formName.value} 防御：抵消 ${damage - reduced} 点伤害`,
                "info",
            );
            heroTakesDamage(reduced, { attack: true });
            if (result.value !== null) return;
            heroRetaliate(minion);
            if (result.value !== null) return;
            // 重拳反击：防御后对攻击者造成等同英雄攻击的伤害
            if (result.value === null && tryReactive("core-event-counter-punch", 0)) {
                pushLog(
                    `重拳反击：对【${name}】造成 ${attackStat.value} 点伤害`,
                    "good",
                );
                damageMinion(minion, attackStat.value);
            }
            if (result.value !== null) return;
            triggerFlameEnergy(minion.uid);
            afterMinionAttack(minion, "attack");
            checkEnd();
            return;
        }

        if (resolved === "ally" && targetAlly) {
            const ally = targetAlly;
            ally.exhausted = true;
            const allyName = cardOf(ally.cardId)?.name ?? "盟友";
            pushLog(
                `【${name}】${label}（${damage} 点${withBoostNote}）`,
                "bad",
            );
            damageAlly(ally, damage, "防御并承受", minion.uid);
            if (result.value !== null) return;
            afterMinionAttack(minion, "attack");
            checkEnd();
            return;
        }

        // 没有防御者 / 选择不防御
        const dmg = applyAtomicReduction(minion.uid, damage);
        if (dmg <= 0) return;
        pushLog(
            `【${name}】${label}（${dmg} 点${withBoostNote}）`,
            "bad",
        );
        heroTakesDamage(dmg, { attack: true });
        if (result.value !== null) return;
        heroRetaliate(minion);
        if (result.value !== null) return;
        triggerFlameEnergy(minion.uid);
        afterMinionAttack(minion, "attack");
        checkEnd();
    }

    function activateMinion(minion: CharacterState) {
        if (result.value !== null) return;
        if (!minions.value.some((m) => m.uid === minion.uid)) return;
        const card = cardOf(minion.cardId);
        const name = card?.name ?? "爪牙";
        if (minion.status.includes("stunned")) {
            minion.status = minion.status.filter((s) => s !== "stunned");
            pushLog(`【${name}】被击晕，本次激活无效`, "good");
            return;
        }
        if (isHero.value) {
            // 熔炼者：若可能，必须使用 1 个盟友防御
            if (
                minion.cardId === "masters-of-evil-minion-melter" &&
                allies.value.some((a) => !a.exhausted)
            ) {
                const ally = allies.value.find((a) => !a.exhausted);
                if (ally) {
                    ally.exhausted = true;
                    withBoost("minionAttack", `【${name}】攻击`, () => {
                        const boost = drawBoosts(`【${name}】攻击`, 1);
                        pushLog(
                            `【${name}】强制【${cardOf(ally.cardId)?.name}】进行防御`,
                            "bad",
                        );
                        const dmg = minionAttackOf(minion) + boost;
                        damageAlly(ally, dmg, "防御并承受", minion.uid);
                        if (result.value === null) afterMinionAttack(minion, "attack");
                    });
                    return;
                }
            }
            minionStrike(minion);
        } else {
            // 第二身份：爪牙进行密谋（按官方规则不翻增效牌；【应急】只响应对反派的密谋）
            const base = minionSchemeOf(minion);
            const n = base > 0 ? base : 0;
            if (n > 0) {
                pushLog(`【${name}】进行密谋（${n} 点）`, "bad");
                addThreatToMain(n, `爪牙【${name}】`);
                if (result.value === null) afterMinionAttack(minion, "scheme");
            } else {
                if (base > 0) pushLog(`【${name}】的密谋未放置威胁`, "info");
                afterMinionAttack(minion, "scheme");
            }
        }
    }

    function resolveMinionAttacks() {
        for (const minion of [...minions.value]) {
            if (result.value !== null) return;
            activateMinion(minion);
        }
    }

    /* ---------------------------------------------------------- 诡计结算 */

    /** 返回 true 表示本卡牌结算后获得涌动 */
    function resolveTreachery(cardId: string): boolean {
        const card = cardOf(cardId);
        if (!card) return false;
        const name = card.name;
        const note = (text: string, tone: LogEntry["tone"] = "bad") =>
            pushLog(`${name}：${text}`, tone);
        const heroForm = isHero.value;
        const healVillain = (n: number) => {
            const before = villainHp.value;
            villainHp.value = heal(villainHp.value, villainMaxHp.value, n);
            return villainHp.value - before;
        };

        switch (cardId) {
            /* ---- 犀牛人 ---- */
            case "rhino-treachery-hard-to-keep-down": {
                const healed = healVillain(4);
                if (healed > 0) {
                    note(`犀牛人治疗 ${healed} 点伤害`);
                    return false;
                }
                note("犀牛人没有受伤 → 获得涌动");
                return true;
            }
            case "rhino-treachery-hard-to-keep-down-2": {
                const lost = sacrificeOwnCard();
                if (!lost) {
                    note("没有可弃掉的升级或支援 → 获得涌动");
                    return true;
                }
                note(`弃掉你控制的【${cardOf(lost)?.name}】`);
                return false;
            }
            case "rhino-treachery-im-tough": {
                if (addVillainStatus("tough")) {
                    note("犀牛人获得 1 张不屈状态");
                    return false;
                }
                note("犀牛人已有不屈 → 获得涌动");
                return true;
            }
            case "rhino-treachery-stampede": {
                if (!heroForm) {
                    note("第二身份 → 获得涌动");
                    return true;
                }
                const dealt = villainStrikes("猛冲");
                if (dealt > 0 && result.value === null && addHeroStatus("stunned")) {
                    note("英雄被击晕");
                }
                return false;
            }
            /* ---- 克劳 ---- */
            case "klaw-treachery-klaws-vengeance": {
                if (!heroForm) {
                    discardRandom(1);
                    note("随机弃掉 1 张手牌");
                    return false;
                }
                const dealt = villainStrikes("克劳的复仇");
                if (dealt > 0 && result.value === null) {
                    addThreatToMain(1, "克劳的复仇");
                }
                return false;
            }
            case "klaw-treachery-sonic-boom": {
                // 卡面：翻开时·花费[能量][精神][物理]资源，或横置每个你控制的角色（由玩家二选一）
                const icons: ResourceType[] = [
                    "energy",
                    "mental",
                    "physical",
                ];
                const exhaustAll = () => {
                    heroExhausted.value = true;
                    for (const a of allies.value) a.exhausted = true;
                    note(
                        `横置你的英雄${allies.value.length ? `与全部 ${allies.value.length} 个盟友` : ""}`,
                    );
                };
                const affordable = canAutoPay(3, icons);
                const choice = gateTarget({
                    eyebrow: "强制响应",
                    title: "音波轰鸣：选择应对方式",
                    hint: "花费 3 点资源（需含 [能量][精神][物理]，可用任意替代），或横置你控制的每个角色。",
                    cardId,
                    options: [
                        {
                            key: "pay",
                            kind: "main",
                            label: "花费 3 点资源",
                            detail: affordable
                                ? "自行挑选要弃置的手牌（需含 能量 + 精神 + 物理）"
                                : "手牌资源不足，无法选择",
                            disabled: !affordable,
                        },
                        {
                            key: "exhaust",
                            kind: "main",
                            label: "横置每个你控制的角色",
                            detail: `横置英雄${allies.value.length ? `与全部 ${allies.value.length} 个盟友` : "（当前没有盟友）"}`,
                        },
                    ],
                });
                if (choice === "pay") {
                    const chosen = gateRevivePay({
                        cardId,
                        name,
                        cost: 3,
                        icons,
                        action: "音波轰鸣：支付 3 点资源（需含能量 + 精神 + 物理）",
                        noCancel: true,
                    });
                    if (payResourcesEx(3, undefined, chosen, icons) !== null) {
                        note("花费 3 点资源（能量+精神+物理）抵消");
                    } else {
                        exhaustAll();
                    }
                } else {
                    exhaustAll();
                }
                return false;
            }
            case "klaw-treachery-sound-manipulation": {
                if (!heroForm) {
                    const healed = healVillain(4);
                    if (healed > 0) {
                        note(`克劳治疗 ${healed} 点伤害`);
                        return false;
                    }
                    note("克劳没有受伤 → 获得涌动");
                    return true;
                }
                note("英雄承受 2 点伤害，克劳治疗 2 点");
                heroTakesDamage(2);
                if (result.value === null) healVillain(2);
                return false;
            }
            /* ---- 奥创 ---- */
            case "ultron-treachery-android-efficiency": {
                note("你的牌库顶卡牌成为无人机与你交战");
                spawnDrone(1);
                return false;
            }
            case "ultron-treachery-repair-sequence": {
                const drones = minions.value.filter((m) => m.cardId === DRONE_ID).length;
                if (drones <= 0) {
                    note("没有无人机 → 获得涌动");
                    return true;
                }
                const healed = healVillain(2 * drones);
                if (healed > 0) {
                    note(`奥创治疗 ${healed} 点伤害`);
                    return false;
                }
                note("奥创没有受伤 → 获得涌动");
                return true;
            }
            case "ultron-treachery-swarm-attack": {
                const drones = minions.value.filter((m) => m.cardId === DRONE_ID);
                if (!drones.length) {
                    note("没有无人机攻击 → 生成 1 个无人机");
                    spawnDrone(1);
                    return false;
                }
                note("每个无人机依次攻击你");
                for (const drone of [...drones]) {
                    if (result.value !== null) break;
                    if (minions.value.some((m) => m.uid === drone.uid)) {
                        minionStrike(drone, "集群进攻");
                    }
                }
                return false;
            }
            case "ultron-treachery-rage-of-ultron": {
                if (!heroForm) {
                    const main = currentMain.value;
                    const before = main?.threat ?? 0;
                    note("奥创进行密谋，并按放置的威胁数弃掉牌库顶");
                    addThreatToMain(
                        askEmergency("奥创之怒：奥创密谋", villainSchemeStat.value),
                        "奥创之怒",
                    );
                    if (result.value !== null) return false;
                    const placed = Math.max(0, (currentMain.value?.threat ?? 0) - before);
                    millCards(placed);
                } else {
                    note("奥创攻击你，并按造成的伤害数弃掉牌库顶");
                    const dealt = villainStrikes("奥创之怒");
                    millCards(dealt);
                }
                return false;
            }
            /* ---- 标准 ---- */
            case "standard-treachery-advance": {
                if (villainStatus.value.includes("confused")) {
                    villainStatus.value = villainStatus.value.filter((s) => s !== "confused");
                    note("反派处于困惑，本次密谋无效");
                    return false;
                }
                note("反派进行密谋");
                addThreatToMain(
                    askEmergency("反派密谋", villainSchemeStat.value),
                    name,
                );
                return false;
            }
            case "standard-treachery-assault": {
                if (!heroForm) {
                    note("第二身份 → 获得涌动");
                    return true;
                }
                note("反派攻击你");
                villainStrikes(name);
                return false;
            }
            case "standard-treachery-gang-up": {
                if (!heroForm) {
                    note("第二身份 → 获得涌动");
                    return true;
                }
                note("反派和每个与你交战的爪牙攻击你");
                villainStrikes(name);
                for (const m of [...minions.value]) {
                    if (result.value !== null) break;
                    if (minions.value.some((x) => x.uid === m.uid)) {
                        minionStrike(m, "围殴");
                    }
                }
                return false;
            }
            case "standard-treachery-shadow-of-the-past": {
                const nemSet = `${heroSet.value}-nemesis`;
                const minionCard = CARDS.find(
                    (c) => c.official && c.set === nemSet && c.kind === "minion",
                );
                const sideCard = CARDS.find(
                    (c) => c.official && c.set === nemSet && c.kind === "side_scheme",
                );
                let putMinion = false;
                if (
                    minionCard &&
                    !story.value.nemesisMinionUsed &&
                    !minions.value.some((m) => m.cardId === minionCard.id)
                ) {
                    story.value.nemesisMinionUsed = true;
                    putMinion = true;
                    note(`劲敌爪牙【${minionCard.name}】登场`);
                    putMinionIntoPlay(minionCard.id);
                    if (result.value !== null) return false;
                }
                if (
                    sideCard &&
                    !story.value.nemesisSideUsed &&
                    !sideSchemes.value.some((s) => s.cardId === sideCard.id)
                ) {
                    story.value.nemesisSideUsed = true;
                    note(`劲敌支线密谋【${sideCard.name}】登场`);
                    putSideSchemeIntoPlay(sideCard.id);
                    if (result.value !== null) return false;
                }
                if (!story.value.nemesisShuffled) {
                    story.value.nemesisShuffled = true;
                    const rest = CARDS.filter(
                        (c) =>
                            c.official &&
                            c.set === nemSet &&
                            ["minion", "treachery", "attachment"].includes(c.kind) &&
                            c.id !== minionCard?.id &&
                            c.id !== sideCard?.id,
                    ).map((c) => c.id);
                    if (rest.length) {
                        encounterDeck.value = shuffle([...encounterDeck.value, ...rest], rng);
                        note(`将其余 ${rest.length} 张劲敌遭遇牌洗入遭遇牌库`);
                    }
                }
                if (!putMinion) {
                    note("没有劲敌爪牙登场 → 获得涌动");
                    return true;
                }
                return false;
            }
            /* ---- 专家组 ---- */
            case "expert-treachery-exhaustion": {
                heroExhausted.value = true;
                note("横置你的身份卡牌");
                return false;
            }
            case "expert-treachery-masterplan": {
                if (sideSchemes.value.length) {
                    note("在每个支线密谋上放置 4 点威胁");
                    for (const s of [...sideSchemes.value]) {
                        addThreatToSide(s, 4, name);
                    }
                } else {
                    note("场上没有支线密谋：弃牌直到弃掉 1 个支线密谋并翻开它");
                    let guard = 0;
                    let found: string | null = null;
                    while (guard < 40) {
                        guard += 1;
                        const id = drawEncounterCard();
                        if (!id) break;
                        if (cardOf(id)?.kind === "side_scheme") {
                            found = id;
                            break;
                        }
                        encounterDiscard.value.push(id);
                    }
                    if (found) putSideSchemeIntoPlay(found);
                }
                return false;
            }
            case "expert-treachery-under-fire": {
                note("翻开遭遇牌库顶 1 张卡牌");
                revealEncounterCard();
                return false;
            }
            /* ---- 炸弹惊魂 ---- */
            case "bomb-scare-treachery-explosion": {
                const bs = sideSchemes.value.find((s) => s.cardId === BOMB_SCARE_SCHEME);
                if (!bs) {
                    note("炸弹惊魂不在场 → 获得涌动");
                    return true;
                }
                const x = bs.threat;
                note(`X=${x}：在英雄与盟友之间分配伤害`);
                let rem = x;
                for (const a of [...allies.value]) {
                    if (rem <= 0) break;
                    if (!allies.value.some((y) => y.uid === a.uid)) continue;
                    const give = Math.min(rem, Math.max(0, a.hp - 1));
                    if (give > 0) {
                        damageAlly(a, give);
                        rem -= give;
                    }
                }
                if (rem > 0 && result.value === null) heroTakesDamage(rem);
                return false;
            }
            case "bomb-scare-treachery-false-alarm": {
                if (addHeroStatus("confused")) {
                    note("英雄陷入困惑");
                    return false;
                }
                note("英雄已困惑 → 获得涌动");
                return true;
            }
            /* ---- 邪恶大师 ---- */
            case "masters-of-evil-treachery-masters-of-mayhem": {
                const inPlay = minions.value.filter(
                    (m) => cardOf(m.cardId)?.set === "masters-of-evil",
                );
                if (!inPlay.length) {
                    const id = takeMinionFromEncounter(
                        (cid) => cardOf(cid)?.set === "masters-of-evil",
                    );
                    if (id) {
                        note(`查找并放置邪恶大师爪牙【${cardOf(id)?.name}】`);
                        putMinionIntoPlay(id);
                    } else {
                        note("没有可查找的邪恶大师爪牙");
                    }
                    return false;
                }
                note("每个邪恶大师爪牙攻击你");
                for (const m of [...inPlay]) {
                    if (result.value !== null) break;
                    if (minions.value.some((x) => x.uid === m.uid)) {
                        minionStrike(m, "混乱大师");
                    }
                }
                return false;
            }
            /* ---- 大举进攻 ---- */
            case "under-attack-treachery-concussive-blast": {
                note("对英雄和每个盟友造成 1 点伤害");
                heroTakesDamage(1);
                for (const a of [...allies.value]) {
                    if (result.value !== null) break;
                    if (allies.value.some((x) => x.uid === a.uid)) damageAlly(a, 1);
                }
                return false;
            }
            /* ---- 黑豹劲敌 ---- */
            case "black-panther-nemesis-treachery-heart-shaped-herb": {
                if (addVillainStatus("tough")) note("反派获得 1 张不屈状态");
                for (const m of minions.value) {
                    if (addMinionStatus(m, "tough")) {
                        note(`【${cardOf(m.cardId)?.name}】获得 1 张不屈状态`);
                    }
                }
                return false;
            }
            case "black-panther-nemesis-treachery-ritual-combat": {
                const id = drawEncounterCard();
                if (id) encounterDiscard.value.push(id);
                const x = (id ? boostValueOf(id) : 0) + 1;
                note(
                    `弃掉遭遇牌顶【${id ? cardOf(id)?.name : "无"}】，X=${x}`,
                    "info",
                );
                const choice = gateTarget({
                    eyebrow: "翻开时",
                    title: `格斗仪式：选择一项（X=${x}）`,
                    hint: `对你的英雄造成 ${x} 点伤害，或在主线密谋上放置 ${x} 点威胁。`,
                    cardId,
                    options: [
                        {
                            key: "damage",
                            kind: "main",
                            label: `承受 ${x} 点伤害`,
                            detail: `生命 ${hp.value}/${maxHp.value}`,
                        },
                        {
                            key: "threat",
                            kind: "main",
                            label: `主线密谋 +${x} 威胁`,
                            detail: `威胁 ${currentMain.value?.threat ?? 0}/${currentMain.value?.maxThreat ?? 0}`,
                        },
                    ],
                });
                if (choice === "damage") {
                    note(`选择承受 ${x} 点伤害`);
                    heroTakesDamage(x);
                } else {
                    note(`选择在主线密谋上放置 ${x} 点威胁`);
                    addThreatToMain(x, name);
                }
                return false;
            }
            /* ---- 钢铁侠劲敌 ---- */
            case "iron-man-nemesis-treachery-electric-whip-attack": {
                const list = upgrades.value.filter((id) =>
                    upgrades.value.includes(id),
                );
                const n = list.length;
                if (n === 0) {
                    note("没有升级，无事发生");
                    return false;
                }
                const choice = gateTarget({
                    eyebrow: "翻开时",
                    title: "电鞭攻击：选择一项",
                    hint: `你控制 ${n} 个升级：每控制 1 个升级对你的英雄造成 1 点伤害，或弃掉其中 1 个升级。`,
                    cardId,
                    options: [
                        {
                            key: "damage",
                            kind: "main",
                            label: `承受 ${n} 点伤害`,
                            detail: "每个升级 1 点",
                        },
                        {
                            key: "discard",
                            kind: "main",
                            label: "弃掉 1 个升级",
                            detail: "由你选择",
                        },
                    ],
                });
                if (choice === "damage") {
                    note(`承受 ${n} 点伤害（每张升级 1 点）`, "bad");
                    heroTakesDamage(n);
                } else {
                    let pick: string | undefined;
                    if (list.length) {
                        const key = gateTarget({
                            eyebrow: "翻开时",
                            title: "电鞭攻击：选择要弃掉的升级",
                            hint: "点击选择 1 个你控制的升级弃掉。",
                            options: list.map((id) => ({
                                key: id,
                                kind: "main",
                                label: `升级【${cardOf(id)?.name ?? id}】`,
                                detail: "弃掉",
                                cardId: id,
                            })),
                        });
                        pick = list.find((id) => id === key);
                    }
                    if (pick) {
                        removeCardFromPlay(pick);
                        discard.value.push(pick);
                        note(`弃掉你控制的升级【${cardOf(pick)?.name}】`);
                    }
                }
                return false;
            }
            case "iron-man-nemesis-treachery-electromagnetic-backlash": {
                const milled = millCards(5);
                const n = milled.reduce(
                    (sum, id) => sum + resourceTypesOf(id).length,
                    0,
                );
                if (n > 0) {
                    note(`弃掉的卡牌上共有 ${n} 个印刷资源，承受 ${n} 点伤害`);
                    heroTakesDamage(n);
                } else {
                    note("没有弃掉印刷有资源的卡牌");
                }
                return false;
            }
            /* ---- 惊奇队长劲敌 ---- */
            case "captain-marvel-nemesis-treachery-kree-manipulator": {
                note("在主线密谋上放置 1 点威胁");
                addThreatToMain(1, name);
                return false;
            }
            case "captain-marvel-nemesis-treachery-yon-roggs-treason": {
                // 卡面：弃掉你手牌中每张拥有[能量]资源的卡牌
                let n = 0;
                for (const id of [...hand.value]) {
                    if (resourceTypesOf(id).includes("energy")) {
                        removeOneFromHand(id);
                        discard.value.push(id);
                        n += 1;
                    }
                }
                if (n === 0) {
                    note("没有弃掉卡牌 → 获得涌动");
                    return true;
                }
                note(`弃掉 ${n} 张印刷有能量资源的卡牌`);
                return false;
            }
            /* ---- 蜘蛛侠劲敌 ---- */
            case "spider-man-nemesis-treachery-sweeping-swoop": {
                if (addHeroStatus("stunned")) note("英雄被击晕");
                else note("英雄已处于击晕状态");
                if (minions.value.some((m) => m.cardId === VULTURE)) {
                    note("秃鹫在场 → 获得涌动");
                    return true;
                }
                return false;
            }
            case "spider-man-nemesis-treachery-the-vultures-plans": {
                const discarded = discardRandom(1);
                const types = new Set<ResourceType>();
                for (const id of discarded) {
                    for (const t of resourceTypesOf(id)) types.add(t);
                }
                note(`随机弃掉 ${discarded.length} 张手牌`);
                if (types.size > 0) {
                    note(`弃掉的卡牌有 ${types.size} 种资源类型，主线密谋 +${types.size} 威胁`);
                    addThreatToMain(types.size, name);
                }
                return false;
            }
            /* ---- 女绿巨人劲敌 ---- */
            case "she-hulk-nemesis-treachery-titanias-fury": {
                const titania = minions.value.find((m) => m.cardId === TITANIA);
                if (!titania) {
                    note("泰坦尼亚不在场 → 获得涌动");
                    return true;
                }
                if (titania.status.includes("stunned")) {
                    titania.status = titania.status.filter((s) => s !== "stunned");
                    titania.hp = titania.maxHp;
                    note("泰坦尼亚被击晕无法攻击：治疗其所有伤害并获得涌动");
                    return true;
                }
                note("泰坦尼亚攻击你的英雄");
                minionStrike(titania, "泰坦尼亚之怒");
                return false;
            }
            default: {
                note("按卡面文字结算");
                return false;
            }
        }
    }

    /* ---------------------------------------------------------- 弃掉己方场上牌 */

    function sacrificeOwnCard(): string | null {
        const pick =
            supports.value[supports.value.length - 1] ??
            upgrades.value[upgrades.value.length - 1] ??
            null;
        if (!pick) return null;
        removeCardFromPlay(pick);
        discard.value.push(pick);
        delete uses.value[pick];
        return pick;
    }

    /* ---------------------------------------------------------- 效果执行 */

    /* ---- 效果目标选择：攻击 / 化解类效果即使只有一个合法目标也要求玩家点选 ---- */

    function enemyTargetOptions(): TargetOption[] {
        const out: TargetOption[] = [];
        if (villainHp.value > 0) {
            out.push({
                key: "villain",
                kind: "villain",
                label: `反派【${villainCard.value?.name ?? "反派"}】`,
                detail: `生命 ${villainHp.value}/${villainMaxHp.value}`,
            });
        }
        for (const m of minions.value) {
            const name = cardOf(m.cardId)?.name ?? "爪牙";
            const tough = m.status.includes("tough") ? " · 坚韧" : "";
            out.push({
                key: m.uid,
                kind: "minion",
                label: `爪牙【${name}】`,
                detail: `生命 ${m.hp}/${m.maxHp}${tough}`,
            });
        }
        return out;
    }

    function minionTargetOptions(): TargetOption[] {
        return enemyTargetOptions().filter((opt) => opt.kind === "minion");
    }

    function schemeTargetOptions(sideOnly = false): TargetOption[] {
        const out: TargetOption[] = [];
        if (!sideOnly && currentMain.value && canThwartMain.value) {
            const m = currentMain.value;
            out.push({
                key: "main",
                kind: "main",
                label: `主线密谋【${cardOf(m.cardId)?.name ?? "主线密谋"}】`,
                detail: `威胁 ${m.threat}/${m.maxThreat}`,
            });
        }
        for (const s of sideSchemes.value) {
            out.push({
                key: s.uid,
                kind: "side",
                label: `支线密谋【${cardOf(s.cardId)?.name ?? "支线密谋"}】`,
                detail: `威胁 ${s.threat}/${s.maxThreat}`,
            });
        }
        return out;
    }

    function targetNameByKey(key: string): string {
        if (key === "villain") return villainCard.value?.name ?? "反派";
        const m = minions.value.find((x) => x.uid === key);
        if (m) return cardOf(m.cardId)?.name ?? "爪牙";
        if (key === "main") {
            return cardOf(currentMain.value?.cardId ?? "")?.name ?? "主线密谋";
        }
        const s = sideSchemes.value.find((x) => x.uid === key);
        return cardOf(s?.cardId ?? "")?.name ?? "密谋";
    }

    function damageTargetByKey(key: string, amount: number) {
        if (amount <= 0 || result.value !== null) return;
        if (key === "villain") {
            if (villainHp.value > 0) damageVillain(amount);
            return;
        }
        const m = minions.value.find((x) => x.uid === key);
        if (m) damageMinion(m, amount);
    }

    function targetStillExists(key: string): boolean {
        if (key === "villain") return villainHp.value > 0;
        return minions.value.some((m) => m.uid === key);
    }

    function removeThreatByKey(key: string, amount: number) {
        if (amount <= 0) return;
        if (key === "main") {
            if (canThwartMain.value) removeThreatFromMain(amount);
            else pushLog("主线密谋受保护，无法移除威胁", "bad");
            return;
        }
        const s = sideSchemes.value.find((x) => x.uid === key);
        if (s) removeThreatFromSide(s, amount);
    }

    function askEnemyTarget(hint: string, label = "选择"): string | null {
        const options = enemyTargetOptions();
        if (!options.length) {
            pushLog("场上没有可选目标", "info");
            return null;
        }
        return gateTarget({
            title: "选择敌人目标",
            hint,
            options,
            presentation: "board",
            actionLabel: label,
        });
    }

    function askMinionTarget(hint: string, label = "选择"): string | null {
        const options = minionTargetOptions();
        if (!options.length) return null;
        return gateTarget({
            title: "选择爪牙目标",
            hint,
            options,
            presentation: "board",
            actionLabel: label,
        });
    }

    function askSchemeTarget(
        hint: string,
        sideOnly = false,
        title = sideOnly ? "选择支线密谋" : "选择化解目标",
        label = "化解",
    ): string | null {
        const options = schemeTargetOptions(sideOnly);
        if (!options.length) {
            if (!sideOnly && currentMain.value && !canThwartMain.value) {
                pushLog("主线密谋受保护，且没有可化解的支线密谋", "bad");
            } else {
                pushLog("场上没有可化解的密谋", "info");
            }
            return null;
        }
        return gateTarget({
            title,
            hint,
            options,
            presentation: "board",
            actionLabel: label,
        });
    }

    const DISCARD_ALLY_PREFIX = "discard-ally:";

    /** 弃牌堆中可被「紧急联络」拉出的盟友选项（资源不足的标灰禁用） */
    function discardAllyOptions(): TargetOption[] {
        const available = resourcesAvailable.value;
        const out: TargetOption[] = [];
        discard.value.forEach((id, idx) => {
            const card = cardOf(id);
            if (!card || card.kind !== "ally") return;
            const cost = card.cost ?? 0;
            const affordable = cost <= available;
            out.push({
                key: `${DISCARD_ALLY_PREFIX}${idx}`,
                kind: "ally",
                label: `弃牌堆盟友【${card.name}】`,
                detail: affordable ? `费用 ${cost}` : `费用 ${cost} · 资源不足`,
                cardId: id,
                disabled: !affordable,
            });
        });
        return out;
    }

    /** 可选治疗目标：仅列出已受伤的角色（「角色」含英雄自己、盟友、反派、爪牙）；friendly=友方角色（英雄+盟友），any=任意角色（含敌人） */
    function healTargetOptions(mode: "friendly" | "any"): TargetOption[] {
        const out: TargetOption[] = [];
        if (hp.value < maxHp.value) {
            out.push({
                key: "hero",
                kind: "hero",
                label: `英雄【${heroName.value || "英雄"}】`,
                detail: `生命 ${hp.value}/${maxHp.value}`,
            });
        }
        for (const a of allies.value) {
            if (a.hp >= a.maxHp) continue;
            out.push({
                key: a.uid,
                kind: "ally",
                label: `盟友【${cardOf(a.cardId)?.name ?? "盟友"}】`,
                detail: `生命 ${a.hp}/${a.maxHp}`,
            });
        }
        if (mode === "any") {
            if (villainHp.value > 0 && villainHp.value < villainMaxHp.value) {
                out.push({
                    key: "villain",
                    kind: "villain",
                    label: `反派【${villainCard.value?.name ?? "反派"}】`,
                    detail: `生命 ${villainHp.value}/${villainMaxHp.value}`,
                });
            }
            for (const m of minions.value) {
                if (m.hp >= m.maxHp) continue;
                out.push({
                    key: m.uid,
                    kind: "minion",
                    label: `爪牙【${cardOf(m.cardId)?.name ?? "爪牙"}】`,
                    detail: `生命 ${m.hp}/${m.maxHp}`,
                });
            }
        }
        return out;
    }

    /** 按目标 key 治疗 n 点伤害，返回实际治疗量 */
    function healTargetByKey(key: string, amount: number): number {
        if (amount <= 0) return 0;
        if (key === "hero") {
            const before = hp.value;
            hp.value = heal(hp.value, maxHp.value, amount);
            const healed = hp.value - before;
            pushLog(
                `治疗 ${healed} 点伤害（${hp.value}/${maxHp.value}）`,
                "good",
            );
            return healed;
        }
        const ally = allies.value.find((a) => a.uid === key);
        if (ally) {
            const before = ally.hp;
            ally.hp = heal(ally.hp, ally.maxHp, amount);
            const healed = ally.hp - before;
            const name = cardOf(ally.cardId)?.name ?? "盟友";
            pushLog(
                `治疗盟友【${name}】 ${healed} 点伤害（${ally.hp}/${ally.maxHp}）`,
                healed > 0 ? "good" : "info",
            );
            return healed;
        }
        if (key === "villain") {
            if (villainHp.value <= 0) return 0;
            const before = villainHp.value;
            villainHp.value = heal(villainHp.value, villainMaxHp.value, amount);
            const healed = villainHp.value - before;
            pushLog(
                `治疗反派【${villainCard.value?.name ?? "反派"}】 ${healed} 点伤害（${villainHp.value}/${villainMaxHp.value}）`,
                "info",
            );
            return healed;
        }
        const minion = minions.value.find((m) => m.uid === key);
        if (minion) {
            const before = minion.hp;
            minion.hp = heal(minion.hp, minion.maxHp, amount);
            const healed = minion.hp - before;
            const name = cardOf(minion.cardId)?.name ?? "爪牙";
            pushLog(
                `治疗爪牙【${name}】 ${healed} 点伤害（${minion.hp}/${minion.maxHp}）`,
                "info",
            );
            return healed;
        }
        return 0;
    }

    /* ---------------------------------------------------------- 扩展钩子上下文 */

    function expansionCtx(): ExpansionCtx {
        return {
            get heroId() { return heroId.value; },
            get villainId() { return villainId.value; },
            get scenarioId() { return scenarioId.value; },
            get scenarioState() { return scenarioState.value; },
            get uses() { return uses.value; },
            get flags() { return flags.value; },
            get story() { return story.value; },
            get environments() { return environments.value; },
            get specialDeck() { return specialDeck.value; },
            get specialDiscard() { return specialDiscard.value; },
            get encounterDeck() { return encounterDeck.value; },
            get encounterDiscard() { return encounterDiscard.value; },
            get deck() { return deck.value; },
            get hand() { return hand.value; },
            get discard() { return discard.value; },
            get upgrades() { return upgrades.value; },
            get supports() { return supports.value; },
            get isHero() { return isHero.value; },
            get villainHp() { return villainHp.value; },
            rand: () => rng(),
            log: (text, tone) => pushLog(text, tone ?? "info"),
            drawCards: (n) => drawCards(n),
            discardRandom: (n) => discardRandom(n),
            addThreatToMain: (n, source) => addThreatToMain(n, source),
            damageVillain: (n) => damageVillain(n),
            heroTakesDamage: (n) => heroTakesDamage(n),
            addVillainStatus: (k) => addVillainStatus(k),
            putSideSchemeIntoPlay: (id) => putSideSchemeIntoPlay(id),
            putMinionIntoPlay: (id) => putMinionIntoPlay(id),
            attachCard: (id) => attachCard(id),
            putEnvironmentIntoPlay: (id) => putEnvironmentIntoPlay(id),
            shuffleEncounterDeck: () => { encounterDeck.value = shuffle(encounterDeck.value, rng); },
            shufflePlayerDeck: () => { deck.value = shuffle(deck.value, rng); },
            revealSpecialDeck: (n) => revealSpecialDeck(n),
            revealEncounterCard: () => revealEncounterCard(),
            villainStrike: (label) => villainStrikes(label),
            applyEffects: (effs) => applyEffects(effs),
            checkEnd: () => checkEnd(),
        };
    }

    function shufflePlayerDeck() {
        deck.value = shuffle(deck.value, rng);
    }

    function shuffleEncounterDeck() {
        encounterDeck.value = shuffle(encounterDeck.value, rng);
    }

    const HERO_HOOKS: Record<string, HeroHooks> = {
        "captain-america": {
            onSetup() {
                const idx = deck.value.indexOf(EX.CAP_SHIELD);
                if (idx >= 0) {
                    deck.value.splice(idx, 1);
                    hand.value.push(EX.CAP_SHIELD);
                } else {
                    const di = discard.value.indexOf(EX.CAP_SHIELD);
                    if (di >= 0) {
                        discard.value.splice(di, 1);
                        hand.value.push(EX.CAP_SHIELD);
                    }
                }
                shufflePlayerDeck();
                pushLog("不灭传奇：查找【美国队长的盾牌】加入手牌", "good");
            },
            costDiscount(_ctx, cardId) {
                return cardOf(cardId)?.kind === "ally" && !flags.value.capFirstAlly ? 1 : 0;
            },
            onAllyPlayed() {
                flags.value.capFirstAlly = true;
            },
        },
        "ms-marvel": {
            onEventPlayed(_ctx, cardId) {
                const card = cardOf(cardId);
                if (!card || !isHero.value || heroExhausted.value) return;
                const traits = card.traits ?? [];
                if (!["攻击", "化解", "防御"].some((t) => traits.includes(t))) return;
                const yes = askInterrupt({
                    eyebrow: "响应",
                    title: "是否发动【变形基因】？",
                    hint: `横置惊奇女士 → 将【${card.name}】返回你的手牌。`,
                    cardId: "ms-marvel-hero-ms-marvel",
                    actionLabel: "横置并取回事件",
                    skipLabel: "不发动",
                });
                if (!yes) return;
                heroExhausted.value = true;
                const idx = discard.value.lastIndexOf(cardId);
                if (idx >= 0) {
                    discard.value.splice(idx, 1);
                    hand.value.push(cardId);
                    pushLog(`变形基因：横置惊奇女士，将【${card.name}】返回手牌`, "good");
                }
            },
        },
        hawkeye: {},
    };

    function weaponBonus(): { attack: number; scheme: number } {
        let attack = 0;
        let scheme = 0;
        for (const id of attachments.value) {
            const b = EX.VILLAIN_ATTACHMENT_BONUS[id];
            attack += b?.attack ?? 0;
            scheme += b?.scheme ?? 0;
        }
        return { attack, scheme };
    }

    function revealSpecialDeck(n = 1) {
        if (!specialDeck.value.length) return;
        for (let i = 0; i < n; i += 1) {
            const id = specialDeck.value.shift();
            if (!id) break;
            specialDiscard.value.push(id);
            const card = cardOf(id);
            pushLog(`试验性武器：翻开【${card?.name ?? id}】`, "bad");
            if (card?.kind === "attachment") attachCard(id);
        }
    }

    function putEnvironmentIntoPlay(cardId: string) {
        if (environments.value.includes(cardId)) return;
        environments.value = [...environments.value, cardId];
        pushLog(`环境【${cardOf(cardId)?.name ?? cardId}】放置进场`, "bad");
        SCENARIO_HOOKS[scenarioId.value]?.onEnvironmentEnter?.(expansionCtx(), cardId);
    }

    const SCENARIO_HOOKS: Record<string, ScenarioHooks> = {
        crossbones: {
            onSetup() {
                specialDeck.value = shuffle(
                    ALL_CARDS.filter((c) => c.official && c.set === "exper-weapon").map((c) => c.id),
                    rng,
                );
                specialDiscard.value = [];
                scenarioState.value = { villainStage: 1, weaponRevealed: 0 };
                pushLog("剧本设置：创建试验性武器牌库（4 张）", "info");
            },
            onVillainPhaseStart() {
                if (mainSchemeIndex.value > 0) {
                    addThreatToMain(1, "加速图标");
                }
            },
            onMainSchemeAdvance() {
                revealSpecialDeck(1);
            },
            villainAttackBonus() {
                return weaponBonus().attack;
            },
            villainSchemeBonus() {
                return weaponBonus().scheme;
            },
        },
        "absorbing-man": {
            onSetup() {
                scenarioState.value = { delay: 0, villainStage: 1 };
                let found = "";
                while (encounterDeck.value.length) {
                    const id = encounterDeck.value.shift()!;
                    encounterDiscard.value.push(id);
                    if (cardOf(id)?.kind === "environment") {
                        found = id;
                        break;
                    }
                }
                if (found) {
                    encounterDiscard.value = encounterDiscard.value.filter((x) => x !== found);
                    putEnvironmentIntoPlay(found);
                }
                if (encounterDiscard.value.length) {
                    encounterDeck.value = shuffle(
                        [...encounterDeck.value, ...encounterDiscard.value],
                        rng,
                    );
                    encounterDiscard.value = [];
                }
            },
            onVillainPhaseAfterReveal() {
                const d = Number(scenarioState.value.delay ?? 0) + 1;
                scenarioState.value = { ...scenarioState.value, delay: d };
                pushLog(`栏路恶虎：放置 1 个延时指示物（共 ${d} 个）`, "bad");
            },
            onEnvironmentEnter(_ctx, cardId) {
                for (const other of [...environments.value]) {
                    if (other !== cardId) {
                        environments.value = environments.value.filter((x) => x !== other);
                        encounterDiscard.value.push(other);
                        pushLog(`强制打断：弃掉其他环境【${cardOf(other)?.name ?? other}】`, "info");
                    }
                }
                const trait = EX.ENVIRONMENT_TRAIT[cardId];
                if (trait) pushLog(`吸收人获得「${trait}」特性`, "bad");
            },
        },
    };

    function hasHeroPack() {
        return HERO_HOOKS[heroCard.value?.set ?? ""] ?? null;
    }

    function hasScenarioHook() {
        return SCENARIO_HOOKS[scenarioId.value] ?? null;
    }

    function currentHeroPackId(): string {
        return heroCard.value?.set ?? "";
    }

    /* ---------------------------------------------------------- 扩展效果解释器 */

    function envHasTrait(trait: string): boolean {
        return environments.value.some((id) => EX.ENVIRONMENT_TRAIT[id] === trait);
    }

    function delayCount(): number {
        return Number(scenarioState.value.delay ?? 0);
    }

    function tapCardById(cardId: string): boolean {
        const key = tapKeyOf(cardId);
        if (tapped.value[key]) return false;
        tapped.value[key] = true;
        return true;
    }

    function damageTargetPierce(key: string, amount: number, pierce?: boolean) {
        if (pierce) {
            if (key === "villain") {
                villainStatus.value = villainStatus.value.filter((s) => s !== "tough");
            } else {
                const m = minions.value.find((x) => x.uid === key);
                if (m) m.status = m.status.filter((s) => s !== "tough");
            }
        }
        damageTargetByKey(key, amount);
    }

    function statusTarget(key: string, status: StatusKind) {
        if (key === "villain") {
            addVillainStatus(status);
        } else {
            const m = minions.value.find((x) => x.uid === key);
            if (m) addMinionStatus(m, status);
        }
    }

    function evalExpansionCond(cond: ExpansionCond): boolean {
        if (cond.isHero !== undefined && isHero.value !== cond.isHero) return false;
        if (cond.form && isHero.value !== (cond.form !== "alter")) return false;
        if (cond.hasTrait && !cardOf(heroId.value)?.traits?.includes(cond.hasTrait)) return false;
        if (
            cond.controlsCardId &&
            !upgrades.value.includes(cond.controlsCardId) &&
            !supports.value.includes(cond.controlsCardId) &&
            !allies.value.some((a) => a.cardId === cond.controlsCardId)
        )
            return false;
        if (cond.environmentTrait && !envHasTrait(cond.environmentTrait)) return false;
        if (cond.mainSchemeCounterAtLeast) {
            const { counter, n } = cond.mainSchemeCounterAtLeast;
            if ((uses.value[counter] ?? 0) < n) return false;
        }
        if (cond.not && evalExpansionCond(cond.not)) return false;
        return true;
    }

    /** 攻击事件结算后触发回击；鹰眼之弓赋予的「远程」忽略回击 */
    function triggerEventRetaliate(key: string, ranged: boolean) {
        if (result.value !== null) return;
        const card = currentEventId ? cardOf(currentEventId) : null;
        if (!card || !(card.traits ?? []).includes("攻击")) return;
        if (ranged) {
            pushLog("远程：鹰眼之弓忽略本次攻击的回击", "good");
            return;
        }
        if (key === "villain") {
            const ret = villainRetaliate();
            if (ret > 0 && villainHp.value > 0) {
                pushLog(`${villainCard.value?.name} 回击 ${ret} 点`, "bad");
                heroTakesDamage(ret);
            }
        } else {
            const m = minions.value.find((x) => x.uid === key);
            const ret = m ? retaliateOf(cardOf(m.cardId)?.text ?? "") : 0;
            if (ret > 0 && m) {
                pushLog(`【${cardOf(m.cardId)?.name}】反击 ${ret} 点`, "bad");
                heroTakesDamage(ret);
            }
        }
    }

    function applyExpansionEffect(e: ExpansionEffect) {
        switch (e.t) {
            case "counter": {
                const before = uses.value[e.counter] ?? 0;
                const next = e.op === "add" ? before + e.n : Math.max(0, before - e.n);
                uses.value[e.counter] = next;
                pushLog(`指示物【${e.counter}】${e.op === "add" ? "+" : "-"}${e.n}（现 ${next}）`, "info");
                break;
            }
            case "if": {
                const list = evalExpansionCond(e.cond) ? e.then : (e.else ?? []);
                for (const sub of list) {
                    if (result.value !== null) return;
                    applyExpansionEffect(sub);
                }
                break;
            }
            case "surge":
                surgeFlag = true;
                break;
            case "damage": {
                let n = e.n + (e.target === "villain" || e.target === "enemy" || e.target === "twoEnemies" ? eventBonusAttack : 0);
                if (e.exhaustCard && !tapCardById(e.exhaustCard)) {
                    pushLog(`【${cardOf(e.exhaustCard)?.name ?? e.exhaustCard}】已横置，无法结算`, "bad");
                    break;
                }
                const label = e.log ? `${e.log}：` : "";
                if (e.target === "allEnemies") {
                    damageVillain(n);
                    for (const m of [...minions.value]) {
                        if (result.value !== null) return;
                        if (minions.value.some((x) => x.uid === m.uid)) damageMinion(m, n);
                    }
                } else if (e.target === "villain") {
                    damageTargetPierce("villain", n, e.pierce);
                    triggerEventRetaliate("villain", e.exhaustCard === EX.BOW);
                    if (e.stun) addVillainStatus("stunned");
                    if (e.confuse) addVillainStatus("confused");
                } else if (e.target === "twoEnemies") {
                    const opts = enemyTargetOptions().map((o) => o.key);
                    const first = askEnemyTarget(`造成 ${n} 点伤害`, `伤害 ${n}`);
                    if (first) damageTargetPierce(first, n, e.pierce);
                    const secondOpts = opts.filter((k) => k !== first);
                    if (secondOpts.length > 1 || (secondOpts.length === 1 && secondOpts[0] !== "villain")) {
                        const second = askEnemyTarget(`对另一个敌人造成 ${n} 点伤害`, `伤害 ${n}`);
                        if (second && second !== first) damageTargetPierce(second, n, e.pierce);
                    }
                } else if (e.target === "minion" || e.target === "engagedMinions") {
                    const key = askMinionTarget(`${label}造成 ${n} 点伤害`, `伤害 ${n}`);
                    if (key) {
                        damageTargetPierce(key, n, e.pierce);
                        if (e.stun || e.confuse) {
                            const m = minions.value.find((x) => x.uid === key);
                            if (m) {
                                if (e.stun) addMinionStatus(m, "stunned");
                                if (e.confuse) addMinionStatus(m, "confused");
                            }
                        }
                    }
                } else {
                    const key = askEnemyTarget(`${label}造成 ${n} 点伤害`, `伤害 ${n}`);
                    if (key) {
                        if (label) pushLog(`${label}对【${targetNameByKey(key)}】造成 ${n} 点伤害`, "good");
                        damageTargetPierce(key, n, e.pierce);
                        triggerEventRetaliate(key, e.exhaustCard === EX.BOW);
                        if (e.stun || e.confuse) statusTarget(key, e.stun ? "stunned" : "confused");
                    }
                }
                break;
            }
            case "thwart": {
                if (e.exhaustCard && !tapCardById(e.exhaustCard)) {
                    pushLog(`【${cardOf(e.exhaustCard)?.name ?? e.exhaustCard}】已横置，无法结算`, "bad");
                    break;
                }
                let n = e.n + eventBonusThwart;
                if (e.mentalBonus && lastPaid.value.includes("mental")) n += e.mentalBonus;
                const key = askSchemeTarget(`移除 ${n} 点威胁`, false, undefined, `化解 ${n}`);
                if (key) {
                    const before = schemeThreatOf(key);
                    removeThreatByKey(key, n);
                    if (e.ifDepletedDraw && before > 0 && schemeThreatOf(key) <= 0) {
                        drawCards(e.ifDepletedDraw);
                    }
                }
                break;
            }
            case "status": {
                const target = e.target ?? "hero";
                if (target === "hero" || target === "self") addHeroStatus(e.status);
                else if (target === "villain") addVillainStatus(e.status);
                else if (target === "ally") {
                    const opts: TargetOption[] = allies.value.map((a) => ({
                        key: a.uid,
                        kind: "ally" as const,
                        label: `盟友【${cardOf(a.cardId)?.name ?? "盟友"}】`,
                        detail: `生命 ${a.hp}/${a.maxHp}`,
                        cardId: a.cardId,
                    }));
                    if (!opts.length) break;
                    const key = gateTarget({
                        eyebrow: "选择目标",
                        title: `选择要给予【${STATUS_LABEL[e.status]}】的盟友`,
                        hint: "点击高亮盟友。",
                        presentation: "board",
                        actionLabel: STATUS_LABEL[e.status],
                        options: opts,
                    });
                    const a = allies.value.find((x) => x.uid === key);
                    if (a) addMinionStatus(a, e.status);
                } else {
                    const key = askEnemyTarget(`给予 ${STATUS_LABEL[e.status]}`, STATUS_LABEL[e.status]);
                    if (key) statusTarget(key, e.status);
                }
                break;
            }
            case "heal": {
                const target = e.target ?? "self";
                if (target === "villain") {
                    const before = villainHp.value;
                    villainHp.value = heal(villainHp.value, villainMaxHp.value, e.n);
                    pushLog(`反派治疗 ${villainHp.value - before} 点伤害`, "bad");
                } else {
                    const key = askHealTargetFor(target);
                    if (key) healTargetByKey(key, e.n);
                }
                break;
            }
            case "draw":
                drawCards(e.n);
                break;
            case "discard": {
                const from = e.from ?? "hand";
                if (from === "hand") {
                    const pool = hand.value.filter((id) => id !== undefined);
                    const list = e.filter ? pool.filter((id) => (cardOf(id)?.text ?? "").includes(e.filter!)) : pool;
                    if (e.mode === "all") {
                        for (const id of [...list]) removeOneFromHand(id);
                    } else if (e.mode === "lowest") {
                        const n = e.n ?? 1;
                        const sorted = [...list].sort(
                            (a, b) => (cardOf(a)?.cost ?? 0) - (cardOf(b)?.cost ?? 0),
                        );
                        for (const id of sorted.slice(0, n)) removeOneFromHand(id);
                    } else {
                        discardRandom(e.n ?? 1);
                    }
                } else {
                    millCards(e.n ?? 1);
                }
                break;
            }
            case "tutor": {
                const match = e.match.toLowerCase();
                const hit = (id: string) =>
                    id.toLowerCase().includes(match) ||
                    (cardOf(id)?.name ?? "").includes(e.match);
                const from = e.from ?? "deck";
                const opts: TargetOption[] = [];
                if (from === "deck" || from === "top5" || from === "deckDiscard") {
                    const limit = from === "top5" ? Math.min(5, deck.value.length) : deck.value.length;
                    for (const id of new Set(deck.value.slice(0, limit))) {
                        if (!hit(id)) continue;
                        opts.push({
                            key: `deck:${id}`,
                            kind: "main",
                            label: `牌库【${cardOf(id)?.name ?? id}】`,
                            detail: "加入手牌",
                            cardId: id,
                        });
                    }
                }
                if (from === "discard" || from === "deckDiscard") {
                    for (const id of new Set(discard.value)) {
                        if (!hit(id)) continue;
                        opts.push({
                            key: `discard:${id}`,
                            kind: "main",
                            label: `弃牌堆【${cardOf(id)?.name ?? id}】`,
                            detail: "加入手牌",
                            cardId: id,
                        });
                    }
                }
                if (!opts.length) break;
                const chosen = gateTarget({
                    eyebrow: "查找牌库",
                    title: "选择要加入手牌的牌",
                    hint: "从符合条件的牌中挑选 1 张加入手牌。",
                    options: opts,
                });
                const pool = chosen.startsWith("discard:") ? discard.value : deck.value;
                const wanted = chosen.slice(chosen.indexOf(":") + 1);
                const idx = pool.findIndex((id) => id === wanted);
                if (idx < 0) break;
                const [id] = pool.splice(idx, 1);
                if (id) {
                    hand.value.push(id);
                    pushLog(`查找【${cardOf(id)?.name ?? id}】加入手牌`, "good");
                }
                if (pool === deck.value && e.shuffle !== false) shufflePlayerDeck();
                break;
            }
            case "returnCard": {
                const from = e.from ?? "discard";
                let idx = -1;
                const pool = from === "discard" ? discard.value : from === "hand" ? hand.value : upgrades.value;
                if (e.match) {
                    idx =池FindIndex(pool, e.match);
                } else if (pool.length) {
                    idx = pool.length - 1;
                }
                if (idx >= 0) {
                    const [id] = pool.splice(idx, 1);
                    if (id) {
                        if (e.to === "hand") hand.value.push(id);
                        else if (e.to === "deckBottom") deck.value.push(id);
                        else discard.value.push(id);
                        pushLog(`将【${cardOf(id)?.name ?? id}】返回${e.to === "deckBottom" ? "牌库底" : "手牌"}`, "good");
                    }
                }
                break;
            }
            case "tap":
                tapCardById(e.cardId);
                break;
            case "ready": {
                if (e.target === "hero") heroExhausted.value = false;
                else if (e.target === "allAllies") {
                    for (const a of allies.value) a.exhausted = false;
                } else if (e.target === "bow") {
                    tapped.value[`u:${EX.BOW}`] = false;
                    pushLog("重整【鹰眼之弓】", "good");
                }
                break;
            }
            case "buff": {
                if (e.target === "hero" || !e.target) {
                    if (e.attack) flags.value[`buffAttack${e.attack}`] = true;
                    if (e.thwart) flags.value[`buffThwart${e.thwart}`] = true;
                    if (e.defense) flags.value[`buffDefense${e.defense}`] = true;
                }
                break;
            }
            case "generate":
                pendingResources.value.push(...(e.icons ?? ["wild"]));
                pushLog(`产生资源：${iconsText(e.icons ?? ["wild"])}`, "good");
                break;
            case "discount":
                discount.value += e.n ?? 1;
                pushLog(`下一张牌费用 -${e.n ?? 1}`, "good");
                break;
            case "addThreat": {
                if (e.target === "side" || e.target === "allSides") {
                    for (const s of [...sideSchemes.value]) {
                        if (sideSchemes.value.some((x) => x.uid === s.uid)) {
                            addThreatToSide(s, e.n, "扩展效果");
                        }
                    }
                } else {
                    addThreatToMain(e.n, "扩展效果");
                }
                break;
            }
            case "villainStrike":
                villainStrikes(e.label ?? "反派激活");
                break;
            case "revealSpecialDeck":
                revealSpecialDeck(e.n ?? 1);
                break;
            case "millUntil": {
                const milled = millCards(1);
                for (const id of milled) {
                    const c = cardOf(id);
                    const hit =
                        (e.kind && c?.kind === e.kind) ||
                        (e.trait && c?.name.includes(e.trait));
                    if (hit) {
                        if (e.toHand) hand.value.push(id);
                        pushLog(`从牌库顶弃牌找到【${c?.name ?? id}】`, "good");
                        break;
                    }
                    if (e.threatPer) addThreatToMain(e.threatPer, "扩展效果");
                    if (e.damagePer) heroTakesDamage(e.damagePer);
                }
                break;
            }
            case "lookTopPick":
                gateTopPick(deck.value.slice(0, e.n));
                break;
            case "custom":
                applyCustomExpansion(e.key);
                break;
            default:
                break;
        }
    }

    function 池FindIndex(pool: string[], match: string): number {
        const m = match.toLowerCase();
        return pool.findIndex(
            (id) => id.toLowerCase().includes(m) || (cardOf(id)?.name ?? "").includes(match),
        );
    }

    function schemeThreatOf(key: string): number {
        if (key === "villain" || key.startsWith("m:")) {
            const idx = Number(key.slice(2));
            return mainSchemes.value[idx]?.threat ?? 0;
        }
        const s = sideSchemes.value.find((x) => x.uid === key || key === `s:${x.uid}`);
        return s?.threat ?? 0;
    }

    function askHealTargetFor(mode: "self" | "friendly" | "any"): string | null {
        // 仅「治疗自身」无选择；其余即使只有 1 个合法目标也由玩家点选
        if (mode === "self") return "hero";
        const opts = healTargetOptions(mode === "friendly" ? "friendly" : "any");
        if (!opts.length) {
            pushLog("场上没有可治疗的角色", "info");
            return null;
        }
        return gateTarget({
            eyebrow: "治疗",
            title: "选择要治疗的角色",
            hint: "点击高亮角色，为其恢复生命。",
            presentation: "board",
            actionLabel: "治疗",
            options: opts,
        });
    }

    /* ---------------------------------------------------------- 扩展专属结算 */

    /** 从指定敌人集合中点选 1 个目标 */
    function askEnemyTargetFrom(opts: TargetOption[], title: string, detail: string): string | null {
        if (!opts.length) return null;
        // 即使只有 1 个合法目标（哪怕是反派）也由玩家点选
        const key = gateTarget({
            title,
            hint: "点击高亮目标",
            presentation: "board",
            actionLabel: detail,
            options: opts,
        });
        return key || null;
    }

    /** 从手牌中点选 1 张弃掉 */
    function discardChosenHandCard(title: string, hint: string): string | null {
        if (!hand.value.length) return null;
        const key = gateTarget({
            title,
            hint,
            options: hand.value.map((id) => ({
                key: id,
                kind: "main",
                label: cardOf(id)?.name ?? id,
                cardId: id,
            })),
        });
        const idx = hand.value.indexOf(key);
        if (idx < 0) return null;
        const [cid] = hand.value.splice(idx, 1);
        if (cid) discard.value.push(cid);
        return cid ?? null;
    }

    /** 能否支付 n 个不同类型的资源（含已生成任意资源） */
    function canPayDistinctTypes(n: number): boolean {
        const types = new Set<ResourceType>(pendingResources.value);
        for (const id of hand.value) {
            for (const t of resourceTypesOf(id)) types.add(t);
            if (types.size >= n) return true;
        }
        return types.size >= n;
    }

    /** 由玩家手动挑选卡牌支付 n 个不同类型的资源，返回弃掉的手牌；未支付返回 null */
    function payDistinctTypes(n: number): string[] | null {
        if (!canPayDistinctTypes(n)) return null;
        const picks = gateMultiTarget({
            eyebrow: "支付资源",
            title: `选择 ${n} 个不同类型的资源`,
            hint: `点选手牌中合计包含至少 ${n} 种不同资源图标的卡牌（可多选），确认后弃掉这些牌完成支付。`,
            minDistinctTypes: n,
            options: hand.value.map((id) => ({
                key: id,
                kind: "main" as const,
                label: `手牌【${cardOf(id)?.name ?? id}】`,
                detail: iconsText(resourceTypesOf(id)) || "无资源图标",
                cardId: id,
            })),
        });
        if (!picks.length) return null;
        const types = new Set<ResourceType>(pendingResources.value);
        for (const id of picks) for (const t of resourceTypesOf(id)) types.add(t);
        if (types.size < n) return null;
        pendingResources.value = [];
        const used: string[] = [];
        for (const id of picks) {
            if (!hand.value.includes(id)) continue;
            removeOneFromHand(id);
            discard.value.push(id);
            used.push(id);
        }
        return used;
    }

    /** 英雄当前的回击值（身份卡 + 英雄升级） */
    function heroRetaliateValue(): number {
        if (!isHero.value) return 0;
        let ret = retaliateOf(heroCard.value?.text ?? "");
        for (const id of upgrades.value) {
            ret = Math.max(ret, retaliateOf(cardOf(id)?.text ?? ""));
        }
        return ret;
    }

    /** 新星：敌人攻击英雄时，横置新星并支付 1 资源 → 对该敌人造成 2 点伤害 */
    function triggerNovaInterrupt(attackerKey: string, label: string) {
        if (result.value !== null) return;
        const nova = allies.value.find((a) => a.cardId === "msm-ally-nova" && !a.exhausted);
        if (!nova || !canAutoPay(1)) return;
        const yes = askInterrupt({
            eyebrow: "打断",
            title: "是否发动【新星】的打断？",
            hint: `${label}。横置新星并花费 1 个资源 → 对该敌人造成 2 点伤害。`,
            cardId: nova.cardId,
            actionLabel: "横置并支付 1 资源，造成 2 点伤害",
            skipLabel: "不发动",
        });
        if (!yes) return;
        if (payResources(1, undefined, undefined) === null) return;
        nova.exhausted = true;
        pushLog("新星：横置并支付 1 资源，对攻击者造成 2 点伤害", "good");
        damageTargetByKey(attackerKey, 2);
    }

    /** 防御打断牌弹窗询问：熟练防御 / 盾牌格挡 / 腾挪余地 */
    function askDefenseInterruptCards(attackerLabel: string) {
        if (result.value !== null) return;
        if (
            askInterruptCard(
                "cap-event-expert-defense",
                0,
                `${attackerLabel}。你的英雄正在防御，打出【熟练防御】可获得 +3 防御值。`,
                "+3 防御值",
                "打断（防御）",
            )
        ) {
            flags.value.expertDefense = true;
        }
    }

    function askDamageInterruptCards() {
        if (result.value !== null || !isHero.value) return;
        if (
            !heroExhausted.value &&
            hand.value.includes("captain-america-event-shield-block") &&
            askInterruptCard(
                "captain-america-event-shield-block",
                0,
                "你将要承受伤害，横置美国队长并打出【盾牌格挡】→ 防止该次所有伤害。",
                "防止全部伤害",
                "打断（防御）",
            )
        ) {
            heroExhausted.value = true;
            flags.value.shieldBlock = true;
        }
        if (
            hand.value.includes("ms-marvel-event-wiggle-room") &&
            askInterruptCard(
                "ms-marvel-event-wiggle-room",
                0,
                "你将要承受伤害，打出【腾挪余地】→ 防止 3 点伤害并抽 1 张牌。",
                "防止 3 点伤害 + 抽 1 张",
                "打断（防御）",
            )
        ) {
            flags.value.wiggleRoom = true;
        }
    }

    function applyCustomExpansion(key: string) {
        const nameOf = (id: string) => cardOf(id)?.name ?? id;
        switch (key) {
            /* ---- 英雄 / 身份能力 ---- */
            case "indomitable": {
                const cid = discardChosenHandCard("不灭意志：选择要弃掉的手牌", "弃掉 1 张手牌，横置美国队长并重整");
                if (!cid) break;
                heroExhausted.value = true;
                pushLog(`不灭意志：弃掉【${nameOf(cid)}】，重整美国队长`, "good");
                break;
            }
            case "teenSpirit": {
                const limit = Math.min(30, deck.value.length);
                for (let i = 0; i < limit; i += 1) {
                    const id = deck.value.shift();
                    if (!id) break;
                    discard.value.push(id);
                    if (id.startsWith("ms-marvel-")) {
                        discard.value.pop();
                        hand.value.push(id);
                        pushLog(`少年意气：找到【${nameOf(id)}】加入手牌`, "good");
                        break;
                    }
                }
                shufflePlayerDeck();
                break;
            }
            /* ---- 美国队长事件 / 卡牌 ---- */
            case "heroicStrike": {
                const key = askEnemyTarget("英勇打击：造成 6 点伤害", "伤害 6");
                if (!key) break;
                const energized = lastPaid.value.includes("energy");
                pushLog(
                    `英勇打击：对【${targetNameByKey(key)}】造成 6 点伤害${energized ? "并击晕" : ""}`,
                    "good",
                );
                damageTargetPierce(key, 6);
                if (energized && result.value === null) statusTarget(key, "stunned");
                break;
            }
            case "avengersAssemble": {
                for (const a of allies.value) {
                    if ((cardOf(a.cardId)?.traits ?? []).includes("复仇者")) a.exhausted = false;
                }
                if (isHero.value && (cardOf(heroId.value)?.traits ?? []).includes("复仇者")) {
                    heroExhausted.value = false;
                }
                flags.value.avengersAssemble = true;
                pushLog("复仇者集结！：重整复仇者角色，本轮所有复仇者 +1 攻击 / +1 化解", "good");
                break;
            }
            case "strengthInNumbers": {
                const ready = allies.value.filter((a) => !a.exhausted);
                if (!ready.length) {
                    pushLog("人多势众：没有可横置的盟友", "info");
                    break;
                }
                const keys = gateMultiTarget({
                    eyebrow: "人多势众",
                    title: "选择要横置的盟友",
                    hint: "点击高亮盟友切换选择（任意数量，可不选），按「确认」后每横置 1 个盟友抽 1 张牌。",
                    presentation: "board",
                    actionLabel: "横置",
                    options: ready.map((a) => ({
                        key: a.uid,
                        kind: "ally" as const,
                        label: `盟友【${cardOf(a.cardId)?.name ?? "盟友"}】`,
                        detail: `生命 ${a.hp}/${a.maxHp}`,
                        cardId: a.cardId,
                    })),
                });
                let n = 0;
                for (const key of keys) {
                    const a = allies.value.find((x) => x.uid === key && !x.exhausted);
                    if (!a) continue;
                    a.exhausted = true;
                    n += 1;
                }
                if (n > 0) {
                    pushLog(`人多势众：横置 ${n} 个盟友，抽 ${n} 张牌`, "good");
                    drawCards(n);
                } else {
                    pushLog("人多势众：未横置任何盟友，不抽牌", "info");
                }
                break;
            }
            case "expertDefense":
                flags.value.expertDefense = true;
                pushLog("熟练防御：本次防御 +3 防御值", "good");
                break;
            case "shieldBlock":
                flags.value.shieldBlock = true;
                pushLog("盾牌格挡：准备防止本次全部伤害", "good");
                break;
            case "shieldToss": {
                const maxX = Math.min(hand.value.length, enemyTargetOptions().length);
                const opts: TargetOption[] = [];
                for (let x = 0; x <= maxX; x += 1) {
                    opts.push({
                        key: String(x),
                        kind: "main",
                        label: `弃掉 ${x} 张手牌`,
                        detail: x ? `盾牌返回手牌，对 ${x} 个不同敌人各造成 4 点伤害` : "仅将盾牌返回手牌",
                        cardId: EX.CAP_SHIELD,
                    });
                }
                const picked = gateTarget({
                    eyebrow: "盾牌抛掷",
                    title: "选择要弃掉的手牌数量 X",
                    hint: "随后将【美国队长的盾牌】从场上返回手牌，对 X 个不同敌人各造成 4 点伤害。",
                    options: opts,
                });
                const n = Number(picked) || 0;
                for (let i = 0; i < n; i += 1) {
                    discardChosenHandCard(`盾牌抛掷：选择第 ${i + 1} 张要弃掉的手牌`, "共需弃掉 " + n + " 张");
                }
                const si = upgrades.value.indexOf(EX.CAP_SHIELD);
                if (si >= 0) {
                    upgrades.value.splice(si, 1);
                    hand.value.push(EX.CAP_SHIELD);
                    pushLog("盾牌抛掷：美国队长的盾牌返回手牌", "good");
                } else {
                    pushLog("盾牌抛掷：盾牌不在场上，无法返回手牌", "info");
                }
                let remaining = enemyTargetOptions();
                for (let i = 0; i < n && result.value === null && remaining.length; i += 1) {
                    const key = askEnemyTargetFrom(remaining, `盾牌抛掷：选择第 ${i + 1} 个目标`, "伤害 4");
                    if (!key) break;
                    damageTargetPierce(key, 4);
                    remaining = remaining.filter((o) => o.key !== key);
                }
                break;
            }
            case "avengersTower":
                if (flags.value.avengersTowerDiscount) {
                    pushLog("复仇者大厦：本轮已有复仇者盟友费用减免", "info");
                } else {
                    flags.value.avengersTowerDiscount = true;
                    pushLog("复仇者大厦：本轮下一个复仇者盟友费用 -1", "good");
                }
                break;
            case "quinjet": {
                const n = uses.value[EX.QUINJET] ?? 0;
                const option = hand.value.find(
                    (id) =>
                        (cardOf(id)?.traits ?? []).includes("复仇者") &&
                        cardOf(id)?.kind === "ally" &&
                        (cardOf(id)?.cost ?? 0) <= n,
                );
                if (option && allies.value.length < allyLimit.value) {
                    removeOneFromHand(option);
                    enterAlly(option, false);
                    removeCardFromPlay(EX.QUINJET, true);
                    discard.value.push(EX.QUINJET);
                    pushLog(`昆式战斗机：免费放置【${nameOf(option)}】进场并弃置昆式战斗机`, "good");
                } else {
                    pushLog("昆式战斗机：没有符合条件的复仇者盟友或盟友已达上限", "info");
                }
                break;
            }
            /* ---- 鹰眼 / 箭矢 ---- */
            case "explosiveArrow": {
                tapCardById(EX.BOW);
                damageVillain(3);
                triggerEventRetaliate("villain", true);
                for (const m of [...minions.value]) {
                    if (result.value !== null) return;
                    if (minions.value.some((x) => x.uid === m.uid)) damageMinion(m, 3);
                }
                break;
            }
            case "quiver": {
                const idx = deck.value.slice(0, 5).findIndex((id) => EX.ARROW_EVENTS.has(id));
                if (idx >= 0) {
                    const [id] = deck.value.splice(idx, 1);
                    if (id) {
                        quiverArrows.value = [...quiverArrows.value, id];
                        pushLog(`鹰眼箭袋：找到【${nameOf(id)}】并附属在箭袋上`, "good");
                    }
                } else {
                    pushLog("鹰眼箭袋：牌库顶 5 张没有箭矢事件", "info");
                }
                break;
            }
            /* ---- 惊奇女士 ---- */
            case "wiggleRoom":
                flags.value.wiggleRoom = true;
                break;
            case "concussiveBlow": {
                const key = askEnemyTarget("困惑并可能受 3 点伤害", "困惑");
                if (key) {
                    statusTarget(key, "confused");
                    if (lastPaid.value.includes("mental")) damageTargetByKey(key, 3);
                }
                break;
            }
            case "toMeMyXMen":
                flags.value.toMeMyXMen = true;
                pushLog("提升土气：本轮英雄 +1 化解 / +1 攻击 / +1 防御", "good");
                break;
            case "earthsMightiest": {
                const a = allies.value.find((x) => !x.exhausted && (cardOf(x.cardId)?.traits ?? []).includes("复仇者"));
                if (a) {
                    a.exhausted = true;
                    heroExhausted.value = false;
                    pushLog(`最强英雄：横置【${nameOf(a.cardId)}】，重整英雄`, "good");
                }
                break;
            }
            case "pressAdvantage": {
                const key = askEnemyTarget("造成 2 点伤害", "伤害 2");
                if (key) {
                    damageTargetByKey(key, 2);
                    const enemy = key === "villain" ? villainStatus.value : (minions.value.find((x) => x.uid === key)?.status ?? []);
                    if (enemy.includes("stunned") || enemy.includes("confused")) drawCards(1);
                }
                break;
            }
            case "aamirKhan": {
                const id = discard.value.pop();
                if (id) deck.value.push(id);
                drawCards(1);
                pushLog("阿米尔·克汗：弃牌堆 1 张牌置牌库底，抽 1 张牌", "good");
                break;
            }
            case "brunoStore": {
                const idx = hand.value.findIndex((x) => x !== undefined);
                if (idx >= 0) {
                    const [id] = hand.value.splice(idx, 1);
                    if (id) {
                        brunoStored.value = [...brunoStored.value, id];
                        pushLog(`布鲁诺·卡雷利：收起【${nameOf(id)}】`, "info");
                    }
                }
                break;
            }
            case "brunoTake": {
                const n = Math.min(3, brunoStored.value.length);
                for (const id of brunoStored.value.splice(0, n)) hand.value.push(id);
                if (n > 0) pushLog(`布鲁诺·卡雷利：取回 ${n} 张牌`, "good");
                break;
            }
            case "energyBarrier": {
                const key = askEnemyTarget("能量壁障：造成 1 点伤害", "伤害 1");
                if (key) damageTargetByKey(key, 1);
                break;
            }
            /* ---- 盟友进场 / 主动能力 ---- */
            case "falcon": {
                const top = encounterDeck.value.slice(0, 3);
                const treacheries = top.filter((id) => cardOf(id)?.kind === "treachery").length;
                if (treacheries > 0) {
                    const key = askSchemeTarget(`移除 ${treacheries} 点威胁`, false, undefined, `化解 ${treacheries}`);
                    if (key) removeThreatByKey(key, treacheries);
                }
                break;
            }
            case "spiderGirl": {
                const key = askMinionTarget("击晕并困惑 1 个爪牙", "击晕+困惑");
                if (key) {
                    const m = minions.value.find((x) => x.uid === key);
                    if (m) {
                        addMinionStatus(m, "stunned");
                        addMinionStatus(m, "confused");
                    }
                }
                break;
            }
            case "goliath": {
                const a = allies.value.find((x) => x.cardId === "trors-ally-goliath");
                if (a) {
                    a.attackBonus = (a.attackBonus ?? 0) + 4;
                    a.hp = 0;
                    defeatAlly(a.uid);
                    pushLog("歌利亚：+4 攻击直到本环节结束，随后弃掉", "good");
                }
                break;
            }
            case "kateBishop": {
                const id = hand.value.shift();
                if (id) {
                    discard.value.push(id);
                    const n = resourceTypesOf(id).length;
                    const key = askEnemyTarget(`造成 ${n} 点伤害`, `伤害 ${n}`);
                    if (key) damageTargetByKey(key, n);
                }
                break;
            }
            /* ---- 交叉骨剧本 ---- */
            case "fullAuto": {
                const n = villainAttackStat.value;
                const dropped = millCards(n);
                const boost = dropped.reduce((sum, id) => sum + (cardOf(id)?.boost ?? 0), 0);
                if (boost > 0) heroTakesDamage(boost);
                break;
            }
            case "hardAsNails": {
                if (addVillainStatus("tough")) {
                    pushLog("硬骨头：反派获得 1 张不屈", "bad");
                    surgeFlag = true;
                } else {
                    const before = villainHp.value;
                    villainHp.value = heal(villainHp.value, villainMaxHp.value, 3);
                    pushLog(`硬骨头：反派治疗 ${villainHp.value - before} 点伤害`, "bad");
                }
                break;
            }
            case "raidTheArmory": {
                addThreatToMain(1, "煽动 1");
                while (encounterDeck.value.length) {
                    const id = encounterDeck.value.shift()!;
                    encounterDiscard.value.push(id);
                    if (cardOf(id)?.kind === "attachment") {
                        attachCard(id);
                        break;
                    }
                }
                break;
            }
            case "corneredStaff": {
                while (encounterDeck.value.length) {
                    const id = encounterDeck.value.shift()!;
                    encounterDiscard.value.push(id);
                    const b = cardOf(id)?.boost ?? 0;
                    if (b > 0) {
                        const s = sideSchemes.value.find((x) => x.cardId === "crossbones-side-scheme-cornered-staff");
                        if (s) addThreatToSide(s, b, "围团职员");
                    }
                }
                break;
            }
            case "hydraBomber": {
                drawCards(0);
                heroTakesDamage(2);
                break;
            }
            case "jetTrooper": {
                if (isHero.value) villainStrikes("喷气部队增效");
                break;
            }
            case "hailHydra": {
                const hydra = minions.value.filter((m) => (cardOf(m.cardId)?.traits ?? []).includes("九头蛇"));
                for (const m of [...hydra]) {
                    if (result.value !== null) return;
                    if (minions.value.some((x) => x.uid === m.uid)) minionStrike(m, "九头蛇万岁");
                }
                const id = takeMinionFromEncounter((cid) => (cardOf(cid)?.traits ?? []).includes("九头蛇"));
                if (id) putMinionIntoPlay(id);
                break;
            }
            /* ---- 吸收人剧本 ---- */
            case "indirectDamage1":
                heroTakesDamage(1);
                break;
            case "indirectDamage2":
                heroTakesDamage(2);
                break;
            case "discardControlled": {
                const id = supports.value.pop() ?? upgrades.value.pop();
                if (id) {
                    removeCardFromPlay(id);
                    discard.value.push(id);
                }
                break;
            }
            case "omniMorph": {
                if (envHasTrait("寒冰")) heroExhausted.value = true;
                if (envHasTrait("金属")) {
                    addVillainStatus("tough");
                    const before = villainHp.value;
                    villainHp.value = heal(villainHp.value, villainMaxHp.value, 1);
                    pushLog(`万能形态复制：反派治疗 ${villainHp.value - before} 点伤害`, "bad");
                }
                if (envHasTrait("石头")) {
                    encounterDiscard.value.push("absorbing-man-attachment-ball-and-chain");
                }
                if (envHasTrait("木头")) discardRandom(1);
                break;
            }
            case "stallTactics": {
                const n = Math.floor(delayCount() / 2);
                if (n > 0) addThreatToMain(n, "拖延战术");
                else surgeFlag = true;
                if (delayCount() >= 5) heroTakesDamage(1);
                break;
            }
            case "steelKickHero": {
                const base = envHasTrait("金属") ? 4 : 3;
                heroTakesDamage(base);
                break;
            }
            case "swingingStoneAttack": {
                const bonus = envHasTrait("石头") ? 1 : 0;
                villainStrikes("挥舞之石", bonus);
                break;
            }
            case "avalanche": {
                const n = delayCount() >= 5 ? 3 : 2;
                heroTakesDamage(n);
                break;
            }
            case "villainScheme":
                villainSchemes();
                if (envHasTrait("金属")) addThreatToMain(1, "武器大师");
                surgeFlag = true;
                break;
            default:
                pushLog(`扩展效果【${key}】尚未实现，已跳过`, "info");
                break;
        }
    }

    function applyEffects(effects: Effect[]) {
        for (const effect of effects) {
            if (result.value !== null) return;
            applyEffect(effect);
        }
        checkEnd();
    }

    function applyEffect(effect: Effect) {
        switch (effect.t) {
            case "dmg":
                damageVillain(effect.n);
                break;
            case "dmgEnemy": {
                const key = askEnemyTarget(`造成 ${effect.n} 点伤害`, `伤害 ${effect.n}`);
                if (key) damageTargetByKey(key, effect.n);
                break;
            }
            case "dmgMinion": {
                const key = askMinionTarget(`造成 ${effect.n} 点伤害`, `伤害 ${effect.n}`);
                if (key) damageTargetByKey(key, effect.n);
                else damageVillain(effect.n);
                break;
            }
            case "dmgAll": {
                damageVillain(effect.n);
                for (const minion of [...minions.value]) {
                    if (result.value !== null) return;
                    if (minions.value.some((m) => m.uid === minion.uid)) {
                        damageMinion(minion, effect.n);
                    }
                }
                break;
            }
            case "dmgHeroAttack":
                damageVillain(attackStat.value);
                break;
            case "dmgAerial": {
                const n = hasAerial.value ? effect.aerial : effect.n;
                const key = askEnemyTarget(`造成 ${n} 点伤害`, `伤害 ${n}`);
                if (key) damageTargetByKey(key, n);
                break;
            }
            case "markVHelmet": {
                if (hasAerial.value) {
                    if (canThwartMain.value) removeThreatFromMain(1);
                    for (const s of [...sideSchemes.value]) {
                        if (sideSchemes.value.some((x) => x.uid === s.uid)) {
                            removeThreatFromSide(s, 1);
                        }
                    }
                } else {
                    const key = askSchemeTarget("移除 1 点威胁", false, undefined, "化解 1");
                    if (key) removeThreatByKey(key, 1);
                }
                break;
            }
            case "repulsorBlast": {
                const key = askEnemyTarget("造成 1 点伤害并弃掉牌库顶 5 张", "伤害 1");
                if (!key) break;
                damageTargetByKey(key, 1);
                if (result.value !== null) return;
                const milled = millCards(5);
                const count = milled.reduce(
                    (sum, id) => sum + resourceTypesOf(id).length,
                    0,
                );
                if (count > 0) {
                    pushLog(`冲击爆破：弃掉的卡牌上共有 ${count} 个印刷资源，额外造成 ${count * 2} 点伤害`, "good");
                    if (targetStillExists(key)) {
                        damageTargetByKey(key, count * 2);
                    } else {
                        pushLog("冲击爆破：目标已被击败，额外伤害落空", "info");
                    }
                }
                break;
            }
            case "gammaSlam": {
                const x = Math.min(15, Math.max(0, maxHp.value - hp.value));
                const key = askEnemyTarget(`造成 ${x} 点伤害`, `伤害 ${x}`);
                if (!key) break;
                pushLog(
                    `伽马重击：对【${targetNameByKey(key)}】造成 ${x} 点伤害`,
                    "good",
                );
                damageTargetByKey(key, x);
                break;
            }
            case "energyBurst": {
                const counters = uses.value[ENERGY_CHANNEL] ?? 0;
                const dmg = Math.min(10, counters * 2);
                const key = askEnemyTarget(`造成 ${dmg} 点伤害`, `伤害 ${dmg}`);
                if (!key) break;
                pushLog(
                    `能量引导：释放 ${counters} 个能量指示物，对【${targetNameByKey(key)}】造成 ${dmg} 点伤害`,
                    "good",
                );
                damageTargetByKey(key, dmg);
                break;
            }
            case "chargeCounter": {
                const next = (uses.value[ENERGY_CHANNEL] ?? 0) + 1;
                uses.value[ENERGY_CHANNEL] = next;
                pushLog(`能量引导：放置 1 个能量指示物（共 ${next} 个）`, "good");
                break;
            }
            case "aerialOn":
                aerialTurn.value = true;
                pushLog("获得「空中」特性（本环节结束前）", "good");
                break;
            case "alphaFlight": {
                // 卡面：选择并弃掉 1 张手牌 → 抽 1 张（卡罗尔·丹弗斯抽 2 张）
                if (hand.value.length) {
                    const options: TargetOption[] = hand.value.map((id, i) => ({
                        key: `h:${i}`,
                        kind: "main",
                        label: `手牌【${cardOf(id)?.name ?? id}】`,
                        detail: `资源 ${iconsText(resourceTypesOf(id)) || "无"}`,
                        cardId: id,
                    }));
                    const key = gateTarget({
                        eyebrow: "阿尔法空间站",
                        title: "选择并弃掉 1 张手牌",
                        hint: "横置阿尔法空间站，弃掉 1 张手牌以抽取 1 张牌（卡罗尔·丹弗斯改为抽 2 张）。",
                        options,
                    });
                    const idx = Number(key.slice(2));
                    const pick = hand.value[idx];
                    if (pick !== undefined && hand.value[idx] === pick) {
                        removeOneFromHand(pick);
                        discard.value.push(pick);
                        pushLog(`阿尔法空间站：弃掉手牌【${cardOf(pick)?.name}】`, "info");
                    }
                }
                const n = heroSet.value === CAPTAIN_MARVEL_SET ? 2 : 1;
                drawCards(n);
                pushLog(`阿尔法空间站：抽取 ${n} 张牌`, "good");
                break;
            }
            case "discardHand": {
                const n = hand.value.length;
                while (hand.value.length) {
                    const id = hand.value.pop();
                    if (id) discard.value.push(id);
                }
                pushLog(`弃掉全部 ${n} 张手牌`, "info");
                break;
            }
            case "ifAerial":
                if (hasAerial.value) applyEffects(effect.then);
                break;
            case "ifPaidEnergy":
                if (lastPaid.value.includes("energy") || lastPaid.value.includes("wild")) {
                    applyEffects(effect.then);
                }
                break;
            case "ifPaidMental":
                if (lastPaid.value.includes("mental") || lastPaid.value.includes("wild")) {
                    applyEffects(effect.then);
                }
                break;
            case "ifPaidPhysical":
                if (lastPaid.value.includes("physical") || lastPaid.value.includes("wild")) {
                    applyEffects(effect.then);
                }
                break;
            case "relentlessAssault": {
                // 无情突袭：对 1 个爪牙造成 5 点伤害；支付费用用了物理（或任意）资源时，溢伤由反派承受
                if (!minionTargetOptions().length) {
                    damageVillain(effect.n);
                    break;
                }
                const key = askMinionTarget(`对爪牙造成 ${effect.n} 点伤害`, `伤害 ${effect.n}`);
                const target = minions.value.find((m) => m.uid === key);
                if (!target) break;
                const overkill = lastPaid.value.some(
                    (t) => t === "physical" || t === "wild",
                );
                const hadTough = target.status.includes("tough");
                const dealt = hadTough ? 0 : Math.min(target.hp, effect.n);
                damageMinion(target, effect.n);
                if (
                    overkill &&
                    !hadTough &&
                    result.value === null &&
                    !minions.value.some((m) => m.uid === target.uid)
                ) {
                    const excess = effect.n - dealt;
                    if (excess > 0) {
                        pushLog(
                            `无情突袭：溢伤 ${excess} 点由反派承受`,
                            "good",
                        );
                        damageVillain(excess);
                    }
                }
                break;
            }
            /* ---- 民间玩家牌：火风暴 ---- */
            case "igniteEnemy": {
                const key = askEnemyTarget(`放置 ${effect.n} 个点燃标记`, `点燃 ${effect.n}`);
                if (key) addIgnite(key, effect.n);
                break;
            }
            case "nuclearBlast": {
                pushLog("核爆：对每个敌人造成 2 点伤害并给予 2 个点燃标记", "good");
                const keys = ["villain", ...minions.value.map((m) => m.uid)];
                for (const key of keys) {
                    if (result.value !== null) break;
                    if (!enemyExists(key)) continue;
                    if (key === "villain") {
                        damageVillain(2);
                    } else {
                        const m = minions.value.find((x) => x.uid === key);
                        if (m) damageMinion(m, 2);
                    }
                    if (result.value === null && enemyExists(key)) {
                        addIgnite(key, 2);
                    }
                }
                break;
            }
            case "combust": {
                const entries = Object.entries(ignite.value).filter(
                    ([key, n]) => n > 0 && enemyExists(key),
                );
                if (!entries.length) {
                    pushLog("自燃：场上没有带点燃标记的敌人", "info");
                    break;
                }
                const key = gateTarget({
                    eyebrow: "自燃",
                    title: "选择带有点燃标记的敌人",
                    hint: "对其造成等同于其点燃标记数量的伤害，然后移除 1 个点燃标记。",
                    presentation: "board",
                    actionLabel: "自燃",
                    options: entries.map(([k, n]) => ({
                        key: k,
                        kind: k === "villain" ? ("villain" as const) : ("minion" as const),
                        label: `敌人【${enemyName(k)}】`,
                        detail: `点燃 ${n}`,
                    })),
                });
                const marks = entries.find(([k]) => k === key)?.[1] ?? 0;
                if (!marks) break;
                pushLog(
                    `自燃：对【${enemyName(key)}】造成 ${marks} 点伤害，然后移除 1 个点燃标记`,
                    "good",
                );
                if (key === "villain") damageVillain(marks);
                else {
                    const m = minions.value.find((x) => x.uid === key);
                    if (m) damageMinion(m, marks);
                }
                if (result.value === null && enemyExists(key)) removeIgnite(key, 1);
                break;
            }
            /* ---- 民间玩家牌：神奇女侠 ---- */
            case "discardLowest": {
                for (let i = 0; i < effect.n; i += 1) {
                    if (!hand.value.length) break;
                    const sorted = [...hand.value].sort((a, b) => cardValue(a) - cardValue(b));
                    const pick = sorted[0];
                    if (pick === undefined) break;
                    removeOneFromHand(pick);
                    discard.value.push(pick);
                    pushLog(`弃掉手牌【${cardOf(pick)?.name ?? pick}】`, "info");
                }
                break;
            }
            case "amazonCharge": {
                const targets = hand.value.filter((cid) => isAmazonCard(cid));
                if (!targets.length) {
                    pushLog("亚马逊冲锋：手牌中没有含亚马逊特性的牌可弃掉", "info");
                    break;
                }
                const uniqueTargets = [...new Set(targets)];
                const chosen = gateMultiTarget({
                    eyebrow: "亚马逊冲锋",
                    title: "选择要弃掉的亚马逊牌",
                    hint: "点选手牌中含亚马逊特性的牌（任意数量，可不选），确认后每弃 1 张移除 2 点威胁。",
                    actionLabel: "弃掉",
                    options: uniqueTargets.map((cid) => ({
                        key: cid,
                        kind: "main" as const,
                        label: `手牌【${cardOf(cid)?.name ?? cid}】`,
                        detail: iconsText(resourceTypesOf(cid)),
                        cardId: cid,
                    })),
                });
                let discarded = 0;
                for (const cid of uniqueTargets) {
                    if (result.value !== null) break;
                    if (!chosen.includes(cid)) continue;
                    if (!hand.value.includes(cid)) continue;
                    removeOneFromHand(cid);
                    discard.value.push(cid);
                    discarded += 1;
                    pushLog(`亚马逊冲锋：弃掉【${cardOf(cid)?.name ?? cid}】`, "info");
                    const key = askSchemeTarget("移除 2 点威胁", false, undefined, "化解 2");
                    if (key) removeThreatByKey(key, 2);
                }
                pushLog(`亚马逊冲锋：共弃掉 ${discarded} 张亚马逊牌，移除威胁`, "good");
                break;
            }
            case "amazonFury": {
                let count = discard.value.filter((cid) => isAmazonCard(cid)).length;
                // 打出的本牌此时已在弃牌堆中，不计入其自身
                if (discard.value.includes("wonder-woman-event-amazon-fury")) count -= 1;
                count = Math.max(0, count);
                if (count <= 0) {
                    pushLog("亚马逊怒火：弃牌堆中没有亚马逊牌，未造成伤害", "info");
                    break;
                }
                const key = askEnemyTarget(`造成 ${count} 点伤害`, `伤害 ${count}`);
                if (!key) break;
                pushLog(
                    `亚马逊怒火：弃牌堆中有 ${count} 张亚马逊牌，对【${targetNameByKey(key)}】造成 ${count} 点伤害`,
                    "good",
                );
                damageTargetByKey(key, count);
                break;
            }
            case "recoverAmazon": {
                const pool: number[] = [];
                discard.value.forEach((cid, i) => {
                    if (isAmazonCard(cid)) pool.push(i);
                });
                if (!pool.length) {
                    pushLog("弃牌堆中没有含亚马逊特性的牌", "info");
                    break;
                }
                const key = gateTarget({
                    eyebrow: "弃牌堆",
                    title: "选择要取回的亚马逊牌",
                    hint: "从弃牌堆选择 1 张含亚马逊特性的牌加入手牌。",
                    options: pool.map((i) => ({
                        key: `d:${i}`,
                        kind: "main" as const,
                        label: `【${cardOf(discard.value[i]!)?.name ?? discard.value[i]}】`,
                        detail: "加入手牌",
                        cardId: discard.value[i]!,
                    })),
                });
                const idx = Number(key.startsWith("d:") ? key.slice(2) : NaN);
                if (!Number.isInteger(idx)) break;
                const [cid] = discard.value.splice(idx, 1);
                if (cid) {
                    hand.value.push(cid);
                    pushLog(`取回【${cardOf(cid)?.name ?? cid}】加入手牌`, "good");
                }
                break;
            }
            case "tutorAmazon": {
                // 弃置 1 张手牌：由玩家自选
                const drop = discardChosenHandCard(
                    "亚马逊天堂岛：选择要弃掉的手牌",
                    "弃掉 1 张手牌，然后从牌库查找 1 张含亚马逊特性的其他牌加入手牌。",
                );
                if (drop) {
                    pushLog(
                        `亚马逊天堂岛：弃掉手牌【${cardOf(drop)?.name ?? drop}】`,
                        "info",
                    );
                }
                const candidates = [
                    ...new Set(
                        deck.value.filter(
                            (cid) =>
                                isAmazonCard(cid) &&
                                cid !== "wonder-woman-support-paradise-island",
                        ),
                    ),
                ];
                if (!candidates.length) {
                    pushLog("牌库中没有含亚马逊特性的其他牌", "info");
                    break;
                }
                const picked = gateTarget({
                    eyebrow: "牌库",
                    title: "选择要加入手牌的亚马逊牌",
                    hint: "从你的牌库中查找 1 张含亚马逊特性的其他牌加入手牌。",
                    options: candidates.map((cid) => ({
                        key: cid,
                        kind: "main" as const,
                        label: `【${cardOf(cid)?.name ?? cid}】`,
                        detail: "加入手牌",
                        cardId: cid,
                    })),
                });
                const idx = deck.value.findIndex((cid) => cid === picked);
                if (idx < 0) break;
                const [found] = deck.value.splice(idx, 1);
                if (found) {
                    hand.value.push(found);
                    deck.value = shuffle(deck.value, rng);
                    pushLog(
                        `亚马逊天堂岛：从牌库查找【${cardOf(found)?.name ?? found}】加入手牌`,
                        "good",
                    );
                }
                break;
            }
            case "thwartMain": {
                if (canThwartMain.value) removeThreatFromMain(effect.n);
                else pushLog("主线密谋受保护，无法移除威胁", "bad");
                break;
            }
            case "thwartScheme": {
                const bonus =
                    effect.mentalBonus &&
                    (lastPaid.value.includes("mental") ||
                        lastPaid.value.includes("wild"))
                        ? effect.mentalBonus
                        : 0;
                const total = effect.n + bonus;
                const key = askSchemeTarget(`移除 ${total} 点威胁`, false, undefined, `化解 ${total}`);
                if (key) removeThreatByKey(key, total);
                break;
            }
            case "thwartSide": {
                const key = askSchemeTarget(`移除 ${effect.n} 点威胁`, true, undefined, `化解 ${effect.n}`);
                if (key) removeThreatByKey(key, effect.n);
                break;
            }
            case "draw":
                drawCards(effect.n);
                pushLog(`抽 ${effect.n} 张牌`, "good");
                break;
            case "drawToHandSize":
                drawToHandSize();
                pushLog(`抽至手牌上限（${handSize.value} 张）`, "good");
                break;
            case "heal": {
                const mode = effect.target ?? "self";
                if (mode === "self") {
                    const before = hp.value;
                    hp.value = heal(hp.value, maxHp.value, effect.n);
                    pushLog(
                        `治疗 ${hp.value - before} 点伤害（${hp.value}/${maxHp.value}）`,
                        "good",
                    );
                    break;
                }
                const options = healTargetOptions(mode === "villain" ? "any" : mode);
                if (!options.length) {
                    pushLog(
                        mode === "friendly"
                            ? "没有受伤的友方角色"
                            : "场上没有受伤的角色",
                        "info",
                    );
                    break;
                }
                // 与攻击 / 化解一致：即使只有 1 个合法目标，也由玩家在牌桌上点选（Esc 可取消）
                const targetKey = gateTarget({
                    title: "选择治疗目标",
                    hint: `点击高亮目标，治疗 ${effect.n} 点伤害`,
                    options,
                    presentation: "board",
                    actionLabel: `治疗 ${effect.n}`,
                    cancellable: true,
                });
                if (!healTargetByKey(targetKey, effect.n)) {
                    pushLog("目标已不在场上", "info");
                }
                break;
            }
            case "damageSelf":
                heroTakesDamage(effect.n);
                break;
            case "stun": {
                // 击晕：由玩家选择 1 个敌人（反派或爪牙），即使只有 1 个可选目标也需点选
                const stunOptions = enemyTargetOptions().map((opt) => {
                    const already =
                        opt.kind === "villain"
                            ? villainStatus.value.includes("stunned")
                            : !!minions.value.find(
                                  (m) =>
                                      m.uid === opt.key &&
                                      m.status.includes("stunned"),
                              );
                    return already
                        ? { ...opt, detail: `${opt.detail ?? ""} · 已击晕` }
                        : opt;
                });
                if (!stunOptions.length) {
                    pushLog("场上没有可击晕的敌人", "info");
                    break;
                }
                const key = gateTarget({
                    title: "选择击晕目标",
                    hint: "点击高亮敌人，使其被击晕",
                    options: stunOptions,
                    presentation: "board",
                    actionLabel: "击晕",
                });
                if (key === "villain") {
                    if (addVillainStatus("stunned"))
                        pushLog("反派被击晕", "good");
                    else pushLog("反派已经处于击晕状态", "info");
                } else {
                    const m = minions.value.find((x) => x.uid === key);
                    if (!m) {
                        pushLog("目标已不在场上", "info");
                        break;
                    }
                    const nm = cardOf(m.cardId)?.name ?? "爪牙";
                    if (addMinionStatus(m, "stunned"))
                        pushLog(`爪牙【${nm}】被击晕`, "good");
                    else pushLog(`爪牙【${nm}】已经处于击晕状态`, "info");
                }
                break;
            }
            case "confuse":
                if (addVillainStatus("confused")) pushLog("反派被困惑", "good");
                else pushLog("反派已经处于困惑状态", "info");
                break;
            case "tough":
                if (addHeroStatus("tough")) pushLog("英雄获得不屈", "good");
                break;
            case "readyHero":
                heroExhausted.value = false;
                pushLog("英雄已重整", "good");
                break;
            case "readyAlly": {
                // 卡面：重整 1 个盟友（由玩家选择；多个已横置盟友时弹窗点选）
                const exhausted = allies.value.filter((a) => a.exhausted);
                if (!exhausted.length) {
                    pushLog("没有已横置的盟友", "info");
                    break;
                }
                const key = gateTarget({
                    eyebrow: "整装待发",
                    title: "选择要重整的盟友",
                    hint: "点击选择 1 个已横置的盟友，将其重整。",
                    options: exhausted.map((a) => ({
                        key: a.uid,
                        kind: "ally" as const,
                        label: `盟友【${cardOf(a.cardId)?.name ?? "盟友"}】`,
                        detail: `生命 ${a.hp}/${a.maxHp}`,
                        cardId: a.cardId,
                    })),
                });
                const target = exhausted.find((a) => a.uid === key);
                if (!target) break;
                target.exhausted = false;
                pushLog(`【${cardOf(target.cardId)?.name ?? "盟友"}】已重整`, "good");
                break;
            }
            case "flip":
                doFlip();
                break;
            case "reviveAlly": {
                // 紧急联络：先由玩家从弃牌堆挑选 1 个盟友，再手动挑选资源支付其印刷费用
                const options = discardAllyOptions();
                if (!options.length) {
                    pushLog("弃牌堆里没有盟友", "info");
                    break;
                }
                const key = gateTarget({
                    title: "选择弃牌堆中的盟友",
                    hint: "选择 1 个盟友，支付其印刷费用后放置进场并置于你的控制之下",
                    options,
                    cancellable: true,
                });
                const allyIndex = Number(
                    key.startsWith(DISCARD_ALLY_PREFIX)
                        ? key.slice(DISCARD_ALLY_PREFIX.length)
                        : NaN,
                );
                const allyId = Number.isInteger(allyIndex)
                    ? discard.value[allyIndex]
                    : undefined;
                const allyCard = allyId ? cardOf(allyId) : null;
                if (!allyId || !allyCard || allyCard.kind !== "ally") break;
                const cost = allyCard.cost ?? 0;
                if (cost > 0) {
                    const chosen = gateRevivePay({
                        cardId: allyId,
                        name: allyCard.name,
                        cost,
                    });
                    if (payResourcesEx(cost, undefined, chosen) === null) {
                        pushLog("资源不足，无法支付该盟友的印刷费用", "info");
                        break;
                    }
                    pushLog(
                        `支付 ${cost} 点资源，将弃牌堆的【${allyCard.name}】放置进场（置于你的控制之下）`,
                        "good",
                    );
                } else {
                    pushLog(
                        `将弃牌堆的【${allyCard.name}】放置进场（置于你的控制之下）`,
                        "good",
                    );
                }
                const di =
                    discard.value[allyIndex] === allyId
                        ? allyIndex
                        : discard.value.indexOf(allyId);
                if (di < 0) break;
                discard.value.splice(di, 1);
                enterAlly(allyId, true);
                break;
            }
            case "recoverDiscard": {
                const moved: string[] = [];
                for (let i = 0; i < effect.n && discard.value.length; i += 1) {
                    const id = discard.value.pop();
                    if (id) moved.push(id);
                }
                if (moved.length) {
                    deck.value = shuffle([...deck.value, ...moved], rng);
                    pushLog(`将 ${moved.length} 张弃牌洗回牌库`, "good");
                } else {
                    pushLog("弃牌堆是空的", "info");
                }
                break;
            }
            case "discardForThreat": {
                // 卡面：选择并弃掉你最多 5 张手牌 → 每弃 1 张移除 1 点威胁
                const picked: string[] = [];
                while (picked.length < effect.n && hand.value.length) {
                    const options: TargetOption[] = hand.value.map((id, i) => ({
                        key: `h:${i}`,
                        kind: "main",
                        label: `弃掉【${cardOf(id)?.name ?? id}】`,
                        detail: `资源 ${iconsText(resourceTypesOf(id)) || "无"}`,
                        cardId: id,
                    }));
                    if (picked.length > 0) {
                        options.push({
                            key: "done",
                            kind: "main",
                            label: `完成选择（已弃 ${picked.length} 张）`,
                            detail: `移除 ${picked.length} 点威胁`,
                        });
                    }
                    const key = gateTarget({
                        eyebrow: "法律实践",
                        title: `选择要弃掉的手牌（${picked.length}/${effect.n}）`,
                        hint:
                            picked.length > 0
                                ? "可继续选择手牌弃掉，或点「完成选择」结算：每弃 1 张移除 1 点威胁。"
                                : `选择手牌弃掉：每弃掉 1 张移除 1 点威胁（最多 ${effect.n} 张）。`,
                        options,
                    });
                    if (key === "done") break;
                    const idx = Number(key.slice(2));
                    const id = hand.value[idx];
                    if (id === undefined) break;
                    hand.value.splice(idx, 1);
                    discard.value.push(id);
                    picked.push(id);
                }
                pushLog(
                    picked.length
                        ? `弃掉 ${picked.length} 张手牌（${picked
                              .map((id) => cardOf(id)?.name ?? id)
                              .join("、")}）`
                        : "没有弃掉手牌",
                    "info",
                );
                if (picked.length > 0) {
                    const key = askSchemeTarget(
                        `移除 ${picked.length} 点威胁`,
                        false,
                        undefined,
                        `化解 ${picked.length}`,
                    );
                    if (key) removeThreatByKey(key, picked.length);
                }
                break;
            }
            case "discount":
                discount.value += 1;
                pushLog("下一张牌费用 -1", "good");
                break;
            case "generate": {
                if (effect.fromDiscardTop) {
                    const top = discard.value[discard.value.length - 1];
                    const icons = top ? resourceTypesOf(top) : [];
                    if (!top || !icons.length) {
                        pushLog("弃牌堆顶的卡牌没有印刷资源，未生成资源", "info");
                        break;
                    }
                    pendingResources.value = [
                        ...pendingResources.value,
                        ...icons,
                    ];
                    pushLog(
                        `生成 ${iconsText(icons)} 资源（来自弃牌堆顶【${cardOf(top)?.name ?? top}】）`,
                        "good",
                    );
                } else {
                    const icons = effect.icons ?? [];
                    if (icons.length) {
                        pendingResources.value = [
                            ...pendingResources.value,
                            ...icons,
                        ];
                        pushLog(`生成 ${iconsText(icons)} 资源`, "good");
                    }
                }
                break;
            }
            case "millTop":
                millCards(effect.n);
                break;
            case "lookTopPick": {
                // 查看牌库顶 n 张，由玩家选择 1 张加入手牌，其余弃掉
                const n = Math.max(1, effect.n);
                if (!deck.value.length && discard.value.length) {
                    deck.value = shuffle(discard.value, rng);
                    discard.value = [];
                    pushLog("牌库耗尽，弃牌堆洗回牌库", "info");
                }
                const peek = deck.value.slice(0, n);
                if (!peek.length) {
                    pushLog("牌库中没有牌可查看", "info");
                    break;
                }
                const pickedIndex = gateTopPick(peek);
                const taken = deck.value.splice(0, peek.length);
                const idx = Math.max(
                    0,
                    Math.min(pickedIndex, taken.length - 1),
                );
                const [picked] = taken.splice(idx, 1);
                if (!picked) break;
                hand.value.push(picked);
                discard.value.push(...taken);
                pushLog(
                    `查看牌库顶 ${peek.length} 张牌：将【${cardOf(picked)?.name ?? picked}】加入手牌${
                        taken.length
                            ? `，弃掉其余 ${taken.length} 张`
                            : ""
                    }`,
                    "good",
                );
                break;
            }
            case "tutorUpgrade": {
                const prefix = `${heroSet.value}-upgrade-`;
                let candidates = [...new Set(deck.value.filter((id) => id.startsWith(prefix)))];
                if (!candidates.length) {
                    candidates = [...new Set(deck.value.filter((id) => cardOf(id)?.kind === "upgrade"))];
                }
                if (!candidates.length) {
                    pushLog("牌库里没有可查找的升级", "info");
                    break;
                }
                const picked = gateTarget({
                    eyebrow: "查找牌库",
                    title: "选择要加入手牌的升级",
                    hint: "从你的牌库中查找 1 张升级加入手牌。",
                    options: candidates.map((id) => ({
                        key: id,
                        kind: "main" as const,
                        label: `升级【${cardOf(id)?.name ?? id}】`,
                        detail: "加入手牌",
                        cardId: id,
                    })),
                });
                const idx = deck.value.findIndex((id) => id === picked);
                if (idx < 0) break;
                const [id] = deck.value.splice(idx, 1);
                if (id) {
                    hand.value.push(id);
                    pushLog(`从牌库查找【${cardOf(id)?.name}】加入手牌`, "good");
                    deck.value = shuffle(deck.value, rng);
                }
                break;
            }
            case "recoverUpgrade": {
                // 卡面：从弃牌堆取回 1 张科技升级（由玩家选择）
                const prefix = effect.prefix;
                const candidates: string[] = [];
                for (let i = discard.value.length - 1; i >= 0; i -= 1) {
                    const id = discard.value[i]!;
                    const c = cardOf(id);
                    if (c?.kind !== "upgrade") continue;
                    if (prefix && !id.startsWith(prefix)) continue;
                    if (!(c.text ?? "").includes("科技")) continue;
                    if (!candidates.includes(id)) candidates.push(id);
                }
                if (!candidates.length) {
                    pushLog("弃牌堆里没有可回收的升级", "info");
                    break;
                }
                const picked = gateTarget({
                    eyebrow: "弃牌堆",
                    title: "选择要取回的科技升级",
                    hint: "从弃牌堆选择 1 张科技升级加入手牌。",
                    options: candidates.map((id) => ({
                        key: id,
                        kind: "main" as const,
                        label: `升级【${cardOf(id)?.name ?? id}】`,
                        detail: "加入手牌",
                        cardId: id,
                    })),
                });
                // 同名多张时取最靠近弃牌堆顶（末尾）的一张
                const idx = discard.value.lastIndexOf(picked);
                if (idx < 0) break;
                const [id] = discard.value.splice(idx, 1);
                if (id) {
                    hand.value.push(id);
                    pushLog(`从弃牌堆取回【${cardOf(id)?.name}】`, "good");
                }
                break;
            }
            case "wakandaForever": {
                const bpUpgrades = upgrades.value.filter((id) =>
                    id.startsWith("black-panther-upgrade-"),
                );
                if (!bpUpgrades.length) {
                    pushLog("没有黑豹升级可触发", "info");
                    break;
                }
                pushLog(`瓦坎达万岁！：依次结算 ${bpUpgrades.length} 张黑豹升级`, "good");
                // 卡面：以任意顺序结算（由玩家选择结算顺序；最后结算的异能数值翻倍）
                const remaining = [...bpUpgrades];
                while (remaining.length && result.value === null) {
                    const key = gateTarget({
                        eyebrow: "瓦坎达万岁！",
                        title: "选择下一张要结算的黑豹升级",
                        hint: `剩余 ${remaining.length} 张。最后结算的那张升级的特殊异能会按其“最后步骤”数值结算。`,
                        options: remaining.map((id) => ({
                            key: id,
                            kind: "main",
                            label: `升级【${cardOf(id)?.name ?? id}】`,
                            detail:
                                remaining.length === 1
                                    ? "本次流程的最后步骤（强化）"
                                    : "提前结算",
                            cardId: id,
                        })),
                    });
                    const pick = remaining.find((id) => id === key) ?? remaining[0]!;
                    remaining.splice(remaining.indexOf(pick), 1);
                    const last = remaining.length === 0;
                    if (pick.endsWith("-energy-daggers")) {
                        // 对反派和与你交战的每个敌人造成 1 点伤害（最后步骤改为 2 点）
                        const n = last ? 2 : 1;
                        pushLog(`能量匕首：对反派和每个敌人造成 ${n} 点伤害`, "good");
                        damageVillain(n);
                        for (const m of [...minions.value]) {
                            if (result.value !== null) break;
                            if (minions.value.some((x) => x.uid === m.uid)) {
                                damageMinion(m, n, pick);
                            }
                        }
                    } else if (pick.endsWith("-panther-claws")) {
                        const n = last ? 4 : 2;
                        const key = askEnemyTarget(`造成 ${n} 点伤害`, `伤害 ${n}`);
                        if (!key) continue;
                        pushLog(
                            `黑豹之爪：对【${targetNameByKey(key)}】造成 ${n} 点伤害`,
                            "good",
                        );
                        if (key === "villain") {
                            damageVillain(n);
                        } else {
                            const m = minions.value.find((x) => x.uid === key);
                            if (m) damageMinion(m, n, pick);
                        }
                    } else if (pick.endsWith("-tactical-genius")) {
                        const n = last ? 2 : 1;
                        const key = askSchemeTarget(
                            `移除 ${n} 点威胁`,
                            false,
                            undefined,
                            `化解 ${n}`,
                        );
                        if (!key) continue;
                        pushLog(
                            `战术天才：移除【${targetNameByKey(key)}】${n} 点威胁`,
                            "good",
                        );
                        removeThreatByKey(key, n);
                    } else if (pick.endsWith("-vibranium-suit")) {
                        const n = last ? 2 : 1;
                        const key = askEnemyTarget(`转移至多 ${n} 点伤害`, `转移 ${n}`);
                        if (!key) continue;
                        const before = hp.value;
                        hp.value = heal(hp.value, maxHp.value, n);
                        const moved = hp.value - before;
                        if (moved > 0) {
                            pushLog(
                                `振金战服：将 ${moved} 点伤害转移给【${targetNameByKey(key)}】`,
                                "good",
                            );
                            if (key === "villain") {
                                damageVillain(moved);
                            } else {
                                const m = minions.value.find((x) => x.uid === key);
                                if (m) damageMinion(m, moved, pick);
                            }
                        } else {
                            pushLog("振金战服：英雄没有伤害可转移", "info");
                        }
                    }
                }
                break;
            }
            default:
                applyExpansionEffect(effect);
                break;
        }
    }

    /* ---------------------------------------------------------- 开局 */

    function isPauseSignal(e: unknown): boolean {
        return (
            e === REVEAL_PAUSE ||
            e === DEFENSE_PAUSE ||
            e === TARGET_PAUSE ||
            e === REVIVE_PAY_PAUSE ||
            e === TOP_PICK_PAUSE
        );
    }

    /**
     * 新开一局。开局场景设置也可能触发需要玩家选择的闸门（如克劳「防御网络」
     * 翻开时遇到珍妮佛·沃尔特斯的打断），此时拦截暂停信号：玩家做出选择后，
     * 沿用同一随机种子与已记录的选择完整重跑开局。
     */
    function newGame(
        heroKey: string,
        villainKey: string,
        modularKey = "",
        expertMode = false,
        fixedSeed?: number,
    ) {
        const setup = findHeroSetup(heroKey);
        const vSetup = findVillainSetup(villainKey);
        if (!setup || !vSetup) return;
        if (!cardOf(setup.heroId) || !cardOf(vSetup.villainId)) return;
        const resolvedSeed = fixedSeed ?? Math.floor(Math.random() * 1e9);
        let resumed = false;
        let confirmedReveals = 0;
        const attempt = () => {
            try {
                runNewGame(
                    heroKey,
                    villainKey,
                    modularKey,
                    expertMode,
                    resolvedSeed,
                    resumed,
                    confirmedReveals,
                );
                pausedResume = null;
                pausedAbort = null;
            } catch (e) {
                if (!isPauseSignal(e)) throw e;
                confirmedReveals = revealSeen;
                resumed = true;
                pausedResume = () => {
                    pausedResume = null;
                    attempt();
                };
                pausedAbort = () => {
                    pausedResume = null;
                    pausedAbort = null;
                    reset();
                };
            }
        };
        attempt();
    }

    function runNewGame(
        heroKey: string,
        villainKey: string,
        modularKey: string,
        expertMode: boolean,
        resolvedSeed: number,
        keepGateChoices: boolean,
        skipReveals: number,
    ) {
        const setup = findHeroSetup(heroKey);
        const vSetup = findVillainSetup(villainKey);
        if (!setup || !vSetup) return;
        const hero = cardOf(setup.heroId);
        const villain = cardOf(vSetup.villainId);
        if (!hero || !villain) return;

        seed.value = resolvedSeed;
        rng = makeRng(seed.value);
        uidSeq = 0;

        // 新开一局：清空上一局的回放与存档
        replayMode.value = false;
        replayFrames.value = [];
        replayIndex.value = 0;
        replayLog = [];
        recordedFrames = [];
        lastFrameSig = "";
        undoDepth.value = 0;
        lastRecord.value = null;
        clearSave();

        modularId.value = modularKey;
        expert.value = expertMode;

        heroId.value = setup.heroId;
        alterEgoId.value = setup.alterEgoId;
        // 开局以第二身份（普通身份）登场
        isHero.value = false;
        hp.value = hero.hp ?? 10;
        status.value = [];
        heroExhausted.value = false;
        flipUsed.value = false;

        villainId.value = vSetup.villainId;
        villainMaxHp.value = villain.hp ?? 14;
        villainHp.value = villainMaxHp.value;
        villainStatus.value = [];
        attachments.value = [];
        armorPool.value = 0;
        attachTarget.value = {};

        mainSchemes.value = vSetup.mainSchemes.map((id, i) => ({
            cardId: id,
            uid: `main-${i}`,
            threat: 0,
            maxThreat: vSetup.mainSchemeMax[i] ?? 1,
        }));
        mainSchemeIndex.value = 0;
        sideSchemes.value = [];
        minions.value = [];

        encounterDeck.value = shuffle(
            buildEncounterDeck(vSetup.villainId, modularKey, expertMode),
            rng,
        );
        encounterDiscard.value = [];
        lastRevealed.value = null;
        // 闸门重跑：保留已做的选择，仅重置「已遇到次数」计数
        revealSkip = skipReveals;
        revealSeen = 0;
        defenseSeen = 0;
        targetSeen = 0;
        revivePaySeen = 0;
        topPickSeen = 0;
        if (!keepGateChoices) {
            pausedResume = null;
            pausedAbort = null;
            defenseChoices = [];
            targetChoices = [];
            revivePayChoices = [];
            topPickChoices = [];
        }
        pendingReveal.value = null;
        pendingDefense.value = null;
        pendingTarget.value = null;
        pendingPicks.value = [];
        pickError.value = "";
        pendingRevivePay.value = null;
        pendingTopPick.value = null;
        boostCtx.value = null;

        deck.value = shuffle(setup.deck, rng);
        hand.value = [];
        discard.value = [];
        allies.value = [];
        upgrades.value = [];
        supports.value = [];
        uses.value = {};
        tapped.value = {};
        flags.value = {};
        story.value = {};
        ignite.value = {};
        upgradeTargets.value = {};
        scenarioId.value = findScenarioByVillain(vSetup.villainId)?.id ?? "";
        scenarioState.value = {};
        environments.value = [];
        specialDeck.value = [];
        specialDiscard.value = [];
        brunoStored.value = [];
        quiverArrows.value = [];
        obligations.value = [];
        acceleration.value = 0;
        aerialTurn.value = false;
        lastPaid.value = [];
        discount.value = 0;
        pendingResources.value = [];

        result.value = null;
        loseReason.value = "";
        log.value = [];
        round.value = 1;
        phase.value = "ready";
        step.value = "action";

        pushLog(
            `开局：${alterEgoName.value}（第二身份）对战 ${villain.name}${expertMode ? "（专家模式）" : ""
            }`,
            "info",
        );

        // 场景设置
        const set = villain.set;
        if (set === "rhino") {
            attachments.value = [SUIT_ATTACHMENT];
            armorPool.value = 5;
            pushLog("场景设置：犀牛人装甲已附着于犀牛人（可吸收 5 点伤害）", "info");
        } else if (set === "klaw") {
            const idx = encounterDeck.value.indexOf("klaw-side_scheme-defense-network");
            if (idx >= 0) {
                encounterDeck.value.splice(idx, 1);
                pushLog("场景设置：从遭遇牌库查找并翻开【防御网络】", "info");
                putSideSchemeIntoPlay("klaw-side_scheme-defense-network");
                encounterDeck.value = shuffle(encounterDeck.value, rng);
            }
            // 主线密谋 1A「地下交易」翻开时：从遭遇牌库弃牌直到弃掉 1 个爪牙，将其放置进场
            klawDiscardUntilMinion("地下交易翻开时");
        } else if (set === "ultron") {
            pushLog(
                "场景设置：环境【奥创无人机】在场（正面朝下的无人机为 1 密谋 / 1 攻击 / 1 生命）",
                "info",
            );
        }

        // 扩展包开局钩子（英雄设置 + 剧本设置）
        hasHeroPack()?.onSetup?.(expansionCtx());
        hasScenarioHook()?.onSetup?.(expansionCtx());

        // 黑豹第二身份「远见」：开局从牌库找 1 张黑豹升级加入手牌
        if (setup.heroId === BLACK_PANTHER_HERO) {
            const idx = deck.value.findIndex((id) =>
                id.startsWith("black-panther-upgrade-"),
            );
            if (idx >= 0) {
                const [id] = deck.value.splice(idx, 1);
                if (id) {
                    hand.value.push(id);
                    pushLog(`远见：从牌库查找【${cardOf(id)?.name}】加入手牌`, "good");
                }
            }
        }

        drawToHandSize();
        pushLog("第 1 回合：重整阶段", "info");
        pushLog("重整阶段：所有卡牌均已就绪", "good");
        pushLog(`开局抽至手牌上限（${handSize.value} 张）`, "info");
        pushLog(
            `重整阶段：可自选任意数量手牌弃掉并重新抽至上限（${handSize.value} 张），然后进入玩家阶段`,
            "info",
        );
        recordFrame("开局");
    }

    function reset() {
        phase.value = "setup";
        step.value = "action";
        replayMode.value = false;
        replayFrames.value = [];
        replayIndex.value = 0;
        replayLog = [];
        recordedFrames = [];
        lastFrameSig = "";
        undoDepth.value = 0;
        lastRecord.value = null;
        result.value = null;
        loseReason.value = "";
        log.value = [];
        heroId.value = "";
        alterEgoId.value = "";
        isHero.value = false;
        scenarioId.value = "";
        scenarioState.value = {};
        environments.value = [];
        specialDeck.value = [];
        specialDiscard.value = [];
        brunoStored.value = [];
        villainId.value = "";
        modularId.value = "";
        expert.value = false;
        pendingReveal.value = null;
        pausedResume = null;
        pausedAbort = null;
        defenseChoices = [];
        targetChoices = [];
        revivePayChoices = [];
        topPickChoices = [];
        pendingDefense.value = null;
        pendingTarget.value = null;
        pendingPicks.value = [];
        pickError.value = "";
        pendingRevivePay.value = null;
        pendingTopPick.value = null;
        boostCtx.value = null;
        hand.value = [];
        deck.value = [];
        discard.value = [];
        allies.value = [];
        upgrades.value = [];
        supports.value = [];
        sideSchemes.value = [];
        minions.value = [];
        mainSchemes.value = [];
        mainSchemeIndex.value = 0;
        attachments.value = [];
        armorPool.value = 0;
        attachTarget.value = {};
        uses.value = {};
        tapped.value = {};
        flags.value = {};
        story.value = {};
        ignite.value = {};
        upgradeTargets.value = {};
        obligations.value = [];
        acceleration.value = 0;
        aerialTurn.value = false;
        lastPaid.value = [];
        discount.value = 0;
        pendingResources.value = [];
        flipUsed.value = false;
        heroExhausted.value = false;
    }

    /* ---------------------------------------------------------- 出牌 */

    /** 不可打出原因；null 表示可打出 */
    function playBlockReason(id: string): string | null {
        if (phase.value !== "player" || result.value !== null) return "当前不能出牌";
        // 正在选择玩家 / 目标：必须先完成选择（或取消），期间不能出牌
        if (pendingTarget.value) return "正在选择目标，暂不可出牌";
        const inHand = hand.value.includes(id);
        const inQuiver = quiverArrows.value.includes(id);
        const fromDiscard = EVENT_NEEDS[id] === "lockjawInHandOrDiscard" && !inHand && discard.value.includes(id);
        if (!inHand && !inQuiver && !fromDiscard) return "不在手牌中";
        const card = cardOf(id);
        if (!card) return "未知卡牌";
        if (id in REACTIVE_EVENTS)
            return REACTIVE_EVENTS[id]?.startsWith("打断")
                ? "打断牌：触发时弹窗询问是否打出"
                : "响应牌：满足条件时自动打出";
        if (!["event", "ally", "upgrade", "support"].includes(card.kind)) {
            return "这张牌不能从手牌打出";
        }
        // 事件的身份限制（「英雄身份行动」/「第二身份行动」）
        if (card.kind === "event") {
            if (card.text.includes("英雄身份行动") && !isHero.value) {
                return "仅限英雄身份";
            }
            if (card.text.includes("第二身份行动") && isHero.value) {
                return "仅限第二身份";
            }
        }
        if (card.text.includes("仅限英雄身份") && !isHero.value) {
            return "仅限英雄身份";
        }
        if (
            card.text.includes("每位玩家最多1张") &&
            (upgrades.value.includes(id) || supports.value.includes(id))
        ) {
            return "每位玩家最多 1 张";
        }
        if (id === SPIDER_TRACER && !minions.value.length) return "场上没有爪牙";
        if (id === WEBBED_UP && upgrades.value.includes(WEBBED_UP)) {
            return "反派已被蛛网缠身";
        }
        if (EVENT_NEEDS[id] === "arrow") {
            if (!upgrades.value.includes(EX.BOW)) return "需要场上有【鹰眼之弓】";
            if (tapped.value[`u:${EX.BOW}`]) return "【鹰眼之弓】已横置";
        }
        if (EVENT_NEEDS[id] === "lockjawInHandOrDiscard" &&
            !hand.value.includes(id) && !discard.value.includes(id)) {
            return "不在手牌或弃牌堆中";
        }
        if (card.kind === "ally" && allies.value.length >= allyLimit.value) {
            return `盟友已达上限（${allyLimit.value}）`;
        }
        const cost = cardCost(id);
        // 打出的牌不能使用自身支付自己的费用：全部费用需由其他手牌 / 已生成资源支付
        // 支付正义卡时「正义力量」翻倍，故按目标卡逐项计算可用资源
        const available = resourcesAvailableFor(id) - cardValueFor(id, id);
        if (cost > available) {
            return `资源不足（需要 ${cost}，可用 ${available}）`;
        }
        const need = EVENT_NEEDS[id];
        if (need === "affordableAllyInDiscard") {
            const ok = discard.value.some(
                (x) =>
                    cardOf(x)?.kind === "ally" &&
                    (cardOf(x)?.cost ?? 0) <= Math.max(0, available),
            );
            if (!ok) return "弃牌堆里没有可支付费用的盟友";
        } else if (need === "exhaustedAlly") {
            if (!allies.value.some((a) => a.exhausted)) return "没有已横置的盟友";
        } else if (need === "anyCard") {
            if (hand.value.filter((x) => x !== id).length < 1) {
                return "手牌不足（需要额外弃牌）";
            }
        } else if (need === "minion") {
            if (!minions.value.length) return "场上没有爪牙";
        } else if (need === "ignited") {
            const ok = Object.entries(ignite.value).some(
                ([key, n]) => n > 0 && enemyExists(key),
            );
            if (!ok) return "场上没有带点燃标记的敌人";
        } else if (need === "amazonCard") {
            if (!hand.value.some((x) => x !== id && isAmazonCard(x))) {
                return "手牌中没有含亚马逊特性的牌可弃掉";
            }
        } else if (need === "amazonDiscard") {
            if (!discard.value.some((x) => isAmazonCard(x))) {
                return "弃牌堆中没有含亚马逊特性的牌";
            }
        }
        return null;
    }

    function canPlayCard(id: string): boolean {
        return playBlockReason(id) === null;
    }

    function playCard(id: string, payIds?: string[]): boolean {
        const reason = playBlockReason(id);
        if (reason) {
            pushLog(reason, "bad");
            return false;
        }
        const card = cardOf(id);
        if (!card) return false;
        const baseCost = card.cost ?? 0;
        const heroDiscount =
            hasHeroPack()?.costDiscount?.(expansionCtx(), id) ?? 0;
        const towerDiscount = towerDiscountFor(id);
        const totalDiscount = discount.value + heroDiscount + towerDiscount;
        const discountUsed = Math.min(totalDiscount, baseCost);
        const cost = baseCost - discountUsed;
        // 打出的牌不能使用自身支付自己的费用：费用全部由已生成资源 + 其他手牌支付
        // 支付正义卡时「正义力量」翻倍
        const paidOut = payResourcesEx(
            cost,
            id,
            payIds,
            undefined,
            id,
        );
        if (paidOut === null) return false;
        const used = paidOut.used;
        const generatedUsed = paidOut.bonus;
        // 支付所用资源 = 已生成资源 + 弃掉的手牌印刷资源（不含打出的牌自身）
        const paidSum = Math.min(
            cost,
            generatedUsed.length +
            used.reduce((sum, cid) => sum + cardValueFor(cid, id), 0),
        );
        discount.value = 0;
        if (towerDiscount > 0) flags.value.avengersTowerDiscount = false;
        // 实际支付费用的资源计入「支付费用所用资源」
        lastPaid.value = [
            ...generatedUsed,
            ...used.flatMap((cid) => resourceIconsFor(cid, id)),
        ];
        // 从手牌 / 鹰眼箭袋 / 弃牌堆（锁齿狗）移除打出牌
        if (hand.value.includes(id)) removeOneFromHand(id);
        else if (quiverArrows.value.includes(id)) {
            quiverArrows.value = quiverArrows.value.filter((x) => x !== id);
        } else if (EVENT_NEEDS[id] === "lockjawInHandOrDiscard") {
            const di = discard.value.indexOf(id);
            if (di >= 0) discard.value.splice(di, 1);
        }
        sfx("card");

        // 打出攻击 / 化解事件时弹窗询问「变大！ / 缩小」
        eventBonusAttack = 0;
        eventBonusThwart = 0;
        const isAttackEvent = (card.traits ?? []).includes("攻击");
        const isThwartEvent = (card.traits ?? []).includes("化解");
        if (card.kind === "event" && isHero.value) {
            if (
                isAttackEvent &&
                upgrades.value.includes(EX.EMBIGGEN) &&
                !tapped.value[`u:${EX.EMBIGGEN}`] &&
                askInterrupt({
                    eyebrow: "打断",
                    title: "是否发动【变大！】？",
                    hint: `横置【变大！】→【${card.name}】造成的伤害 +2。`,
                    cardId: EX.EMBIGGEN,
                    actionLabel: "横置并 +2 伤害",
                    skipLabel: "不发动",
                })
            ) {
                tapped.value[`u:${EX.EMBIGGEN}`] = true;
                eventBonusAttack = 2;
                pushLog("变大！：本次攻击事件伤害 +2", "good");
            }
            if (
                isThwartEvent &&
                upgrades.value.includes(EX.SHRINK) &&
                !tapped.value[`u:${EX.SHRINK}`] &&
                askInterrupt({
                    eyebrow: "打断",
                    title: "是否发动【缩小】？",
                    hint: `横置【缩小】→【${card.name}】移除的威胁 +2。`,
                    cardId: EX.SHRINK,
                    actionLabel: "横置并 +2 化解",
                    skipLabel: "不发动",
                })
            ) {
                tapped.value[`u:${EX.SHRINK}`] = true;
                eventBonusThwart = 2;
                pushLog("缩小：本次化解事件移除威胁 +2", "good");
            }
        }

        pushLog(
            `打出【${card.name}】${cost > 0
                ? `（费用 ${cost}，${generatedUsed.length
                    ? `已生成资源 ${iconsText(generatedUsed)}`
                    : ""
                }${generatedUsed.length && used.length ? "，" : ""
                }${used.length ? `弃 ${used.length} 张手牌` : ""
                }支付 ${paidSum} 点资源）`
                : "（免费）"
            }${discountUsed > 0 ? `，减免 ${discountUsed}` : ""}`,
            "info",
        );

        if (card.kind === "event") {
            discard.value.push(id);
            currentEventId = id;
            applyEffects(EVENT_EFFECTS[id] ?? []);
            currentEventId = "";
            eventBonusAttack = 0;
            eventBonusThwart = 0;
            if (result.value === null) {
                hasHeroPack()?.onEventPlayed?.(expansionCtx(), id);
            }
        } else if (card.kind === "ally") {
            enterAlly(id, true);
            if (result.value !== null) return true;
            hasHeroPack()?.onAllyPlayed?.(expansionCtx(), id);
            if (id === BLACK_CAT) {
                const milled = millCards(2);
                const gained = milled.filter((x) => hasPrintedResource(x));
                for (const g of gained) {
                    const di = discard.value.indexOf(g);
                    if (di >= 0) discard.value.splice(di, 1);
                    hand.value.push(g);
                }
                pushLog(
                    `黑猫：弃掉牌库顶 2 张牌${gained.length ? `，将其中 ${gained.length} 张印刷有资源的卡牌加入手牌` : ""
                    }`,
                    "info",
                );
            }
        } else if (card.kind === "upgrade") {
            upgrades.value = [...upgrades.value, id];
            const bonus = PASSIVE_BONUS[id];
            if (bonus?.hp) hp.value += bonus.hp;
            if (COUNTER_CARDS[id]) uses.value[id] = COUNTER_CARDS[id] ?? 0;
            if (id === ENERGY_CHANNEL) uses.value[id] = 0;
            if (id === EX.QUINJET) uses.value[id] = 0;
            if (id === SPIDER_TRACER) {
                if (minions.value.length) {
                    const key = askMinionTarget(
                        "选择要附属【蜘蛛追踪器】的爪牙",
                        "附属",
                    );
                    if (key) {
                        upgradeTargets.value = {
                            ...upgradeTargets.value,
                            [SPIDER_TRACER]: key,
                        };
                        pushLog(
                            `【${card.name}】附属到爪牙【${cardOf(minions.value.find((m) => m.uid === key)?.cardId ?? "")?.name ?? "爪牙"}】`,
                            "info",
                        );
                    }
                }
            }
            if (id === ATOMIC_RECONSTRUCTION || id === LASSO_OF_TRUTH) {
                upgradeTargets.value = { ...upgradeTargets.value, [id]: "villain" };
                pushLog(
                    `【${card.name}】附属到 ${villainCard.value?.name ?? "反派"}`,
                    "info",
                );
            }
            pushLog(`【${card.name}】置于场上`, "good");
        } else if (card.kind === "support") {
            supports.value = [...supports.value, id];
            if (COUNTER_CARDS[id]) uses.value[id] = COUNTER_CARDS[id] ?? 0;
            if (id === EX.AVENGERS_TOWER) uses.value[`${id}:limit`] = 1;
            pushLog(`【${card.name}】置于场上`, "good");
        }

        // 半神之体：英雄身份下每回合第一次打出牌时摸 1 张牌
        if (
            result.value === null &&
            isHero.value &&
            upgrades.value.includes(DEMIGOD_PHYSIQUE) &&
            !flags.value.demigodDraw
        ) {
            flags.value.demigodDraw = true;
            pushLog("半神之体：本回合首次打出牌，抽 1 张牌", "good");
            drawCards(1);
        }

        checkEnd();
        return true;
    }

    /* ---------------------------------------------------------- 角色行动 */

    /** 盟友当前攻击值（含幻视等临时加成、复仇者集结！） */
    function allyAttack(uid: string): number {
        const ally = allies.value.find((a) => a.uid === uid);
        if (!ally) return 0;
        let a = (cardOf(ally.cardId)?.attack ?? 0) + (ally.attackBonus ?? 0);
        if (flags.value.avengersAssemble && (cardOf(ally.cardId)?.traits ?? []).includes("复仇者")) a += 1;
        return a;
    }

    /** 盟友当前化解值（含幻视加成、杰茜卡·琼斯支线加成、复仇者集结！） */
    function allyThwart(uid: string): number {
        const ally = allies.value.find((a) => a.uid === uid);
        if (!ally) return 0;
        let t = (cardOf(ally.cardId)?.thwart ?? 0) + (ally.thwartBonus ?? 0);
        if (ally.cardId === JESSICA_JONES) t += sideSchemes.value.length;
        if (flags.value.avengersAssemble && (cardOf(ally.cardId)?.traits ?? []).includes("复仇者")) t += 1;
        return t;
    }

    function allyAttackOf(ally: CharacterState): number {
        return allyAttack(ally.uid);
    }

    function allyThwartOf(ally: CharacterState): number {
        return allyThwart(ally.uid);
    }

    /** 盟友使用基础能力后的反噬伤害 = 卡图「化解 / 攻击」下方星形图标数量（0 = 无图标不受伤） */
    function allySelfDamage(
        cardId: string,
        kind: "attack" | "thwart",
    ): number {
        return cardOf(cardId)?.selfDamage?.[kind] ?? 0;
    }

    /** 结算盟友使用基础能力后的受到反击伤害（若盟友已离场则跳过） */
    function applyAllySelfDamage(
        ally: CharacterState,
        kind: "attack" | "thwart",
    ) {
        if (!allies.value.some((a) => a.uid === ally.uid)) return;
        const amount = allySelfDamage(ally.cardId, kind);
        if (amount > 0) damageAlly(ally, amount, "受到反击");
    }

    function consumeHeroStatus(kind: "stunned" | "confused"): boolean {
        if (!status.value.includes(kind)) return false;
        status.value = status.value.filter((s) => s !== kind);
        return true;
    }

    /** 基础攻击。source = "hero" 或盟友 uid；target = "villain" 或爪牙 uid */
    function attack(source: string, target: string): boolean {
        if (phase.value !== "player" || result.value !== null) return false;
        // 正在选择玩家 / 目标：期间不能进行基础行动
        if (pendingTarget.value) return false;
        let power = 0;
        let actorName = "";
        let ally: CharacterState | null = null;
        let isHeroActor = false;

        if (source === "hero") {
            if (!isHero.value) {
                pushLog("第二身份无法进行基础攻击", "bad");
                return false;
            }
            if (heroExhausted.value) return false;
            if (consumeHeroStatus("stunned")) {
                heroExhausted.value = true;
                pushLog("英雄被击晕，本次攻击无效", "bad");
                return true;
            }
            power = attackStat.value;
            actorName = formName.value;
            isHeroActor = true;
        } else {
            ally = allies.value.find((a) => a.uid === source) ?? null;
            if (!ally || ally.exhausted) return false;
            if (ally.status.includes("stunned")) {
                ally.status = ally.status.filter((s) => s !== "stunned");
                ally.exhausted = true;
                pushLog(`【${cardOf(ally.cardId)?.name}】被击晕，攻击无效`, "bad");
                return true;
            }
            power = allyAttackOf(ally);
            actorName = cardOf(ally.cardId)?.name ?? "盟友";
        }

        let hitMinion: CharacterState | null = null;
        if (target === "villain") {
            const guard = minions.value.find((m) =>
                (cardOf(m.cardId)?.text ?? "").includes("守护"),
            );
            if (guard) {
                pushLog(
                    `【${cardOf(guard.cardId)?.name}】守护着反派，必须先击败它`,
                    "bad",
                );
                return false;
            }
            sfx("attack");
            pushLog(`${actorName} 攻击 ${villainCard.value?.name}（${power} 点）`, "info");
            damageVillain(power);
            if (
                result.value === null &&
                villainHp.value > 0 &&
                minions.value.length >= 0
            ) {
                const ret = villainRetaliate();
                if (ret > 0) {
                    pushLog(`${villainCard.value?.name} 回击 ${ret} 点`, "bad");
                    if (isHeroActor) heroTakesDamage(ret);
                    else if (ally) damageAlly(ally, ret, "受到回击");
                }
            }
        } else {
            const minion = minions.value.find((m) => m.uid === target);
            if (!minion) return false;
            hitMinion = minion;
            sfx("attack");
            pushLog(
                `${actorName} 攻击【${cardOf(minion.cardId)?.name}】（${power} 点）`,
                "info",
            );
            damageMinion(minion, power);
            if (
                result.value === null &&
                minions.value.some((m) => m.uid === minion.uid)
            ) {
                const ret = retaliateOf(cardOf(minion.cardId)?.text ?? "");
                if (ret > 0) {
                    pushLog(`【${cardOf(minion.cardId)?.name}】反击 ${ret} 点`, "bad");
                    if (isHeroActor) heroTakesDamage(ret);
                    else if (ally) damageAlly(ally, ret, "受到反击");
                }
            }
        }

        if (isHeroActor) heroExhausted.value = true;
        else if (ally) ally.exhausted = true;

        if (result.value !== null) return true;

        // 女绿巨人：攻击后的强制响应与响应事件
        if (isHeroActor && heroId.value === SHE_HULK_HERO) {
            if (upgrades.value.includes(SUPERHUMAN_STRENGTH)) {
                const targetStill =
                    target === "villain"
                        ? villainHp.value > 0
                        : !!hitMinion &&
                        minions.value.some((m) => m.uid === hitMinion!.uid);
                if (targetStill) {
                    removeCardFromPlay(SUPERHUMAN_STRENGTH);
                    discard.value.push(SUPERHUMAN_STRENGTH);
                    pushLog("非凡巨力：弃掉并击晕被攻击的敌人", "good");
                    if (target === "villain") addVillainStatus("stunned");
                    else if (hitMinion) addMinionStatus(hitMinion, "stunned");
                }
            }
            if (tryReactive("she-hulk-event-one-two-punch", 1)) {
                heroExhausted.value = false;
                pushLog("一二连击：重整女绿巨人", "good");
            }
        }

        // 绿巨人盟友：攻击后的强制响应（按弃牌顶卡牌的印刷资源图标逐项结算）
        // [物理] 对 1 个敌人造成 2 点伤害；[能量] 对每个角色造成 1 点伤害；[精神] 弃掉绿巨人；[任意] 以上全部
        if (
            ally &&
            ally.cardId === HULK_ALLY &&
            result.value === null &&
            allies.value.some((a) => a.uid === ally!.uid)
        ) {
            const hulkUid = ally.uid;
            const hulkInPlay = () => allies.value.some((a) => a.uid === hulkUid);
            const discardHulk = () => {
                if (!hulkInPlay()) return;
                const idx = allies.value.findIndex((a) => a.uid === hulkUid);
                if (idx >= 0) {
                    const [gone] = allies.value.splice(idx, 1);
                    if (gone) {
                        discard.value.push(gone.cardId);
                        delete uses.value[gone.cardId];
                        pushLog("绿巨人（精神）：弃掉绿巨人", "info");
                    }
                }
            };
            const hitEnemy = () => {
                if (result.value !== null) return;
                // 卡面：对 1 个敌人造成 2 点伤害（由玩家选择反派或爪牙）
                if (!enemyTargetOptions().length) return;
                const key = askEnemyTarget(
                    "绿巨人（物理）：对 1 个敌人造成 2 点伤害",
                    "伤害 2",
                );
                if (!key) return;
                pushLog(
                    `绿巨人（物理）：对【${targetNameByKey(key)}】造成 2 点伤害`,
                    "good",
                );
                damageTargetByKey(key, 2);
            };
            const hitEachCharacter = () => {
                if (result.value !== null) return;
                pushLog("绿巨人（能量）：对每个角色造成 1 点伤害", "bad");
                heroTakesDamage(1);
                for (const a of [...allies.value]) {
                    if (result.value !== null) break;
                    if (allies.value.some((x) => x.uid === a.uid)) {
                        damageAlly(a, 1, "受到 1 点伤害");
                    }
                }
                if (result.value === null) damageVillain(1);
                for (const m of [...minions.value]) {
                    if (result.value !== null) break;
                    if (minions.value.some((x) => x.uid === m.uid)) {
                        damageMinion(m, 1);
                    }
                }
            };
            const milled = millCards(1);
            const topId = milled[0];
            if (topId) {
                // 先给弃掉的牌库顶一个翻开特写（首次遇到暂停，确认后重放本操作）
                gateRevealPause(topId, "hulk");
                const icons = resourceTypesOf(topId);
                pushLog(
                    `绿巨人：弃掉牌库顶【${cardOf(topId)?.name ?? topId}】${icons.length ? `（资源：${iconsText(icons)}）` : "（无印刷资源）"
                    }`,
                    "info",
                );
                for (const icon of icons) {
                    if (result.value !== null) break;
                    if (icon === "physical") hitEnemy();
                    else if (icon === "energy") hitEachCharacter();
                    else if (icon === "mental") discardHulk();
                    else if (icon === "wild") {
                        hitEnemy();
                        hitEachCharacter();
                        discardHulk();
                    }
                }
            }
        }

        // 盟友受到反击：使用基础攻击后，自身受到等同于「攻击」下方星形图标数量的伤害
        if (ally && result.value === null) {
            applyAllySelfDamage(ally, "attack");
        }

        checkEnd();
        return true;
    }

    /** 基础化解。target = "main" 或支线密谋 uid */
    function thwart(source: string, target: string): boolean {
        if (phase.value !== "player" || result.value !== null) return false;
        // 正在选择玩家 / 目标：期间不能进行基础行动
        if (pendingTarget.value) return false;
        if (
            minions.value.some((m) =>
                (cardOf(m.cardId)?.text ?? "").includes("无法化解"),
            )
        ) {
            pushLog("场上有爪牙令你无法化解", "bad");
            return false;
        }
        let power = 0;
        let actorName = "";
        let ally: CharacterState | null = null;
        let isHeroActor = false;

        if (source === "hero") {
            if (!isHero.value) {
                pushLog("第二身份无法进行基础化解", "bad");
                return false;
            }
            if (heroExhausted.value) return false;
            if (consumeHeroStatus("confused")) {
                heroExhausted.value = true;
                pushLog("英雄处于困惑状态，本次化解无效", "bad");
                return true;
            }
            power = thwartStat.value;
            actorName = formName.value;
            isHeroActor = true;
        } else {
            ally = allies.value.find((a) => a.uid === source) ?? null;
            if (!ally || ally.exhausted) return false;
            if (ally.status.includes("confused")) {
                ally.status = ally.status.filter((s) => s !== "confused");
                ally.exhausted = true;
                pushLog(`【${cardOf(ally.cardId)?.name}】处于困惑状态，化解无效`, "bad");
                return true;
            }
            power = allyThwartOf(ally);
            actorName = cardOf(ally.cardId)?.name ?? "盟友";
        }

        if (target === "main") {
            if (!currentMain.value) return false;
            if (!canThwartMain.value) {
                pushLog("主线密谋受保护，无法移除其威胁", "bad");
                return false;
            }
            pushLog(`${actorName} 化解主线密谋（${power} 点）`, "info");
            removeThreatFromMain(power);
        } else {
            const scheme = sideSchemes.value.find((s) => s.uid === target);
            if (!scheme) return false;
            pushLog(
                `${actorName} 化解【${cardOf(scheme.cardId)?.name}】（${power} 点）`,
                "info",
            );
            removeThreatFromSide(scheme, power);
        }
        sfx("resolve");

        if (isHeroActor) heroExhausted.value = true;
        else if (ally) ally.exhausted = true;

        // 超胆侠：化解后由玩家选择对 1 个敌人造成 1 点伤害
        if (ally && ally.cardId === DAREDEVIL && result.value === null) {
            if (enemyTargetOptions().length) {
                const key = askEnemyTarget(
                    "超胆侠化解后：对 1 个敌人造成 1 点伤害",
                    "伤害 1",
                );
                if (key) {
                    pushLog(
                        `超胆侠：对【${targetNameByKey(key)}】造成 1 点伤害`,
                        "good",
                    );
                    damageTargetByKey(key, 1);
                }
            }
        }

        // 盟友受到反击：使用基础化解后，自身受到等同于「化解」下方星形图标数量的伤害
        if (ally && result.value === null) {
            applyAllySelfDamage(ally, "thwart");
        }
        checkEnd();
        return true;
    }

    function doFlip() {
        isHero.value = !isHero.value;
        pushLog(`变换身份 → ${formName.value}（手牌上限 ${handSize.value}）`, "info");
        // 女绿巨人：变换为英雄后由玩家选择对 1 个敌人造成 2 点伤害
        if (isHero.value && heroId.value === SHE_HULK_HERO) {
            if (enemyTargetOptions().length) {
                const key = askEnemyTarget(
                    "女绿巨人响应：对 1 个敌人造成 2 点伤害",
                    "伤害 2",
                );
                if (key) {
                    pushLog(
                        `女绿巨人响应：对【${targetNameByKey(key)}】造成 2 点伤害`,
                        "good",
                    );
                    damageTargetByKey(key, 2);
                }
            }
        }
    }

    /** 变换身份（每轮 1 次） */
    function flipIdentity() {
        if (phase.value !== "player" || result.value !== null) return;
        if (pendingTarget.value) return;
        if (flipUsed.value) {
            pushLog("本轮已经变换过身份", "bad");
            return;
        }
        flipUsed.value = true;
        sfx("card");
        doFlip();
        checkEnd();
    }

    /** 恢复（第二身份行动） */
    function recover() {
        if (phase.value !== "player" || result.value !== null) return;
        if (pendingTarget.value) return;
        if (isHero.value) {
            pushLog("只有第二身份可以恢复", "bad");
            return;
        }
        if (heroExhausted.value) return;
        if (hp.value >= maxHp.value) {
            pushLog("生命值已满", "info");
            return;
        }
        const before = hp.value;
        hp.value = heal(hp.value, maxHp.value, recoverStat.value);
        heroExhausted.value = true;
        sfx("resolve");
        pushLog(
            `${formName.value} 恢复 ${hp.value - before} 点生命（${hp.value}/${maxHp.value}）`,
            "good",
        );
    }

    /* ---------------------------------------------------------- 牌面能力 */

    function tapKeyOf(cardId: string): string {
        return supports.value.includes(cardId) ? `s:${cardId}` : `u:${cardId}`;
    }

    function cardAbilities(cardId: string): AbilityDef[] {
        return CARD_ABILITIES[cardId] ?? [];
    }

    function abilityBlockReason(cardId: string, ability: AbilityDef): string | null {
        if (phase.value !== "player" || result.value !== null) return "当前不能行动";
        if (pendingTarget.value) return "正在选择目标，暂不可行动";
        if (!supports.value.includes(cardId) && !upgrades.value.includes(cardId)) {
            return "不在场上";
        }
        if (ability.exhaustSelf && tapped.value[tapKeyOf(cardId)]) return "已横置";
        if (ability.id === "energy-release" && (uses.value[cardId] ?? 0) <= 0) {
            return "没有能量指示物";
        }
        if (ability.useCounter && (uses.value[cardId] ?? 0) <= 0) return "没有指示物";
        if (ability.form === "hero" && !isHero.value) return "需要英雄身份";
        if (ability.form === "alter_ego" && isHero.value) return "需要第二身份";
        const cost = ability.cost ?? 0;
        if (ability.needHand && hand.value.length === 0) return "手牌不足";
        if (cost > 0 && !canAutoPay(cost, ability.costIcons)) {
            return costShortReason(cost, ability.costIcons);
        }
        if (cardId === EX.AVENGERS_TOWER && ability.id === "tower" && flags.value.avengersTowerDiscount) {
            return "本轮已提供费用减免";
        }
        if (cardId === EX.QUINJET && ability.id === "quinjet") {
            const n = uses.value[EX.QUINJET] ?? 0;
            if (n <= 0) return "没有时间指示物";
            const ok = hand.value.some(
                (id) =>
                    cardOf(id)?.kind === "ally" &&
                    (cardOf(id)?.traits ?? []).includes("复仇者") &&
                    (cardOf(id)?.cost ?? 0) <= n,
            );
            if (!ok || allies.value.length >= allyLimit.value) return "没有可免费放置的复仇者盟友";
        }
        return null;
    }

    function useCardAbility(
        cardId: string,
        abilityId: string,
        payIds?: string[],
    ): boolean {
        const ability = cardAbilities(cardId).find((a) => a.id === abilityId);
        if (!ability) return false;
        const reason = abilityBlockReason(cardId, ability);
        if (reason) {
            pushLog(reason, "bad");
            return false;
        }
        const cost = ability.cost ?? 0;
        if (
            cost > 0 &&
            payResources(cost, undefined, payIds, ability.costIcons) === null
        ) {
            pushLog(costShortReason(cost, ability.costIcons), "bad");
            return false;
        }
        const tapKey = tapKeyOf(cardId);
        if (ability.exhaustSelf) tapped.value[tapKey] = true;
        if (ability.useCounter) {
            uses.value[cardId] = Math.max(0, (uses.value[cardId] ?? 1) - 1);
        }
        const name = cardOf(cardId)?.name ?? "卡牌";
        pushLog(`使用【${name}】：${ability.label}`, "info");
        if (ability.sacrifice) {
            removeCardFromPlay(cardId, true);
            discard.value.push(cardId);
        }
        applyEffects(ability.effects);
        if (
            ability.useCounter &&
            (uses.value[cardId] ?? 0) <= 0 &&
            (supports.value.includes(cardId) || upgrades.value.includes(cardId))
        ) {
            removeCardFromPlay(cardId);
            discard.value.push(cardId);
            delete uses.value[cardId];
            pushLog(`【${name}】指示物耗尽，弃掉`, "info");
        }
        if (ability.sacrifice) delete uses.value[cardId];
        checkEnd();
        return true;
    }

    function useHeroAbility(payIds?: string[]): boolean {
        const ability = heroAbility.value;
        if (!ability) return false;
        const reason = heroAbilityReason.value;
        if (reason) {
            pushLog(reason, "bad");
            return false;
        }
        const cost = ability.cost ?? 0;
        if (
            cost > 0 &&
            payResources(cost, undefined, payIds, ability.costIcons) === null
        ) {
            pushLog(costShortReason(cost, ability.costIcons), "bad");
            return false;
        }
        flags.value.heroAbility = true;
        if (ability.exhaustHero) heroExhausted.value = true;
        sfx("resolve");
        pushLog(`使用能力：${ability.label}`, "info");
        applyEffects(ability.effects);
        checkEnd();
        return true;
    }

    /* ---------------------------------------------------------- 盟友主动能力 */

    function allyAbilities(cardId: string): AbilityDef[] {
        return ALLY_ABILITIES[cardId] ?? [];
    }

    /** 盟友主动能力每轮 1 次的标记键（幻视的「攻击 / 化解」共享同一限制：每轮仅限一次） */
    function allyAbilityFlagKey(uid: string, ability: AbilityDef): string {
        const id = ability.id.startsWith("vision-") ? "vision" : ability.id;
        return `ally:${uid}:${id}`;
    }

    function allyAbilityReason(uid: string, ability: AbilityDef): string | null {
        if (phase.value !== "player" || result.value !== null) return "当前不能行动";
        if (pendingTarget.value) return "正在选择目标，暂不可行动";
        const ally = allies.value.find((a) => a.uid === uid);
        if (!ally) return "盟友不在场";
        if (ability.exhaustSelf && ally.exhausted) return "已横置";
        if (!ability.repeatable && flags.value[allyAbilityFlagKey(uid, ability)]) {
            return "本轮已使用";
        }
        const cost = ability.cost ?? 0;
        if (cost > 0 && !canAutoPay(cost, ability.costIcons)) {
            return costShortReason(cost, ability.costIcons);
        }
        return null;
    }

    function useAllyAbility(
        uid: string,
        abilityId: string,
        payIds?: string[],
    ): boolean {
        const ally = allies.value.find((a) => a.uid === uid);
        if (!ally) return false;
        const ability = allyAbilities(ally.cardId).find((a) => a.id === abilityId);
        if (!ability) return false;
        const reason = allyAbilityReason(uid, ability);
        if (reason) {
            pushLog(reason, "bad");
            return false;
        }
        const cost = ability.cost ?? 0;
        if (
            cost > 0 &&
            payResources(cost, undefined, payIds, ability.costIcons) === null
        ) {
            pushLog(costShortReason(cost, ability.costIcons), "bad");
            return false;
        }
        const name = cardOf(ally.cardId)?.name ?? "盟友";
        sfx("resolve");
        pushLog(`使用【${name}】：${ability.label}`, "info");

        if (ability.id === "vision-attack") {
            ally.attackBonus = (ally.attackBonus ?? 0) + 2;
            pushLog(
                `${name} 本环节攻击 +2（当前 ${allyAttack(uid)}），请选择攻击目标`,
                "good",
            );
        } else if (ability.id === "vision-thwart") {
            ally.thwartBonus = (ally.thwartBonus ?? 0) + 2;
            pushLog(
                `${name} 本环节化解 +2（当前 ${allyThwart(uid)}），请选择化解目标`,
                "good",
            );
        } else if (ability.id === "war-machine") {
            ally.exhausted = true;
            damageAlly(ally, 2, "承受");
            if (result.value === null) {
                pushLog("战争机器：对每个敌人造成 1 点伤害", "good");
                damageVillain(1);
                for (const m of [...minions.value]) {
                    if (result.value !== null) break;
                    if (minions.value.some((x) => x.uid === m.uid)) {
                        damageMinion(m, 1);
                    }
                }
            }
        } else if (ability.id === "hellcat") {
            const idx = allies.value.findIndex((a) => a.uid === uid);
            if (idx >= 0) {
                const [gone] = allies.value.splice(idx, 1);
                if (gone) {
                    delete uses.value[gone.cardId];
                    hand.value.push(gone.cardId);
                    pushLog("地狱猫返回你的手牌", "good");
                }
            }
        } else if (ability.id === "atom-shrink") {
            ally.thwartBonus = (ally.thwartBonus ?? 0) + 2;
            pushLog(`${name} 本回合化解 +2（当前 ${allyThwart(uid)}）`, "good");
        } else {
            if (ability.exhaustSelf) ally.exhausted = true;
            applyEffects(ability.effects);
        }
        flags.value[allyAbilityFlagKey(uid, ability)] = true;
        checkEnd();
        return true;
    }

    /* ---------------------------------------------------------- 附属拆除 */

    /** 某张附属的拆除费用（按卡面资源图标逐张读图设定） */
    function attachmentDismissCost(cardId: string): ResourceCost {
        return ATTACHMENT_DISMISS_COSTS[cardId] ?? ATTACHMENT_DISMISS_COST;
    }

    /** 附属是否可被主动拆除的原因；null 表示可拆除 */
    function attachmentDismissReason(cardId: string): string | null {
        if (!attachments.value.includes(cardId)) return "不在场";
        const card = cardOf(cardId);
        if (!card || !/英雄身份行动/.test(card.text)) return "该附属无法用英雄行动拆除";
        if (phase.value !== "player" || result.value !== null) return "当前不能行动";
        if (!isHero.value) return "需要英雄身份";
        if (heroExhausted.value) return "英雄已横置";
        const req = attachmentDismissCost(cardId);
        if (!canAutoPay(req.amount, req.icons)) {
            return costShortReason(req.amount, req.icons);
        }
        return null;
    }

    /** 拆除反派身上的附属（英雄行动：按卡面图标支付资源并横置英雄） */
    function dismissAttachment(cardId: string, payIds?: string[]): boolean {
        const reason = attachmentDismissReason(cardId);
        if (reason) {
            pushLog(reason, "bad");
            return false;
        }
        const req = attachmentDismissCost(cardId);
        if (payResources(req.amount, undefined, payIds, req.icons) === null)
            return false;
        heroExhausted.value = true;
        attachments.value = attachments.value.filter((id) => id !== cardId);
        if (cardId === SUIT_ATTACHMENT) armorPool.value = 0;
        if (cardId === UPGRADED_DRONES) {
            for (const m of minions.value) {
                if (m.cardId === DRONE_ID) {
                    m.maxHp = Math.max(1, m.maxHp - 1);
                    if (m.hp > m.maxHp) m.hp = m.maxHp;
                }
            }
        }
        if (attachTarget.value[cardId] !== undefined) {
            delete attachTarget.value[cardId];
        }
        encounterDiscard.value.push(cardId);
        pushLog(`拆除附属【${cardOf(cardId)?.name}】`, "good");
        return true;
    }

    /* ---------------------------------------------------------- 重担 */

    function cleanupFlagsForRemoved(cardId: string) {
        delete tapped.value[`u:${cardId}`];
        delete tapped.value[`s:${cardId}`];
        delete uses.value[cardId];
    }

    /** 反派阶段开始：结算置于面前的重担 */
    function resolveObligations() {
        if (!obligations.value.length) return;
        for (const id of [...obligations.value]) {
            if (result.value !== null) break;
            obligations.value = obligations.value.filter((x) => x !== id);
            const card = cardOf(id);
            if (!card) continue;
            // 可以翻至第二身份：若身份就绪，则翻至第二身份并横置以移除
            if (!heroExhausted.value) {
                if (isHero.value) doFlip();
                heroExhausted.value = true;
                pushLog(
                    `重担【${card.name}】：横置 ${alterEgoName.value}，将【${card.name}】从游戏中移除`,
                    "good",
                );
                continue;
            }
            // 身份已横置：承受另一项
            switch (id) {
                case "black-panther-obligation-affairs-of-state": {
                    const idx = upgrades.value.findIndex((u) =>
                        u.startsWith("black-panther-upgrade-"),
                    );
                    if (idx >= 0) {
                        const [u] = upgrades.value.splice(idx, 1);
                        if (u) {
                            cleanupFlagsForRemoved(u);
                            discard.value.push(u);
                            if (hp.value > maxHp.value) hp.value = maxHp.value;
                            pushLog(
                                `重担【${card.name}】：选择弃掉升级【${cardOf(u)?.name}】`,
                                "bad",
                            );
                        }
                    } else {
                        pushLog(
                            `重担【${card.name}】：没有可弃掉的黑豹升级，弃掉本卡牌`,
                            "bad",
                        );
                    }
                    break;
                }
                case "captain-marvel-obligation-family-emergency": {
                    addHeroStatus("stunned");
                    pushLog(`重担【${card.name}】：英雄被击晕`, "bad");
                    break;
                }
                case "iron-man-obligation-business-problems": {
                    for (const u of upgrades.value) {
                        tapped.value[`u:${u}`] = true;
                    }
                    pushLog(`重担【${card.name}】：横置你控制的每个升级`, "bad");
                    break;
                }
                case "captain-america-obligation-man-out-of-time": {
                    const half = Math.floor(hand.value.length / 2);
                    discardRandom(half);
                    pushLog(`重担【${card.name}】：弃掉一半手牌（${half} 张）`, "bad");
                    break;
                }
                case "hawkeye-obligation-criminal-past": {
                    if (upgrades.value.includes(EX.BOW)) {
                        removeCardFromPlay(EX.BOW, true);
                        discard.value.push(EX.BOW);
                        pushLog(`重担【${card.name}】：弃掉【鹰眼之弓】`, "bad");
                    }
                    break;
                }
                case "ms-marvel-obligation-home-by-dawn": {
                    const idx = supports.value.findIndex((sid) =>
                        (cardOf(sid)?.traits ?? []).includes("人物"),
                    );
                    if (idx >= 0) {
                        const [sid] = supports.value.splice(idx, 1);
                        if (sid) {
                            removeCardFromPlay(sid, true);
                            discard.value.push(sid);
                            pushLog(`重担【${card.name}】：弃掉人物支援【${cardOf(sid)?.name ?? sid}】`, "bad");
                        }
                    } else {
                        pushLog(`重担【${card.name}】：没有人物支援，获得涌动`, "bad");
                        surgeFlag = true;
                        revealEncounterCard();
                    }
                    break;
                }
                case "she-hulk-obligation-legal-work": {
                    acceleration.value += 1;
                    pushLog(
                        `重担【${card.name}】：主线密谋获得 1 个加速标记（当前 ${acceleration.value}）`,
                        "bad",
                    );
                    break;
                }
                case "spider-man-obligation-eviction-notice": {
                    discardRandom(1);
                    pushLog(`重担【${card.name}】：随机弃掉 1 张手牌`, "bad");
                    break;
                }
                default:
                    pushLog(`重担【${card.name}】结算后弃掉`, "info");
            }
            discard.value.push(id);
        }
    }

    /* ---------------------------------------------------------- 反派阶段 */

    function endPlayerTurn() {
        if (phase.value !== "player" || result.value !== null) return;
        // 正在选择玩家 / 目标：必须先完成或取消选择
        if (pendingTarget.value) return;
        // 生成但未使用的资源在回合结束时消失
        pendingResources.value = [];
        sfx("resolve");
        beginVillainPhase();
    }

    function beginVillainPhase() {
        phase.value = "villain";
        step.value = "scheme";
        pendingDefense.value = null;

        // 0. 重担
        resolveObligations();
        if (result.value !== null) return;
        hasScenarioHook()?.onVillainPhaseStart?.(expansionCtx());
        if (result.value !== null) return;

        // 加速标记 + 加速图标
        const accel = totalAcceleration.value;
        if (accel > 0) {
            pushLog(`反派环节开始：加速 ${accel} 点，主线密谋威胁 +${accel}`, "bad");
            addThreatToMain(accel, "加速");
            if (result.value !== null) return;
        }

        // 1. 翻开遭遇牌（1 + 凶险图标）
        const hazard = sideSchemes.value.filter((s) =>
            (cardOf(s.cardId)?.text ?? "").includes("凶险图标"),
        ).length;
        const cardsToReveal = 1 + hazard;
        for (let i = 0; i < cardsToReveal; i += 1) {
            if (result.value !== null) return;
            if (i > 0) pushLog(`凶险图标：额外翻开 1 张遭遇牌`, "bad");
            revealEncounterCard();
        }
        if (result.value !== null) return;
        hasScenarioHook()?.onVillainPhaseAfterReveal?.(expansionCtx());
        if (result.value !== null) return;

        // 2. 反派激活：英雄身份 → 攻击；第二身份 → 密谋
        if (isHero.value) {
            // 若需玩家选择防御者，会在内部暂停；选择后重放此流程继续结算
            startVillainAttack();
            if (result.value !== null) return;
        } else {
            villainSchemes();
            if (result.value !== null) return;
        }

        // 3. 爪牙激活（每次攻击同样先由玩家决定是否防御，再翻开增效牌）
        resolveMinionAttacks();
        if (result.value !== null) return;

        // 3.5 反派阶段结束：核能火焰结算点燃标记
        resolveIgniteEndOfVillainPhase();
        if (result.value !== null) return;

        // 4. 新回合
        startNewRound();
    }

    function villainSchemes() {
        const v = villainCard.value;
        if (!v || result.value !== null) return;
        triggerLasso("scheme");
        if (villainStatus.value.includes("confused")) {
            villainStatus.value = villainStatus.value.filter((s) => s !== "confused");
            pushLog(`${v.name} 处于困惑，本次密谋无效`, "good");
            return;
        }
        // 按官方规则：密谋（反派或爪牙在第二身份时的激活）不翻增效牌
        const amount = askEmergency(`${v.name} 密谋`, villainSchemeStat.value);
        if (amount <= 0) {
            pushLog(`${v.name} 的密谋未放置威胁`, "info");
            return;
        }
        pushLog(`${v.name} 进行密谋（${amount} 点）`, "bad");
        addThreatToMain(amount, "反派密谋");
        if (
            result.value === null &&
            attachments.value.includes("ultron-attachment-program-transmitter")
        ) {
            for (const s of [...sideSchemes.value]) {
                addThreatToSide(s, 1, "程序传送器");
            }
        }
        checkEnd();
    }

    function startVillainAttack() {
        const v = villainCard.value;
        if (!v || result.value !== null) return;
        if (villainStatus.value.includes("stunned")) {
            villainStatus.value = villainStatus.value.filter((s) => s !== "stunned");
            pushLog(`${v.name} 被击晕，本次攻击无效`, "good");
            return;
        }
        if (villainWouldAttack()) return;
        triggerLasso("attack");
        // 本次反派攻击的增效上下文（等待防御选择期间保留，随存档保存）
        beginBoostCtx("villainAttack", `${v.name} 攻击`);
        triggerSpiderSense();
        triggerNovaInterrupt("villain", `${v.name} 攻击`);
        // 此刻还没有翻开增效牌：伤害先只按反派的基础攻击值展示
        const baseDmg = villainAttackStat.value;
        pushLog(`${v.name} 发动攻击（${baseDmg} 点）`, "bad");
        // 官方时序：先由玩家决定是否防御（无就绪防御者时等同不防御），之后再翻开增效牌结算
        let choice = "none";
        if (defenders.value.length > 0) {
            choice = gateDefense({ kind: "villain", damage: baseDmg });
        }
        if (choice === "hero") askDefenseInterruptCards(`${v.name} 攻击`);
        resolveVillainAttack(choice, baseDmg + revealVillainAttackBoost());
    }

    function resolveVillainAttack(choice: string, damage: number) {
        sfx("attack");
        let resolved: "hero" | "ally" | "none" = "none";
        let targetAlly: CharacterState | null = null;
        if (choice === "hero" && isHero.value && !heroExhausted.value) {
            resolved = "hero";
        } else if (choice !== "none" && choice !== "hero") {
            const a = allies.value.find((x) => x.uid === choice && !x.exhausted);
            if (a) {
                resolved = "ally";
                targetAlly = a;
            }
        }
        if (boostCtx.value) {
            // 本次反派攻击没有人宣言防御 / 选择不防御
            boostCtx.value.undefended = resolved === "none";
        }

        let dealt = 0;
        let heroWasAttacked = true;

        if (resolved === "hero") {
            heroExhausted.value = true;
            const pierce = [...attachments.value].some((id) =>
                EX.WEAPON_ATTACHMENTS.has(id),
            );
            const defense = (pierce ? 0 : defenseStat.value) + (flags.value.expertDefense ? 3 : 0);
            flags.value.expertDefense = false;
            const reduced = applyAtomicReduction(
                "villain",
                Math.max(0, damage - defense),
            );
            pushLog(
                `${formName.value} 防御：抵消 ${damage - reduced} 点伤害${pierce ? "（穿刺）" : ""}`,
                "info",
            );
            dealt = heroTakesDamage(reduced, { attack: true });
            if (
                dealt > 0 &&
                attachments.value.includes("klaw-attachment-sonic-converter") &&
                addHeroStatus("stunned")
            ) {
                pushLog("音波转换器：英雄被击晕", "bad");
            }
            // 重拳反击：防御后对攻击者造成等同英雄攻击的伤害
            if (result.value === null && tryReactive("core-event-counter-punch", 0)) {
                pushLog(
                    `重拳反击：对 ${villainCard.value?.name} 造成 ${attackStat.value} 点伤害`,
                    "good",
                );
                damageVillain(attackStat.value);
            }
        } else if (resolved === "ally" && targetAlly) {
            heroWasAttacked = false;
            const ally = targetAlly;
            ally.exhausted = true;
            const name = cardOf(ally.cardId)?.name ?? "盟友";
            const before = ally.hp;
            const charge = attachments.value.includes("rhino-attachment-charge");
            const res = dealDamage(ally.hp, ally.status, damage);
            ally.hp = res.hp;
            ally.status = res.status;
            if (res.absorbed) {
                pushLog(`【${name}】的不屈抵消了这次攻击`, "info");
            } else {
                pushLog(
                    `【${name}】防御并承受 ${before - ally.hp} 点伤害（剩余 ${ally.hp}）`,
                    "bad",
                );
                if (before - ally.hp > 0 && boostCtx.value) {
                    boostCtx.value.damagedAllies.push(ally.uid);
                }
                // 冲锋：对盟友造成伤害的超出部分由英雄承受（溢伤）
                if (charge && damage > before) {
                    const excess = damage - before;
                    pushLog(`冲锋：溢伤 ${excess} 点由英雄承受`, "bad");
                    heroTakesDamage(excess);
                }
                // 音波转换器：对被攻击并受到伤害的角色击晕
                if (
                    result.value === null &&
                    attachments.value.includes("klaw-attachment-sonic-converter") &&
                    addMinionStatus(ally, "stunned")
                ) {
                    pushLog(`音波转换器：【${name}】被击晕`, "bad");
                }
            }
            if (ally.hp <= 0) defeatAlly(ally.uid, "villain");
        } else {
            dealt = heroTakesDamage(applyAtomicReduction("villain", damage), {
                attack: true,
            });
            if (
                dealt > 0 &&
                result.value === null &&
                attachments.value.includes("klaw-attachment-sonic-converter") &&
                addHeroStatus("stunned")
            ) {
                pushLog("音波转换器：英雄被击晕", "bad");
            }
        }

        // 冲锋：本次攻击结束后弃掉
        if (
            attachments.value.includes("rhino-attachment-charge") &&
            result.value === null
        ) {
            attachments.value = attachments.value.filter(
                (id) => id !== "rhino-attachment-charge",
            );
            encounterDiscard.value.push("rhino-attachment-charge");
            pushLog("冲锋：本次攻击结束后弃掉", "info");
        }

        if (result.value !== null) {
            finishBoostCtx();
            return;
        }
        if (heroWasAttacked) triggerFlameEnergy("villain");
        afterVillainAttack(dealt, heroWasAttacked);
        finishBoostCtx();
        checkEnd();
    }

    /**
     * 选择防御者：none / hero / 盟友 uid。
     * 记录本次选择后从原操作快照重放：被暂停的结算（翻开增效牌、后续爪牙激活等）会在重放中继续。
     */
    function chooseDefense(choice: string) {
        if (!pendingDefense.value) return;
        const resume = pausedResume;
        if (!resume) {
            // 旧存档兼容：旧版把防御选择独立存成一帧，没有可重放的原操作
            const baseState = captureSnapshot();
            const baseLogLen = log.value.length;
            runRecorded(
                "防御选择",
                legacyDefenseContinuation,
                [choice],
                baseState,
                baseLogLen,
                0,
                [],
            );
            return;
        }
        pausedResume = null;
        defenseChoices.push(choice);
        pendingDefense.value = null;
        resume();
    }

    /** 旧存档兼容：按旧流程结算挂起的防御选择（反派攻击 → 剩余流程） */
    function legacyDefenseContinuation(choice: string) {
        const req = pendingDefense.value;
        pendingDefense.value = null;
        if (!req || result.value !== null) return;
        if ((req.kind ?? "villain") === "villain") {
            if (!boostCtx.value) {
                beginBoostCtx(
                    "villainAttack",
                    `${villainCard.value?.name ?? "反派"} 攻击`,
                );
            }
            const boost = revealVillainAttackBoost();
            resolveVillainAttack(choice, req.damage + boost);
            if (result.value !== null) return;
            resolveMinionAttacks();
            if (result.value !== null) return;
            resolveIgniteEndOfVillainPhase();
            if (result.value !== null) return;
            startNewRound();
            return;
        }
        // 理论上不会出现（新版不会把待防御状态存进存档）：按不防御结算并继续
        const minion = minions.value.find((m) => m.uid === req.uid);
        if (minion) {
            const label = req.label ?? "攻击";
            const owner = `【${cardOf(minion.cardId)?.name ?? "爪牙"}】${label}`;
            withBoost("minionAttack", owner, () => {
                const boost = drawBoosts(owner, 1);
                resolveMinionAttack(minion, label, choice, req.damage + boost, boost);
            });
        }
        if (result.value !== null) return;
        resolveMinionAttacks();
        if (result.value !== null) return;
        resolveIgniteEndOfVillainPhase();
        if (result.value !== null) return;
        startNewRound();
    }

    /**
     * 重整阶段：就绪所有已横置的卡牌（英雄、盟友、升级、支援），
     * 并清除只在单个玩家阶段内有效的临时加成 / 标记。返回本次被重整的卡牌名称。
     */
    function readyAll(): string[] {
        const readied: string[] = [];
        if (heroExhausted.value) {
            readied.push(formName.value);
        }
        heroExhausted.value = false;
        for (const ally of allies.value) {
            if (ally.exhausted) {
                readied.push(cardOf(ally.cardId)?.name ?? "盟友");
            }
            ally.exhausted = false;
            ally.attackBonus = 0;
            ally.thwartBonus = 0;
        }
        for (const id of upgrades.value) {
            if (tapped.value[`u:${id}`]) {
                readied.push(cardOf(id)?.name ?? id);
            }
        }
        for (const id of supports.value) {
            if (tapped.value[`s:${id}`]) {
                readied.push(cardOf(id)?.name ?? id);
            }
        }
        tapped.value = {};
        flags.value = {};
        aerialTurn.value = false;
        discount.value = 0;
        pendingResources.value = [];
        return readied;
    }

    /** 反派阶段结束后进入重整阶段：就绪所有横置卡牌并补满手牌，等待玩家进入玩家阶段 */
    function startNewRound() {
        if (result.value !== null) return;
        // 半神之体：玩家阶段开始时恢复 1 点生命值
        if (upgrades.value.includes(DEMIGOD_PHYSIQUE) && hp.value < maxHp.value) {
            const before = hp.value;
            hp.value = heal(hp.value, maxHp.value, 1);
            pushLog(
                `半神之体：玩家阶段开始时恢复 ${hp.value - before} 点生命（${hp.value}/${maxHp.value}）`,
                "good",
            );
        }
        hasHeroPack()?.onRoundStart?.(expansionCtx());
        if (supports.value.includes(EX.QUINJET)) {
            const n = (uses.value[EX.QUINJET] ?? 0) + 1;
            uses.value[EX.QUINJET] = n;
            pushLog(`昆式战斗机：放置 1 个时间指示物（共 ${n} 个）`, "info");
        }

        // 本轮结束时弃掉仍在场的尼克·弗瑞
        const nickIdx = allies.value.findIndex((a) => a.cardId === NICK_FURY);
        if (nickIdx >= 0) {
            const [a] = allies.value.splice(nickIdx, 1);
            if (a) {
                discard.value.push(a.cardId);
                delete uses.value[a.cardId];
                pushLog("本轮结束：弃掉尼克·弗瑞", "info");
            }
        }
        round.value += 1;
        // 每轮可变换身份 1 次：新回合开始时重置，否则英雄形态后无法再变回第二身份
        flipUsed.value = false;
        pendingDefense.value = null;
        const readied = readyAll();
        phase.value = "ready";
        step.value = "action";
        pushLog(`第 ${round.value} 回合开始：重整阶段`, "info");
        pushLog(
            readied.length
                ? `重整阶段：就绪 ${readied.join("、")}`
                : "重整阶段：所有卡牌均已就绪",
            "good",
        );
        pushLog(
            `重整阶段：可自选任意数量手牌弃掉，然后重新抽至手牌上限（${handSize.value} 张）`,
            "info",
        );
        sfx("resolve");
    }

    /**
     * 重整阶段结束：先把玩家自选弃掉的手牌（ids）送入弃牌堆，
     * 再重新抽牌至手牌上限，随后进入玩家阶段。
     */
    function finishReadyPhase(ids: string[] = []) {
        if (phase.value !== "ready" || result.value !== null) return false;
        const pickedIds: string[] = [];
        for (const id of ids) {
            if (pickedIds.includes(id)) continue;
            const idx = hand.value.indexOf(id);
            if (idx < 0) continue;
            hand.value.splice(idx, 1);
            discard.value.push(id);
            pickedIds.push(id);
        }
        if (pickedIds.length) {
            pushLog(
                `重整阶段：弃掉 ${pickedIds.length} 张手牌（${pickedIds
                    .map((id) => cardOf(id)?.name ?? id)
                    .join("、")}）`,
                "info",
            );
        }
        const before = hand.value.length;
        drawToHandSize();
        const drawn = hand.value.length - before;
        pushLog(
            drawn > 0
                ? `重整阶段：重新抽 ${drawn} 张（手牌 ${hand.value.length}/${handSize.value}）`
                : `重整阶段：手牌已满（${handSize.value} 张）`,
            "good",
        );
        pushLog("进入玩家阶段", "info");
        phase.value = "player";
        step.value = "action";
        sfx("resolve");
        return true;
    }

    /* ---------------------------------------------------------- 快照 / 存档 / 回放 */

    function captureSnapshot(): MarvelSnapshot {
        return {
            phase: phase.value,
            step: step.value,
            round: round.value,
            seed: seed.value,
            rngState: rng.getState?.() ?? 0,
            uidSeq,
            modularId: modularId.value,
            expert: expert.value,
            result: result.value,
            loseReason: loseReason.value,
            heroId: heroId.value,
            alterEgoId: alterEgoId.value,
            isHero: isHero.value,
            hp: hp.value,
            status: [...status.value],
            heroExhausted: heroExhausted.value,
            flipUsed: flipUsed.value,
            deck: [...deck.value],
            hand: [...hand.value],
            discard: [...discard.value],
            allies: clone(allies.value),
            upgrades: [...upgrades.value],
            supports: [...supports.value],
            uses: clone(uses.value),
            tapped: clone(tapped.value),
            flags: clone(flags.value),
            story: clone(story.value),
            discount: discount.value,
            pendingResources: [...pendingResources.value],
            obligations: [...obligations.value],
            acceleration: acceleration.value,
            aerialTurn: aerialTurn.value,
            lastPaid: [...lastPaid.value],
            villainId: villainId.value,
            villainHp: villainHp.value,
            villainMaxHp: villainMaxHp.value,
            villainStatus: [...villainStatus.value],
            attachments: [...attachments.value],
            armorPool: armorPool.value,
            attachTarget: clone(attachTarget.value),
            mainSchemes: clone(mainSchemes.value),
            mainSchemeIndex: mainSchemeIndex.value,
            sideSchemes: clone(sideSchemes.value),
            minions: clone(minions.value),
            encounterDeck: [...encounterDeck.value],
            encounterDiscard: [...encounterDiscard.value],
            lastRevealed: lastRevealed.value,
            pendingDefense: pendingDefense.value
                ? { ...pendingDefense.value }
                : null,
            boostCtx: boostCtx.value ? clone(boostCtx.value) : null,
            ignite: clone(ignite.value),
            upgradeTargets: clone(upgradeTargets.value),
            scenarioId: scenarioId.value,
            scenarioState: clone(scenarioState.value),
            environments: [...environments.value],
            specialDeck: [...specialDeck.value],
            specialDiscard: [...specialDiscard.value],
            brunoStored: [...brunoStored.value],
            quiverArrows: [...quiverArrows.value],
        };
    }

    function applySnapshot(s: MarvelSnapshot) {
        phase.value = s.phase;
        step.value = s.step;
        round.value = s.round;
        seed.value = s.seed;
        uidSeq = typeof s.uidSeq === "number" ? s.uidSeq : 0;
        rng = makeRng(s.seed ?? 1);
        rng.setState?.(typeof s.rngState === "number" ? s.rngState : s.seed ?? 1);
        modularId.value = s.modularId ?? "";
        expert.value = Boolean(s.expert);
        result.value = s.result ?? null;
        loseReason.value = s.loseReason ?? "";
        heroId.value = s.heroId;
        alterEgoId.value = s.alterEgoId;
        isHero.value = Boolean(s.isHero);
        hp.value = s.hp;
        status.value = [...(s.status ?? [])];
        heroExhausted.value = Boolean(s.heroExhausted);
        flipUsed.value = Boolean(s.flipUsed);
        deck.value = [...(s.deck ?? [])];
        hand.value = [...(s.hand ?? [])];
        discard.value = [...(s.discard ?? [])];
        allies.value = clone(s.allies ?? []);
        upgrades.value = [...(s.upgrades ?? [])];
        supports.value = [...(s.supports ?? [])];
        uses.value = clone(s.uses ?? {});
        tapped.value = clone(s.tapped ?? {});
        flags.value = clone(s.flags ?? {});
        story.value = clone(s.story ?? {});
        discount.value = s.discount ?? 0;
        pendingResources.value = [...(s.pendingResources ?? [])];
        obligations.value = [...(s.obligations ?? [])];
        acceleration.value = s.acceleration ?? 0;
        aerialTurn.value = Boolean(s.aerialTurn);
        lastPaid.value = [...(s.lastPaid ?? [])];
        villainId.value = s.villainId;
        villainHp.value = s.villainHp;
        villainMaxHp.value = s.villainMaxHp;
        villainStatus.value = [...(s.villainStatus ?? [])];
        attachments.value = [...(s.attachments ?? [])];
        armorPool.value = s.armorPool ?? 0;
        attachTarget.value = clone(s.attachTarget ?? {});
        mainSchemes.value = clone(s.mainSchemes ?? []);
        mainSchemeIndex.value = s.mainSchemeIndex ?? 0;
        sideSchemes.value = clone(s.sideSchemes ?? []);
        minions.value = clone(s.minions ?? []);
        encounterDeck.value = [...(s.encounterDeck ?? [])];
        encounterDiscard.value = [...(s.encounterDiscard ?? [])];
        lastRevealed.value = s.lastRevealed ?? null;
        pendingDefense.value = s.pendingDefense
            ? { ...s.pendingDefense }
            : null;
        boostCtx.value = s.boostCtx ? clone(s.boostCtx) : null;
        ignite.value = clone(s.ignite ?? {});
        upgradeTargets.value = clone(s.upgradeTargets ?? {});
        scenarioId.value = s.scenarioId ?? "";
        scenarioState.value = clone(s.scenarioState ?? {});
        environments.value = [...(s.environments ?? [])];
        specialDeck.value = [...(s.specialDeck ?? [])];
        specialDiscard.value = [...(s.specialDiscard ?? [])];
        brunoStored.value = [...(s.brunoStored ?? [])];
        quiverArrows.value = [...(s.quiverArrows ?? [])];
    }

    /** 本局结束：写入对局记录并清掉进行中的存档 */
    function recordResult() {
        if (replayMode.value || !heroId.value || result.value === null) return;
        if (lastRecord.value) return;
        const added = useMarvelRecord().add({
            id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
            time: Date.now(),
            hero: heroName.value || "—",
            villain: villainCard.value?.name ?? "—",
            modular: modularId.value,
            expert: expert.value,
            win: result.value === "win",
            reason: loseReason.value,
            rounds: round.value,
            seed: seed.value,
        });
        lastRecord.value = added;
        clearSave();
    }

    /** 已完成操作（可撤回的检查点）帧数 */
    function realFrameCount(): number {
        let count = 0;
        for (const frame of recordedFrames) if (!frame.synthetic) count += 1;
        return count;
    }

    /** 记录一帧（局面无变化时跳过） */
    function recordFrame(label: string) {
        if (replayMode.value) return;
        if (phase.value === "setup" || !heroId.value) return;
        const state = captureSnapshot();
        const sig = JSON.stringify(state);
        if (sig === lastFrameSig) return;
        lastFrameSig = sig;
        recordedFrames.push({ label, logLen: log.value.length, state });
        undoDepth.value = realFrameCount();
        save();
    }

    /** 记录一次暂停时的中间画面（翻开特写 / 等待选择目标 / 等待选择防御），供回放重现 */
    function recordPauseFrame() {
        if (replayMode.value) return;
        if (phase.value === "setup" || !heroId.value) return;
        const reveal = pendingReveal.value ? { ...pendingReveal.value } : undefined;
        let label = "等待决策";
        if (reveal) {
            const name = cardOf(reveal.cardId)?.name ?? reveal.cardId;
            if (reveal.kind === "boost") label = `翻开增效牌【${name}】`;
            else if (reveal.kind === "hulk") label = `绿巨人：弃掉牌库顶【${name}】`;
            else label = `翻开遭遇牌【${name}】${reveal.surge ? "（涌动）" : ""}`;
        } else if (pendingDefense.value) {
            const req = pendingDefense.value;
            const attacker = req.kind === "minion"
                ? cardOf(minions.value.find((m) => m.uid === req.uid)?.cardId ?? "")?.name ?? "爪牙"
                : villainCard.value?.name ?? "反派";
            label = `等待防御：${attacker} ${req.kind === "minion" ? req.label ?? "攻击" : "攻击"}`;
        } else if (pendingTarget.value) {
            label = pendingTarget.value.title;
        } else if (pendingRevivePay.value) {
            label = "等待支付选择";
        } else if (pendingTopPick.value) {
            label = "查看牌库顶并选择 1 张加入手牌";
        }
        recordedFrames.push({
            label,
            logLen: log.value.length,
            state: captureSnapshot(),
            synthetic: true,
            ...(reveal ? { reveal } : {}),
        });
    }

    /**
     * 撤回上一步操作：回到上一帧快照并截断日志。
     * 暂停中的决策（翻牌 / 防御 / 目标 / 支付）、回放模式、对局结束后不可撤回。
     */
    function undo(): boolean {
        if (!canUndo.value) return false;
        if (realFrameCount() <= 1) return false;
        // 先移除最近一步完成的操作帧，再清掉它附带的暂停中间帧（翻开 / 选择目标等）
        let removed = recordedFrames.pop();
        while (removed?.synthetic) removed = recordedFrames.pop();
        while (
            recordedFrames.length &&
            recordedFrames[recordedFrames.length - 1]!.synthetic
        ) {
            recordedFrames.pop();
        }
        const prev = recordedFrames[recordedFrames.length - 1];
        if (!prev) return false;
        pausedResume = null;
        pausedAbort = null;
        pendingReveal.value = null;
        pendingDefense.value = null;
        pendingTarget.value = null;
        pendingPicks.value = [];
        pickError.value = "";
        pendingRevivePay.value = null;
        pendingTopPick.value = null;
        defenseChoices = [];
        targetChoices = [];
        revivePayChoices = [];
        topPickChoices = [];
        applySnapshot(prev.state);
        log.value = log.value.slice(0, prev.logLen);
        lastFrameSig = JSON.stringify(prev.state);
        undoDepth.value = realFrameCount();
        undoNonce.value += 1;
        pushLog(`撤回：${removed?.label ?? "上一步操作"}`, "info");
        save();
        return true;
    }

    /** 自动存档：把当前局面写入本地，退出后可在选人页继续 */
    function save() {
        if (replayMode.value) return;
        if (phase.value === "setup" || !heroId.value) return;
        if (result.value !== null) return;
        try {
            if (typeof localStorage === "undefined") return;
            const savedAt = Date.now();
            localStorage.setItem(
                SAVE_KEY,
                JSON.stringify({
                    version: SAVE_VERSION,
                    savedAt,
                    state: captureSnapshot(),
                    log: clone(log.value),
                }),
            );
            saveMeta.value = { savedAt };
        } catch {
            /* 忽略存储配额等异常 */
        }
    }

    function hasSave(): boolean {
        return saveMeta.value !== null;
    }

    function clearSave() {
        try {
            if (typeof localStorage !== "undefined") {
                localStorage.removeItem(SAVE_KEY);
            }
        } catch {
            /* 忽略 */
        }
        saveMeta.value = null;
    }

    /** 读取存档继续对局 */
    function load(): boolean {
        try {
            if (typeof localStorage === "undefined") return false;
            const raw = localStorage.getItem(SAVE_KEY);
            if (!raw) return false;
            const data = JSON.parse(raw);
            if (
                data?.version !== SAVE_VERSION ||
                !data.state ||
                !data.state.heroId ||
                // 旧存档的英雄身份卡已移除（火风暴 / 神奇女侠）时不再允许继续
                !findHeroSetup(data.state.heroId) ||
                !cardOf(data.state.alterEgoId)
            ) {
                return false;
            }
            replayMode.value = false;
            replayFrames.value = [];
            replayIndex.value = 0;
            replayLog = [];
            lastRecord.value = null;
            applySnapshot(data.state as MarvelSnapshot);
            log.value = Array.isArray(data.log)
                ? clone(data.log as LogEntry[])
                : [];
            pushLog("读取存档，继续上次的对局", "info");
            const state = captureSnapshot();
            recordedFrames = [
                { label: "读取存档", logLen: log.value.length, state },
            ];
            lastFrameSig = JSON.stringify(state);
            undoDepth.value = realFrameCount();
            save();
            return true;
        } catch {
            return false;
        }
    }

    /** 导出本局回放（每一步的完整快照 + 日志） */
    function exportReplay(): MarvelReplay | null {
        if (!heroId.value || recordedFrames.length === 0) return null;
        return {
            version: 1,
            heroId: heroId.value,
            villainId: villainId.value,
            modularId: modularId.value,
            expert: expert.value,
            log: clone(log.value),
            frames: recordedFrames.map((f) => ({
                label: f.label,
                logLen: f.logLen,
                state: f.state,
                ...(f.synthetic ? { synthetic: true } : {}),
                ...(f.reveal ? { reveal: { ...f.reveal } } : {}),
            })),
        };
    }

    /** 结算弹窗：把本局回放写入刚才那条对局记录 */
    function saveReplayToLastRecord(): boolean {
        const target = lastRecord.value;
        if (!target) return false;
        const replay = exportReplay();
        if (!replay || replay.frames.length === 0) return false;
        target.replay = replay;
        return true;
    }

    /** 进入回放：直接读取已保存的快照帧 */
    function startReplay(replay: MarvelReplay): boolean {
        if (
            !replay ||
            replay.version !== 1 ||
            !Array.isArray(replay.frames) ||
            replay.frames.length === 0
        ) {
            return false;
        }
        replayMode.value = true;
        replayLog = Array.isArray(replay.log) ? replay.log : [];
        replayFrames.value = replay.frames.map((f) =>
            markRaw({
                label: f.label,
                logLen: f.logLen,
                state: f.state,
                ...(f.synthetic ? { synthetic: true } : {}),
                ...(f.reveal ? { reveal: { ...f.reveal } } : {}),
            }),
        );
        replayIndex.value = 0;
        showReplayFrame(0);
        return true;
    }

    function showReplayFrame(index: number) {
        const frames = replayFrames.value;
        if (!frames.length) return;
        const i = Math.max(0, Math.min(index, frames.length - 1));
        replayIndex.value = i;
        const frame = frames[i]!;
        applySnapshot(frame.state);
        log.value = replayLog
            .slice(0, Math.max(0, Math.min(frame.logLen, replayLog.length)))
            .map((entry) => ({ ...entry }));
        // 回放时把翻开特写重新弹出来；其他帧清掉弹层
        pendingReveal.value = frame.reveal ? { ...frame.reveal } : null;
        pendingDefense.value = null;
        pendingTarget.value = null;
        pendingPicks.value = [];
        pickError.value = "";
        pendingRevivePay.value = null;
        pendingTopPick.value = null;
    }

    function exitReplay() {
        replayMode.value = false;
        replayFrames.value = [];
        replayIndex.value = 0;
        replayLog = [];
        reset();
    }

    /* ---------------------------------------------------------- 翻开卡牌 / 防御选择暂停 */

    /** 翻开遭遇牌时抛出，用于暂停并弹出大图确认 */
    const REVEAL_PAUSE = Symbol("reveal-pause");
    /** 需要玩家选择防御者时抛出，用于暂停并弹出防御选择 */
    const DEFENSE_PAUSE = Symbol("defense-pause");
    /** 需要玩家选择攻击 / 化解目标时抛出，用于暂停并弹出目标选择 */
    const TARGET_PAUSE = Symbol("target-pause");
    /** 需要玩家手动挑选资源支付费用时抛出，用于暂停并弹出支付弹窗 */
    const REVIVE_PAY_PAUSE = Symbol("revive-pay-pause");
    /** 需要玩家从牌库顶若干张中选择 1 张加入手牌时抛出，用于暂停并弹出选牌弹层 */
    const TOP_PICK_PAUSE = Symbol("top-pick-pause");
    /** 本次重放中已确认、无需再次暂停的翻开次数 */
    let revealSkip = 0;
    /** 本次尝试已经遇到的翻开次数（含被跳过的） */
    let revealSeen = 0;
    /** 本次尝试已经遇到的防御选择次数（含已记录的） */
    let defenseSeen = 0;
    /** 本次操作中玩家已做出的防御选择（按遇到顺序），重放时按序消费 */
    let defenseChoices: string[] = [];
    /** 本次尝试已经遇到的目标选择次数（含已记录的） */
    let targetSeen = 0;
    /** 本次操作中玩家已选择的目标（按遇到顺序），重放时按序消费 */
    let targetChoices: string[] = [];
    /** 本次尝试已经遇到的手动支付次数（含已记录的） */
    let revivePaySeen = 0;
    /** 本次操作中玩家已确认的支付选择（每次一项：手牌 id / @gen:i 列表），重放时按序消费 */
    let revivePayChoices: string[][] = [];
    /** 本次尝试已经遇到牌库顶选牌次数（含已记录的） */
    let topPickSeen = 0;
    /** 本次操作中玩家已选择的牌库顶卡牌下标（0 起，按遇到顺序），重放时按序消费 */
    let topPickChoices: number[] = [];
    /** 暂停中的操作续跑函数（确认 / 选择防御后恢复快照并重放） */
    let pausedResume: (() => void) | null = null;
    /** 放弃当前暂停中的操作（回滚到操作前快照） */
    let pausedAbort: (() => void) | null = null;

    /**
     * 遭遇牌翻开前的闸门：首次遇到时弹出大图并抛出暂停，
     * 玩家确认后从操作开始快照重放，前 N 次翻开直接放行。
     */
    function gateRevealPause(
        cardId: string,
        kind: RevealKind = "encounter",
        owner?: string,
        surge?: boolean,
    ) {
        revealSeen += 1;
        if (revealSkip > 0) {
            revealSkip -= 1;
            return;
        }
        pendingReveal.value = surge
            ? { cardId, kind, owner, surge: true }
            : { cardId, kind, owner };
        throw REVEAL_PAUSE;
    }

    /**
     * 攻击结算前的防御选择闸门：重放时按序返回已记录的选择；
     * 首次遇到时弹出防御选择并抛出暂停，玩家选定后从操作开始快照重放。
     */
    function gateDefense(req: PendingDefense): string {
        const idx = defenseSeen;
        defenseSeen += 1;
        if (idx < defenseChoices.length) return defenseChoices[idx]!;
        pendingDefense.value = { ...req };
        throw DEFENSE_PAUSE;
    }

    /**
     * 攻击 / 化解目标选择闸门：重放时按序返回已记录的目标；
     * 首次遇到时弹出目标选择并抛出暂停，玩家选定后从操作开始快照重放。
     */
    function gateTarget(req: TargetRequest): string {
        const idx = targetSeen;
        targetSeen += 1;
        if (idx < targetChoices.length) return targetChoices[idx]!;
        pendingTarget.value = req;
        throw TARGET_PAUSE;
    }

    /**
     * 多选目标闸门（牌桌点选任意数量目标后确认）：
     * 重放时按序返回已记录的选择列表（以 "|" 连接）；首次遇到时高亮可选目标并暂停等待玩家挑选。
     */
    function gateMultiTarget(req: TargetRequest): string[] {
        const idx = targetSeen;
        targetSeen += 1;
        if (idx < targetChoices.length) {
            const raw = targetChoices[idx] ?? "";
            return raw ? raw.split("|").filter(Boolean) : [];
        }
        pendingPicks.value = [];
        pickError.value = "";
        pendingTarget.value = { ...req, multi: true };
        throw TARGET_PAUSE;
    }

    /** 多选模式：点击牌桌 / 手牌目标切换选中状态 */
    function togglePick(key: string) {
        const req = pendingTarget.value;
        if (!req?.multi) return;
        const opt = req.options.find((o) => o.key === key);
        if (!opt || opt.disabled) return;
        pickError.value = "";
        pendingPicks.value = pendingPicks.value.includes(key)
            ? pendingPicks.value.filter((k) => k !== key)
            : [...pendingPicks.value, key];
    }

    /** 多选模式：确认当前选择（校验后记录选择并重放当前操作） */
    function confirmMultiPick(): boolean {
        const req = pendingTarget.value;
        const resume = pausedResume;
        if (!req?.multi || !resume) return false;
        const picks = pendingPicks.value.filter((k) =>
            req.options.some((o) => o.key === k && !o.disabled),
        );
        if (req.minDistinctTypes && req.minDistinctTypes > 0) {
            const types = new Set<ResourceType>(pendingResources.value);
            for (const id of picks) for (const t of resourceTypesOf(id)) types.add(t);
            if (types.size < req.minDistinctTypes) {
                pickError.value = `需包含至少 ${req.minDistinctTypes} 种不同类型的资源（当前已选 ${types.size} 种）`;
                return false;
            }
        }
        pausedResume = null;
        pendingTarget.value = null;
        pendingPicks.value = [];
        pickError.value = "";
        targetChoices.push(picks.join("|"));
        resume();
        return true;
    }

    /** 玩家在目标选择弹窗中点选目标：记录选择后重放当前操作 */
    function chooseTarget(key: string) {
        const req = pendingTarget.value;
        const resume = pausedResume;
        if (!req || !resume) return;
        const opt = req.options.find((x) => x.key === key);
        if (!opt || opt.disabled) return;
        pausedResume = null;
        pendingTarget.value = null;
        targetChoices.push(key);
        resume();
    }

    /** 取消目标选择：放弃当前操作并回滚到操作前状态（仅允许取消的弹窗生效） */
    function cancelTarget(): boolean {
        const req = pendingTarget.value;
        const abort = pausedAbort;
        if (!req?.cancellable || !abort) return false;
        pendingTarget.value = null;
        pendingPicks.value = [];
        pickError.value = "";
        abort();
        return true;
    }

    /**
     * 牌库顶选牌闸门（如钢铁侠第二身份「未来学家」）：
     * 重放时按序返回已记录的下标；首次遇到时弹出选牌弹层并抛出暂停，
     * 玩家选定后从操作前快照重放。
     */
    function gateTopPick(cards: string[]): number {
        const idx = topPickSeen;
        topPickSeen += 1;
        if (idx < topPickChoices.length) return topPickChoices[idx]!;
        pendingTopPick.value = { cards: [...cards] };
        throw TOP_PICK_PAUSE;
    }

    /** 玩家从牌库顶若干张牌中选择 1 张加入手牌：记录选择后重放当前操作 */
    function chooseTopPick(index: number) {
        const req = pendingTopPick.value;
        const resume = pausedResume;
        if (!req || !resume) return;
        if (!Number.isInteger(index) || index < 0 || index >= req.cards.length)
            return;
        pausedResume = null;
        pendingTopPick.value = null;
        topPickChoices.push(index);
        resume();
    }

    /**
     * 手动支付闸门（紧急联络支付弃牌堆盟友的印刷费用）：
     * 重放时按序返回已记录的支付选择；首次遇到时弹出支付弹窗并抛出暂停，
     * 玩家挑选资源并确认后从操作前快照重放。
     */
    function gateRevivePay(req: RevivePayRequest): string[] {
        const idx = revivePaySeen;
        revivePaySeen += 1;
        if (idx < revivePayChoices.length) return revivePayChoices[idx]!;
        pendingRevivePay.value = req;
        throw REVIVE_PAY_PAUSE;
    }

    /** 玩家挑选完支付资源并确认：记录支付选择后重放当前操作 */
    function confirmRevivePay(chosen: string[]): boolean {
        const req = pendingRevivePay.value;
        const resume = pausedResume;
        if (!req || !resume) return false;
        pausedResume = null;
        pendingRevivePay.value = null;
        revivePayChoices.push([...chosen]);
        resume();
        return true;
    }

    /** 放弃本次支付：回滚到操作前状态（紧急联络不生效、资源不被消耗） */
    function cancelRevivePay(): boolean {
        const abort = pausedAbort;
        if (!pendingRevivePay.value || !abort) return false;
        abort();
        return true;
    }

    /** 确认当前翻开的遭遇牌：恢复操作前快照并继续结算（含后续翻牌）；回放时推进到下一帧 */
    function confirmReveal() {
        if (!pendingReveal.value) return;
        if (replayMode.value) {
            const next = replayIndex.value + 1;
            if (next < replayFrames.value.length) showReplayFrame(next);
            else pendingReveal.value = null;
            return;
        }
        if (!pausedResume) return;
        const resume = pausedResume;
        pausedResume = null;
        pendingReveal.value = null;
        resume();
    }

    /** 执行玩家操作并从操作前快照核对/重放；遇到翻牌 / 防御选择则暂停等待玩家响应 */
    function runRecorded<A extends unknown[], R>(
        text: string,
        fn: (...args: A) => R,
        args: A,
        baseState: MarvelSnapshot,
        baseLogLen: number,
        skipReveals: number,
        choices: string[],
        targetPicks: string[] = [],
        revivePayPicks: string[][] = [],
        timelineBase?: number,
        topPickPicks: number[] = [],
    ): R {
        revealSkip = skipReveals;
        revealSeen = 0;
        defenseSeen = 0;
        defenseChoices = choices;
        targetSeen = 0;
        targetChoices = targetPicks;
        revivePaySeen = 0;
        revivePayChoices = revivePayPicks;
        topPickSeen = 0;
        topPickChoices = topPickPicks;
        const frameBase = timelineBase ?? recordedFrames.length;
        try {
            const out = fn(...args);
            pausedResume = null;
            pausedAbort = null;
            if (out !== false) recordFrame(text);
            return out;
        } catch (e) {
            if (
                e !== REVEAL_PAUSE &&
                e !== DEFENSE_PAUSE &&
                e !== TARGET_PAUSE &&
                e !== REVIVE_PAY_PAUSE &&
                e !== TOP_PICK_PAUSE
            )
                throw e;
            const confirmed = revealSeen;
            const decisions = defenseChoices;
            const targetDecisions = targetChoices;
            const reviveDecisions = revivePayChoices;
            const topPickDecisions = topPickChoices;
            // 记下暂停时的中间画面，回放时能重现敌人阶段的翻牌 / 选择
            recordPauseFrame();
            pausedResume = () => {
                applySnapshot(baseState);
                log.value = log.value.slice(0, baseLogLen);
                runRecorded(
                    text,
                    fn,
                    args,
                    baseState,
                    baseLogLen,
                    confirmed,
                    decisions,
                    targetDecisions,
                    reviveDecisions,
                    frameBase,
                    topPickDecisions,
                );
            };
            pausedAbort = () => {
                applySnapshot(baseState);
                log.value = log.value.slice(0, baseLogLen);
                // 放弃本次操作：把已记下的暂停中间帧一并撤回
                if (recordedFrames.length > frameBase) {
                    recordedFrames.length = frameBase;
                }
                undoDepth.value = realFrameCount();
                pausedResume = null;
                pausedAbort = null;
                pendingReveal.value = null;
                pendingDefense.value = null;
                pendingTarget.value = null;
                pendingPicks.value = [];
                pickError.value = "";
                pendingRevivePay.value = null;
                pendingTopPick.value = null;
            };
            // 动作将在玩家确认 / 选择防御后继续；对界面先按成功处理，避免弹窗/选中态卡住
            return true as unknown as R;
        }
    }

    /** 包装玩家操作：成功执行后记录一帧回放并自动存档 */
    function withRecord<A extends unknown[], R>(
        label: (...args: A) => string,
        fn: (...args: A) => R,
    ): (...args: A) => R {
        return (...args: A): R => {
            const text = label(...args);
            return runRecorded(
                text,
                fn,
                args,
                captureSnapshot(),
                log.value.length,
                0,
                [],
            );
        };
    }

    /* ---------------------------------------------------------- 导出 */

    return {
        // 对局状态
        phase,
        step,
        round,
        seed,
        result,
        loseReason,
        log,
        modularId,
        expert,
        // 英雄
        heroId,
        alterEgoId,
        isHero,
        hp,
        status,
        heroExhausted,
        flipUsed,
        deck,
        hand,
        discard,
        allies,
        upgrades,
        supports,
        uses,
        tapped,
        flags,
        discount,
        pendingResources,
        obligations,
        acceleration,
        aerialTurn,
        ignite,
        igniteCapOf,
        upgradeTargets,
        // 扩展剧本状态
        scenarioId,
        scenarioState,
        environments,
        specialDeck,
        specialDiscard,
        brunoStored,
        quiverArrows,
        allyLimit,
        // 反派
        villainId,
        villainHp,
        villainMaxHp,
        villainStatus,
        attachments,
        armorPool,
        mainSchemes,
        mainSchemeIndex,
        sideSchemes,
        minions,
        encounterDeck,
        encounterDiscard,
        lastRevealed,
        pendingReveal,
        pendingDefense,
        pendingTarget,
        pendingPicks,
        pickError,
        pendingRevivePay,
        pendingTopPick,
        // 派生
        heroCard,
        alterEgoCard,
        formCard,
        heroName,
        alterEgoName,
        formName,
        heroSet,
        hasAerial,
        maxHp,
        attackStat,
        thwartStat,
        defenseStat,
        recoverStat,
        handSize,
        villainCard,
        villainAttackStat,
        villainSchemeStat,
        currentMain,
        mainSchemeCard,
        canThwartMain,
        accelIconCount,
        totalAcceleration,
        defenders,
        heroAbility,
        heroAbilityReason,
        resourcesAvailable,
        resourcesAvailableFor,
        // 函数
        cardValue,
        cardValueFor,
        resourceIconsFor,
        resourceTypesOf,
        hasPrintedResource,
        autoPickResources,
        iconsCover,
        canAutoPay,
        attachmentDismissCost,
        cardCost,
        playBlockReason,
        togglePick,
        confirmMultiPick,
        canPlayCard,
        playCard: withRecord(
            (id: string, _payIds?: string[]) =>
                `打出【${cardOf(id)?.name ?? id}】`,
            playCard,
        ),
        attack: withRecord((_source: string, target: string) => {
            if (target === "villain") {
                return `攻击 ${villainCard.value?.name ?? "反派"}`;
            }
            const minion = minions.value.find((m) => m.uid === target);
            return `攻击 ${cardOf(minion?.cardId ?? "")?.name ?? "爪牙"}`;
        }, attack),
        thwart: withRecord((_source: string, target: string) => {
            if (target === "main") return "化解主线密谋";
            const scheme = sideSchemes.value.find((s) => s.uid === target);
            return `化解【${cardOf(scheme?.cardId ?? "")?.name ?? "支线密谋"}】`;
        }, thwart),
        allyAttack,
        allyThwart,
        allySelfDamage,
        flipIdentity: withRecord(() => "变换身份", flipIdentity),
        recover: withRecord(() => "恢复", recover),
        cardAbilities,
        abilityBlockReason,
        useCardAbility: withRecord(
            (cardId: string, abilityId: string, _payIds?: string[]) =>
                `${cardOf(cardId)?.name ?? "卡牌"}：${cardAbilities(cardId).find((a) => a.id === abilityId)
                    ?.label ?? "能力"
                }`,
            useCardAbility,
        ),
        useHeroAbility: withRecord(
            (_payIds?: string[]) => heroAbility.value?.label ?? "英雄能力",
            useHeroAbility,
        ),
        allyAbilities,
        allyAbilityReason,
        useAllyAbility: withRecord(
            (uid: string, abilityId: string, _payIds?: string[]) => {
                const ally = allies.value.find((a) => a.uid === uid);
                const name = cardOf(ally?.cardId ?? "")?.name ?? "盟友";
                const ability = ally
                    ? allyAbilities(ally.cardId).find((a) => a.id === abilityId)
                    : null;
                return `${name}：${ability?.label ?? "能力"}`;
            },
            useAllyAbility,
        ),
        attachmentDismissReason,
        dismissAttachment: withRecord(
            (cardId: string, _payIds?: string[]) =>
                `拆除【${cardOf(cardId)?.name ?? "附属"}】`,
            dismissAttachment,
        ),
        endPlayerTurn: withRecord(() => "结束回合", endPlayerTurn),
        startPlayerPhase: withRecord(
            (ids: string[] = []) =>
                ids.length
                    ? `重整阶段：弃 ${ids.length} 张并进入玩家阶段`
                    : "重整阶段：进入玩家阶段",
            finishReadyPhase,
        ),
        confirmReveal,
        // 与 confirmReveal 一样不单独成帧：记录选择后重放被暂停的原操作
        chooseDefense,
        chooseTarget,
        cancelTarget,
        chooseTopPick,
        confirmRevivePay,
        cancelRevivePay,
        newGame,
        reset,
        // 存档 / 回放
        canUndo,
        undoNonce,
        undo,
        replayMode,
        replayFrames,
        replayIndex,
        lastRecord,
        hasSave,
        saveMeta,
        load,
        clearSave,
        startReplay,
        showReplayFrame,
        exitReplay,
        exportReplay,
        saveReplayToLastRecord,
    };
});
