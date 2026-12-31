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
/* 第二批英雄包关键卡 */
export const MJOLNIR = "thor-upgrade-mjolnir";
export const JARNBJORN = "thor-upgrade-jarnbjorn";
export const HALF_OF_HEROES = "thor-support-hall-of-heroes";
/* 第三批英雄包关键卡 */
export const BLACK_WIDOWS_GAUNTLET = "black-widow-upgrade-black-widows-gauntlet";
export const SYNTH_SUIT = "black-widow-upgrade-synth-suit";
export const GAMORAS_SWORD = "gam-upgrade-gamoras-sword";
export const KEEN_INSTINCTS = "gam-upgrade-keen-instincts";
export const SCARLET_WITCH_CREST = "scw-upgrade-scarlet-witchs-crest";
export const CRIMINAL_ENTERPRISE = "risky-business-environment-criminal-enterprise";
export const STATE_OF_MADNESS = "risky-business-environment-state-of-madness";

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
    "taskmaster-attachment-taskmasters-sword": { attack: 1 },
    "taskmaster-attachment-taskmasters-shield": {},
    "taskmaster-attachment-photographic-reflexes": {},
    "red-skull-attachment-red-skulls-luger": { attack: 1, scheme: 1 },
    "red-skull-attachment-red-skulls-right-hook": {},
    "zola-attachment-defensive-programming": {},
    "zola-attachment-neurological-implants": {},
    "zola-attachment-pain-inhibitors": {},
    "bulldozer-attachment-bulldozers-helmet": { attack: 1 },
    "thunderball-attachment-ball-and-chain": { attack: 1 },
    "thunderball-attachment-radioactive-buildup": { attack: 3 },
    "piledriver-attachment-distracting-taunts": { scheme: 1 },
    "piledriver-attachment-held-hostage": {},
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
    // 托尔签名
    "thor-event-invulnerability": [{ t: "status", status: "tough", target: "hero" }],
    "thor-event-for-asgard": [
        { t: "tutor", match: "阿斯加德", from: "deckDiscard", to: "hand", shuffle: true },
    ],
    "thor-event-get-over-here": [{ t: "custom", key: "getOverHere" }],
    "thor-event-defender-of-the-nine-realms": [
        { t: "custom", key: "defenderOfNineRealms" },
    ],
    "thor-event-hammer-throw": [{ t: "custom", key: "hammerThrow" }],
    "thor-event-lightning-strike": [{ t: "custom", key: "lightningStrike" }],
    "thor-event-second-wind": [{ t: "custom", key: "secondWind" }],
    // 绿巨人签名
    "hulk-event-crushing-blow": [{ t: "custom", key: "crushingBlow" }],
    "hulk-event-sub-orbital-leap": [{ t: "custom", key: "subOrbitalLeap" }],
    "hulk-event-thunderclap": [{ t: "custom", key: "thunderclap" }],
    "hulk-event-unstoppable-force": [{ t: "custom", key: "unstoppableForce" }],
    // 快银签名
    "qsv-event-always-be-running": [{ t: "ready", target: "hero" }],
    "qsv-event-beat-em-up": [{ t: "custom", key: "beatEmUp" }],
    "qsv-event-double-time": [{ t: "custom", key: "doubleTime" }],
    "qsv-event-maximum-velocity": [
        { t: "buff", attack: 2, thwart: 2, defense: 2, target: "hero", until: "endOfPhase" },
    ],
    "qsv-event-side-step": [{ t: "custom", key: "sideStep" }],
    "qsv-event-speed-cyclone": [{ t: "custom", key: "speedCyclone" }],
    "qsv-event-united-we-stand": [{ t: "custom", key: "unitedWeStand" }],
    "qsv-event-order-and-chaos": [{ t: "custom", key: "orderAndChaos" }],
    // 黑寡妇签名与备战（black-widow / bkw）
    "black-widow-event-covert-ops": [
        { t: "thwart", n: 4 },
        { t: "status", status: "confused", target: "villain" },
    ],
    "black-widow-event-dance-of-death": [{ t: "custom", key: "danceOfDeath" }],
    "bkw-event-stealth-strike": [{ t: "custom", key: "stealthStrike" }],
    // 卡魔拉签名（gam）
    "gam-event-set-the-pace": [{ t: "damage", n: 2, target: "enemy", log: "特技动作" }],
    "gam-event-set-the-pace-2": [{ t: "thwart", n: 1 }],
    "gam-event-clobber": [{ t: "custom", key: "clobber" }],
    "gam-event-decisive-blow": [{ t: "custom", key: "decisiveBlow" }],
    "gam-event-acrobatic-move": [{ t: "custom", key: "acrobaticMove" }],
    "gam-event-pivotal-moment": [{ t: "custom", key: "pivotalMoment" }],
    "gam-event-hit-and-run": [
        { t: "damage", n: 2, target: "enemy", log: "连打带跑" },
        { t: "thwart", n: 2 },
    ],
    "gam-event-plan-of-attack": [{ t: "custom", key: "planOfAttack" }],
    "gam-event-forward-momentum": [
        { t: "ready", target: "hero" },
        { t: "thwart", n: 2 },
    ],
    "gam-event-true-grit": [
        { t: "damage", n: 2, target: "villain", log: "第一击" },
    ],
    // 猩红女巫签名（scw）
    "scw-event-bait-and-switch": [{ t: "custom", key: "baitAndSwitch" }],
    "scw-event-browbeat": [{ t: "custom", key: "browbeat" }],
    "scw-event-chaos-magic": [{ t: "custom", key: "chaosMagic" }],
    "scw-event-crisis-averted": [{ t: "thwart", n: 6, mentalBonus: 0 }],
    "scw-event-hex-bolt": [{ t: "custom", key: "hexBolt" }],
    "scw-event-molecular-decay": [{ t: "custom", key: "molecularDecay" }],
    "scw-event-multitasking": [{ t: "custom", key: "multitasking" }],
    "scw-event-recuperation": [{ t: "custom", key: "recuperation" }],
    "scw-event-spiritual-meditation": [{ t: "custom", key: "spiritualMeditation" }],
    "scw-event-swift-retribution": [{ t: "custom", key: "swiftRetribution" }],
    "scw-event-turn-the-tide": [{ t: "damage", n: 3, target: "enemy", log: "扭转局势" }],
    /* ---- 第四批：蚁人（ant） ---- */
    "ant-event-assess-the-situation": [{ t: "custom", key: "assessSituation" }],
    "ant-event-call-for-aid": [{ t: "custom", key: "callForAid" }],
    "ant-event-first-aid": [{ t: "custom", key: "antFirstAid" }],
    "ant-event-giant-stomp": [{ t: "custom", key: "giantStomp" }],
    "ant-event-hive-mind": [{ t: "custom", key: "hiveMind" }],
    "ant-event-lay-down-the-law": [{ t: "custom", key: "layDownTheLaw" }],
    "ant-event-moment-of-triumph": [{ t: "custom", key: "momentOfTriumph" }],
    "ant-event-muster-courage": [{ t: "custom", key: "musterCourage" }],
    "ant-event-resize": [{ t: "custom", key: "resize" }],
    "ant-event-swarm-tactics": [{ t: "custom", key: "swarmTactics" }],
    /* ---- 第四批：黄蜂女（wsp / ant 属性） ---- */
    "ant-event-moxie": [{ t: "custom", key: "moxie" }],
    "wsp-event-giant-help": [{ t: "custom", key: "giantHelp" }],
    "wsp-event-into-the-fray": [{ t: "custom", key: "intoTheFray" }],
    "wsp-event-perseverance": [{ t: "custom", key: "wspPerseverance" }],
    "wsp-event-pinpoint-strike": [{ t: "custom", key: "pinpointStrike" }],
    "wsp-event-rapid-growth": [{ t: "custom", key: "rapidGrowth" }],
    "wsp-event-running-interference": [{ t: "custom", key: "runningInterference" }],
    "wsp-event-surprise-attack": [{ t: "custom", key: "surpriseAttack" }],
    "wsp-event-swarm-tactics": [{ t: "custom", key: "wspSwarmTactics" }],
    "wsp-event-wasp-sting": [{ t: "custom", key: "waspSting" }],
    /* ---- 第四批：奇异博士（doctor-strange / drs） ---- */
    "doctor-strange-event-astral-projection": [{ t: "custom", key: "astralProjection" }],
    "doctor-strange-event-magic-blast": [{ t: "custom", key: "magicBlast" }],
    "doctor-strange-event-master-of-the-mystic-arts": [{ t: "custom", key: "masterOfMysticArts" }],
    "doctor-strange-event-mystical-studies": [
        { t: "tutor", match: "奇异博士", from: "deckDiscard", to: "hand", shuffle: true },
    ],
    "doctor-strange-event-protective-ward": [{ t: "custom", key: "protectiveWard" }],
    "drs-event-desperate-defense": [{ t: "custom", key: "desperateDefense" }],
    "drs-event-foiled": [{ t: "custom", key: "foiled" }],
    "drs-event-momentum-shift": [{ t: "custom", key: "momentumShift" }],
    "drs-event-skilled-strike": [{ t: "custom", key: "skilledStrike" }],
    "drs-event-warning": [{ t: "custom", key: "warning" }],
    /* ---- 第四批：蜘蛛女（spider-woman） ---- */
    "spider-woman-event-contaminant-immunity": [
        { t: "heal", n: 3, target: "self" },
        { t: "status", status: "tough", target: "hero" },
    ],
    "spider-woman-event-inconspicuous": [{ t: "thwart", n: 3 }],
    "spider-woman-event-pheromones": [
        { t: "status", status: "stunned", target: "enemy" },
        { t: "status", status: "confused", target: "enemy" },
    ],
    "spider-woman-event-self-propelled-glide": [{ t: "custom", key: "selfPropelledGlide" }],
    "spider-woman-event-venom-blast": [{ t: "damage", n: 5, target: "enemy", log: "毒液爆破" }],
    /* ---- 第四批：星爵（stld） ---- */
    "stld-event-agile-flight": [{ t: "custom", key: "agileFlight" }],
    "stld-event-air-supremacy": [{ t: "custom", key: "airSupremacy" }],
    "stld-event-blaze-of-glory": [{ t: "custom", key: "blazeOfGlory" }],
    "stld-event-daring-escape": [{ t: "custom", key: "daringEscape" }],
    "stld-event-dive-bomb": [{ t: "custom", key: "diveBomb" }],
    "stld-event-ever-vigilant": [{ t: "custom", key: "everVigilant" }],
    "stld-event-gutsy-move": [{ t: "custom", key: "gutsyMove" }],
    "stld-event-sliding-shot-2": [{ t: "custom", key: "slidingShot" }],
    "stld-event-sliding-shot": [{ t: "custom", key: "slidingShot" }],
    /* ---- 补零引用玩家牌 ---- */
    "hlk-event-to-the-rescue": [{ t: "thwart", n: 2 }],
    "hlk-event-drop-kick": [{ t: "custom", key: "dropKick" }],
    "hlk-event-inspiring-presence": [{ t: "custom", key: "inspiringPresence" }],
    "hlk-event-toe-to-toe": [{ t: "custom", key: "toeToToe" }],
    "hlk-event-youll-pay-for-that": [{ t: "custom", key: "youllPayForThat" }],
    "scw-event-last-stand": [{ t: "custom", key: "lastStand" }],
};

/** 响应 / 打断牌（不提供主动出牌按钮） */
export const EXPANSION_REACTIVE_EVENTS: Record<string, string> = {
    "wsp-event-all-for-one": "响应：变换为英雄身份后弹窗询问是否打出（本轮 +1 化解/+1 攻击/+1 防御）",
    "cap-event-expert-defense": "打断（防御）：英雄防御攻击时弹窗询问是否打出（+3 防御值）",
    "captain-america-event-shield-block": "打断（防御）：将要承受伤害时弹窗询问是否打出（横置队长防止全部伤害）",
    "ms-marvel-event-wiggle-room": "打断（防御）：将要承受伤害时弹窗询问是否打出（防止 3 点伤害并抽 1 张）",
    /* ---- 基础能力打断（完整实现） ---- */
    "thor-event-mean-swing": "打断（基础攻击）：英雄进行基础攻击时弹窗询问是否打出（横置武器升级 +3 攻击）",
    "thor-event-teamwork": "打断（基础攻击/化解）：使用基础能力时弹窗询问是否打出（横置盟友并加入其能力值）",
    "hulk-event-hulk-smash": "打断（基础攻击）：英雄进行基础攻击时弹窗询问是否打出（+10 攻击，纯物理支付获得溢伤）",
    "gam-event-first-hit": "打断（防御）：增效牌翻开时弹窗询问是否打出（取消增效图标，每取消 1 个对反派造成 1 点伤害）",
    "scw-event-warp-reality": "打断（翻牌）：翻开遭遇牌时弹窗询问是否打出（取消其效果并弃掉，再弃等同增效数的遭遇牌）",
    "qsv-event-never-back-down": "打断（防御）：英雄防御攻击时弹窗询问是否打出（+2 防御值；未受伤则击晕攻击者）",
    "gam-event-crosscounter": "打断（攻击/防御/化解）：将要承受伤害时弹窗询问是否打出（防止 3 点伤害，对 1 个敌人造成 1 点伤害并化解 1 点）",
};

/** 主动出牌额外条件 */
export const EXPANSION_EVENT_NEEDS: Record<string, string> = {
    ...Object.fromEntries([...ARROW_EVENTS].map((id) => [id, "arrow"])),
    "msm-ally-lockjaw": "lockjawInHandOrDiscard",
    "qsv-event-speed-cyclone": "minCost1",
    "thor-event-lightning-strike": "minCost1",
    "qsv-event-order-and-chaos": "scarletWitchInPlay",
    "scw-event-chaos-magic": "minCost1",
    "scw-event-spiritual-meditation": "needHand",
    /* ---- 第四批出牌条件 ---- */
    "ant-event-giant-stomp": "giantForm",
    "ant-event-hive-mind": "tinyForm",
    "ant-event-lay-down-the-law": "avengerIdentity",
    "wsp-event-running-interference": "avengerIdentity",
    "stld-event-agile-flight": "aerialIdentity",
    "stld-event-air-supremacy": "aerialIdentity",
    "stld-event-dive-bomb": "aerialIdentity",
    "stld-event-sliding-shot-2": "elementGun",
    "stld-event-blaze-of-glory": "needHand",
    "doctor-strange-event-master-of-the-mystic-arts": "strangeSpell",
    "gam-ally-drax": "guardianIdentity",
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
    "thor-ally-lady-sif": [{ t: "ready", target: "hero" }],
    "thor-ally-valkyrie": [{ t: "custom", key: "valkyrie" }],
    "thor-ally-heimdall": [{ t: "custom", key: "heimdall" }],
    "hlk-ally-sentry": [{ t: "custom", key: "sentryEnter" }],
    "qsv-ally-multiple-man": [{ t: "custom", key: "multipleMan" }],
    "bkw-ally-agent-coulson": [{ t: "custom", key: "coulsonEnter" }],
    "gam-ally-nebula": [{ t: "custom", key: "nebulaEnter" }],
    "gam-ally-angela": [{ t: "custom", key: "angelaEnter" }],
    /* ---- 第四批盟友进场 ---- */
    "ant-ally-ant-man": [{ t: "custom", key: "antPymAlly" }],
    "ant-ally-wasp": [{ t: "custom", key: "antWaspAlly" }],
    "wsp-ally-wasp": [{ t: "custom", key: "waspPymAlly" }],
    "wsp-ally-ironheart": [{ t: "draw", n: 1 }],
    "wsp-ally-spider-man": [{ t: "custom", key: "wspSpiderManAlly" }],
    "wsp-ally-thor": [{ t: "custom", key: "wspThorAlly" }],
    "drs-ally-brother-voodoo": [{ t: "lookTopPick", n: 5 }],
    "drs-ally-iron-fist": [{ t: "counter", op: "add", counter: "mystic", n: 2, target: "self" }],
    "spider-woman-ally-captain-marvel": [],
    "stld-ally-nova-prime": [{ t: "custom", key: "novaPrimeEnter" }],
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
    [MJOLNIR]: { attack: 1 },
    "thor-upgrade-thors-helmet": { hp: 5 },
    [JARNBJORN]: {},
    "thor-upgrade-god-of-thunder": {},
    "thor-upgrade-enhanced-physique": {},
    "hulk-upgrade-immovable-object": { hp: 4 },
    "hulk-upgrade-boundless-rage": { attack: 1 },
    "qsv-upgrade-accelerated-reflex": { defense: 1 },
    "qsv-upgrade-hyper-perception": { thwart: 1 },
    "qsv-upgrade-reinforced-sinew": { attack: 1 },
    "qsv-upgrade-brute-force": { attack: 1 },
    "qsv-upgrade-friction-resistance": {},
    "qsv-upgrade-nerves-of-steel": {},
    "qsv-upgrade-sense-of-justice": {},
    "qsv-upgrade-adrenaline-rush": {},
    "qsv-upgrade-civic-duty": {},
    /* 第三批英雄 */
    [BLACK_WIDOWS_GAUNTLET]: {},
    [SYNTH_SUIT]: { defense: 1 },
    [GAMORAS_SWORD]: {},
    [KEEN_INSTINCTS]: {},
    "gam-upgrade-comms-implant": {},
    "gam-upgrade-godslayer": {},
    "bkw-support-quincarrier": {},
    [SCARLET_WITCH_CREST]: {},
    "scw-upgrade-magic-shield": {},
    /* ---- 第四批被动加成 ---- */
    "wsp-upgrade-wasps-helmet": {},
    "wsp-upgrade-bio-synthetic-wings": {},
    "wsp-upgrade-red-room-training": {},
    "ant-upgrade-reinforced-suit": {},
    "ant-upgrade-ant-mans-helmet": {},
    "ant-upgrade-giant-strength": {},
    "doctor-strange-upgrade-cloak-of-levitation": {},
    "doctor-strange-upgrade-magical-enhancements": { attack: 1, thwart: 1, defense: 1 },
    "drs-upgrade-the-sorcerer-supreme": {},
    "drs-upgrade-unflappable": {},
    "spider-woman-upgrade-finesse": {},
    "stld-upgrade-element-gun": {},
    "stld-upgrade-jet-boots": {},
    "stld-upgrade-leader-of-the-guardians": {},
    "stld-upgrade-star-lords-helmet": {},
    "stld-upgrade-laser-blaster": {},
    "stld-upgrade-pulse-grenade": {},
};

export const EXPANSION_COUNTER_CARDS: Record<string, number> = {
    "cap-upgrade-enhanced-awareness": 3,
    "msm-upgrade-enhanced-reflexes": 3,
    [ENERGY_BARRIER]: 3,
    "drs-support-the-night-nurse": 3,
    "crossbones-attachment-crossbones-machine-gun": 2,
    "thor-upgrade-enhanced-physique": 3,
    [HALF_OF_HEROES]: 0,
    [BLACK_WIDOWS_GAUNTLET]: 0,
    [GAMORAS_SWORD]: 0,
    [KEEN_INSTINCTS]: 0,
    [SCARLET_WITCH_CREST]: 0,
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
    "thor-alter-ego-odinson": {
        id: "worthiness",
        label: "资格：查找【姆乔尔尼尔】加入手牌",
        form: "alter_ego",
        effects: [
            { t: "tutor", match: MJOLNIR, from: "deckDiscard", to: "hand", shuffle: true },
        ],
    },
    "hulk-alter-ego-bruce-banner": {
        id: "bruce-experiment",
        label: "实验研究：抽 1 张牌 → 自选弃掉 1 张手牌",
        form: "alter_ego",
        effects: [{ t: "custom", key: "bruceExperiment" }],
    },
    "qsv-alter-ego-pietro-maximoff": {
        id: "sibling-speed",
        label: "超能姐弟：自选弃掉 2 张手牌 → 抽 2 张（旺达在场抽 3 张）",
        form: "alter_ego",
        needHand: true,
        effects: [{ t: "custom", key: "siblingSpeed" }],
    },
    "scw-alter-ego-wanda-maximoff": {
        id: "sibling-speed-wanda",
        label: "超能姐弟：自选弃掉 2 张手牌 → 抽 2 张（皮特罗在场抽 3 张）",
        form: "alter_ego",
        needHand: true,
        effects: [{ t: "custom", key: "siblingSpeed" }],
    },
    "gam-alter-ego-gamora": {
        id: "gamora-look-top",
        label: "足智多谋：查看牌库顶 1 张牌，若为攻击 / 化解事件则抽取",
        form: "alter_ego",
        effects: [{ t: "custom", key: "gamoraLookTop" }],
    },
    /* ---- 第四批英雄能力 ---- */
    "wsp-alter-ego-nadia-van-dyne": {
        id: "nadia-lab",
        label: "天才少女实验室：将弃牌堆最多 2 张印刷有资源的卡洗回牌库",
        form: "alter_ego",
        effects: [{ t: "custom", key: "nadiaLab" }],
    },
    "doctor-strange-hero-doctor-strange": {
        id: "spell-mastery",
        label: "法术精通：横置奇异博士并支付咒术牌库顶牌费用 → 结算其特殊异能",
        form: "hero",
        exhaustHero: true,
        effects: [{ t: "custom", key: "spellMastery" }],
    },
    "doctor-strange-alter-ego-stephen-strange": {
        id: "strange-talent",
        label: "天赋异禀：弃掉咒术牌库顶 1 张卡牌（每环节仅限一次）",
        form: "alter_ego",
        effects: [{ t: "custom", key: "strangeTalent" }],
    },
    "spider-woman-alter-ego-jessica-drew": {
        id: "double-agent",
        label: "双面间谍：查看任意牌库顶 1 张卡牌（每轮仅限一次）",
        form: "alter_ego",
        effects: [{ t: "custom", key: "doubleAgent" }],
    },
    "stld-alter-ego-peter-quill": {
        id: "silver-tongue",
        label: "巧舌如簧：选择 1 张手牌，与牌库顶 1 张卡牌交换（每轮仅限一次）",
        form: "alter_ego",
        effects: [{ t: "custom", key: "silverTongue" }],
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
    /* 托尔 */
    "thor-upgrade-god-of-thunder": [
        {
            id: "god-of-thunder",
            label: "横置：产生 1 个能量资源",
            exhaustSelf: true,
            form: "hero",
            effects: [{ t: "generate", icons: ["energy"] }],
        },
    ],
    "thor-upgrade-enhanced-physique": [
        {
            id: "enhanced-physique",
            label: "横置并消耗 1 力量指示物：产生 1 个物理资源",
            exhaustSelf: true,
            useCounter: true,
            form: "hero",
            effects: [{ t: "generate", icons: ["physical"] }],
        },
    ],
    [HALF_OF_HEROES]: [
        {
            id: "hall-of-heroes",
            label: "横置并消耗 3 荣耀指示物：抽 3 张牌",
            exhaustSelf: true,
            form: "alter_ego",
            effects: [{ t: "custom", key: "hallOfHeroes" }],
        },
    ],
    /* 绿巨人 */
    "hulk-support-banners-laboratory": [
        {
            id: "banner-lab",
            label: "横置：产生 1 个资源",
            exhaustSelf: true,
            form: "alter_ego",
            effects: [{ t: "generate", icons: ["wild"] }],
        },
    ],
    /* 快银 */
    "qsv-upgrade-friction-resistance": [
        {
            id: "friction-resistance",
            label: "横置：产生 1 个资源",
            exhaustSelf: true,
            form: "hero",
            effects: [{ t: "generate", icons: ["wild"] }],
        },
    ],
    "qsv-upgrade-nerves-of-steel": [
        {
            id: "nerves-of-steel",
            label: "横置：为 1 张防御事件产生 1 个能量资源",
            exhaustSelf: true,
            effects: [{ t: "generate", icons: ["energy"], forCardKind: "event" }],
        },
    ],
    "qsv-upgrade-sense-of-justice": [
        {
            id: "sense-of-justice",
            label: "横置：为 1 张化解事件产生 1 个精神资源",
            exhaustSelf: true,
            effects: [{ t: "generate", icons: ["mental"], forCardKind: "event" }],
        },
    ],
    "qsv-upgrade-adrenaline-rush": [
        {
            id: "adrenaline-rush",
            label: "弃掉：本环节英雄 +1 攻击值",
            sacrifice: true,
            effects: [{ t: "buff", attack: 1, target: "hero", until: "endOfPhase" }],
        },
    ],
    "qsv-upgrade-civic-duty": [
        {
            id: "civic-duty",
            label: "弃掉：本环节英雄 +1 化解值",
            sacrifice: true,
            effects: [{ t: "buff", thwart: 1, target: "hero", until: "endOfPhase" }],
        },
    ],
    "qsv-support-serval-industries": [
        {
            id: "serval-industries",
            label: "横置：将弃牌堆最多 2 张快银牌洗回牌库",
            exhaustSelf: true,
            form: "alter_ego",
            effects: [{ t: "custom", key: "servalIndustries" }],
        },
    ],
    /* 黑寡妇 */
    [BLACK_WIDOWS_GAUNTLET]: [
        {
            id: "gauntlet",
            label: "横置：为 1 张备战卡牌产生 1 个任意资源",
            exhaustSelf: true,
            effects: [{ t: "generate", icons: ["wild"] }],
        },
    ],
    [SYNTH_SUIT]: [
        {
            id: "synth-suit",
            label: "横置：重整黑寡妇（触发备战卡牌异能后）",
            exhaustSelf: true,
            form: "hero",
            effects: [{ t: "ready", target: "hero" }],
        },
    ],
    "black-widow-support-safe-house-29": [
        {
            id: "safe-house",
            label: "横置：从弃牌堆选择 1 张备战卡牌加入手牌",
            exhaustSelf: true,
            form: "alter_ego",
            effects: [{ t: "custom", key: "safeHouse" }],
        },
    ],
    "bkw-support-quincarrier": [
        {
            id: "quincarrier",
            label: "横置：产生 1 个任意资源",
            exhaustSelf: true,
            effects: [{ t: "generate", icons: ["wild"] }],
        },
    ],
    /* 卡魔拉 */
    [GAMORAS_SWORD]: [
        {
            id: "gamoras-sword",
            label: "横置：打出攻击事件后，对 1 个敌人造成 1 点伤害",
            exhaustSelf: true,
            form: "hero",
            effects: [{ t: "damage", n: 1, target: "enemy", log: "卡魔拉的剑" }],
        },
    ],
    [KEEN_INSTINCTS]: [
        {
            id: "keen-instincts",
            label: "横置：为 1 张攻击或化解事件产生 1 个任意资源",
            exhaustSelf: true,
            effects: [{ t: "generate", icons: ["wild"], forCardKind: "event" }],
        },
    ],
    "gam-support-conditioning-room": [
        {
            id: "conditioning-room",
            label: "横置：将弃牌堆最下方的攻击或化解事件返回手牌，治疗卡魔拉 1 点伤害",
            exhaustSelf: true,
            form: "alter_ego",
            effects: [{ t: "custom", key: "conditioningRoom" }],
        },
    ],
    /* 猩红女巫 */
    [SCARLET_WITCH_CREST]: [
        {
            id: "sw-crest",
            label: "横置：弃掉遭遇牌库顶 1 张卡牌",
            exhaustSelf: true,
            effects: [{ t: "custom", key: "swCrest" }],
        },
    ],
    "scw-upgrade-magic-shield": [
        {
            id: "magic-shield",
            label: "弃掉：防止 3 点伤害",
            sacrifice: true,
            effects: [{ t: "custom", key: "magicShield" }],
        },
    ],
    "scw-support-agatha-harkness": [
        {
            id: "agatha",
            label: "横置：查看牌库顶 3 张，选 1 张加入手牌，其余置底",
            exhaustSelf: true,
            form: "alter_ego",
            effects: [{ t: "lookTopPick", n: 3 }],
        },
    ],
    /* ---- 第四批场上牌能力 ---- */
    "ant-upgrade-wrist-gauntlets": [
        {
            id: "wrist-giant",
            label: "巨大身份：横置并支付 1 资源 → 击晕 1 个敌人",
            exhaustSelf: true,
            form: "hero",
            cost: 1,
            effects: [{ t: "custom", key: "wristGiant" }],
        },
        {
            id: "wrist-tiny",
            label: "微小身份：横置并支付 1 资源 → 使 1 个敌人困惑",
            exhaustSelf: true,
            form: "hero",
            cost: 1,
            effects: [{ t: "custom", key: "wristTiny" }],
        },
    ],
    "ant-support-army-of-ants": [
        {
            id: "army-of-ants",
            label: "微小身份：横置 → 对 1 个敌人造成 1 点伤害",
            exhaustSelf: true,
            form: "hero",
            effects: [{ t: "custom", key: "armyOfAnts" }],
        },
    ],
    "ant-support-team-building-exercise": [
        {
            id: "team-building",
            label: "横置 → 打出 1 张与英雄有相同特性的手牌，费用 -1",
            exhaustSelf: true,
            form: "hero",
            effects: [{ t: "custom", key: "teamBuilding" }],
        },
    ],
    "wsp-upgrade-bio-synthetic-wings": [
        {
            id: "bio-wings",
            label: "微小身份：横置 → 防止 1 点伤害",
            exhaustSelf: true,
            form: "hero",
            effects: [{ t: "custom", key: "bioWings" }],
        },
    ],
    "doctor-strange-upgrade-cloak-of-levitation": [
        {
            id: "cloak",
            label: "横置悬浮斗篷 → 重整奇异博士",
            exhaustSelf: true,
            form: "hero",
            effects: [{ t: "ready", target: "hero" }],
        },
    ],
    "doctor-strange-upgrade-the-eye-of-agamotto": [
        {
            id: "eye-of-agamotto",
            label: "横置 → 产生 1 个任意资源",
            exhaustSelf: true,
            form: "hero",
            effects: [{ t: "generate", icons: ["wild"] }],
        },
    ],
    "doctor-strange-support-sanctum-sanctorum": [
        {
            id: "sanctum",
            label: "横置 → 将弃牌堆 1 张法术牌洗回牌库并抽 1 张牌",
            exhaustSelf: true,
            form: "alter_ego",
            effects: [{ t: "custom", key: "sanctum" }],
        },
    ],
    "doctor-strange-ally-wong": [
        {
            id: "wong-heal",
            label: "横置王 → 治疗你身份 1 点伤害",
            exhaustSelf: true,
            effects: [{ t: "custom", key: "wongHeal" }],
        },
        {
            id: "wong-mill",
            label: "横置王 → 弃掉咒术牌库顶 1 张卡牌",
            exhaustSelf: true,
            effects: [{ t: "custom", key: "wongMill" }],
        },
    ],
    "spider-woman-upgrade-finesse": [
        {
            id: "finesse",
            label: "横置 → 为 1 张风格卡牌产生 1 个任意资源",
            exhaustSelf: true,
            form: "hero",
            effects: [{ t: "generate", icons: ["wild"] }],
        },
    ],
    "spider-woman-upgrade-finesse-2": [
        {
            id: "apartment",
            label: "横置 → 在牌库顶 5 张中查找 1 张风格卡牌加入手牌并洗混",
            exhaustSelf: true,
            form: "alter_ego",
            effects: [{ t: "custom", key: "jessicaApartment" }],
        },
    ],
    "stld-upgrade-element-gun": [
        {
            id: "element-gun",
            label: "横置并花费 1 资源 → 对 1 个敌人造成 3 点穿刺伤害",
            exhaustSelf: true,
            form: "hero",
            cost: 1,
            effects: [{ t: "custom", key: "elementGun" }],
        },
    ],
    "stld-upgrade-jet-boots": [
        {
            id: "jet-boots",
            label: "横置 → 每有 1 张正面朝下遭遇牌，防止 1 点伤害",
            exhaustSelf: true,
            form: "hero",
            effects: [{ t: "custom", key: "jetBoots" }],
        },
    ],
    "stld-upgrade-pulse-grenade": [
        {
            id: "pulse-grenade",
            label: "弃掉 → 弃遭遇牌库顶 2 张，每个增效图标对 1 个敌人造成 1 点伤害",
            sacrifice: true,
            form: "hero",
            effects: [{ t: "custom", key: "pulseGrenade" }],
        },
    ],
    "stld-support-c-i-t-t": [
        {
            id: "citt",
            label: "横置并花费 2 资源 → 重整 1 个护卫队角色",
            exhaustSelf: true,
            form: "hero",
            cost: 2,
            effects: [{ t: "custom", key: "citt" }],
        },
    ],
    "stld-support-target-practice": [
        {
            id: "target-practice",
            label: "弃掉 → 携带武器升级的盟友本次攻击 +2 攻击值",
            sacrifice: true,
            effects: [{ t: "custom", key: "targetPractice" }],
        },
    ],
    /* ---- 补零引用场上牌 ---- */
    "hlk-upgrade-martial-prowess": [
        {
            id: "martial-prowess",
            label: "横置：为 1 张攻击事件产生 1 个物理资源",
            exhaustSelf: true,
            effects: [{ t: "generate", icons: ["physical"], forCardKind: "event" }],
        },
    ],
    "hlk-upgrade-resourceful": [
        {
            id: "resourceful",
            label: "弃掉：产生 1 个任意资源",
            sacrifice: true,
            effects: [{ t: "generate", icons: ["wild"] }],
        },
    ],
    "hlk-support-beat-cop": [
        {
            id: "beat-cop-threat",
            label: "横置：将 1 个密谋上的 1 点威胁移动到此",
            exhaustSelf: true,
            effects: [{ t: "custom", key: "beatCopThreat" }],
        },
        {
            id: "beat-cop-damage",
            label: "横置并弃掉：此处每有 1 点威胁，对 1 个爪牙造成 1 点伤害",
            exhaustSelf: true,
            sacrifice: true,
            effects: [{ t: "custom", key: "beatCopDamage" }],
        },
    ],
    /* ---- 补零玩家牌主动能力 ---- */
    "drs-support-the-night-nurse": [
        {
            id: "night-nurse",
            label: "横置并移除 1 个医疗指示物 → 治疗 1 位英雄 1 点伤害并弃其 1 张状态卡",
            exhaustSelf: true,
            useCounter: true,
            effects: [{ t: "custom", key: "nightNurse" }],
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
    "scw-ally-quicksilver": [
        {
            id: "qsv-ally-ready",
            label: "重整快银（每个环节仅限一次）",
            effects: [{ t: "custom", key: "qsvAllyReady" }],
        },
    ],
    "scw-ally-speed": [
        {
            id: "speed-ready",
            label: "化解后重整疾速（每轮仅限一次）",
            effects: [{ t: "custom", key: "speedReady" }],
        },
    ],
    "scw-ally-wiccan": [
        {
            id: "wiccan-hex",
            label: "弃掉遭遇牌库顶 1 张，每有 1 个增效图标对 1 个敌人造成 1 点伤害",
            effects: [{ t: "custom", key: "wiccanHex" }],
        },
    ],
    "bkw-ally-quake": [
        {
            id: "quake",
            label: "横置：对 1 个爪牙造成 2 点伤害",
            exhaustSelf: true,
            effects: [{ t: "damage", n: 2, target: "minion", log: "震波女" }],
        },
    ],
    /* ---- 第四批盟友主动能力 ---- */
    "drs-ally-clea": [],
    "drs-ally-iron-fist": [
        {
            id: "iron-fist-mystic",
            label: "移除 1 个秘法指示物 → 击晕 1 个敌人并造成 1 点伤害",
            useCounter: true,
            effects: [{ t: "custom", key: "ironFistMystic" }],
        },
    ],
    "spider-woman-ally-captain-marvel": [
        {
            id: "cm-ally-basic",
            label: "使用基础能力后抽 1 张牌",
            effects: [{ t: "draw", n: 1 }],
        },
    ],
    "stld-ally-cosmo": [
        {
            id: "cosmo",
            label: "横置科斯莫 → 指定卡牌类型并弃牌库顶 1 张",
            exhaustSelf: true,
            effects: [{ t: "custom", key: "cosmo" }],
        },
    ],
    "qsv-ally-warlock": [
        {
            id: "warlock-heal",
            label: "横置并花费 1 资源 → 治疗术士最多 2 点伤害",
            exhaustSelf: true,
            cost: 1,
            effects: [{ t: "custom", key: "warlockHeal" }],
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
    // 模仿大师剧本
    "taskmaster-treachery-hunted-by-hydra": [
        { t: "addThreat", n: 1 },
        { t: "custom", key: "huntedByHydra" },
    ],
    "taskmaster-treachery-mimicry": [{ t: "custom", key: "mimicry" }],
    // 红骷髅剧本
    "red-skull-treachery-bitter-rival": [{ t: "custom", key: "bitterRival" }],
    "red-skull-treachery-infinite-power": [
        { t: "status", status: "tough", target: "villain" },
        {
            t: "if",
            cond: { isHero: true },
            then: [{ t: "villainStrike", label: "无限之力" }],
            else: [{ t: "custom", key: "villainScheme" }],
        },
    ],
    "red-skull-treachery-spreading-lies": [
        { t: "addThreat", n: 2 },
        { t: "addThreat", n: 2, target: "allSides" },
        { t: "status", status: "tough", target: "villain" },
    ],
    // 佐拉剧本
    "zola-treachery-mind-ray": [
        {
            t: "if",
            cond: { isHero: true },
            then: [{ t: "custom", key: "mindRayHero" }],
            else: [{ t: "custom", key: "mindRayAlter" }],
        },
    ],
    "zola-treachery-technological-enhancements": [
        { t: "surge" },
        { t: "custom", key: "addTestCounter" },
    ],
    // 绿魔（风险事业）剧本
    "risky-business-treachery-all-in-a-days-work": [{ t: "custom", key: "daysWork" }],
    "risky-business-treachery-mad-genius": [{ t: "custom", key: "madGenius" }],
    /* ---- 第五批：康 ---- */
    "kang-treachery-energy-blast": [
        {
            t: "if",
            cond: { isHero: true },
            then: [{ t: "villainStrike", label: "能量爆破" }],
            else: [{ t: "custom", key: "kangEnergyBlastAlter" }],
        },
    ],
    "kang-treachery-manipulated-timestream": [{ t: "custom", key: "kangDiscardEvents" }],
    "kang-treachery-past-machinations": [
        { t: "addThreat", n: 1 },
        { t: "custom", key: "kangRevealObligation" },
    ],
    "kang-treachery-time-travel-tactics": [
        { t: "surge" },
        { t: "custom", key: "kangObligationDamage" },
    ],
    /* ---- 第五批：人体强化药剂公式 ---- */
    "mutagen-formula-treachery-death-from-above": [{ t: "custom", key: "goblinStageStrike" }],
    "mutagen-formula-treachery-i-see-you": [{ t: "custom", key: "goblinISeeYou" }],
    "mutagen-formula-treachery-overconfidence": [{ t: "custom", key: "goblinOverconfidence" }],
    "mutagen-formula-treachery-wicked-ambitions": [{ t: "custom", key: "goblinWickedAmbitions" }],
    /* ---- 第五批：拆迁组 ---- */
    "wrecker-treachery-crowbar-toss": [{ t: "custom", key: "wreckerCrowbar" }],
    "wrecker-treachery-mystical-link": [{ t: "custom", key: "wreckerMysticalLink" }],
    "wrecker-treachery-youre-dead-meat": [{ t: "custom", key: "wreckerDeadMeat" }],
    "piledriver-treachery-escape-plan": [{ t: "custom", key: "piledriverEscape" }],
    "piledriver-treachery-uncanny-resilience": [{ t: "custom", key: "piledriverEscape" }],
    "piledriver-treachery-get-wrecked": [{ t: "custom", key: "piledriverGetWrecked" }],
    "piledriver-treachery-oversized-hands": [{ t: "custom", key: "oversizedHands" }],
    "piledriver-treachery-pummel": [{ t: "custom", key: "piledriverPummel" }],
    "bulldozer-treachery-bull-rush": [{ t: "custom", key: "bullRush" }],
    "bulldozer-treachery-headbutt": [{ t: "custom", key: "headbutt" }],
    "bulldozer-treachery-leading-the-charge": [{ t: "custom", key: "leadingTheCharge" }],
    "thunderball-treachery-buddy-system": [{ t: "custom", key: "buddySystem" }],
    "thunderball-treachery-chaos-in-the-prison": [{ t: "custom", key: "chaosInPrison" }],
    "thunderball-treachery-energy-projectiles": [{ t: "custom", key: "energyProjectiles" }],
    "thunderball-treachery-get-wrecked": [{ t: "custom", key: "thunderballGetWrecked" }],
    "thunderball-treachery-ive-been-waiting-for-this": [{ t: "custom", key: "waitingForThis" }],
    "thunderball-treachery-lightning-blast": [{ t: "custom", key: "lightningBlast" }],
    "thunderball-treachery-tactical-prowess": [{ t: "custom", key: "tacticalProwess" }],
    /* ---- 补零引用遭遇牌 ---- */
    "goblin-gimmicks-treachery-intimidation": [{ t: "custom", key: "intimidation" }],
    "goblin-gimmicks-treachery-regenerative-healing": [{ t: "custom", key: "regenerativeHealing" }],
    /* ---- 补零模组诡计 ---- */
    "a-mess-of-things-treachery-tail-sweep": [{ t: "custom", key: "tailSweep" }],
    "anachronauts-treachery-kangs-chosen": [{ t: "custom", key: "kangsChosen" }],
    "mot-treachery-ancient-grudge": [{ t: "custom", key: "ancientGrudge" }],
    "power-drain-treachery-electromagnetic-pulse": [{ t: "custom", key: "electromagneticPulse" }],
    "power-drain-treachery-lightning-bolt": [{ t: "custom", key: "lightningBolt" }],
    "power-drain-treachery-shock-therapy": [{ t: "custom", key: "shockTherapy" }],
};

export const EXPANSION_SIDE_SCHEME_REVEAL: Record<string, ExpansionEffect[]> = {
    "crossbones-side-scheme-cornered-staff": [{ t: "custom", key: "corneredStaff" }],
    "crossbones-side-scheme-crossbones-assault": [],
    "absorbing-man-side-scheme-avalanche": [{ t: "custom", key: "avalanche" }],
    "absorbing-man-side-scheme-super-absorbing-power": [],
    "hydra-assault-side_scheme-hail-hydra": [{ t: "custom", key: "hailHydra" }],
    "hydra-patrol-side-scheme-hydra-patrol": [],
    "taskmaster-side-scheme-captured-by-hydra": [{ t: "custom", key: "capturedByHydra" }],
    "taskmaster-side-scheme-taskmasters-training-camp": [],
    "red-skull-side-scheme-the-sleeper-awakened": [{ t: "custom", key: "sleeperAwakened" }],
    "red-skull-side-scheme-mass-chaos": [{ t: "custom", key: "massChaos" }],
    "zola-side-scheme-hydra-prison": [{ t: "custom", key: "hydraPrison" }],
    "zola-side-scheme-test-subjects": [],
    "zola-side-scheme-zolas-experiments": [],
    "risky-business-side-scheme-collapsing-bridge": [{ t: "custom", key: "collapsingBridge" }],
    "risky-business-side-scheme-oscorp-manufacturing": [],
    "risky-business-side-scheme-payoff": [],
    /* ---- 第五批支线密谋 ---- */
    "kang-side-scheme-corrupted-timestream": [{ t: "custom", key: "corruptedTimestream" }],
    "kang-side-scheme-pinned-down": [{ t: "custom", key: "pinnedDown" }],
    "kang-side-scheme-rampage": [],
    "kang-side-scheme-kangs-dominion": [],
    "mutagen-formula-side-scheme-goblin-reinforcements": [{ t: "custom", key: "goblinReinforcements" }],
    "mutagen-formula-side-scheme-goblin-nation": [],
    "mutagen-formula-side-scheme-overrun": [],
    /* ---- 补零引用支线密谋 ---- */
    "red-skull-side-scheme-censor-the-past": [],
    "red-skull-side-scheme-hydra-reinforcements": [],
    "red-skull-side-scheme-prison-camps": [],
    /* ---- 补零模组支线密谋 ---- */
    "a-mess-of-things-side-scheme-a-mess-of-things": [],
    "anachronauts-side-scheme-the-anachronauts": [],
    "mot-side-scheme-light-of-centuries-sphere": [],
    "power-drain-side-scheme-power-drain": [],
    "running-interference-side-scheme-running-interference": [],
    "temporal-side-scheme-time-portal": [],
};

export const EXPANSION_MINION_REVEAL: Record<string, ExpansionEffect[]> = {
    "crossbones-minion-hydra-bomber": [{ t: "custom", key: "hydraBomber" }],
    "hydra-assault-minion-hydra-jet-trooper": [{ t: "custom", key: "jetTrooper" }],
    "hydra-patrol-minion-hydra-regular": [{ t: "addThreat", n: 1 }],
    "zola-minion-berserk-mutate": [],
    "zola-minion-ultimate-bio-servant": [],
    "zola-minion-zolas-mutate": [{ t: "custom", key: "zolasMutate" }],
    "risky-business-minion-hired-gun": [{ t: "custom", key: "hiredGun" }],
    "risky-business-minion-private-security-specialist": [],
    "mutagen-formula-minion-monster": [{ t: "custom", key: "goblinMonster" }],
    /* ---- 补零模组爪牙 ---- */
    "anachronauts-minion-apocryphus": [{ t: "custom", key: "apocryphus" }],
    "anachronauts-minion-wildrun": [{ t: "discard", n: 1, mode: "random" }],
    "mot-minion-kang-master-of-time": [],
    "running-interference-minion-tombstone": [],
    "temporal-minion-chitauri-soldier": [],
    "temporal-minion-tyrannosaurus-rex": [],
    "wrecker-minion-escaped-convict": [],
    "hydra-assault-minion-hydra-flame-soldier": [],
    "hydra-patrol-minion-hydra-soldier": [],
    "captain-america-nemesis-minion-hydra-soldier": [],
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
    "taskmaster-attachment-taskmasters-sword": { amount: 1 },
    "taskmaster-attachment-taskmasters-shield": { amount: 1 },
    "taskmaster-attachment-photographic-reflexes": { amount: 1 },
    "red-skull-attachment-red-skulls-luger": { amount: 1 },
    "red-skull-attachment-red-skulls-right-hook": { amount: 1 },
    "red-skull-attachment-master-strategist": { amount: 1 },
    "red-skull-attachment-twisted-reality": { amount: 1 },
    "zola-attachment-defensive-programming": { amount: 1 },
    "zola-attachment-neurological-implants": { amount: 1 },
    "zola-attachment-pain-inhibitors": { amount: 1 },
    /* ---- 补零模组附属 ---- */
    "bulldozer-attachment-bulldozers-helmet": { amount: 0 },
    "thunderball-attachment-held-hostage": { amount: 0 },
    "thunderball-attachment-ball-and-chain": { amount: 0 },
    "piledriver-attachment-distracting-taunts": { amount: 1 },
    "running-interference-attachment-all-tied-up": { amount: 1 },
    "running-interference-attachment-media-coverage": { amount: 1 },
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
    /* 第二批英雄 */
    "thor-hero-thor": "「看招！」：英雄基础攻击爪牙后弹窗询问，抽 2 张牌（每轮 1 次）。",
    "thor-alter-ego-odinson": "「资格」：从牌库和弃牌堆查找【姆乔尔尼尔】加入手牌（每轮 1 次）。",
    [MJOLNIR]: "托尔 +1 攻击并获得空中特性。",
    [JARNBJORN]: "英雄基础攻击后若支付了力量资源：弹窗询问，对 1 个敌人造成 2 点伤害。",
    "thor-event-mean-swing": "打断（基础攻击）：横置英雄的 1 个武器升级 → 本次基础攻击 +3 攻击值。",
    "thor-event-teamwork": "打断（基础攻击/化解）：横置 1 个盟友 → 将其攻击值 / 化解值加入本次基础能力。",
    "thor-event-lightning-strike": "花费 X 个资源（玩家自选 X）→ 对反派和每个与你交战的爪牙各造成 X 点伤害；拥有空中特性时忽略不屈。",
    "thor-upgrade-under-surveillance": "附属到主线密谋上；被附属密谋的目标威胁值 +4。",
    "thor-ally-hercules": "每有 1 个与你交战的爪牙，打出费用 -1。",
    "thor-ally-valkyrie": "进场后由玩家选择 1 个爪牙，造成 2 点伤害（若支付含能量资源改为 3 点）。",
    "thor-ally-heimdall": "进场后查看遭遇牌库顶 3 张，由玩家选择 1 张弃掉，其余按原顺序放回。",
    [HALF_OF_HEROES]: "击败爪牙后放置 1 个荣耀指示物；横置并消耗 3 个→抽 3 张牌（第二身份）。",
    "hulk-hero-hulk": "「激怒」：玩家阶段结束时强制弃掉全部手牌。",
    "hulk-alter-ego-bruce-banner": "「实验研究」：抽 1 张牌，然后由玩家自选弃掉 1 张手牌（每轮 1 次）。",
    "hulk-event-hulk-smash": "打断（基础攻击）：支付 3 点资源 → 本次基础攻击 +10 攻击值；若仅以物理资源支付，获得溢伤。",
    "hulk-event-sub-orbital-leap": "移除 1 个密谋上的 3 点威胁；若仅以精神资源支付改为 5 点。",
    "hulk-event-thunderclap": "由玩家多选最多 3 个不同敌人，各造成 3 点伤害。",
    "hulk-event-unstoppable-force": "重整绿巨人；若仅以物理资源支付，抽 1 张牌。",
    "hulk-upgrade-boundless-rage": "绿巨人 +1 攻击；变换身份后弃掉。",
    "hulk-support-banners-laboratory": "布鲁斯·班纳 +2 恢复值；横置产生 1 个资源。",
    "quicksilver-hero-quicksilver": "「超级速度」：使用基础攻击 / 化解 / 防御后弹窗询问，重整快银（每轮 1 次）。",
    "qsv-alter-ego-pietro-maximoff": "「超能姐弟」：自选弃掉 2 张手牌 → 抽 2 张牌（猩红女巫盟友在场改为 3 张）。",
    "qsv-event-double-time": "由玩家选择两项（可重复选同一项）：对 1 个敌人造成 2 点伤害 / 移除 1 个密谋上 2 点威胁。",
    "qsv-event-speed-cyclone": "花费 X 个资源（玩家自选 X）→ 由玩家多选 X 个敌人并将其击晕。",
    "qsv-event-never-back-down": "打断（防御）：英雄防御攻击时弹窗询问打出 → 本次防御 +2 防御值；若未受伤则击晕攻击者。",
    "qsv-event-side-step": "弹窗询问打出，防止 3 点伤害；若支付含能量资源，对 1 个敌人造成 1 点伤害。",
    "qsv-event-united-we-stand": "治疗最多 X 位友方角色每人 1 点伤害，X 为反派阶段编号（最多 3）。",
    "qsv-event-order-and-chaos": "需要猩红女巫在场：弹窗询问打出，取消诡计翻开效果并对反派造成 2 点伤害。",
    "qsv-ally-multiple-man": "进场后由玩家从牌库或手牌查找 1 张【分身人】放置进场。",
    "qsv-ally-scarlet-witch": "打断：猩红女巫使用基础能力时，弃掉遭遇牌库顶 1 张，按增效图标数临时 +能力值。",
    /* 第二批剧本 */
    "taskmaster": "设置：4 张俘虏盟友置于场外，【九头蛇巡逻队】放置进场；玩家变为英雄身份后弃遭遇牌库顶并承受等同增效数的伤害；1B 每次反派环节翻开遭遇牌后，每位英雄身份玩家选择 +1 威胁或承受 1 点伤害。",
    "taskmaster-side-scheme-captured-by-hydra": "翻开时随机扣 1 张俘虏盟友；击败时由击败者拿回手牌。",
    "taskmaster-side-scheme-taskmasters-training-camp": "爪牙进场时给予 1 张不屈状态卡牌。",
    "taskmaster-attachment-photographic-reflexes": "强制打断：玩家攻击模仿大师时防止全部伤害，改为对玩家身份造成等量伤害，随后弃掉（每次攻击最多一次）。",
    "taskmaster-minion-hydra-hunter": "攻击获得穿刺和远程（无视不屈与回击）。",
    "red-skull": "设置：【红宫】放置进场，其余 5 张红骷髅支线密谋组成支线密谋牌库；反派翻开时发放 1 张遭遇牌；每有 1 个支线密谋，红骷髅 +1 攻击；每次反派环节步骤一后从支线密谋牌库翻开 1 张。",
    "red-skull-side-scheme-the-red-house": "红骷髅无法承受伤害；化解此密谋时可改用攻击值。",
    "red-skull-side-scheme-the-sleeper-awakened": "翻开时【沉睡者】放置进场；沉睡者被击败时从游戏中移除。",
    "red-skull-attachment-twisted-reality": "被附属支线密谋被击败时，向起始玩家发放 1 张遭遇牌。",
    /* 第三批英雄 */
    "black-widow-hero-black-widow": "「夺命女」：触发备战卡牌异能后弹窗询问，对 1 个敌人造成 1 点伤害（每轮 1 次）。",
    "black-widow-alter-ego-natasha-romanoff": "「任务准备」：打出备战卡牌后抽 1 张牌（每轮 1 次）。",
    "black-widow-event-dance-of-death": "依次由玩家选择 1 个敌人造成 1 点、2 点、3 点伤害（共 3 次）。",
    "bkw-event-stealth-strike": "对 1 个敌人造成 4 点伤害；若击败该敌人，移除 1 个密谋上的 2 点威胁。",
    [BLACK_WIDOWS_GAUNTLET]: "横置：为 1 张备战卡牌产生 1 个任意资源；触发备战异能后可发动「夺命女」。",
    [SYNTH_SUIT]: "黑寡妇 +1 防御；横置：重整黑寡妇。",
    "black-widow-support-safe-house-29": "横置：从弃牌堆选择 1 张备战卡牌加入手牌。",
    "black-widow-ally-winter-soldier": "每控制 1 张备战卡牌，打出费用 -1（最低 0）。",
    "bkw-ally-agent-coulson": "进场后从牌库 / 弃牌堆查找 1 张备战卡牌加入手牌并洗混牌库。",
    "bkw-upgrade-counterattack": "响应（攻击）：英雄承受敌人攻击伤害后，弃掉此牌 → 对攻击者造成等量伤害。",
    "bkw-upgrade-counterintelligence": "打断：威胁将要放置到主线密谋上时，弃掉此牌 → 防止其中 3 点威胁。",
    "bkw-upgrade-espionage": "打断：结算涌动时，弃掉此牌 → 抽 2 张牌。",
    "bkw-upgrade-rapid-response": "响应：你控制的盟友被击败后，弃掉此牌 → 从弃牌堆选 1 个盟友进场并承受 1 点伤害。",
    "bkw-upgrade-spycraft": "打断：翻开遭遇牌时，弃掉此牌 → 取消该牌效果并弃掉，再翻开另一张。",
    "bkw-upgrade-target-acquired": "响应：增效牌翻开后，弃掉此牌 → 取消该牌所有增效异能。",
    "black-widow-upgrade-attacrobatics": "打断（攻击）：增效牌翻开时，弃掉此牌 → 取消所有增效图标，每取消 1 个对反派造成 1 点伤害。",
    "black-widow-upgrade-grappling-hook": "打断：翻开诡计时，弃掉此牌 → 取消其效果并弃掉，再翻开另一张遭遇牌。",
    "black-widow-upgrade-widows-bite": "响应（攻击）：爪牙进场后，弃掉此牌 → 对其造成 2 点伤害并击晕。",
    "gam-hero-gamora": "「计策 / 精准」：每轮打出首张攻击事件后移除 1 个密谋上 1 点威胁；首张化解事件后对 1 个敌人造成 1 点伤害（均由玩家点选目标）。",
    "gam-alter-ego-gamora": "「足智多谋」：查看牌库顶 1 张牌，若为攻击 / 化解事件则抽取（每轮 1 次）。",
    "gam-event-clobber": "对 1 个敌人造成 3 点伤害；若为本轮打出的第一张卡牌，返回手牌。",
    "gam-event-decisive-blow": "对 1 个敌人造成 4 点伤害；若本回合打出过化解事件，改为 7 点。",
    "gam-event-acrobatic-move": "移除 1 个密谋上的 3 点威胁；若本回合打出过攻击事件，改为 5 点。",
    "gam-event-pivotal-moment": "对反派造成 2 点伤害；若主线密谋无威胁，改为 5 点。",
    "gam-event-plan-of-attack": "在牌库顶 4 张（第二身份 7 张）中查找 1 张攻击事件加入手牌并洗混。",
    "gam-event-crosscounter": "打断：将要承受伤害时，防止 3 点伤害，对 1 个敌人造成 1 点伤害并化解 1 点。",
    "gam-event-first-hit": "打断（防御）：增效牌翻开时，取消其上所有增效图标，每取消 1 个对反派造成 1 点伤害。",
    [GAMORAS_SWORD]: "横置：打出攻击事件后对 1 个敌人造成 1 点伤害。",
    [KEEN_INSTINCTS]: "横置：为 1 张攻击或化解事件产生 1 个任意资源。",
    "gam-upgrade-comms-implant": "附属到 1 个护卫队盟友上；被附属盟友 +1 化解值和 +1 生命值。",
    "gam-upgrade-godslayer": "打断：英雄对独特敌人进行基础攻击时，横置此牌 → 本次攻击 +2 攻击值。",
    "gam-support-conditioning-room": "横置：将弃牌堆最下方的攻击或化解事件返回手牌，并治疗卡魔拉 1 点伤害。",
    "gam-ally-nebula": "进场后从牌库查找 1 张攻击或化解事件加入手牌并洗混。",
    "gam-ally-angela": "进场后在遭遇牌库顶 10 张中查找 1 个爪牙放置进场；若没有则弃掉安吉拉。",
    "scw-hero-scarlet-witch": "「控制混沌」：每轮一次，遭遇牌统计增效图标数时改为弃掉遭遇牌库顶 1 张并统计该牌增效数。",
    "scw-alter-ego-wanda-maximoff": "「超能姐弟」：自选弃掉 2 张手牌 → 抽 2 张牌（快银盟友在场改为 3 张）。",
    "scw-event-chaos-magic": "由玩家选择 1 张手牌免费打出，并从遭遇牌库顶弃掉等同其印刷费用的卡牌。",
    "scw-event-hex-bolt": "弃掉遭遇牌库顶 3 张，按增效图标数分别造成 2 点伤害 / 化解 2 点 / 抽 1 张 / 施加状态。",
    "scw-event-molecular-decay": "对 1 个敌人造成 5 点伤害，弃遭遇牌库顶 2 张，每张增效图标额外 +1 伤害。",
    "scw-event-warp-reality": "打断：翻开遭遇牌时，取消其所有效果并弃掉，再从遭遇牌库顶弃掉等同其增效图标数的牌。",
    "scw-event-crisis-averted": "移除主线密谋上的 6 点威胁（若支付含精神资源，忽略危机）。",
    "scw-event-multitasking": "移除 1 个密谋上的 2 点威胁；若支付含精神资源，再移除另一个密谋上的 2 点威胁。",
    "scw-event-bait-and-switch": "反派攻击你，移除主线密谋上的 4 点威胁。",
    "scw-event-browbeat": "对反派造成 2 点伤害 + 反派阶段编号（最多 3）。",
    "scw-event-swift-retribution": "反派进行密谋，对反派造成 4 点伤害。",
    "scw-event-spiritual-meditation": "抽 2 张牌，然后自选弃掉 1 张手牌。",
    "scw-event-recuperation": "治疗等同第二身份恢复值的伤害。",
    [SCARLET_WITCH_CREST]: "横置：弃掉遭遇牌库顶 1 张牌。",
    "scw-upgrade-magic-shield": "弃掉：防止 3 点伤害。",
    "scw-ally-quicksilver": "行动：重整快银（每个环节仅限一次）。",
    "scw-ally-speed": "化解后重整疾速（每轮仅限一次）。",
    "scw-ally-wiccan": "弃掉遭遇牌库顶 1 张，每有 1 个增效图标对 1 个敌人造成 1 点伤害。",
    /* 第三批剧本 */
    "zola": "设置：【九头蛇监狱】放置进场，从遭遇牌库查找 1 个爪牙放置进场交战；佐拉翻开时【测试实验体】放置进场；反派环节步骤一后主线密谋 +1 测试指示物，满 3 个时从遭遇牌库弃至爪牙并放置进场、移除 3 个测试指示物；佐拉获得回击 1。",
    "zola-side-scheme-hydra-prison": "翻开时：从牌库 / 弃牌堆 / 手牌查找 1 张英雄专属盟友正面朝下置于此密谋下；击败时：移除本密谋、归还盟友，并按盟友费用总和在主线密谋放置威胁。",
    "zola-side-scheme-test-subjects": "击败时：从遭遇牌库顶弃牌直到弃掉 1 个爪牙并将其放置进场。",
    "zola-side-scheme-zolas-experiments": "爪牙进场时：从其所属遭遇弃牌堆顶附属 1 张科技附属。",
    "zola-minion-berserk-mutate": "迅击；增效：主线密谋 +1 测试指示物，且每个测试指示物使佐拉 +1 攻击 / +1 密谋。",
    "zola-minion-ultimate-bio-servant": "坚韧；每有 1 个附属 +1 攻击。",
    "zola-minion-zolas-mutate": "翻开时：从遭遇牌库顶弃牌直到弃掉 1 张科技附属并附属在自身；增效：洗回遭遇牌库。",
    "zola-attachment-defensive-programming": "被附属爪牙 +2 生命值并获得守护。",
    "zola-attachment-neurological-implants": "被附属爪牙 +2 生命值。",
    "zola-attachment-pain-inhibitors": "被附属爪牙 +2 生命值并获得回击 1。",
    "risky-business": "设置：【犯罪集团】放置进场（2 个恶名指示物），诺曼·奥斯本为反派；恶名归零时翻面为【疯狂病态】（2 个疯狂指示物）与绿魔，绿魔密谋改为移除 1 个疯狂指示物；疯狂归零时翻回诺曼·奥斯本与【犯罪集团】；诺曼攻击改为 +1 恶名，承受伤害改为移除等量恶名。",
    "risky-business-environment-criminal-enterprise": "进场时拥有 2 个恶名指示物；恶名归零时翻面为【疯狂病态】与绿魔。",
    "risky-business-environment-state-of-madness": "进场时拥有 2 个疯狂指示物；疯狂归零时翻面为【犯罪集团】与诺曼·奥斯本。",
    "risky-business-minion-hired-gun": "翻开时：玩家选择给予反派 1 张正面朝下增效卡，或在【犯罪集团】上放 2 个恶名指示物。",
    "risky-business-minion-private-security-specialist": "守护。",
    "risky-business-treachery-all-in-a-days-work": "【犯罪集团】+2 恶名（若无则【疯狂病态】-2 疯狂）；增效再 +1 恶名。",
    "risky-business-treachery-mad-genius": "绿魔：攻击生命最低的英雄；诺曼：按恶名数弃你牌库顶牌。",
    /* 第五批剧本（单人适配版） */
    "kang": "单人适配：跳过多游戏区域与多人分区规则，按 1B→2A→2B→3A→3B→4A→4B 顺序推进；4A 康（征服者）最终形态登场，击败即获胜。",
    "mutagen-formula": "单人适配：1A 放置魔怪奴仆并推进 1B；2A 按场上魔怪敌人数加加速标记并推进 2B。",
    "wrecking-crew": "单人适配：4 名反派及各自支线密谋同场，其余 3 名以爪牙规则激活；每轮反派阶段由玩家点选当前反派指示物。",
    /* 补零玩家牌与模组的行为说明 */
    "wsp-event-all-for-one": "响应：变换为英雄身份后弹窗询问是否打出，本轮英雄 +1 攻击/+1 化解/+1 防御。",
    "drs-support-the-night-nurse": "行动：横置并移除 1 个医疗指示物 → 治疗 1 位英雄 1 点伤害并弃其 1 张状态卡。",
    "stld-ally-adam-warlock": "响应：攻击或化解后随机弃 1 张手牌，按印刷资源执行移威胁/治疗/伤害或自选一项。",
    "a-mess-of-things-treachery-tail-sweep": "单人适配：当前反派攻击你的英雄；若未发动攻击则英雄被击晕。",
    "mot-treachery-ancient-grudge": "单人适配：康（时间大师）直接对你激活；若不在场则从遭遇牌库/弃牌堆查找并放置进场。",
    "power-drain-side-scheme-power-drain": "单人适配：击败时弃遭遇牌库 2 张，按增效数由玩家点选手牌弃掉对应数量的资源牌。",
    "running-interference-side-scheme-running-interference": "单人适配：翻开时由玩家选择花费 1 个资源或在此放置 2 点威胁。",
    "running-interference-attachment-media-coverage": "单人适配：在场时你翻开的每个遭遇牌额外再翻开 1 张；第二身份行动花费 1 资源弃掉。",
    "wrecker-minion-escaped-convict": "单人适配：涌动；增效改为将当前指示物移动到威胁最少的支线密谋并额外攻击一次。",
    "piledriver-attachment-distracting-taunts": "单人适配：强制响应改为在其他支线密谋上各放 1 点威胁。",
    "piledriver-attachment-held-hostage": "单人适配：攻击被附属反派时受到限制，英雄攻击后花费资源弃掉本附属。",
    "thunderball-attachment-held-hostage": "单人适配：被附属支线密谋威胁无法移除；英雄身份行动令当前反派攻击你后弃掉本附属。",
    "thunderball-attachment-radioactive-buildup": "单人适配：当前反派攻击造成的溢出伤害转为对应支线密谋威胁，攻击后弃掉本附属。",
    "bulldozer-attachment-bulldozers-helmet": "英雄身份行动：横置英雄并随机弃 1 张手牌 → 弃掉本附属。",
    "thunderball-attachment-ball-and-chain": "英雄身份行动：横置英雄并随机弃 1 张手牌 → 弃掉本附属。",
    "running-interference-attachment-all-tied-up": "被附属的角色无法重整或变换身份；行动花费 1 资源并横置英雄 → 弃掉本附属。",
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
