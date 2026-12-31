/**
 * 对局快照 / 存档 / 回放数据结构
 *
 * 一局对局中，每次玩家操作后记录一份「完整局面快照」（不含日志正文，
 * 只记日志长度；日志是只追加的，回放时按前缀截取）。这样回放不需要
 * 重放随机数，任意一步都能精确还原当时的牌桌。
 */
import type {
    CharacterState,
    Phase,
    PlayerStep,
    ResourceType,
    SchemeState,
    StatusKind,
} from "./types";

export interface LogEntry {
    text: string;
    tone: "info" | "good" | "bad";
}

/** 本次敌人激活的类型（决定 ★增效 延迟效果的触发条件） */
export type BoostKind =
    | "villainAttack"
    | "villainScheme"
    | "minionAttack"
    | "minionScheme";

/** 一次敌人激活的增效上下文（等待防御选择时需随存档保存） */
export interface BoostContext {
    kind: BoostKind;
    owner: string;
    /** 本次激活中额外翻开的增效牌张数（泰坦尼亚之怒等） */
    extra: number;
    /** 本次反派攻击是否无人防御 */
    undefended: boolean;
    /** 本次激活对英雄造成的伤害总量 */
    heroDamaged: number;
    /** 本次激活中受到伤害的盟友 uid */
    damagedAllies: string[];
    /** 本次激活翻开、需在激活结束时结算的增效牌 id */
    delayed: string[];
}

/** 等待玩家选择防御者的攻击（damage 为尚未翻开增效牌的基础伤害） */
export interface PendingDefense {
    /** 攻击来源：反派 / 爪牙 */
    kind: "villain" | "minion";
    /** 基础伤害（增效牌翻开前） */
    damage: number;
    /** 爪牙攻击时：爪牙 uid */
    uid?: string;
    /** 爪牙攻击的标签（如「攻击」「迅击」） */
    label?: string;
}

/** 完整局面（可 JSON 序列化） */
export interface MarvelSnapshot {
    phase: Phase;
    step: PlayerStep;
    round: number;
    seed: number;
    /** 随机数内部状态（继续存档时保持随机序列） */
    rngState: number;
    /** 爪牙 / 盟友 uid 自增序号 */
    uidSeq: number;
    modularId: string;
    expert: boolean;
    result: "win" | "lose" | null;
    loseReason: string;
    // 英雄
    heroId: string;
    alterEgoId: string;
    isHero: boolean;
    hp: number;
    status: StatusKind[];
    heroExhausted: boolean;
    flipUsed: boolean;
    deck: string[];
    hand: string[];
    discard: string[];
    allies: CharacterState[];
    upgrades: string[];
    supports: string[];
    uses: Record<string, number>;
    tapped: Record<string, boolean>;
    flags: Record<string, boolean>;
    story: Record<string, boolean>;
    discount: number;
    /** 已生成、待下一次支付使用的资源图标（旧存档可能没有该字段） */
    pendingResources?: ResourceType[];
    obligations: string[];
    acceleration: number;
    aerialTurn: boolean;
    lastPaid: ResourceType[];
    // 反派
    villainId: string;
    villainHp: number;
    villainMaxHp: number;
    villainStatus: StatusKind[];
    attachments: string[];
    armorPool: number;
    attachTarget: Record<string, string>;
    mainSchemes: SchemeState[];
    mainSchemeIndex: number;
    sideSchemes: SchemeState[];
    minions: CharacterState[];
    encounterDeck: string[];
    encounterDiscard: string[];
    lastRevealed: string | null;
    pendingDefense: PendingDefense | null;
    /** 当前敌人激活的增效上下文（旧存档可能没有该字段） */
    boostCtx?: BoostContext | null;
    /** 点燃标记（key: "villain" | 爪牙 uid → 标记数）；旧存档可能没有该字段 */
    ignite?: Record<string, number>;
    /** 玩家升级附属到的敌人（cardId → "villain" | 爪牙 uid，如原子重建 / 真言套锁） */
    upgradeTargets?: Record<string, string>;
    /** 剧本 id（见 data/scenarios.ts；扩展剧本用于钩子分派） */
    scenarioId?: string;
    /** 剧本专属状态（延时指示物 / 反派阶段 / 试验性武器等） */
    scenarioState?: Record<string, number | boolean | string>;
    /** 场上环境牌（吸收人等剧本） */
    environments?: string[];
    /** 独立牌库（交叉骨试验性武器牌库） */
  specialDeck?: string[];
  specialDiscard?: string[];
  /** 布鲁诺·卡雷利收起的牌（旧存档可能没有该字段） */
  brunoStored?: string[];
    /** 鹰眼箭袋附属的箭矢事件（旧存档可能没有该字段） */
    quiverArrows?: string[];
    /** 三形态英雄当前英雄形态：hero / tiny / giant（旧存档可能没有该字段） */
    heroForm?: "hero" | "tiny" | "giant";
    /** 奇异博士咒术牌库 / 弃牌堆（旧存档可能没有该字段） */
    invocationDeck?: string[];
    invocationDiscard?: string[];
    /** 星爵面前正面朝下的遭遇卡牌数（旧存档可能没有该字段） */
    faceDownEncounters?: number;
}

/** 翻开确认弹层的牌类型：遭遇牌 / 敌人的增效牌 / 绿巨人弃掉的牌库顶 */
export type RevealKind = "encounter" | "boost" | "hulk";

/** 翻开确认弹层展示的牌（遭遇牌 / 增效牌 / 绿巨人牌库顶） */
export interface RevealInfo {
    cardId: string;
    kind: RevealKind;
    /** 增效牌的引发者（如「犀牛人 攻击」） */
    owner?: string;
    /** 是否由「涌动」额外触发翻开 */
    surge?: boolean;
}

/** 回放的一帧：一步玩家操作之后的局面（或一次暂停时的中间画面） */
export interface MarvelReplayFrame {
    /** 这一步做了什么（回放条上显示为「下一步：…」） */
    label: string;
    /** 该帧对应的日志条数（日志前缀长度） */
    logLen: number;
    state: MarvelSnapshot;
    /** 暂停产生的中间帧（翻开 / 选择目标 / 选择防御等）：不计入撤回步数 */
    synthetic?: boolean;
    /** 该帧需要重新弹出的翻开特写（回放时恢复大图确认弹层） */
    reveal?: RevealInfo;
}

/** 一局已保存的回放 */
export interface MarvelReplay {
    version: 1;
    heroId: string;
    villainId: string;
    modularId: string;
    expert: boolean;
    log: LogEntry[];
    frames: MarvelReplayFrame[];
}

/** 一局对局记录（展示在选人页的「对局记录」里） */
export interface MarvelRecord {
    id: string;
    time: number;
    hero: string;
    villain: string;
    modular: string;
    expert: boolean;
    win: boolean;
    reason: string;
    rounds: number;
    seed: number;
    replay?: MarvelReplay;
}
