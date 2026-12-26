/**
 * 《漫威群英传》规则引擎（纯函数）
 *
 * 官方回合结构：
 *  玩家阶段（Player Phase）
 *   1. 出牌（Play cards）：支付资源打出事件/升级/支援/盟友
 *   2. 反击（Counter）：可弃 1 张遭遇牌顶，抵消反派的一次诡计
 *   3. 攻击（Attack）：英雄或盟友攻击反派/爪牙
 *   4. 化解（Thwart）：英雄或盟友化解密谋上的威胁
 *   5. 密谋（Scheme）：反派推进主线密谋（由反派阶段结算）
 *   6. 抽牌（Draw）：抽到手牌上限
 *  反派阶段（Villain Phase）
 *   a. 反派放置威胁到主线密谋（等于其密谋值）
 *   b. 反派攻击（每名玩家一次）
 *   c. 每张遭遇牌结算
 *   d. 爪牙攻击
 */

import type { Aspect, CardDef, ResourceType, StatusKind } from "./types";

/* ------------------------------------------------------------ 随机数 */

/** 可保存 / 恢复内部状态的种子随机函数 */
export type Rng = (() => number) & {
    getState?: () => number;
    setState?: (state: number) => void;
};

/** mulberry32：可复现的种子随机 */
export const makeRng = (seed: number): Rng => {
    let a = seed >>> 0;
    const rng = (() => {
        a += 0x6d2b79f5;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }) as Rng;
    rng.getState = () => a >>> 0;
    rng.setState = (state: number) => {
        a = state >>> 0;
    };
    return rng;
};

export const pick = <T>(list: T[], rng: Rng): T | null =>
    list.length ? list[Math.floor(rng() * list.length)]! : null;

export const shuffle = <T>(list: T[], rng: Rng): T[] => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rng() * (i + 1));
        [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
};

/* ------------------------------------------------------------ 资源 */

/** 资源卡：产生 1 点指定类型资源；万能（wild）可当任意类型 */
export interface ResourcePool {
    energy: number;
    physical: number;
    mental: number;
    wild: number;
}

export const emptyPool = (): ResourcePool => ({
    energy: 0,
    physical: 0,
    mental: 0,
    wild: 0,
});

/** 资源卡对应的属性色（用于「支付某属性卡牌时翻倍」类效果） */
export const ASPECT_RESOURCE: Record<Aspect, ResourceType> = {
    aggression: "physical",
    justice: "mental",
    protection: "energy",
    leadership: "wild",
    basic: "wild",
    hero: "wild",
};

/**
 * 支付费用：优先消耗指定类型的资源，万能资源补足。
 * 返回 null 表示资源不足。
 */
export function payCost(pool: ResourcePool, cost: number): ResourcePool | null {
    if (cost <= 0) return { ...pool };
    const left = { ...pool };
    let need = cost;
    // 先用固定类型（能量 → 物理 → 精神），再动万能
    for (const key of ["energy", "physical", "mental"] as const) {
        const use = Math.min(need, left[key]);
        left[key] -= use;
        need -= use;
        if (need === 0) return left;
    }
    if (left.wild >= need) {
        left.wild -= need;
        return left;
    }
    return null;
}

/* ------------------------------------------------------------ 状态 */

export const STATUS_LABEL: Record<StatusKind, string> = {
    stunned: "击晕",
    confused: "困惑",
    tough: "不屈",
    betrayed: "背叛",
};

/** 状态卡是否在该角色上 */
export const hasStatus = (status: StatusKind[], kind: StatusKind) => status.includes(kind);

/**
 * 消耗状态卡：攻击时若有「击晕」则本次攻击无效并移除；化解时有「困惑」同理。
 * 返回 [是否被阻止, 新状态列表]
 */
export function consumeStatus(
    status: StatusKind[],
    kind: "stunned" | "confused",
): [boolean, StatusKind[]] {
    if (!status.includes(kind)) return [false, status];
    return [true, status.filter((s) => s !== kind)];
}

/* ------------------------------------------------------------ 能力值 */

export interface StatContext {
    /** 角色基础能力值 */
    base: number;
    /** 升级带来的加值 */
    upgradeBonus: number;
    /** 盟友协助（横置盟友时的加值） */
    allyBonus: number;
    /** 状态修正（如「不屈」提供 +2 防御） */
    statusBonus: number;
}

export const totalStat = (ctx: StatContext) =>
    Math.max(0, ctx.base + ctx.upgradeBonus + ctx.allyBonus + ctx.statusBonus);

/* ------------------------------------------------------------ 伤害与治疗 */

/** 造成伤害：先扣「不屈」（完全抵挡一次），再扣生命 */
export function dealDamage(
    hp: number,
    status: StatusKind[],
    amount: number,
): { hp: number; status: StatusKind[]; absorbed: boolean } {
    if (amount <= 0) return { hp, status, absorbed: false };
    if (status.includes("tough")) {
        return { hp, status: status.filter((s) => s !== "tough"), absorbed: true };
    }
    return { hp: Math.max(0, hp - amount), status, absorbed: false };
}

export const heal = (hp: number, maxHp: number, amount: number) =>
    Math.min(maxHp, hp + amount);

/* ------------------------------------------------------------ 威胁 */

/** 放置威胁（超过阈值即失败） */
export const addThreat = (threat: number, maxThreat: number, amount: number) => {
    const next = threat + amount;
    return {
        threat: next,
        defeated: next >= maxThreat,
    };
};

/** 移除威胁（化解） */
export const removeThreat = (threat: number, amount: number) =>
    Math.max(0, threat - amount);

/* ------------------------------------------------------------ 遭遇牌 */

/** 反派激活时的增效判定：翻遭遇牌顶，若为「增效」图标则加值 */
export interface BoostResult {
    card: string | null;
    value: number;
    discarded: string[];
}

/**
 * 结算增效卡（Boost）。
 * 核心包里大部分诡计/爪牙都带增效值，简化为「翻 1 张遭遇牌，取其增效数值」。
 */
export const resolveBoost = (
    deck: string[],
    discard: string[],
    boostOf: (id: string) => number,
    rng: Rng,
): BoostResult => {
    if (!deck.length) return { card: null, value: 0, discarded: [] };
    const [top, ...rest] = deck;
    const id = top ?? null;
    deck.length = 0;
    deck.push(...rest);
    if (id) discard.push(id);
    return { card: id, value: id ? boostOf(id) : 0, discarded: id ? [id] : [] };
};

/* ------------------------------------------------------------ 胜负 */

export interface WinCheck {
    win: boolean;
    lose: boolean;
    reason?: string;
}

/**
 * 胜负判定：
 * - 反派生命归零 → 胜利（主线密谋全部阶段完成）
 * - 主线密谋威胁达到阈值 → 失败
 * - 玩家生命归零 → 失败
 */
export const checkOutcome = (
    villainHp: number,
    mainSchemeThreat: number,
    mainSchemeMax: number,
    playerHp: number,
): WinCheck => {
    if (villainHp <= 0) return { win: true, lose: false };
    if (mainSchemeThreat >= mainSchemeMax)
        return { win: false, lose: true, reason: "主线密谋威胁达到上限，反派完成了计划" };
    if (playerHp <= 0) return { win: false, lose: true, reason: "英雄生命归零" };
    return { win: false, lose: false };
};

/* ------------------------------------------------------------ 手牌上限 */

/** 手牌上限（钢铁侠：每控制一个科技升级 +1，最多 7） */
export const handSizeOf = (base: number, techUpgrades: number, isIronMan: boolean) => {
    if (!isIronMan) return base;
    return Math.min(7, base + techUpgrades);
};

/* ------------------------------------------------------------ 卡牌可用性 */

/** 该卡是否可打出（费用够 + 属性匹配） */
export const canPlay = (card: CardDef, pool: ResourcePool): boolean => {
    const cost = card.cost ?? 0;
    return payCost(pool, cost) !== null;
};
