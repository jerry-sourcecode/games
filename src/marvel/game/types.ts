/**
 * 《漫威群英传 / Marvel Champions》类型定义
 *
 * 术语对照：
 * - hero / alter_ego：英雄身份 / 第二身份（同一张双面身份卡）
 * - thwart（化解）/ attack（攻击）/ defense（防御）/ scheme（密谋）能力值
 * - main_scheme 主线密谋 / side_scheme 支线密谋 / obligation 重担
 * - minion 爪牙 / treachery 诡计 / attachment 附属 / environment 环境
 */

/** 卡牌大类 */
export type CardKind =
    | "hero"
    | "alter_ego"
    | "ally"
    | "event"
    | "upgrade"
    | "support"
    | "resource"
    | "obligation"
    | "villain"
    | "main_scheme"
    | "side_scheme"
    | "minion"
    | "treachery"
    | "attachment"
    | "environment"
    | "special";

/** 属性（Aspect）：四大属性 + 基础 + 英雄专属 */
export type Aspect = "aggression" | "justice" | "protection" | "leadership" | "basic" | "hero";

/** 资源类型（支付费用时产生） */
export type ResourceType = "energy" | "physical" | "mental" | "wild";

/** 卡牌数据（从卡面校对而来） */
export interface CardDef {
    id: string;
    /** 中文卡名 */
    name: string;
    /** 英文卡名 */
    nameEn?: string;
    /** 是否为官方卡（false = 民间 DIY 卡，不进入核心对局） */
    official?: boolean;
    kind: CardKind;
    /** 费用（不含 X） */
    cost?: number;
    aspect?: Aspect;
    /** 特性（如「复仇者」「科技」） */
    traits?: string[];
    /** 攻击值 */
    attack?: number;
    /** 化解值 */
    thwart?: number;
    /** 防御值（英雄/盟友） */
    defense?: number;
    /** 生命值（英雄/盟友/反派/爪牙） */
    hp?: number;
    /** 恢复值（第二身份） */
    recover?: number;
    /** 手牌上限（身份卡） */
    handSize?: number;
    /** 密谋阈值（主线/支线密谋达到即失败） */
    schemeValue?: number;
    /** 基础密谋值（反派每回合推进） */
    scheme?: number;
    /** 卡面正文（校对后） */
    text: string;
    /** 所属卡集（如 core、iron_man、rhino） */
    set: string;
    /** 是否为劲敌卡 */
    nemesis?: boolean;
    /** 印刷资源图标（卡图左下角，一个图标一项；如 ["energy","energy"] 表示 2 点能量） */
    resources?: ResourceType[];
    /**
     * 盟友「受到反击」图标（卡图化解 / 攻击数值下方的星形图标，逐张读图计数）：
     * 盟友使用对应基本能力（攻击 / 化解）后，自身受到等同于图标数量的伤害。
     * 0 或未写 = 该能力下方没有图标，不受伤（如绿巨人无化解图标、黑猫无攻击图标）。
     */
    selfDamage?: { attack?: number; thwart?: number };
    /**
     * 增效图标数（卡图右下角 / 侧放支线密谋左上角的红色图标数量，逐张读图计数）：
     * 该牌从遭遇牌库翻开作为「增效牌」时，每个图标 +1 点攻击 / 密谋值；0 或无图标 = +0。
     */
    boost?: number;
    /** 增效图标为 ★ 星标（翻开触发「★增效：…」而非按图标数加值；boost 仍按图标计 1） */
    boostStar?: boolean;
    /** 永久牌（如战役升级：不洗入牌组、无费用） */
    permanent?: boolean;
}

/** 英雄（含双面身份） */
export interface HeroDef {
    /** 英雄卡 id */
    heroId: string;
    /** 第二身份卡 id */
    alterEgoId: string;
    /** 中文名（英雄形态） */
    name: string;
    /** 中文名（第二身份） */
    alterEgoName: string;
    /** 属性（英雄专属 = "hero"，但预组卡组用某属性） */
    aspect: Aspect;
    /** 预组牌堆 id */
    deck: string;
}

/** 反派定义 */
export interface VillainDef {
    id: string;
    name: string;
    hp: number;
    attack: number;
    scheme: number;
    /** 主线密谋卡 id 列表（按阶段顺序） */
    mainSchemes: string[];
    /** 遭遇组 id（含标准遭遇组） */
    encounterSets: string[];
    text: string;
}

/** 游戏阶段 */
export type Phase =
    | "setup" // 开局
    | "ready" // 重整阶段：开局与回合结束时，就绪所有横置卡牌后进入玩家阶段
    | "player" // 玩家回合
    | "villain" // 反派回合
    | "gameover";

/** 玩家回合子阶段（官方 6 步） */
export type PlayerStep =
    | "action" // 1. 出牌 / 执行行动
    | "counter" // 2. 反击（可选，弃 1 张遭遇牌顶）
    | "attack" // 3. 攻击反派/爪牙
    | "thwart" // 4. 化解密谋
    | "scheme" // 5. 密谋（反派回合前）
    | "draw"; // 6. 抽 3 张

/** 状态卡（贴在角色上） */
export type StatusKind = "stunned" | "confused" | "tough" | "betrayed";

/** 场上一个角色（英雄/盟友/反派/爪牙）的运行时状态 */
export interface CharacterState {
    /** 卡牌 id */
    cardId: string;
    /** 实例唯一 id（同名牌可多张） */
    uid: string;
    /** 当前生命 */
    hp: number;
    /** 最大生命 */
    maxHp: number;
    /** 是否已横置（exhausted） */
    exhausted: boolean;
    /** 状态卡 */
    status: StatusKind[];
    /** 附着其上的升级/附属卡 uid */
    upgrades: string[];
    /** 本阶段临时加成（幻视等） */
    attackBonus?: number;
    thwartBonus?: number;
}

/** 密谋运行时状态 */
export interface SchemeState {
    cardId: string;
    uid: string;
    /** 当前威胁值 */
    threat: number;
    /** 阈值（达到即失败） */
    maxThreat: number;
    /** 「公路抢劫」等暂时扣下的手牌，密谋被击败时归还 */
    stashed?: string[];
}

/** 英雄可用形态（默认第二身份 + 英雄；蚁人 / 黄蜂女为三面身份卡，额外有巨大 / 微小形态） */
export type PlayerForm = "alter" | "hero" | "giant" | "tiny";

/** 扩展英雄包定义（数据驱动；playable=false 时仅入库，不进入可选列表） */
export interface HeroPackDef {
    /** 牌组代码（如 "ant"、"captain-america"） */
    id: string;
    /** 中文名 */
    name: string;
    /** 英雄专属牌集（CardDef.set） */
    signatureSets: string[];
    /** 同包属性 / 基础牌集（素材里与专属牌分开编号，如 cap、bkw；可为空） */
    extraSets: string[];
    /** 劲敌组（CardDef.set） */
    nemesisSet: string;
    /** 独立牌库牌集（如奇异博士的咒术牌库），不洗入玩家牌组 */
    specialSets: string[];
    /** 英雄身份卡 id（单面 1 张；三面身份卡 2 张 = 微小 / 巨大） */
    heroIds: string[];
    /** 第二身份卡 id */
    alterEgoId: string;
    /** 可用形态（默认 ["alter", "hero"]） */
    forms: PlayerForm[];
    /** 引擎需支持的专属机制标签（阶段 2 按此排期） */
    mechanics: string[];
    /** 引擎是否已完整支持该英雄 */
    playable: boolean;
}

/** 剧本阶段（一阶段主线密谋 + 完成阈值） */
export interface ScenarioStageDef {
    /** 主线密谋卡 id */
    mainSchemeId: string;
    /** 威胁阈值（达到即本阶段失败） */
    maxThreat: number;
}

/** 反派剧本定义（基础包 3 个 + 扩展包剧本；驱动开局、遭遇牌库构建与剧本专属规则分派） */
export interface ScenarioDef {
    id: string;
    /** 中文名 */
    name: string;
    /** 来源：核心包 / 扩展包（选择界面分段用） */
    source: "core" | "expansion";
    /** 起始反派身份卡 id（第 I 阶段） */
    villainId: string;
    /** 主线密谋阶段（顺序即推进顺序） */
    stages: ScenarioStageDef[];
    /** 剧本专属遭遇组（CardDef.set，不含 standard / expert / 模组） */
    encounterSets: string[];
    /** 可选模组组 id（不含 standard / expert） */
    modularSets: string[];
    /** 默认推荐模组组 id */
    recommendedModular: string | null;
    /** 引擎需支持的专属机制标签（阶段 2 按此排期） */
    mechanics: string[];
    /** playable=false 时仅登记，不出现在可选列表 */
    playable: boolean;
}

/** 玩家状态 */
export interface PlayerState {
    heroId: string;
    alterEgoId: string;
    /** 当前是否为英雄身份 */
    isHero: boolean;
    /** 当前形态（扩展三面身份卡用；缺省按 isHero 推导） */
    form?: PlayerForm;
    /** 当前生命 */
    hp: number;
    /** 最大生命 */
    maxHp: number;
    /** 手牌上限 */
    handSize: number;
    /** 牌库 / 手牌 / 弃牌堆 */
    deck: string[];
    hand: string[];
    discard: string[];
    /** 场上控制的卡（盟友/升级/支援） */
    allies: CharacterState[];
    upgrades: string[];
    supports: string[];
    /** 通用指示物（key = 卡牌 id / 自定义名，如 pym、arrow） */
    counters?: Record<string, number>;
    /** 独立牌库（如咒术牌库） */
    specialDeck?: string[];
    specialDiscard?: string[];
    /** 每回合已用行动计数 */
    actionsUsed: number;
}

/** 游戏状态 */
export interface GameState {
    phase: Phase;
    step: PlayerStep;
    /** 回合数 */
    round: number;
    player: PlayerState;
    villain: CharacterState;
    /** 主线密谋（可能多阶段） */
    mainSchemes: SchemeState[];
    /** 当前主线密谋索引 */
    mainSchemeIndex: number;
    sideSchemes: SchemeState[];
    minions: CharacterState[];
    attachments: { cardId: string; uid: string; targetUid: string }[];
    environments: string[];
    obligations: string[];
    /** 遭遇牌库 */
    encounterDeck: string[];
    encounterDiscard: string[];
    /** 反派已推进的威胁（主线密谋威胁满即失败） */
    villainSchemeBonus: number;
    /** 剧本 id（见 data/scenarios.ts） */
    scenarioId?: string;
    /** 剧本专属状态（多反派 / 当前指示物 / 延时段等，扩展剧本用） */
    scenarioState?: Record<string, number | boolean | string>;
    /** 额外反派（拆迁组等多反派剧本） */
    extraVillains?: CharacterState[];
    /** 多套遭遇牌库（key = 反派 id 或阵营名） */
    encounterDecks?: Record<string, string[]>;
    /** 放逐区（从游戏中移除的卡） */
    setAside?: string[];
    /** 日志 */
    log: { text: string; tone: "info" | "good" | "bad" }[];
    /** 结算结果 */
    result: "win" | "lose" | null;
    /** 失败原因 */
    loseReason?: string;
    /** 随机种子 */
    seed: number;
}
