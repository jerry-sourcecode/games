/**
 * 《漫威群英传》扩展包声明式效果表（阶段 2 第一批）
 *
 * 覆盖英雄：美国队长 / 惊奇女士 / 鹰眼
 * 覆盖剧本：交叉骨 / 吸收人
 *
 * 约定：
 * - 事件 / 盟友进场 / 支援与升级能力 / 遭遇牌翻开效果全部写成 ExpansionEffect[]；
 * - 少数与卡面时序强绑定的独特异能由 store.ts 的 applyCustomExpansion / 钩子处理，
 *   并在 SIMPLIFIED_CARDS 中给出简化说明；
 * - 基础包效果仍见 effects.ts，两张表在 store 侧合并使用。
 */

import type { ExpansionEffect } from "./expansion";
import type { ResourceType, StatusKind } from "./types";

export const BOW = "hawkeye-upgrade-hawkeyes-bow";
export const CAP_SHIELD = "captain-america-upgrade-captain-americas-shield";
export const CAP_HELMET = "captain-america-upgrade-captain-americas-helmet";
export const EMBIGGEN = "ms-marvel-upgrade-embiggen";
export const SHRINK = "ms-marvel-upgrade-shrink";
export const ENERGY_BARRIER = "msm-upgrade-energy-barrier";
export const AAMIR = "ms-marvel-support-aamir-khan";
export const BRUNO = "ms-marvel-support-bruno-carrelli";
export const AVENGERS_TOWER = "cap-support-avengers-tower";
export const QUINJET = "cap-support-quinjet";
export const QUIVER = "hawkeye-upgrade-hawkeyes-quiver";

/** 箭矢事件（需场上存在未横置的鹰眼之弓） */
export const ARROW_EVENTS = new Set([
    "hawkeye-event-cable-arrow",
    "hawkeye-event-electric-arrow",
    "hawkeye-event-explosive-arrow",
    "hawkeye-event-sonic-arrow",
    "hawkeye-event-vibranium-arrow",
]);

/** 环境卡牌赋予吸收人的元素特性 */
export const ENVIRONMENT_TRAIT: Record<string, string> = {
    "absorbing-man-environment-snowy-hillside": "寒冰",
    "absorbing-man-environment-abandoned-facility": "金属",
    "absorbing-man-environment-rocky-outcrop": "石头",
    "absorbing-man-environment-dense-forest": "木头",
};

/** 反派武器附属（交叉骨：攻击获得穿刺；试验性武器按卡面加成） */
export const WEAPON_ATTACHMENTS = new Set([
    "crossbones-attachment-crossbones-machine-gun",
    "exper-weapon-attachment-energy-shield",
    "exper-weapon-attachment-exo-suit",
    "exper-weapon-attachment-laser-rifle",
    "exper-weapon-attachment-power-gauntlets",
    "weap-master-attachment-combat-knife",
    "weap-master-attachment-hydra-sidearm",
]);

/** 反派附属带来的基础攻击 / 密谋加成 */
export const VILLAIN_ATTACHMENT_BONUS: Record<string, { attack?: number; scheme?: number }> = {
    "crossbones-attachment-crossbones-armor": { attack: 1, scheme: 1 },
    "crossbones-attachment-crossbones-machine-gun": { attack: 0 },
    "exper-weapon-attachment-energy-shield": {},
    "exper-weapon-attachment-exo-suit": { attack: 1, scheme: 1 },
    "exper-weapon-attachment-laser-rifle": { attack: 1 },
    "exper-weapon-attachment-power-gauntlets": { attack: 0 },
    "weap-master-attachment-combat-knife": { attack: 0 },
    "weap-master-attachment-hydra-sidearm": { attack: 0 },
    "absorbing-man-attachment-ball-and-chain": { attack: 1, scheme: 1 },
};

/* ------------------------------------------------------------ 事件效果 */

export const EXPANSION_EVENT_EFFECTS: Record<string, ExpansionEffect[]> = {
    // 美国队长包（cap）
    "cap-event-avengers-assemble": [{ t: "custom", key: "avengersAssemble" }],
    "cap-event-strength-in-numbers": [{ t: "custom", key: "strengthInNumbers" }],
    "cap-event-expert-defense": [{ t: "custom", key: "expertDefense" }],
    // 美国队长签名
    "captain-america-event-fearless-determination": [
        { t: "buff", attack: 0, thwart: 1, target: "hero", until: "endOfPhase" },
        { t: "draw", n: 1 },
    ],
    "captain-america-event-heroic-strike": [
        { t: "custom", key: "heroicStrike" },
    ],
    "captain-america-event-shield-block": [{ t: "custom", key: "shieldBlock" }],
    "captain-america-event-shield-toss": [{ t: "custom", key: "shieldToss" }],
    // 鹰眼箭矢
    "hawkeye-event-cable-arrow": [
        { t: "thwart", n: 3, exhaustCard: BOW },
    ],
    "hawkeye-event-electric-arrow": [
        { t: "damage", n: 3, target: "enemy", stun: true, exhaustCard: BOW, log: "电力箭矢" },
    ],
    "hawkeye-event-explosive-arrow": [{ t: "custom", key: "explosiveArrow" }],
    "hawkeye-event-sonic-arrow": [
        { t: "damage", n: 3, target: "enemy", confuse: true, exhaustCard: BOW, log: "音速箭矢" },
    ],
    "hawkeye-event-vibranium-arrow": [
        { t: "damage", n: 6, target: "enemy", pierce: true, exhaustCard: BOW, log: "振金箭矢" },
    ],
    // 惊奇女士签名
    "ms-marvel-event-big-hands": [{ t: "damage", n: 4, target: "enemy", log: "巨大双手" }],
    "ms-marvel-event-sneak-by": [{ t: "thwart", n: 3 }],
    "ms-marvel-event-wiggle-room": [{ t: "custom", key: "wiggleRoom" }],
    // 惊奇女士属性牌（msm）
    "msm-event-concussive-blow": [{ t: "custom", key: "concussiveBlow" }],
    "msm-event-melee": [{ t: "damage", n: 3, target: "twoEnemies", log: "混战" }],
    "storm-event-to-me-my-x-men": [{ t: "custom", key: "toMeMyXMen" }],
    // 复仇者联盟（trors）
    "trors-event-clear-the-area": [{ t: "thwart", n: 2, ifDepletedDraw: 1 }],
    "trors-event-earths-mightiest-heroes": [{ t: "custom", key: "earthsMightiest" }],
    "trors-event-piercing-strike": [
        { t: "damage", n: 3, target: "enemy", pierce: true, log: "穿刺打击" },
    ],
    "trors-event-press-the-advantage": [{ t: "custom", key: "pressAdvantage" }],
    "trors-event-ready-for-action": [{ t: "status", status: "tough", target: "ally" }],
};

/** 响应 / 打断牌（不提供主动出牌按钮） */
export const EXPANSION_REACTIVE_EVENTS: Record<string, string> = {
    "cap-event-expert-defense": "打断（防御）：英雄防御攻击时弹窗询问是否打出（+3 防御值）",
    "captain-america-event-shield-block": "打断（防御）：将要承受伤害时弹窗询问是否打出（横置队长防止全部伤害）",
    "ms-marvel-event-wiggle-room": "打断（防御）：将要承受伤害时弹窗询问是否打出（防止 3 点伤害并抽 1 张）",
};

/** 主动出牌额外条件 */
export const EXPANSION_EVENT_NEEDS: Record<string, string> = {
    ...Object.fromEntries([...ARROW_EVENTS].map((id) => [id, "arrow"])),
    "msm-ally-lockjaw": "lockjawInHandOrDiscard",
};

/* ------------------------------------------------------------ 盟友进场 */

export const EXPANSION_ALLY_ENTER_EFFECTS: Record<string, ExpansionEffect[]> = {
    "cap-ally-falcon": [{ t: "custom", key: "falcon" }],
    "cap-ally-squirrel-girl": [{ t: "damage", n: 1, target: "allEnemies", log: "松鼠妹进场" }],
    "captain-america-ally-agent-13": [{ t: "thwart", n: 2 }],
    "trors-ally-spider-girl": [
        { t: "custom", key: "spiderGirl" },
    ],
    "trors-ally-spider-man": [
        { t: "thwart", n: 3, ifDepletedDraw: 0 },
    ],
};

/** 进场带不屈的盟友 */
export const EXPANSION_TOUGH_ALLIES = new Set(["trors-ally-war-machine", "msm-ally-nova"]);

/* ------------------------------------------------------------ 被动加成 / 指示物 */

export const EXPANSION_PASSIVE_BONUS: Record<string, { attack?: number; thwart?: number; defense?: number; hp?: number }> = {
    [CAP_SHIELD]: { defense: 1 },
    "cap-upgrade-honorary-avenger": { hp: 1 },
    [BOW]: { attack: 1 },
    "jj-upgrade-entrapment": { hp: 3 },
    "captain-america-upgrade-super-soldier-serum": {},
};

export const EXPANSION_COUNTER_CARDS: Record<string, number> = {
    "cap-upgrade-enhanced-awareness": 3,
    "msm-upgrade-enhanced-reflexes": 3,
    [ENERGY_BARRIER]: 3,
    "crossbones-attachment-crossbones-machine-gun": 2,
};

/* ------------------------------------------------------------ 身份卡能力 */

export interface ExpansionAbilityDef {
    id: string;
    label: string;
    cost?: number;
    costIcons?: ResourceType[];
    exhaustSelf?: boolean;
    exhaustHero?: boolean;
    useCounter?: boolean;
    form?: "hero" | "alter_ego";
    sacrifice?: boolean;
    needHand?: boolean;
    repeatable?: boolean;
    effects: ExpansionEffect[];
}

export const EXPANSION_HERO_ABILITIES: Record<string, ExpansionAbilityDef> = {
    "captain-america-hero-captain-america": {
        id: "indomitable",
        label: "不灭意志：弃 1 张手牌 → 重整美国队长",
        exhaustHero: true,
        form: "hero",
        needHand: true,
        effects: [{ t: "custom", key: "indomitable" }],
    },
    "hawkeye-hero-hawkeye": {
        id: "quick-shot",
        label: "快速射击：横置鹰眼 → 重整鹰眼之弓",
        exhaustHero: true,
        form: "hero",
        effects: [{ t: "ready", target: "bow" }],
    },
    "hawkeye-alter-ego-clint-barton": {
        id: "favorite-weapon",
        label: "首选武器：花费 1 任意资源 → 查找鹰眼之弓加入手牌",
        cost: 1,
        form: "alter_ego",
        effects: [
            { t: "tutor", match: BOW, from: "deckDiscard", to: "hand", shuffle: true },
        ],
    },
    "ms-marvel-alter-ego-kamala-khan": {
        id: "teen-spirit",
        label: "少年意气：弃牌库顶直到弃掉 1 张惊奇女士卡牌并加入手牌",
        form: "alter_ego",
        effects: [{ t: "custom", key: "teenSpirit" }],
    },
};

/* ------------------------------------------------------------ 场上牌能力 */

export const EXPANSION_CARD_ABILITIES: Record<string, ExpansionAbilityDef[]> = {
    "cap-upgrade-enhanced-awareness": [
        {
            id: "awareness",
            label: "横置并消耗 1 意志指示物：产生 1 个资源",
            exhaustSelf: true,
            useCounter: true,
            repeatable: true,
            effects: [{ t: "generate", icons: ["wild"] }],
        },
    ],
    "captain-america-upgrade-super-soldier-serum": [
        {
            id: "serum",
            label: "横置：产生 1 个资源",
            exhaustSelf: true,
            effects: [{ t: "generate", icons: ["wild"] }],
        },
    ],
    "captain-america-support-steves-apartment": [
        {
            id: "apartment",
            label: "横置：抽 1 张牌并治疗 1 点伤害",
            exhaustSelf: true,
            form: "alter_ego",
            effects: [{ t: "draw", n: 1 }, { t: "heal", n: 1 }],
        },
    ],
    [AVENGERS_TOWER]: [
        {
            id: "tower",
            label: "横置：本环节下一个复仇者盟友费用 -1",
            exhaustSelf: true,
            effects: [{ t: "custom", key: "avengersTower" }],
        },
    ],
    [QUINJET]: [
        {
            id: "quinjet",
            label: "打出 1 个费用不超过时间指示物数的复仇者盟友并弃置昆式战斗机",
            effects: [{ t: "custom", key: "quinjet" }],
        },
    ],
    "hawkeye-upgrade-expert-marksman": [
        {
            id: "marksman",
            label: "横置：为 1 张箭矢事件产生 1 个任意资源",
            exhaustSelf: true,
            effects: [{ t: "generate", icons: ["wild"], forCardKind: "event" }],
        },
    ],
    [QUIVER]: [
        {
            id: "quiver",
            label: "横置：从牌库顶 5 张查找 1 张箭矢事件并附属在此",
            exhaustSelf: true,
            form: "hero",
            effects: [{ t: "custom", key: "quiver" }],
        },
    ],
    "ms-marvel-upgrade-biokinetic-polymer-suit": [
        {
            id: "suit",
            label: "横置：为 1 个事件产生 1 个任意资源",
            exhaustSelf: true,
            form: "hero",
            effects: [{ t: "generate", icons: ["wild"], forCardKind: "event" }],
        },
    ],
    "msm-upgrade-enhanced-reflexes": [
        {
            id: "reflexes",
            label: "横置并消耗 1 能量指示物：产生 1 个资源",
            exhaustSelf: true,
            useCounter: true,
            repeatable: true,
            effects: [{ t: "generate", icons: ["wild"] }],
        },
    ],
    [ENERGY_BARRIER]: [
        {
            id: "barrier",
            label: "横置并消耗 1 反射指示物：防止 1 点伤害并对 1 个敌人造成 1 点伤害",
            exhaustSelf: true,
            useCounter: true,
            repeatable: true,
            effects: [{ t: "custom", key: "energyBarrier" }],
        },
    ],
    "trors-upgrade-skilled-investigator": [
        {
            id: "investigator",
            label: "响应：支线密谋被击败后横置：抽 1 张牌",
            exhaustSelf: true,
            form: "hero",
            effects: [{ t: "draw", n: 1 }],
        },
    ],
    [AAMIR]: [
        {
            id: "aamir",
            label: "横置：将弃牌堆 1 张牌放到牌库底并抽 1 张牌",
            exhaustSelf: true,
            form: "alter_ego",
            effects: [{ t: "custom", key: "aamirKhan" }],
        },
    ],
    [BRUNO]: [
        {
            id: "bruno-store",
            label: "横置：将 1 张手牌正面朝下附属在此",
            exhaustSelf: true,
            form: "alter_ego",
            effects: [{ t: "custom", key: "brunoStore" }],
        },
        {
            id: "bruno-take",
            label: "横置：取回附属在此的最多 3 张牌",
            exhaustSelf: true,
            effects: [{ t: "custom", key: "brunoTake" }],
        },
    ],
    "ms-marvel-support-nakia-bahadir": [
        {
            id: "nakia",
            label: "横置：本环节下一张牌费用 -1",
            exhaustSelf: true,
            form: "alter_ego",
            effects: [{ t: "discount" }],
        },
    ],
    "trors-upgrade-sky-cycle": [
        {
            id: "sky-cycle",
            label: "横置：重整 1 个盟友",
            exhaustSelf: true,
            effects: [{ t: "ready", target: "allAllies" }],
        },
    ],
};

/* ------------------------------------------------------------ 盟友主动能力 */

export const EXPANSION_ALLY_ABILITIES: Record<string, ExpansionAbilityDef[]> = {
    "trors-ally-goliath": [
        {
            id: "goliath",
            label: "歌利亚 +4 攻击直到本环节结束，随后弃掉歌利亚",
            effects: [{ t: "custom", key: "goliath" }],
        },
    ],
    "trors-ally-hawkeye": [
        {
            id: "kate-bishop",
            label: "横置并弃 1 张手牌：造成等同该牌印刷资源数的伤害",
            exhaustSelf: true,
            effects: [{ t: "custom", key: "kateBishop" }],
        },
    ],
};

/* ------------------------------------------------------------ 遭遇牌翻开效果 */

export const EXPANSION_TREACHERY_EFFECTS: Record<string, ExpansionEffect[]> = {
    // 交叉骨剧本
    "crossbones-treachery-full-auto": [
        {
            t: "if",
            cond: { isHero: true },
            then: [{ t: "custom", key: "fullAuto" }],
            else: [{ t: "surge" }],
        },
    ],
    "crossbones-treachery-hard-as-nails": [{ t: "custom", key: "hardAsNails" }],
    "crossbones-treachery-raid-the-armory": [{ t: "custom", key: "raidTheArmory" }],
    // 吸收人剧本
    "absorbing-man-treachery-icy-grip": [
        { t: "status", status: "stunned", target: "hero" },
        {
            t: "if",
            cond: { environmentTrait: "寒冰" },
            then: [{ t: "custom", key: "indirectDamage2" }],
        },
    ],
    "absorbing-man-treachery-omni-morph-duplication": [{ t: "custom", key: "omniMorph" }],
    "absorbing-man-treachery-piercing-thorns": [
        { t: "discard", n: 1, mode: "random" },
        {
            t: "if",
            cond: { environmentTrait: "木头" },
            then: [{ t: "custom", key: "discardControlled" }],
        },
    ],
    "absorbing-man-treachery-stall-tactics": [{ t: "custom", key: "stallTactics" }],
    "absorbing-man-treachery-steel-kick": [
        {
            t: "if",
            cond: { isHero: true },
            then: [
                { t: "custom", key: "steelKickHero" },
            ],
            else: [
                { t: "addThreat", n: 2 },
                {
                    t: "if",
                    cond: { environmentTrait: "金属" },
                    then: [{ t: "addThreat", n: 1 }],
                },
            ],
        },
    ],
    "absorbing-man-treachery-swinging-stone": [
        {
            t: "if",
            cond: { isHero: true },
            then: [{ t: "custom", key: "swingingStoneAttack" }],
            else: [{ t: "villainStrike", label: "挥舞之石" }],
        },
    ],
    // 模组：九头蛇突袭 / 武器大师
    "hydra-assault-treachery-hail-hydra": [{ t: "custom", key: "hailHydra" }],
    "weap-master-treachery-concussion-grenade": [
        {
            t: "if",
            cond: { isHero: true },
            then: [
                { t: "status", status: "stunned", target: "hero" },
                { t: "custom", key: "indirectDamage1" },
            ],
            else: [
                { t: "status", status: "confused", target: "hero" },
                { t: "addThreat", n: 1 },
            ],
        },
    ],
    "weap-master-treachery-weapon-master": [
        {
            t: "if",
            cond: { isHero: true },
            then: [{ t: "villainStrike", label: "武器大师" }],
            else: [{ t: "custom", key: "villainScheme" }],
        },
    ],
};

export const EXPANSION_SIDE_SCHEME_REVEAL: Record<string, ExpansionEffect[]> = {
    "crossbones-side-scheme-cornered-staff": [{ t: "custom", key: "corneredStaff" }],
    "crossbones-side-scheme-crossbones-assault": [],
    "absorbing-man-side-scheme-avalanche": [{ t: "custom", key: "avalanche" }],
    "absorbing-man-side-scheme-super-absorbing-power": [],
    "hydra-assault-side_scheme-hail-hydra": [{ t: "custom", key: "hailHydra" }],
    "hydra-patrol-side-scheme-hydra-patrol": [],
};

export const EXPANSION_MINION_REVEAL: Record<string, ExpansionEffect[]> = {
    "crossbones-minion-hydra-bomber": [{ t: "custom", key: "hydraBomber" }],
    "hydra-assault-minion-hydra-jet-trooper": [{ t: "custom", key: "jetTrooper" }],
    "hydra-patrol-minion-hydra-regular": [{ t: "addThreat", n: 1 }],
};

export const EXPANSION_ATTACHMENT_DISMISS: Record<string, { amount: number; icons?: ResourceType[] }> = {
    "crossbones-attachment-crossbones-armor": { amount: 2 },
    "crossbones-attachment-crossbones-machine-gun": { amount: 1 },
    "absorbing-man-attachment-ball-and-chain": { amount: 1 },
    "exper-weapon-attachment-energy-shield": { amount: 1 },
    "exper-weapon-attachment-exo-suit": { amount: 1 },
    "exper-weapon-attachment-laser-rifle": { amount: 1 },
    "exper-weapon-attachment-power-gauntlets": { amount: 1 },
    "weap-master-attachment-combat-knife": { amount: 1 },
    "weap-master-attachment-hydra-sidearm": { amount: 1 },
};

/** 已简化的扩展卡（按卡面文字无法完整还原的机制，此处说明实际行为） */
export const EXPANSION_SIMPLIFIED: Record<string, string> = {
    "captain-america-hero-captain-america": "「不灭意志」：弃 1 张手牌 → 横置美国队长并重整（每轮 1 次）。",
    "captain-america-alter-ego-steve-rogers": "「不灭传奇」：每轮打出的第一个盟友费用 -1；开局查找美国队长的盾牌加入手牌。",
    [CAP_SHIELD]: "美国队长 +1 防御并获得回击 1（被攻击后对攻击者造成 1 点伤害）。",
    [CAP_HELMET]: "英雄身份下将要被击败时，改为生命设为 1 并弃掉头盔。",
    "captain-america-event-heroic-strike": "对 1 个敌人造成 6 点伤害；若支付资源中含 [能量]，额外击晕该敌人。",
    "captain-america-event-shield-toss": "自选弃掉 X 张手牌，盾牌返回手牌，对 X 个不同敌人各造成 4 点伤害。",
    "cap-event-strength-in-numbers": "牌桌点选要横置的盟友（可多选、可不选）→ 每横置 1 个盟友抽 1 张牌。",
    "cap-event-avengers-assemble": "重整所有复仇者角色（含英雄），场上每个复仇者 +1 攻击 / +1 化解至本轮结束。",
    [AVENGERS_TOWER]: "所有盟友均为复仇者时盟友上限 +1；横置后本轮下一个复仇者盟友费用 -1。",
    [QUINJET]: "每轮开始时放置 1 个时间指示物；直接免费放置 1 个费用不超过指示物数的复仇者盟友并弃置自身。",
    "ms-marvel-hero-ms-marvel": "「变形基因」：打出攻击 / 化解 / 防御事件后弹窗询问，横置惊奇女士将该事件返回手牌。",
    "ms-marvel-alter-ego-kamala-khan": "「少年意气」：从牌库顶弃牌直到弃掉 1 张惊奇女士牌并将其加入手牌（每轮 1 次）。",
    [EMBIGGEN]: "打出攻击事件时弹窗询问，横置后该事件伤害 +2。",
    [SHRINK]: "打出化解事件时弹窗询问，横置后该事件移除威胁 +2。",
    "ms-marvel-support-bruno-carrelli": "存 1 张手牌在此，之后取回最多 3 张（随存档保存）。",
    "msm-ally-lockjaw": "可从弃牌堆打出（需支付费用；点击弃牌数打开弃牌堆）。",
    "msm-ally-nova": "敌人攻击英雄时弹窗询问，横置新星并支付 1 资源 → 对该敌人造成 2 点伤害。",
    "ms-marvel-ally-red-dagger": "被击败时若可支付 2 个不同类型资源：弹窗询问是否发动，发动后由玩家挑选资源牌支付 → 对 1 个敌人造成 2 点伤害并返回手牌。",
    "hawkeye-hero-hawkeye": "「快速射击」：横置鹰眼 → 重整鹰眼之弓（每轮 1 次）。",
    "hawkeye-alter-ego-clint-barton": "「首选武器」：花费 1 资源从牌库 / 弃牌堆查找鹰眼之弓加入手牌（每轮 1 次）。",
    [BOW]: "鹰眼 +1 攻击；箭矢事件需横置鹰眼之弓，且攻击时忽略回击（远程）。",
    [QUIVER]: "横置后从牌库顶 5 张查找 1 张箭矢事件附属在此，可如同手牌直接打出。",
    "crossbones": "交叉骨 3 阶段：每击败一阶段反派进入下一主线密谋并回满生命；1B 起每轮 +1 威胁；B 面翻开时翻 1 张试验性武器；武器附属提供攻击/密谋加成与穿刺。",
    "absorbing-man": "吸收人开局翻出 1 张环境并洗混遭遇牌库；反派环节步骤一后主线密谋 +1 延时指示物；环境赋予元素特性且新环境进场弃掉旧环境；无人防御时按环境触发强制响应。",
};

/** 供 store 的 applyCustomExpansion 识别的 key 集合（用于断言遗漏） */
export const CUSTOM_KEYS = new Set<string>([
    ...Object.values(EXPANSION_EVENT_EFFECTS).flat().filter((e): e is { t: "custom"; key: string } => e.t === "custom").map((e) => e.key),
    ...Object.values(EXPANSION_ALLY_ENTER_EFFECTS).flat().filter((e): e is { t: "custom"; key: string } => e.t === "custom").map((e) => e.key),
    ...Object.values(EXPANSION_HERO_ABILITIES).flatMap((a) => a.effects).filter((e): e is { t: "custom"; key: string } => e.t === "custom").map((e) => e.key),
    ...Object.values(EXPANSION_CARD_ABILITIES).flatMap((l) => l.flatMap((a) => a.effects)).filter((e): e is { t: "custom"; key: string } => e.t === "custom").map((e) => e.key),
    ...Object.values(EXPANSION_ALLY_ABILITIES).flatMap((l) => l.flatMap((a) => a.effects)).filter((e): e is { t: "custom"; key: string } => e.t === "custom").map((e) => e.key),
    ...Object.values(EXPANSION_TREACHERY_EFFECTS).flat().filter((e): e is { t: "custom"; key: string } => e.t === "custom").map((e) => e.key),
    ...Object.values(EXPANSION_SIDE_SCHEME_REVEAL).flat().filter((e): e is { t: "custom"; key: string } => e.t === "custom").map((e) => e.key),
    ...Object.values(EXPANSION_MINION_REVEAL).flat().filter((e): e is { t: "custom"; key: string } => e.t === "custom").map((e) => e.key),
]);

export type ExpansionStatus = StatusKind;
