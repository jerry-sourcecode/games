/**
 * 《漫威群英传》扩展包接入契约（阶段 1 定型；阶段 2 由 store / effects 实现）
 *
 * 分三层：
 *  1. HeroHooks        英雄专属规则：开局设置、打出事件 / 盟友、回合开始、费用修正
 *  2. ExpansionEffect  通用效果原语（声明式，与 effects.ts 的 Effect 共用 applyEffects 分派）
 *  3. ScenarioHooks    剧本专属规则：开局布局、反派阶段钩子、主线推进、环境进场
 *
 * 对局状态见 snapshot.ts（存档 / 回放共用）：
 *  scenarioId / scenarioState / environments / specialDeck / specialDiscard / setAside。
 */

import type { CardKind, PlayerForm, ResourceType, StatusKind } from "./types";

/* ------------------------------------------------------------ 效果原语 */

/** 通用指示物 key（如 "pym" 皮姆粒子、"arrow" 箭矢、"delay" 延时指示物） */
export type CounterKey = string;

/** 效果作用对象 */
export type EffectTarget =
    | "self"
    | "hero"
    | "villain"
    | "enemy"
    | "minion"
    | "ally"
    | "scheme"
    | "mainScheme"
    | "sideScheme"
    | "character";

/** 扩展条件（if 原语用） */
export interface ExpansionCond {
    /** 英雄当前形态 */
    form?: PlayerForm;
    /** 英雄是否处于英雄身份 */
    isHero?: boolean;
    /** 英雄拥有某特性 / 关键词 */
    hasTrait?: string;
    /** 控制区（升级 / 支援 / 盟友）存在指定卡牌 id */
    controlsCardId?: string;
    /** 主线密谋上指定指示物 >= n（如吸收人延时指示物） */
    mainSchemeCounterAtLeast?: { counter: CounterKey; n: number };
    /** 场上存在指定环境特性（寒冰 / 金属 / 石头 / 木头） */
    environmentTrait?: string;
    /** 取反 */
    not?: ExpansionCond;
}

/** 扩展卡牌效果原语（声明式；基础包效果仍用 effects.ts 的 Effect） */
export type ExpansionEffect =
    /** 指示物增减（放到角色 / 升级 / 密谋上） */
    | { t: "counter"; op: "add" | "remove"; counter: CounterKey; n: number; target?: EffectTarget }
    /** 变换形态（to 省略 = 按三面卡顺序切换；byCard = 由卡牌异能触发） */
    | { t: "changeForm"; to?: PlayerForm; byCard?: boolean }
    /** 放逐 / 取回（从游戏中移除的牌，进 GameState.setAside） */
    | {
          t: "setAside";
          cardId?: string;
          from?: "hand" | "deck" | "encounter" | "encounterDiscard";
          n?: number;
      }
    /** 独立牌库操作（如交叉骨的试验性武器牌库） */
    | {
          t: "specialDeck";
          from: "deck" | "discard" | "hand";
          to: "deckTop" | "deckBottom" | "discard" | "hand" | "resolve";
          n: number;
      }
    /** 条件分支 */
    | { t: "if"; cond: ExpansionCond; then: ExpansionEffect[]; else?: ExpansionEffect[] }
    /** 团队作战（a / b 两名角色必须同时在场的门槛） */
    | { t: "teamUp"; a: string; b: string }
    /** 横置 / 重整指定角色 */
    | { t: "exhaustTarget"; target: EffectTarget }
    | { t: "readyTarget"; target: EffectTarget }
    /** 施加状态 */
    | { t: "status"; status: StatusKind; target: EffectTarget }
    /** 弃掉手牌中 N 个资源图标 */
    | { t: "discardResourceIcons"; n: number }
    /* ---- 阶段 2 第一批通用原语 ---- */
    /** 造成伤害（可选穿刺 / 击晕 / 困惑 / 需横置的指定牌） */
    | {
          t: "damage";
          n: number;
          target?: "enemy" | "villain" | "minion" | "allEnemies" | "twoEnemies" | "engagedMinions";
          pierce?: boolean;
          stun?: boolean;
          confuse?: boolean;
          exhaustCard?: string;
          log?: string;
      }
    /** 移除威胁（可选精神资源加成 / 耗尽后抽牌 / 需横置的指定牌） */
    | {
          t: "thwart";
          n: number;
          mentalBonus?: number;
          ifDepletedDraw?: number;
          exhaustCard?: string;
      }
    /** 治疗 */
    | { t: "heal"; n: number; target?: "self" | "friendly" | "any" | "villain" }
    /** 抽牌 */
    | { t: "draw"; n: number }
    /** 弃牌 */
    | {
          t: "discard";
          n?: number;
          mode?: "all" | "random" | "lowest";
          from?: "hand" | "deckTop";
          filter?: string;
      }
    /** 查找卡牌（match 为卡牌 id 子串或中文名子串） */
    | {
          t: "tutor";
          match: string;
          from?: "deck" | "discard" | "deckDiscard" | "top5";
          to?: "hand" | "play";
          shuffle?: boolean;
      }
    /** 把牌返回手牌 / 牌库底 / 弃牌堆 */
    | {
          t: "returnCard";
          match?: string;
          from?: "discard" | "hand" | "play";
          to?: "hand" | "deckBottom" | "discard";
          n?: number;
      }
    /** 横置指定场上牌（按卡 id） */
    | { t: "tap"; cardId: string }
    /** 重整指定对象 */
    | { t: "ready"; target: "hero" | "allAllies" | "avenger" | "bow" }
    /** 临时属性加成 */
    | {
          t: "buff";
          attack?: number;
          thwart?: number;
          defense?: number;
          hp?: number;
          target?: "hero" | "ally" | "avengers";
          until?: "endOfPhase";
      }
    /** 产生待支付资源 */
    | { t: "generate"; icons?: ResourceType[]; forCardKind?: CardKind; fromDiscardTop?: boolean }
    /** 下一张牌费用减免 */
    | { t: "discount"; n?: number }
    /** 防御打断：防止伤害（全部或 N 点），可选抽牌 */
    | { t: "preventDamage"; n?: number; draw?: number }
    /** 变形基因：打出攻/化/防事件后横置英雄并把该事件返回手牌 */
    | { t: "eventRecur" }
    /** 弃掉牌库顶直到出现指定类型 / 特性的牌 */
    | {
          t: "millUntil";
          kind?: CardKind;
          trait?: string;
          toHand?: boolean;
          threatPer?: number;
          damagePer?: number;
      }
    /** 查看牌库顶 N 张选 1 张加入手牌 */
    | { t: "lookTopPick"; n: number }
    /** 翻开独立牌库顶牌（试验性武器） */
    | { t: "revealSpecialDeck"; n?: number }
    /** 放置威胁 */
    | { t: "addThreat"; n: number; target?: "main" | "side" | "allSides" }
    /** 反派激活 */
    | { t: "villainStrike"; label?: string }
    /** 涌动 */
    | { t: "surge" }
    /** 专属结算（少数不易泛化的卡，按 key 分派到 store 的 applyCustomExpansion） */
    | { t: "custom"; key: string };

/* ------------------------------------------------------------ 英雄专属 */

/** 身份形态配置（默认双面身份用 HeroSetup 的两张卡；三面身份卡显式列出每个形态的卡图） */
export interface HeroFormSpec {
    cardIdByForm?: Partial<Record<PlayerForm, string>>;
    directForms?: PlayerForm[];
}

/** 英雄专属规则钩子（按英雄包 id 分派；由 store 在对应时机调用） */
export interface HeroHooks {
    /** 开局设置（如美国队长找盾牌） */
    onSetup?: (ctx: ExpansionCtx) => void;
    /** 变换形态之后 */
    onFormChange?: (ctx: ExpansionCtx, to: PlayerForm) => void;
    /** 打出事件之后（如惊奇女士「变形基因」回收事件） */
    onEventPlayed?: (ctx: ExpansionCtx, cardId: string) => void;
    /** 打出任意玩家牌之后（如黑寡妇「任务准备」、卡魔拉「计策/精准」） */
    onCardPlayed?: (ctx: ExpansionCtx, cardId: string) => void;
    /** 打出盟友之后（如史蒂夫·罗杰斯首个盟友费用 -1） */
    onAllyPlayed?: (ctx: ExpansionCtx, cardId: string) => void;
    /** 每轮开始 */
    onRoundStart?: (ctx: ExpansionCtx) => void;
    /** 出牌费用修正（返回减免点数） */
    costDiscount?: (ctx: ExpansionCtx, cardId: string) => number;
}

/* ------------------------------------------------------------ 剧本专属 */

/** 剧本专属规则钩子（按剧本 id 分派；非必填，缺省走基础流程） */
export interface ScenarioHooks {
    /** 开局设置（如吸收人翻环境、交叉骨创建试验性武器牌库） */
    onSetup?: (ctx: ExpansionCtx) => void;
    /** 反派阶段开始时（如延时指示物结算） */
    onVillainPhaseStart?: (ctx: ExpansionCtx) => void;
    /** 反派将要激活（攻击 / 密谋）：返回 true 表示本次激活已被强制打断替代 */
    onVillainActivate?: (ctx: ExpansionCtx, isAttack: boolean) => boolean;
    /** 反派将要承受伤害：返回实际仍需承受的伤害数 */
    onVillainWouldTakeDamage?: (ctx: ExpansionCtx, amount: number) => number;
    /** 反派阶段翻开遭遇牌后 */
    onVillainPhaseAfterReveal?: (ctx: ExpansionCtx) => void;
    /** 主线密谋推进到下一阶段后 */
    onMainSchemeAdvance?: (ctx: ExpansionCtx) => void;
    /** 环境卡牌进场时 */
    onEnvironmentEnter?: (ctx: ExpansionCtx, cardId: string) => void;
    /** 玩家变换身份后 */
    onFormChange?: (ctx: ExpansionCtx, toHero: boolean) => void;
    /** 支线密谋被击败后 */
    onSideSchemeDefeated?: (ctx: ExpansionCtx, cardId: string) => void;
    /** 反派阶段被击败后 */
    onVillainDefeated?: (ctx: ExpansionCtx) => void;
    /** 剧本胜利判定覆盖（返回 true 表示满足特殊胜利条件） */
    checkWin?: (ctx: ExpansionCtx) => boolean;
    /** 反派基础攻击 / 密谋值修正 */
    villainAttackBonus?: (ctx: ExpansionCtx) => number;
    villainSchemeBonus?: (ctx: ExpansionCtx) => number;
}

/* ------------------------------------------------------------ 上下文 */

/** 钩子上下文：由 store 构造，暴露扩展规则需要的状态读写与常用操作 */
export interface ExpansionCtx {
    readonly heroId: string;
    readonly villainId: string;
    readonly scenarioId: string;
    readonly scenarioState: Record<string, number | boolean | string>;
    readonly uses: Record<string, number>;
    readonly flags: Record<string, boolean>;
    readonly story: Record<string, boolean>;
    readonly environments: string[];
    readonly specialDeck: string[];
    readonly specialDiscard: string[];
    readonly encounterDeck: string[];
    readonly encounterDiscard: string[];
    readonly deck: string[];
    readonly hand: string[];
    readonly discard: string[];
    readonly upgrades: string[];
    readonly supports: string[];
    readonly isHero: boolean;
    readonly villainHp: number;
    /** 确定性随机源 0..1（与存档 / 回放共用同一序列） */
    rand(): number;
    /** 写入对局日志 */
    log(text: string, tone?: "info" | "good" | "bad"): void;
    /** 常用操作（统一走 store 内部流程，保证日志 / 暂停 / 存档一致） */
    drawCards(n: number): void;
    discardRandom(n: number): string[];
    addThreatToMain(n: number, source: string): void;
    damageVillain(n: number): void;
    heroTakesDamage(n: number): void;
    addVillainStatus(kind: StatusKind): void;
    putSideSchemeIntoPlay(cardId: string): void;
    putMinionIntoPlay(cardId: string): void;
    attachCard(cardId: string): void;
    putEnvironmentIntoPlay(cardId: string): void;
    shuffleEncounterDeck(): void;
    shufflePlayerDeck(): void;
    revealSpecialDeck(n?: number): void;
    revealEncounterCard(): void;
    villainStrike(label: string): number;
    applyEffects(effects: ExpansionEffect[]): void;
    checkEnd(): void;
}
