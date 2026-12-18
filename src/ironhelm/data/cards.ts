/**
 * 《铁盔 / Iron Helm》基础包卡牌数据
 *
 * 数据来自代打印排版卡面的逐张识读（G:\PnP\tgt\cropped_webp_ironhelm\base-*.webp）。
 * 卡面符号统一转为文字描述，避免在界面里出现原版图标。
 */

export type Weakness = "undead" | "fire" | "ice";
export type Slot = "PH" | "OH" | "2H" | "HD" | "BD" | "AS";
export type ItemKind = "weapon" | "armor" | "potion" | "loot";
export type Specialty = "agility" | "brawn" | "mind";

export interface HeroDef {
    id: string;
    name: string;
    code: string;
    life: number;
    energy: number;
    encumbrance: number;
    rations: number;
    wealth: number;
    trappings: string[];
    /** 起始技能 id；空字符串表示没有起始技能（乞丏米兹拉克） */
    skill: string;
    specialty: Specialty;
    blurb: string;
    /** 存活完成冒险时结算的额外奖励分（乞丏米兹拉克 +10） */
    clearBonus?: number;
}

export interface ItemDef {
    id: string;
    name: string;
    code: string;
    kind: ItemKind;
    cost: number;
    weight: number;
    slot: Slot;
    text: string;
    /** 对弱点类型的攻击加成 */
    bonusVs?: { weak: Weakness; value: number };
    /** 攻击骰出现某点数时的处理 */
    sixBecomesSeven?: boolean;
    /** 掷出 1 点按 6 点计（战斧） */
    oneBecomesSix?: boolean;
    rerollSix?: boolean;
    rerollLow?: boolean;
    /** 获得战利品时抽 2 张保留 1 张（幸运护符） */
    lootDraw2?: boolean;
    /** 祭坛祈祷时额外获得的祝福数（忏悔胸针） */
    altarBlessing?: number;
    /** 弃牌直接造成伤害（骰数） */
    discardDamage?: number;
    /** 战斗开始前先手伤害 */
    preStrike?: number;
    /** 减伤：初始伤害 / 反击伤害 */
    reduceInitial?: number;
    reduceCounter?: number;
    /** 被 4 点以上单次伤害摧毁（小圆盾） */
    fragile?: boolean;
    /** 使用后恢复生命 */
    heal?: number;
    /** 使用后恢复能量 */
    energyGain?: number;
    /** 使用后解毒层数 */
    curePoison?: number;
    /** 使用后：直接避开一场战斗 */
    avoidFight?: boolean;
    /** 使用后：从地下城牌堆翻两张选一 */
    peekDungeon?: boolean;
    /** 每层一次的被动次数 */
    perLevel?: "avoidAmbush" | "avoidSkirmish" | "peekDungeon";
    /** 所属扩展包（不填 = 基础包常驻） */
    pack?: string;
    /** 药剂攻击加成 */
    potionBonus?: number;
    /** 与其他物品的联动说明 */
    synergy?: string;
    /** 无法与某些技能共存 */
    blocksSkills?: string[];
    /** 掷出对子时的额外伤害（弯刀以外的「对子加伤」武器） */
    pairBonus?: number;
    /** 对亡灵掷出对子时的额外伤害（踩墓者） */
    pairBonusUndead?: number;
    /** 攻击掷骰额外伤害（狂人盔） */
    attackBonus?: number;
    /** 重掷所有结果为 1 的攻击骰（弯刀） */
    rerollOnes?: boolean;
    /** 装备后药剂不占负重（炼金腰包） */
    noPotionWeight?: boolean;
    /** 装备后可在遭遇战前看牌库顶的敌人（莫特巴尔之球） */
    peekEnemyDeck?: boolean;
    /** 装备后无法卸下（狂人盔） */
    cursed?: boolean;
    /** 每层一次：战斗中重掷全部骰子（头骨） */
    rerollAllPerLevel?: boolean;
    /** 抽剧情卡时可改为抽 2 张留 1 张（命运硬币） */
    storyDraw2?: boolean;
    /** 商人处可免费拿 1 件（翡翠） */
    freeMerchantItem?: boolean;
    /** 使用后中毒层数 */
    poisonGain?: number;
    /** 每层一次：可让敌人的一次攻击掷骰全部重掷（月刃匕首） */
    enemyReroll?: boolean;
    /** 最大负重加成（大背包） */
    encumbranceBonus?: number;
    /** 营地休息时额外恢复的生命（大背包） */
    restHealBonus?: number;
    /** 自动避开基础生命不超过该值的亡灵敌人（米兹拉克面具） */
    avoidUndeadMaxLife?: number;
    /** 弃掉时：查看战利品牌堆顶若干张，弃掉价值最低的（米兹拉克日志） */
    filterLootTop?: number;
    /** 弃掉时二选一：本作按「战利品 + 药剂 + 口粮」结算（米兹拉克的宝藏） */
    treasureChoice?: boolean;
    /** 饮用治疗药水时额外恢复的生命（研钵与杵） */
    potionHealBonus?: number;
    /** 每层一次：可查看地下城弃牌堆（佐加尔印戒） */
    viewDungeonDiscard?: boolean;
    /** 每层一次：受到的初始伤害 -1（羊毛斗篷） */
    reduceInitialOnce?: boolean;
    /** 对名字含这些关键词的敌人攻击时加伤（矮人利刃） */
    bonusVsNames?: string[];
    bonusVsValue?: number;
    /* ---- S3 领域与遗迹：神器牌（不进战利品牌堆，也不在商店上架） ---- */
    /** 神器：只能通过支付祝福从神器牌库抽取 */
    relic?: boolean;
    /** 每层一次：本次攻击中每消耗 1 点能量额外 +N 伤害（食人魔之力腰带） */
    ogreBelt?: number;
    /** 营地烹饪时可弃掉此牌回满生命（金羊肚菌） */
    campCookFullHeal?: boolean;
    /** 初始与反击伤害减去「道德值 + N」（下限 0，神圣板甲） */
    reduceByMorality?: number;
    /** 攻击骰每掷出 1 个 6 点恢复 N 点生命（复仇短剑） */
    healPerSix?: number;
    /** 攻击掷出对子时立即对敌人造成 N 点伤害（梵天之星） */
    pairDamage?: number;
    /** 攻击骰每掷出 1 个 6 点额外造成等同于层数的伤害（血祭巨刃） */
    sixBonusLevel?: boolean;
    /** 可消耗生命代替能量攻击：每点能量额外多耗 1 点生命（厄运承负者） */
    lifeForEnergy?: boolean;
    /** 可弃掉此牌，掷 1d6 获得等量金币（龙粪） */
    goldByD6?: boolean;
    /* ---- S4 孤独巨魔酒馆 ---- */
    /** 在祭坛祈祷时额外恢复 N 点生命（信仰念珠） */
    altarLife?: number;
    /** 每层一次：战斗中可将任意一颗骰子翻面（磨刀石） */
    flipDiePerLevel?: boolean;
    /** 可弃掉此牌，免受一次来自亡灵敌人的攻击（大蒜） */
    avoidUndeadAttack?: boolean;
    /** 「爆炎弹」伤害翻倍（火焰法典） */
    firebombDouble?: boolean;
    /** 对抗火焰弱点敌人时攻击总和 +N（火焰法典） */
    fireWeakBonus?: number;
    /** 徒手攻击造成 N 点伤害且不消耗能量（拳刃） */
    bareStrike?: number;
}

export interface EnemyDef {
    id: string;
    name: string;
    code: string;
    life: number;
    damage: number;
    armor: number;
    weak: Weakness;
    gold: number;
    /** 战利品等级：0 无 / 1 抽 1 张战利品 / 2 战利品+药剂 */
    loot: number;
    text: string;
    /** 可以花金币 / 口粮避免战斗 */
    bribe?: { gold?: number; rations?: number };
    /** 命中即中毒 */
    poisonOnHit?: number;
    /** 造成初始伤害才中毒 */
    poisonOnInitial?: number;
    /** 初始伤害无法被防御 */
    noDefense?: boolean;
    /** 命中夺取祝福 */
    stealBlessing?: number;
    /** 命中夺取能量 */
    stealEnergy?: number;
    /** 命中使玩家失去祝福（骷髅战士） */
    loseBlessing?: number;
    /** 击败后额外获得口粮 */
    rationOnKill?: number;
    /** 击败后额外获得眼睛（瞬移怪） */
    eyeOnKill?: number;
    /** 单次造成不少于该点伤害时摧毁玩家主手武器（独眼巨人） */
    destroyMainWeaponAt?: number;
    /** 所属扩展包（不填 = 基础包敌人牌堆常驻） */
    pack?: string;
    /** 首次攻击无视盾牌减伤 */
    ignoreShield?: boolean;
    boss?: boolean;
    /** 初始伤害后中毒层数翻倍（巢母） */
    doublePoisonOnInitial?: boolean;
    /** 造成初始伤害后获得灾厄（灰软泥怪） */
    calamityOnInitial?: number;
    /** 攻击掷出对子时玩家获得灾厄（惧龙） */
    calamityOnPair?: number;
    /** 玩家攻击掷出两个以上 1 点时获得灾厄（八面体） */
    calamityOnOnes?: number;
    /** 命中后玩家获得祝福（无福者：击败才给） */
    blessingOnKill?: number;
    /** 击败后道德值变化 */
    moralityOnKill?: number;
    /** 牌堆里的份数（默认 1，基础包少数几张为 2） */
    copies?: number;
    /** 免疫所有药剂效果（死亡先知） */
    potionImmune?: boolean;
    /** 单次造成不少于该点伤害时使玩家中毒（冰霜怪） */
    poisonIfDamageAt?: number;
    /** 掷出对子时的特殊处理：die = 伤害取骰面；base = 仍按基础伤害命中 */
    pairDamageMode?: "die" | "base";
    /** 单次造成不少于该点伤害时摧毁玩家一件装备（水晶龙） */
    destroyGearAt?: number;
}

export interface SkillDef {
    id: string;
    name: string;
    code: string;
    specialty: Specialty;
    text: string;
    /** 所属扩展包（不填 = 基础包常驻） */
    pack?: string;
}

export interface DungeonDef {
    id: string;
    name: string;
    code: string;
    /** 作为第 1 张翻开时的处理 */
    one: string;
    /** 作为第 2 张翻开时的处理 */
    two: string;
    kind:
        | "ambush"
        | "skirmish"
        | "treasure"
        | "maze"
        | "mushrooms"
        | "arrowTrap"
        | "camp"
        | "merchant"
        | "altar"
        | "clearing";
}

export interface StoryChoice {
    label: string;
    desc: string;
    effect: string;
}

export interface StoryDef {
    id: string;
    name: string;
    code: string;
    eyes: number;
    text: string;
    choices: StoryChoice[];
    /** 所属扩展包（不填 = 基础包剧情牌堆常驻） */
    pack?: string;
}

const CARD_DIR = "/ironhelm/cards";

export const cardImage = (id: string) => `${CARD_DIR}/${id}.webp`;

/* ------------------------------------------------------------------ 英雄 */

export const HEROES: HeroDef[] = [
    {
        id: "base-hero-fapeng",
        name: "法蓬",
        code: "C1",
        life: 14,
        energy: 11,
        encumbrance: 10,
        rations: 1,
        wealth: 3,
        trappings: ["base-item-buckler", "base-item-robe"],
        skill: "base-skill-dodge",
        specialty: "agility",
        blurb: "退役的剑客，靠一副轻装与老练的步法在迷宫里讨生活。",
    },
    {
        id: "base-hero-sotabu",
        name: "索塔布",
        code: "C2",
        life: 12,
        energy: 12,
        encumbrance: 9,
        rations: 1,
        wealth: 3,
        trappings: ["base-item-wooden-staff", "base-item-door-wedge"],
        skill: "base-skill-alchemy",
        specialty: "mind",
        blurb: "把地牢当成实验室的老炼金术士，身上永远有股药水味。",
    },
    {
        id: "base-hero-zola",
        name: "佐拉",
        code: "C3",
        life: 14,
        energy: 12,
        encumbrance: 8,
        rations: 1,
        wealth: 2,
        trappings: ["base-item-short-bow", "base-item-leather-armor"],
        skill: "base-skill-stealth",
        specialty: "agility",
        blurb: "沉默的猎手，习惯在怪物发现她之前先射出一箭。",
    },
    {
        id: "base-hero-molikan",
        name: "莫利坎",
        code: "C4",
        life: 16,
        energy: 10,
        encumbrance: 11,
        rations: 1,
        wealth: 3,
        trappings: ["base-item-axe", "base-item-torch"],
        skill: "base-skill-block",
        specialty: "brawn",
        blurb: "只会用蛮力解决问题的老兵，却能凭一把斧头活着走出来。",
    },
    {
        id: "a1-hero-ozlo",
        name: "奥兹洛",
        code: "C5",
        life: 17,
        energy: 10,
        encumbrance: 12,
        rations: 1,
        wealth: 2,
        trappings: ["a1-item-battle-axe"],
        skill: "a1-skill-axe-mastery",
        specialty: "brawn",
        blurb: "绝望巢穴里的老佣兵，把一把比自己还高的战斧当成第三条腿。",
    },
    {
        id: "a2-hero-kara",
        name: "卡拉",
        code: "C6",
        life: 13,
        energy: 11,
        encumbrance: 9,
        rations: 1,
        wealth: 4,
        trappings: ["a2-item-alchemy-pouch"],
        skill: "a2-skill-falconry",
        specialty: "mind",
        blurb: "带着猎鹰在焦黑深窟里讨生活的炼金术士，腰包里永远有瓶没标签的药。",
    },
    {
        id: "a3-hero-azrael",
        name: "阿兹拉尔",
        code: "C7",
        life: 12,
        energy: 12,
        encumbrance: 8,
        rations: 2,
        wealth: 4,
        trappings: ["a3-item-moon-blade-dagger"],
        skill: "a3-skill-sixth-sense",
        specialty: "agility",
        blurb: "在加尔诺克的回廊里来去无声的蒙面客，腰间那把月刃比他的影子还薄。",
    },
    {
        id: "a4-hero-brazvits",
        name: "布拉兹维茨",
        code: "C8",
        life: 13,
        energy: 11,
        encumbrance: 10,
        rations: 1,
        wealth: 2,
        trappings: ["a4-item-wool-cloak", "a4-item-dwarven-blade"],
        skill: "a4-skill-tactics",
        specialty: "mind",
        blurb: "从水晶洞窟活着爬出来的老兵，披着羊毛斗篷，把每一步都当成一盘棋。",
    },
    {
        id: "s1-hero-azra",
        name: "阿兹拉",
        code: "C12",
        life: 13,
        energy: 12,
        encumbrance: 10,
        rations: 1,
        wealth: 4,
        trappings: ["s1-item-war-spear"],
        skill: "s1-skill-resilience",
        specialty: "agility",
        blurb: "走过太多地牢的绿皮斥候，靠一根战矛和一身硬气活着回来。",
    },
    {
        id: "s1-hero-kirn-olma",
        name: "基尔恩-奥尔玛",
        code: "C14",
        life: 11,
        energy: 13,
        encumbrance: 10,
        rations: 2,
        wealth: 2,
        trappings: ["s1-item-glowing-mushroom"],
        skill: "s1-skill-unarmed-combat",
        specialty: "mind",
        blurb: "赤手空拳的苦修者，靠呼吸与步法把拳头练成了武器。",
    },
    {
        id: "s1-hero-skral",
        name: "斯克拉尔",
        code: "C13",
        life: 15,
        energy: 10,
        encumbrance: 11,
        rations: 2,
        wealth: 3,
        trappings: ["s1-item-skull", "s1-item-stomper"],
        skill: "s1-skill-treasure-hunter",
        specialty: "brawn",
        blurb: "抱着头骨、拎着钉头锤的掘墓人，最擅长从尸体旁翻出值钱的东西。",
    },
    /* ---- 补充扩展包 · 孤独巨魔酒馆 ---- */
    {
        id: "s4-hero-mizrak",
        name: "乞丏米兹拉克",
        code: "C15",
        life: 9,
        energy: 10,
        encumbrance: 8,
        rations: 0,
        wealth: 1,
        trappings: [],
        skill: "",
        specialty: "brawn",
        blurb: "一无所有的老乞丐：没有技能、没有装备、没有口粮，只剩一身硬骨头和 1 枚金币。若能活着走出地牢，结算时额外 +10 分。",
        clearBonus: 10,
    },
];

/* ------------------------------------------------------------------ 物品 */

export const ITEMS: ItemDef[] = [
    {
        id: "base-item-iron-helm",
        name: "铁盔",
        code: "L2",
        kind: "armor",
        cost: 4,
        weight: 2,
        slot: "HD",
        text: "敌方的初始伤害与反击伤害均 -1 点。",
        reduceInitial: 1,
        reduceCounter: 1,
    },
    {
        id: "base-item-iron-helm-2",
        name: "铁盔",
        code: "T14",
        kind: "armor",
        cost: 4,
        weight: 2,
        slot: "HD",
        text: "敌方的初始伤害与反击伤害均 -1 点。",
        reduceInitial: 1,
        reduceCounter: 1,
    },
    {
        id: "base-item-shield",
        name: "盾牌",
        code: "T11",
        kind: "armor",
        cost: 4,
        weight: 3,
        slot: "OH",
        text: "敌方的初始伤害与反击伤害均 -1 点。",
        reduceInitial: 1,
        reduceCounter: 1,
    },
    {
        id: "base-item-shield-2",
        name: "盾牌",
        code: "L3",
        kind: "armor",
        cost: 4,
        weight: 3,
        slot: "OH",
        text: "敌方的初始伤害与反击伤害均 -1 点。",
        reduceInitial: 1,
        reduceCounter: 1,
    },
    {
        id: "base-item-scale-armor",
        name: "鳞甲",
        code: "L6",
        kind: "armor",
        cost: 5,
        weight: 3,
        slot: "BD",
        text: "敌方的初始伤害与反击伤害均 -2 点。无法使用「隐匿」或「暗影突袭」技能。",
        reduceInitial: 2,
        reduceCounter: 2,
        blocksSkills: ["base-skill-stealth", "base-skill-shadow-assault"],
    },
    {
        id: "base-item-leather-armor",
        name: "皮甲",
        code: "T4",
        kind: "armor",
        cost: 3,
        weight: 2,
        slot: "BD",
        text: "受到的初始伤害 -1 点。",
        reduceInitial: 1,
    },
    {
        id: "base-item-robe",
        name: "长袍",
        code: "T12",
        kind: "armor",
        cost: 2,
        weight: 1,
        slot: "BD",
        text: "每层地下城，可主动避免 1 场遭遇战。",
        perLevel: "avoidSkirmish",
    },
    {
        id: "base-item-circlet",
        name: "头环",
        code: "T7",
        kind: "armor",
        cost: 3,
        weight: 1,
        slot: "HD",
        text: "饮用治疗药水时，额外恢复 2 点生命。",
        synergy: "potionHeal+2",
    },
    {
        id: "base-item-buckler",
        name: "小圆盾",
        code: "T8",
        kind: "armor",
        cost: 2,
        weight: 1,
        slot: "OH",
        text: "受到的初始伤害 -1 点。若单次受到 4 点或更多伤害，小圆盾损坏。",
        reduceInitial: 1,
        fragile: true,
    },
    {
        id: "base-item-dagger",
        name: "匕首",
        code: "L4",
        kind: "weapon",
        cost: 2,
        weight: 1,
        slot: "PH",
        text: "作为主武器使用时，掷出的 6 点必须重掷。",
        rerollSix: true,
    },
    {
        id: "base-item-longsword",
        name: "长剑",
        code: "L14",
        kind: "weapon",
        cost: 4,
        weight: 2,
        slot: "PH",
        text: "若攻击掷骰结果为 6，则该颗骰子按 7 点计算。",
        sixBecomesSeven: true,
    },
    {
        id: "base-item-ember-longsword",
        name: "余烬长剑",
        code: "L7",
        kind: "weapon",
        cost: 5,
        weight: 2,
        slot: "PH",
        text: "若攻击掷骰结果为 6，则该颗骰子按 7 点计算；对抗火焰弱点的敌人时，攻击掷骰总和额外 +3。",
        sixBecomesSeven: true,
        bonusVs: { weak: "fire", value: 3 },
    },
    {
        id: "base-item-frost-axe",
        name: "寒冰斧",
        code: "L17",
        kind: "weapon",
        cost: 3,
        weight: 2,
        slot: "PH",
        text: "可弃掉此牌造成 3d6 点伤害且不消耗能量；对抗冰霜弱点的敌人时，攻击掷骰总和额外 +3。",
        discardDamage: 3,
        bonusVs: { weak: "ice", value: 3 },
    },
    {
        id: "base-item-axe",
        name: "斧头",
        code: "T1",
        kind: "weapon",
        cost: 2,
        weight: 2,
        slot: "PH",
        text: "可弃掉此牌，不消耗能量直接造成 3d6 点伤害。",
        discardDamage: 3,
    },
    {
        id: "base-item-warhammer",
        name: "战锤",
        code: "L12",
        kind: "weapon",
        cost: 5,
        weight: 3,
        slot: "2H",
        text: "对抗亡灵敌人时，攻击掷骰总和额外 +3。",
        bonusVs: { weak: "undead", value: 3 },
    },
    {
        id: "base-item-mace",
        name: "钉头锤",
        code: "T13",
        kind: "weapon",
        cost: 3,
        weight: 2,
        slot: "PH",
        text: "对抗亡灵敌人时，可将掷出的 1 点与 2 点重掷。",
        rerollLow: true,
    },
    {
        id: "base-item-wooden-staff",
        name: "木杖",
        code: "T9",
        kind: "weapon",
        cost: 2,
        weight: 1,
        slot: "2H",
        text: "所有药剂攻击额外 +3 点伤害。",
        potionBonus: 3,
    },
    {
        id: "base-item-short-bow",
        name: "短弓",
        code: "T10",
        kind: "weapon",
        cost: 3,
        weight: 1,
        slot: "2H",
        text: "在承受敌方初始伤害前，先对其造成 2 点伤害；掷出 6 点须重掷。",
        preStrike: 2,
        rerollSix: true,
    },
    {
        id: "base-item-elven-longbow",
        name: "精灵长弓",
        code: "L9",
        kind: "weapon",
        cost: 3,
        weight: 2,
        slot: "2H",
        text: "在承受敌方初始伤害前，先对其造成 2 点伤害。",
        preStrike: 2,
    },
    {
        id: "base-item-healing-potion",
        name: "治疗药水",
        code: "P1",
        kind: "potion",
        cost: 1,
        weight: 1,
        slot: "AS",
        text: "可弃掉此牌，恢复 4 点生命。",
        heal: 4,
    },
    {
        id: "base-item-healing-potion-2",
        name: "治疗药水",
        code: "L5",
        kind: "potion",
        cost: 1,
        weight: 1,
        slot: "AS",
        text: "可弃掉此牌，恢复 4 点生命。",
        heal: 4,
    },
    {
        id: "base-item-antidote",
        name: "解毒剂",
        code: "P2",
        kind: "potion",
        cost: 1,
        weight: 1,
        slot: "AS",
        text: "可弃掉此牌，移除 3 层中毒标记。",
        curePoison: 3,
    },
    {
        id: "base-item-field-guide",
        name: "野外指南",
        code: "L10",
        kind: "loot",
        cost: 2,
        weight: 1,
        slot: "AS",
        text: "每当你进入蘑菇小径时，额外获得 1 份口粮。",
        synergy: "mushroom+1",
    },
    {
        id: "base-item-explorer-map",
        name: "探险家地图",
        code: "L11",
        kind: "loot",
        cost: 2,
        weight: 1,
        slot: "AS",
        text: "在迷宫中迷路时，少损失 1 份口粮。",
        synergy: "maze-1",
    },
    {
        id: "base-item-recipe",
        name: "食谱",
        code: "L13",
        kind: "loot",
        cost: 3,
        weight: 1,
        slot: "AS",
        text: "在营地执行「烹饪」行动时，额外获得 1 点能量。",
        synergy: "camp+1",
    },
    {
        id: "base-item-magic-ring",
        name: "魔法戒指",
        code: "L15",
        kind: "loot",
        cost: 3,
        weight: 1,
        slot: "AS",
        text: "每层地下城可避免一次伏击事件。",
        perLevel: "avoidAmbush",
    },
    {
        id: "base-item-oil-lamp",
        name: "油灯",
        code: "L16",
        kind: "loot",
        cost: 3,
        weight: 1,
        slot: "AS",
        text: "每层地下城可翻开两张地下城卡牌，并选择其一。",
        perLevel: "peekDungeon",
    },
    {
        id: "base-item-door-wedge",
        name: "门楔",
        code: "T6",
        kind: "loot",
        cost: 1,
        weight: 1,
        slot: "AS",
        text: "可弃掉此牌，直接避免一场伏击或遭遇战。",
        avoidFight: true,
    },
    {
        id: "base-item-torch",
        name: "火把",
        code: "T3",
        kind: "loot",
        cost: 1,
        weight: 1,
        slot: "AS",
        text: "可弃掉此牌，翻开两张地下城卡牌，并选择其一。",
        peekDungeon: true,
    },
    {
        id: "base-loot-provisions",
        name: "口粮",
        code: "L1",
        kind: "loot",
        cost: 1,
        weight: 1,
        slot: "AS",
        text: "可弃掉此牌，额外获得 2 点能量。",
        energyGain: 2,
    },
    {
        id: "base-loot-provisions-2",
        name: "口粮",
        code: "L1",
        kind: "loot",
        cost: 1,
        weight: 1,
        slot: "AS",
        text: "可弃掉此牌，额外获得 2 点能量。",
        energyGain: 2,
    },
    /* ------------------------------------------------ 冒险扩展 #1 · 绝望巢穴 */
    {
        id: "a1-item-battle-axe",
        name: "战斧",
        code: "T15",
        kind: "weapon",
        cost: 4,
        weight: 3,
        slot: "2H",
        text: "掷出 1 点时，造成 6 点伤害。",
        oneBecomesSix: true,
        pack: "a1-despair-lair",
    },
    {
        id: "a1-item-lucky-charm",
        name: "幸运护符",
        code: "L18",
        kind: "loot",
        cost: 2,
        weight: 1,
        slot: "AS",
        text: "每次获得战利品时，抽 2 张战利品卡，保留 1 张，弃掉另 1 张。",
        lootDraw2: true,
        pack: "a1-despair-lair",
    },
    {
        id: "a1-item-penitent-brooch",
        name: "忏悔胸针",
        code: "T16",
        kind: "loot",
        cost: 3,
        weight: 1,
        slot: "AS",
        text: "在祭坛祈祷时，获得的祝福标记由 1 枚变为 2 枚。",
        altarBlessing: 1,
        pack: "a1-despair-lair",
    },
    {
        id: "a1-item-shuriken",
        name: "手里剑",
        code: "L19",
        kind: "loot",
        cost: 1,
        weight: 1,
        slot: "AS",
        text: "在承受敌方的初始伤害前，可弃掉此牌造成 1d6 点伤害。",
        discardDamage: 1,
        pack: "a1-despair-lair",
    },
    /* ---- 冒险扩展包 #2 · 焦黑深窟 ---- */
    {
        id: "a2-item-madman-helm",
        name: "狂人盔",
        code: "L22",
        kind: "armor",
        cost: 5,
        weight: 2,
        slot: "HD",
        text: "受到的初始伤害减 1；攻击掷骰总和额外 +1 伤害。一旦装备，无法从物品栏移除。",
        reduceInitial: 1,
        attackBonus: 1,
        cursed: true,
        pack: "a2-scorched-depths",
    },
    {
        id: "a2-item-gebrot-tooth",
        name: "格鲁布罗特之牙",
        code: "L23",
        kind: "weapon",
        cost: 6,
        weight: 2,
        slot: "2H",
        text: "战斗中若掷出对子，攻击掷骰总和额外 +5 点伤害。",
        pairBonus: 5,
        pack: "a2-scorched-depths",
    },
    {
        id: "a2-item-mortelba-orb",
        name: "莫特巴尔之球",
        code: "L24",
        kind: "loot",
        cost: 4,
        weight: 2,
        slot: "AS",
        text: "每当你抽取一张遭遇战卡时，可在决定处理方式前查看牌库顶的敌人卡。",
        peekEnemyDeck: true,
        pack: "a2-scorched-depths",
    },
    {
        id: "a2-item-vinnas-antidote",
        name: "温娜的解药",
        code: "L25",
        kind: "potion",
        cost: 2,
        weight: 1,
        slot: "AS",
        text: "可弃掉此牌，恢复 4 点生命并获得 2 点能量，但同时承受 1 层中毒。",
        heal: 4,
        energyGain: 2,
        poisonGain: 1,
        pack: "a2-scorched-depths",
    },
    {
        id: "a2-item-alchemy-pouch",
        name: "炼金腰包",
        code: "T17",
        kind: "loot",
        cost: 2,
        weight: 1,
        slot: "AS",
        text: "装备后，所有药剂卡不再占用负重。",
        noPotionWeight: true,
        pack: "a2-scorched-depths",
    },
    {
        id: "a2-item-scimitar",
        name: "弯刀",
        code: "T18",
        kind: "weapon",
        cost: 2,
        weight: 2,
        slot: "PH",
        text: "重掷所有攻击掷骰结果为 1 的骰子。",
        rerollOnes: true,
        pack: "a2-scorched-depths",
    },
    /* ---- 补充扩展包 · 战利品与传说 ---- */
    {
        id: "s1-item-war-spear",
        name: "战矛",
        code: "T21",
        kind: "weapon",
        cost: 4,
        weight: 3,
        slot: "2H",
        text: "战斗中若掷出对子，攻击掷骰总和额外 +3 点伤害。",
        pairBonus: 3,
        pack: "s1-loot-legends",
    },
    {
        id: "s1-item-stomper",
        name: "踩墓者",
        code: "L28",
        kind: "weapon",
        cost: 4,
        weight: 2,
        slot: "PH",
        text: "与亡灵敌人战斗时，若掷出对子，攻击掷骰总和额外 +4 点伤害。",
        pairBonusUndead: 4,
        pack: "s1-loot-legends",
    },
    {
        id: "s1-item-coin-of-fate",
        name: "命运硬币",
        code: "L30",
        kind: "loot",
        cost: 2,
        weight: 0,
        slot: "AS",
        text: "需要抽取剧情卡时，可弃掉命运硬币：改为抽 2 张剧情卡，保留其中 1 张。",
        storyDraw2: true,
        pack: "s1-loot-legends",
    },
    {
        id: "s1-item-emerald",
        name: "翡翠",
        code: "L29",
        kind: "loot",
        cost: 3,
        weight: 0,
        slot: "AS",
        text: "在与商人交易时弃掉此牌，可免费获得他正在出售的任意一件物品。",
        freeMerchantItem: true,
        pack: "s1-loot-legends",
    },
    {
        id: "s1-item-energy-potion",
        name: "能量药水",
        code: "P6",
        kind: "potion",
        cost: 1,
        weight: 1,
        slot: "AS",
        text: "可弃掉此牌，获得 2 点能量。",
        energyGain: 2,
        pack: "s1-loot-legends",
    },
    {
        id: "s1-item-skull",
        name: "头骨",
        code: "T22",
        kind: "loot",
        cost: 2,
        weight: 1,
        slot: "OH",
        text: "每层地下城可使用一次：在战斗中重掷全部骰子。",
        rerollAllPerLevel: true,
        perLevel: "peekDungeon",
        pack: "s1-loot-legends",
    },
    {
        id: "s1-item-glowing-mushroom",
        name: "荧光蘑菇",
        code: "T23",
        kind: "loot",
        cost: 2,
        weight: 1,
        slot: "AS",
        text: "可弃掉此牌，获得 2 点能量与 2 点生命。",
        energyGain: 2,
        heal: 2,
        pack: "s1-loot-legends",
    },
    /* ---- 冒险扩展包 #3 · 加尔诺克的迷宫 ---- */
    {
        id: "a3-item-hurnots-eye",
        name: "胡尔诺特之酿",
        code: "T19",
        kind: "loot",
        cost: 2,
        weight: 1,
        slot: "AS",
        text: "可弃掉此牌，恢复 3 点能量。",
        energyGain: 3,
        pack: "a3-garnok",
    },
    {
        id: "a3-item-moon-blade-dagger",
        name: "月刃匕首",
        code: "T20",
        kind: "weapon",
        cost: 2,
        weight: 1,
        slot: "PH",
        text: "每层地下城一次，若已装备，可让敌人的一次攻击结果全部重掷。",
        enemyReroll: true,
        pack: "a3-garnok",
    },
    {
        id: "a3-item-large-backpack",
        name: "大背包",
        code: "T21",
        kind: "loot",
        cost: 2,
        weight: 0,
        slot: "AS",
        text: "最大负重 +2 点；在营地休息时额外恢复 1 点生命。",
        encumbranceBonus: 2,
        restHealBonus: 1,
        pack: "a3-garnok",
    },
    {
        id: "a3-item-mizraks-mask",
        name: "米兹拉克面具",
        code: "L25",
        kind: "armor",
        cost: 4,
        weight: 1,
        slot: "HD",
        text: "可避开任何基础生命 ≤4 的亡灵敌人的战斗。",
        avoidUndeadMaxLife: 4,
        pack: "a3-garnok",
    },
    {
        id: "a3-item-mizraks-journal",
        name: "米兹拉克日志",
        code: "L26",
        kind: "loot",
        cost: 2,
        weight: 1,
        slot: "AS",
        text: "可弃掉此牌，翻开战利品牌库顶 5 张牌，弃置任意不想保留的战利品卡，剩余卡牌背面朝上放回牌堆顶部。",
        filterLootTop: 5,
        pack: "a3-garnok",
    },
    {
        id: "a3-item-mizraks-treasure",
        name: "米兹拉克的宝藏",
        code: "L27",
        kind: "loot",
        cost: 0,
        weight: 0,
        slot: "AS",
        text: "可弃掉此牌，二选一：抽取 1 张战利品卡、1 张药剂卡和 1 份口粮；或掷 1d6 获得等值金币和 1 份口粮。",
        treasureChoice: true,
        pack: "a3-garnok",
    },
    /* ---- 冒险扩展包 #4 · 水晶洞窟 ---- */
    {
        id: "a4-item-mortar-and-pestle",
        name: "研钵与杵",
        code: "L31",
        kind: "loot",
        cost: 3,
        weight: 2,
        slot: "AS",
        text: "饮用治疗药水时额外恢复 1 点生命；使用药剂进行攻击时额外造成 2 点伤害。",
        potionHealBonus: 1,
        pack: "a4-crystal-cavern",
    },
    {
        id: "a4-item-zogar-signet",
        name: "佐加尔印戒",
        code: "L32",
        kind: "loot",
        cost: 5,
        weight: 1,
        slot: "AS",
        text: "每层地下城一次，你可查看地下城牌弃牌堆里的所有牌。",
        viewDungeonDiscard: true,
        pack: "a4-crystal-cavern",
    },
    {
        id: "a4-item-scepter",
        name: "权杖",
        code: "L33",
        kind: "weapon",
        cost: 7,
        weight: 2,
        slot: "PH",
        text: "抽取敌人牌时，改为抽 2 张，任选 1 张，并弃掉另 1 张。",
        pack: "a4-crystal-cavern",
    },
    {
        id: "a4-item-troll-dung",
        name: "巨魔粪便",
        code: "L34",
        kind: "loot",
        cost: 0,
        weight: 1,
        slot: "AS",
        text: "世事难料！",
        pack: "a4-crystal-cavern",
    },
    {
        id: "a4-item-wool-cloak",
        name: "羊毛斗篷",
        code: "T24",
        kind: "loot",
        cost: 1,
        weight: 1,
        slot: "AS",
        text: "每层地下城一次，敌方的初始伤害 -1 点。",
        reduceInitialOnce: true,
        pack: "a4-crystal-cavern",
    },
    {
        id: "a4-item-dwarven-blade",
        name: "矮人利刃",
        code: "T25",
        kind: "weapon",
        cost: 3,
        weight: 2,
        slot: "PH",
        text: "对哥布林、兽人或巨魔攻击时，攻击掷骰总和额外 +2 点伤害。",
        bonusVsNames: ["哥布林", "兽人", "巨魔"],
        bonusVsValue: 2,
        pack: "a4-crystal-cavern",
    },
    /* ---- 补充扩展包 · 领域与遗迹（神器牌 AT1–AT8） ---- */
    {
        id: "s3-item-ogre-strength-belt",
        name: "食人魔之力腰带",
        code: "AT1",
        kind: "loot",
        cost: 6,
        weight: 2,
        slot: "AS",
        text: "每层地下城一次，可在单次攻击中每消耗 1 点能量额外 +2 点伤害。",
        ogreBelt: 2,
        relic: true,
        pack: "s3-realms-ruins",
    },
    {
        id: "s3-item-golden-morel",
        name: "金羊肚菌",
        code: "AT2",
        kind: "loot",
        cost: 8,
        weight: 1,
        slot: "AS",
        text: "在营地烹饪时可弃掉此牌，直接回满所有生命。",
        campCookFullHeal: true,
        relic: true,
        pack: "s3-realms-ruins",
    },
    {
        id: "s3-item-holy-plate",
        name: "神圣板甲",
        code: "AT3",
        kind: "armor",
        cost: 9,
        weight: 4,
        slot: "BD",
        text: "从受到的初始伤害与反击伤害中减去「道德值 +1」点伤害。",
        reduceByMorality: 1,
        relic: true,
        pack: "s3-realms-ruins",
    },
    {
        id: "s3-item-vengeance-shortsword",
        name: "复仇短剑",
        code: "AT4",
        kind: "weapon",
        cost: 8,
        weight: 2,
        slot: "PH",
        text: "攻击时每当掷出 6 点，可恢复 1 点生命。",
        healPerSix: 1,
        relic: true,
        pack: "s3-realms-ruins",
    },
    {
        id: "s3-item-brahma-star",
        name: "梵天之星",
        code: "AT5",
        kind: "armor",
        cost: 12,
        weight: 2,
        slot: "HD",
        text: "每当你掷出对子，你立即对其造成 5 点伤害。",
        pairDamage: 5,
        relic: true,
        pack: "s3-realms-ruins",
    },
    {
        id: "s3-item-blood-sacrifice-blade",
        name: "血祭巨刃",
        code: "AT6",
        kind: "weapon",
        cost: 10,
        weight: 4,
        slot: "2H",
        text: "攻击时每当掷出 6 点，额外造成等同于地下城层数的伤害。",
        sixBonusLevel: true,
        relic: true,
        pack: "s3-realms-ruins",
    },
    {
        id: "s3-item-doom-bearer",
        name: "厄运承负者",
        code: "AT7",
        kind: "weapon",
        cost: 11,
        weight: 2,
        slot: "OH",
        text: "你可以消耗生命值代替能量进行攻击，每次额外多消耗 1 点生命（每点能量折算 2 点生命）。",
        lifeForEnergy: true,
        relic: true,
        pack: "s3-realms-ruins",
    },
    {
        id: "s3-item-dragon-dung",
        name: "龙粪",
        code: "AT8",
        kind: "loot",
        cost: 0,
        weight: 2,
        slot: "AS",
        text: "你在恶臭粪堆中翻找，获得 1d6 枚金币。使用后弃掉。",
        goldByD6: true,
        relic: true,
        pack: "s3-realms-ruins",
    },
    /* ---- 补充扩展包 · 孤独巨魔酒馆 ---- */
    {
        id: "s4-item-faith-rosary",
        name: "信仰念珠",
        code: "T30",
        kind: "loot",
        cost: 1,
        weight: 1,
        slot: "AS",
        text: "在祭坛祈祷时，额外获得 2 点生命值。",
        altarLife: 2,
        pack: "s4-troll-tavern",
    },
    {
        id: "s4-item-whetstone",
        name: "磨刀石",
        code: "T31",
        kind: "loot",
        cost: 2,
        weight: 1,
        slot: "AS",
        text: "每层地下城一次，战斗中可将任意一颗骰子翻面（如 1↔6）。",
        flipDiePerLevel: true,
        pack: "s4-troll-tavern",
    },
    {
        id: "s4-item-poison-dart",
        name: "毒镖",
        code: "T32",
        kind: "loot",
        cost: 2,
        weight: 1,
        slot: "AS",
        text: "可弃掉此牌，造成 3d6 点伤害。",
        discardDamage: 3,
        pack: "s4-troll-tavern",
    },
    {
        id: "s4-item-garlic",
        name: "大蒜",
        code: "T33",
        kind: "loot",
        cost: 1,
        weight: 1,
        slot: "AS",
        text: "可弃掉此牌，免受一次来自亡灵敌人的攻击。",
        avoidUndeadAttack: true,
        pack: "s4-troll-tavern",
    },
    {
        id: "s4-item-tome-of-flame",
        name: "火焰法典",
        code: "T34",
        kind: "loot",
        cost: 3,
        weight: 2,
        slot: "AS",
        text: "使用「爆炎弹」时造成的伤害翻倍。对抗火焰弱点的敌人时，攻击掷骰总和额外 +1 点伤害。",
        firebombDouble: true,
        fireWeakBonus: 1,
        pack: "s4-troll-tavern",
    },
    {
        id: "s4-item-season-blade",
        name: "拳刃",
        code: "T36",
        kind: "weapon",
        cost: 2,
        weight: 1,
        slot: "2H",
        text: "徒手攻击时造成 2 点伤害（而非 1 点），且不消耗能量。",
        bareStrike: 2,
        pack: "s4-troll-tavern",
    },
    {
        id: "s4-item-steel-hood",
        name: "铆接兜帽",
        code: "T37",
        kind: "armor",
        cost: 2,
        weight: 1,
        slot: "HD",
        text: "受到的初始伤害 -1 点；若单次受到 4 点或更多伤害，则此兜帽损毁。",
        reduceInitial: 1,
        fragile: true,
        pack: "s4-troll-tavern",
    },
];

/* ------------------------------------------------------------------ 敌人 */

export const ENEMIES: EnemyDef[] = [
    {
        id: "base-enemy-goblin",
        name: "哥布林",
        code: "E1",
        life: 2,
        damage: 1,
        armor: 1,
        weak: "ice",
        gold: 1,
        loot: 0,
        text: "你可以花费 1 枚金币来避免这场战斗，并将其洗回牌库。",
        bribe: { gold: 1 },
    },
    {
        id: "base-enemy-zombie",
        name: "僵尸",
        code: "E2",
        life: 2,
        damage: 0,
        armor: 1,
        weak: "undead",
        gold: 0,
        loot: 0,
        text: "僵尸不会造成初始伤害。",
        noDefense: true,
    },
    {
        id: "base-enemy-lizardling",
        name: "幼蜥蜴人",
        code: "E3",
        life: 1,
        damage: 0,
        armor: 1,
        weak: "fire",
        gold: 1,
        loot: 0,
        text: "当幼蜥蜴人成功命中时，你获得 1 层中毒标记。",
        poisonOnHit: 1,
    },
    {
        id: "base-enemy-winged-serpent",
        name: "翼蛇",
        code: "E4",
        life: 3,
        damage: 1,
        armor: 0,
        weak: "ice",
        gold: 0,
        loot: 0,
        text: "若翼蛇造成初始伤害，你获得 1 层中毒标记。",
        poisonOnInitial: 1,
    },
    {
        id: "base-enemy-wolf-2",
        name: "狼",
        code: "E5",
        life: 3,
        damage: 2,
        armor: 1,
        weak: "fire",
        gold: 0,
        loot: 0,
        text: "你可以花费 1 份口粮来避免这场战斗，并将其洗回牌库。",
        bribe: { rations: 1 },
    },
    {
        id: "base-enemy-skeleton-archer",
        name: "骷髅弓箭手",
        code: "E6",
        life: 4,
        damage: 2,
        armor: 1,
        weak: "undead",
        gold: 1,
        loot: 0,
        text: "你无法对骷髅弓箭手的初始伤害进行防御。",
        noDefense: true,
    },
    {
        id: "base-enemy-orc-warrior",
        name: "兽人战士",
        code: "E7",
        life: 5,
        damage: 2,
        armor: 1,
        weak: "fire",
        gold: 1,
        loot: 0,
        text: "你可以花费 2 枚金币来避免这场战斗，并将其洗回牌库。",
        bribe: { gold: 2 },
    },
    {
        id: "base-enemy-skeleton-warrior",
        name: "骷髅战士",
        code: "E8",
        life: 5,
        damage: 3,
        armor: 1,
        weak: "undead",
        gold: 1,
        loot: 0,
        text: "若骷髅战士造成初始伤害，你失去 1 个祝福。",
        loseBlessing: 1,
    },
    {
        id: "base-enemy-fishman",
        name: "鱼人",
        code: "E9",
        life: 6,
        damage: 2,
        armor: 1,
        weak: "ice",
        gold: 0,
        loot: 0,
        text: "当你击败鱼人时，获得 1 份口粮。鱼真香！",
        rationOnKill: 1,
    },
    {
        id: "base-enemy-giant-slime",
        name: "巨型史莱姆",
        code: "E10",
        life: 7,
        damage: 3,
        armor: 2,
        weak: "ice",
        gold: 0,
        loot: 0,
        text: "若在攻击阶段你投出三个或更多点数为 1 的骰子，则在造成伤害后，你失去手中的武器。",
    },
    {
        id: "base-enemy-ghost",
        name: "幽灵",
        code: "E11",
        life: 7,
        damage: 3,
        armor: 2,
        weak: "undead",
        gold: 0,
        loot: 0,
        text: "幽灵的初始伤害或反击都会窃取 1 个祝福。",
        stealBlessing: 1,
    },
    {
        id: "base-enemy-cave-troll",
        name: "洞穴巨魔",
        code: "E12",
        life: 8,
        damage: 4,
        armor: 2,
        weak: "fire",
        gold: 1,
        loot: 0,
        text: "你可以花费 3 枚金币来避免这场战斗，并将其洗回牌库。",
        bribe: { gold: 3 },
    },
    {
        id: "base-enemy-mimic",
        name: "宝箱怪",
        code: "L8",
        life: 6,
        damage: 3,
        armor: 0,
        weak: "fire",
        gold: 0,
        loot: 1,
        text: "你可以花费 1 份口粮来避免这场战斗，并将其洗回牌库。",
        bribe: { rations: 1 },
    },
    /* ------------------------------------------------ 冒险扩展 #1 · 绝望巢穴 */
    {
        id: "a1-enemy-blinker",
        name: "瞬移怪",
        code: "E14",
        life: 7,
        damage: 3,
        armor: 2,
        weak: "fire",
        gold: 0,
        loot: 0,
        text: "击败瞬移怪后，你获得 1 点眼睛。",
        eyeOnKill: 1,
        pack: "a1-despair-lair",
    },
    {
        id: "a1-enemy-glenk",
        name: "格伦克",
        code: "E13",
        life: 3,
        damage: 2,
        armor: 1,
        weak: "fire",
        gold: 0,
        loot: 0,
        text: "当格伦克成功命中时，你失去 1 点能量。",
        stealEnergy: 1,
        pack: "a1-despair-lair",
    },
    {
        id: "a1-enemy-cyclops",
        name: "独眼巨人",
        code: "B4",
        life: 22,
        damage: 5,
        armor: 2,
        weak: "fire",
        gold: 3,
        loot: 0,
        text: "若独眼巨人造成 9 点或更多伤害，则摧毁你的主手武器。",
        destroyMainWeaponAt: 9,
        pack: "a1-despair-lair",
    },
    {
        id: "a1-enemy-frost-mimic",
        name: "霜冻宝箱怪",
        code: "L21",
        life: 9,
        damage: 3,
        armor: 0,
        weak: "fire",
        gold: 0,
        loot: 1,
        text: "你可以花费 2 份口粮来避免这场战斗，并将其洗回牌库。",
        bribe: { rations: 2 },
        pack: "a1-despair-lair",
    },
];

export const BOSSES: EnemyDef[] = [
    {
        id: "base-boss-evil-eye",
        name: "邪眼",
        code: "B1",
        life: 22,
        damage: 5,
        armor: 2,
        weak: "ice",
        gold: 0,
        loot: 0,
        text: "邪眼的攻击无视盾牌或小圆盾提供的防御加成。",
        ignoreShield: true,
        boss: true,
    },
    {
        id: "base-boss-naga",
        name: "娜迦",
        code: "B2",
        life: 21,
        damage: 3,
        armor: 2,
        weak: "fire",
        gold: 0,
        loot: 0,
        text: "当娜迦成功命中时，你获得 2 层中毒标记。",
        poisonOnHit: 2,
        boss: true,
    },
    {
        id: "base-boss-lich",
        name: "巫妖",
        code: "B3",
        life: 20,
        damage: 4,
        armor: 2,
        weak: "undead",
        gold: 0,
        loot: 0,
        text: "其初始伤害或反击都会窃取 2 点能量。",
        stealEnergy: 2,
        boss: true,
    },
    /* ---- 冒险扩展包 #2 · 焦黑深窟 ---- */
    {
        id: "a2-enemy-brood-mother",
        name: "巢母",
        code: "B5",
        life: 23,
        damage: 5,
        armor: 2,
        weak: "ice",
        gold: 3,
        loot: 1,
        text: "若其造成初始伤害，将你的当前中毒层数翻倍。",
        doublePoisonOnInitial: true,
        pack: "a2-scorched-depths",
    },
    /* ---- 冒险扩展包 #3 · 加尔诺克的迷宫 ---- */
    {
        id: "a3-enemy-garnok",
        name: "加尔诺克",
        code: "B6",
        life: 20,
        damage: 2,
        armor: 2,
        weak: "undead",
        gold: 3,
        loot: 0,
        text: "若加尔诺克在攻击时掷出对子，其伤害等于其中一个骰子所示数值。",
        pairDamageMode: "die",
        boss: true,
        pack: "a3-garnok",
    },
    /* ---- 冒险扩展包 #4 · 水晶洞窟 ---- */
    {
        id: "a4-enemy-crystal-dragon",
        name: "水晶龙",
        code: "B7",
        life: 23,
        damage: 5,
        armor: 2,
        weak: "fire",
        gold: 3,
        loot: 0,
        text: "若水晶龙单次造成 8 点或更多伤害，它会摧毁你身上穿戴的一件装备（由你选择）。",
        destroyGearAt: 8,
        boss: true,
        pack: "a4-crystal-cavern",
    },
    {
        id: "a2-enemy-ember-spider",
        name: "余烬蜂",
        code: "E16",
        life: 3,
        damage: 0,
        armor: 1,
        weak: "ice",
        gold: 0,
        loot: 0,
        text: "余烬蜂不造成伤害；若其成功命中，则改为造成 1 层中毒并偷走 1 点能量。",
        poisonOnHit: 1,
        stealEnergy: 1,
        copies: 5,
        pack: "a2-scorched-depths",
    },
    {
        id: "a2-enemy-fire-scorpion",
        name: "火蝎",
        code: "PT13",
        life: 13,
        damage: 3,
        armor: 1,
        weak: "ice",
        gold: 0,
        loot: 0,
        text: "击败火蝎后，你获得 1 点眼睛。",
        eyeOnKill: 1,
        pack: "a2-scorched-depths",
    },
    /* ---- 补充扩展包 · 野兽与重担 ---- */
    {
        id: "s2-enemy-death-knight",
        name: "死亡骑士",
        code: "PT33",
        life: 14,
        damage: 2,
        armor: 1,
        weak: "undead",
        gold: 0,
        loot: 0,
        text: "击败死亡骑士后，你获得 2 枚祝福标记。",
        blessingOnKill: 2,
        pack: "s2-beasts-burdens",
    },
    {
        id: "s2-enemy-gray-ooze",
        name: "灰软泥怪",
        code: "E28",
        life: 11,
        damage: 2,
        armor: 1,
        weak: "ice",
        gold: 0,
        loot: 0,
        text: "若灰软泥怪造成初始伤害，你获得 1 个灾厄（本作记为 1 层中毒）。",
        calamityOnInitial: 1,
        pack: "s2-beasts-burdens",
    },
    {
        id: "s2-enemy-sentinel",
        name: "哨兵",
        code: "E25",
        life: 8,
        damage: 3,
        armor: 1,
        weak: "fire",
        gold: 2,
        loot: 0,
        text: "击败哨兵后，你获得 1 点眼睛。",
        eyeOnKill: 1,
        pack: "s2-beasts-burdens",
    },
    {
        id: "s2-enemy-ice-hag",
        name: "寒冰女妖",
        code: "PT32",
        life: 9,
        damage: 4,
        armor: 2,
        weak: "fire",
        gold: 0,
        loot: 0,
        text: "当寒冰女妖成功命中时，你获得 1 层中毒标记。",
        poisonOnHit: 1,
        pack: "s2-beasts-burdens",
    },
    {
        id: "s2-enemy-fungal-demon",
        name: "真菌恐魔",
        code: "E29",
        life: 6,
        damage: 3,
        armor: 0,
        weak: "undead",
        gold: 1,
        loot: 0,
        text: "当真菌恐魔成功命中时，你获得 1 层中毒标记。",
        poisonOnHit: 1,
        pack: "s2-beasts-burdens",
    },
    {
        id: "s2-enemy-dread-dragon",
        name: "惧龙",
        code: "PT31",
        life: 13,
        damage: 3,
        armor: 2,
        weak: "ice",
        gold: 0,
        loot: 0,
        text: "若惧龙在攻击时掷出对子，你获得 1 个灾厄（本作记为 1 层中毒）。",
        calamityOnPair: 1,
        pack: "s2-beasts-burdens",
    },
    {
        id: "s2-enemy-the-blessed-less",
        name: "无福者",
        code: "E27",
        life: 9,
        damage: 2,
        armor: 1,
        weak: "undead",
        gold: 1,
        loot: 0,
        text: "击败无福者后，你获得 1 枚祝福标记，并将道德值上升 1 格。",
        blessingOnKill: 1,
        moralityOnKill: 1,
        pack: "s2-beasts-burdens",
    },
    {
        id: "s2-enemy-octahedron",
        name: "八面体",
        code: "E30",
        life: 8,
        damage: 2,
        armor: 2,
        weak: "fire",
        gold: 0,
        loot: 0,
        text: "若你在攻击中掷出两个或更多 1 点，你获得 1 个灾厄（本作记为 1 层中毒）。",
        calamityOnOnes: 1,
        pack: "s2-beasts-burdens",
    },
    /* ---- 冒险扩展包 #3 · 加尔诺克的迷宫 ---- */
    {
        id: "a3-enemy-floating-skull",
        name: "浮空颅骨",
        code: "E17",
        life: 5,
        damage: 2,
        armor: 1,
        weak: "undead",
        gold: 0,
        loot: 0,
        text: "击败浮空颅骨后，道德值上升 1 格。",
        moralityOnKill: 1,
        copies: 3,
        pack: "a3-garnok",
    },
    {
        id: "a3-enemy-death-prophet",
        name: "死亡先知",
        code: "E18",
        life: 7,
        damage: 2,
        armor: 2,
        weak: "undead",
        gold: 1,
        loot: 0,
        text: "死亡先知免疫所有药剂效果。",
        potionImmune: true,
        copies: 2,
        pack: "a3-garnok",
    },
    /* ---- 冒险扩展包 #4 · 水晶洞窟 ---- */
    {
        id: "a4-enemy-ice-slime",
        name: "冰史莱姆",
        code: "E19",
        life: 8,
        damage: 3,
        armor: 2,
        weak: "fire",
        gold: 0,
        loot: 0,
        text: "若冰史莱姆在攻击时掷出对子，此次攻击必定命中。",
        pairDamageMode: "base",
        pack: "a4-crystal-cavern",
    },
    {
        id: "a4-enemy-frost-fiend",
        name: "冰霜怪",
        code: "E20",
        life: 5,
        damage: 1,
        armor: 1,
        weak: "fire",
        gold: 1,
        loot: 0,
        text: "若冰霜怪造成 3 点或更多伤害，你获得 1 层中毒。",
        poisonIfDamageAt: 3,
        copies: 3,
        pack: "a4-crystal-cavern",
    },
];

/** 敌人牌堆：E1–E6 各 2 张，E7–E12 各 1 张，共 18 张 */
export const ENEMY_DECK: string[] = [
    "base-enemy-goblin",
    "base-enemy-goblin",
    "base-enemy-zombie",
    "base-enemy-zombie",
    "base-enemy-lizardling",
    "base-enemy-lizardling",
    "base-enemy-winged-serpent",
    "base-enemy-winged-serpent",
    "base-enemy-wolf-2",
    "base-enemy-wolf-2",
    "base-enemy-skeleton-archer",
    "base-enemy-skeleton-archer",
    "base-enemy-orc-warrior",
    "base-enemy-skeleton-warrior",
    "base-enemy-fishman",
    "base-enemy-giant-slime",
    "base-enemy-ghost",
    "base-enemy-cave-troll",
];

export const SKILLS: SkillDef[] = [
    {
        id: "base-skill-haggle",
        name: "议价",
        code: "S1",
        specialty: "mind",
        text: "在商人处出售物品时，每件获得 2 金币（而非 1 金币）。在商人处购买物品时，价格减半（向上取整）。",
    },
    {
        id: "base-skill-alchemy",
        name: "炼金术",
        code: "S2",
        specialty: "mind",
        text: "游戏开始时，自选 2 瓶药剂加入你的背包。若你通过非购买方式获得药剂时，可额外再拿 1 瓶药剂，保留其中 1 瓶，弃置另 1 瓶。",
    },
    {
        id: "base-skill-herbalism",
        name: "草药学",
        code: "S3",
        specialty: "mind",
        text: "在营地烹饪食物时额外获得 1 点能量。服用解毒剂可清除所有中毒效果。",
    },
    {
        id: "base-skill-chosen-one",
        name: "神选者",
        code: "S4",
        specialty: "mind",
        text: "每当你获得能量时，可将其转化为等量的生命。在祭坛选择祈祷时，额外获得 2 枚祝福。",
    },
    {
        id: "base-skill-stealth",
        name: "隐匿",
        code: "S5",
        specialty: "agility",
        text: "你可以掷 1d6 尝试避免一场遭遇战：1–2 失败，敌人初始伤害 +2；3–4 失败，开始战斗；5–6 成功，完全避免战斗。",
    },
    {
        id: "base-skill-archery-mastery",
        name: "箭术精通",
        code: "S6",
        specialty: "agility",
        text: "使用弓时，你可以重掷所有掷出 1 点的骰子。",
    },
    {
        id: "base-skill-dodge",
        name: "闪避",
        code: "S7",
        specialty: "agility",
        text: "在箭矢陷阱中，你少获得 1 层中毒标记。",
    },
    {
        id: "base-skill-shadow-assault",
        name: "暗影突袭",
        code: "S8",
        specialty: "agility",
        text: "主手装备匕首时，且触发伏击（执行「伏击」卡第一阶段），可在战斗前对敌人造成 1d6 点伤害。",
    },
    {
        id: "base-skill-dual-wield",
        name: "双持武器",
        code: "S10",
        specialty: "brawn",
        text: "可在副手装备一把匕首，使你的攻击掷骰总和 +2 点伤害。",
    },
    {
        id: "base-skill-shield-mastery",
        name: "盾技精通",
        code: "S11",
        specialty: "brawn",
        text: "当你装备盾牌或小圆盾时，受到的初始伤害再额外 -1 点。你的小圆盾不会被摧毁。",
    },
    {
        id: "base-skill-block",
        name: "格挡",
        code: "S12",
        specialty: "brawn",
        text: "掷 1d6 尝试用主手武器挡下所有初始伤害：1 失败，主手武器损毁；2–5 失败，承受伤害；6 成功，完全避免伤害。",
    },
    {
        id: "base-skill-frenzy",
        name: "狂暴",
        code: "S9",
        specialty: "brawn",
        text: "可消耗 2 点生命值额外增加 1 个攻击骰（徒手或药剂攻击除外）。投掷斧类武器时，攻击掷骰总和 +5 伤害。",
    },
    {
        id: "a1-skill-axe-mastery",
        name: "斧技精通",
        code: "S13",
        specialty: "brawn",
        text: "战斗期间使用斧类武器时，可重投所有骰子结果为 1 或 2 的骰子。",
        pack: "a1-despair-lair",
    },
    {
        id: "a2-skill-falconry",
        name: "驯鹰",
        code: "S14",
        specialty: "mind",
        text: "每层开始时掷 1d6，看看你的猎鹰找到了什么：1-2 失败（一无所获）、3-4 获得 1 枚金币、5-6 获得 1 份口粮。",
        pack: "a2-scorched-depths",
    },
    {
        id: "s1-skill-resilience",
        name: "坚韧",
        code: "S16",
        specialty: "brawn",
        text: "饮用治疗药水时额外恢复 1 点生命。进入新的地下城层级时，中毒标记数量不再增加。",
        pack: "s1-loot-legends",
    },
    {
        id: "s1-skill-treasure-hunter",
        name: "寻宝者",
        code: "S17",
        specialty: "mind",
        text: "每当你因击败敌人而获得金币时，额外获得 1 点能量。",
        pack: "s1-loot-legends",
    },
    {
        id: "s1-skill-unarmed-combat",
        name: "徒手格斗",
        code: "S18",
        specialty: "agility",
        text: "战斗中无需手持武器即可掷骰。徒手攻击造成的伤害由 1 点提升至 2 点。",
        pack: "s1-loot-legends",
    },
    {
        id: "a3-skill-sixth-sense",
        name: "第六感",
        code: "S15",
        specialty: "agility",
        text: "每层地下城 1 次，选择以下一项效果：避免 1 次伏击；或翻开 2 张地下城卡，选择其中 1 张结算。",
        pack: "a3-garnok",
    },
    {
        id: "a4-skill-tactics",
        name: "战术",
        code: "S19",
        specialty: "mind",
        text: "掷完攻击骰后，可再消耗 1 点能量，重掷全部骰子，但必须接受新结果。",
        pack: "a4-crystal-cavern",
    },
];

/* ------------------------------------------------------------------ 地牢 */

export const DUNGEONS: DungeonDef[] = [
    {
        id: "base-dungeon-ambush",
        name: "伏击",
        code: "D1",
        kind: "ambush",
        one: "你出其不意地袭击敌人，占据上风。抽取一张敌人卡，忽略其初始伤害；将当前地下城层数加到敌人的生命值上。",
        two: "敌人出其不意地袭击你，占据上风。抽取一张敌人卡；将当前地下城层数加到敌人的初始伤害上；将地下城层数 +4 加到敌人的生命值上。",
    },
    {
        id: "base-dungeon-skirmish",
        name: "遭遇战",
        code: "D6",
        kind: "skirmish",
        one: "你拔剑在手，准备迎战！抽取一张敌人卡，将其生命值额外加上当前地下城层数 +2。",
        two: "你被偷袭，手忙脚乱地寻找武器！抽取一张敌人卡，将其生命值额外加上当前地下城层数 +4。",
    },
    {
        id: "base-dungeon-treasure",
        name: "宝藏",
        code: "D2",
        kind: "treasure",
        one: "你发现一只已被搜刮过的宝箱，只剩下一枚孤零零的金币。获得 1 枚金币。",
        two: "这只宝箱显然最近才被重新装满。抽取 1 张战利品卡和 1 张药剂卡。",
    },
    {
        id: "base-dungeon-maze",
        name: "迷宫",
        code: "D3",
        kind: "maze",
        one: "凭你的机智，一定能走出这座法师迷宫！丢弃 1 份口粮。如果你没有口粮，失去 3 点生命。",
        two: "该死！你似乎怎么也找不到出口！丢弃 2 份口粮。每无法丢弃 1 份口粮，就失去 3 点生命。",
    },
    {
        id: "base-dungeon-mushroom-path",
        name: "蘑菇小径",
        code: "D4",
        kind: "mushrooms",
        one: "你发现了一片幼嫩的蘑菇丛。获得 1 份口粮。",
        two: "你发现自己站在一片成熟的蘑菇丛中。获得 2 份口粮。",
    },
    {
        id: "base-dungeon-arrow-trap",
        name: "箭矢陷阱",
        code: "D5",
        kind: "arrowTrap",
        one: "你对红宝石眼雕像的好奇心让你付出了代价。获得 1 层中毒标记。",
        two: "你的贪婪使你盲目地闯入了一场箭雨。获得 2 层中毒标记。",
    },
    {
        id: "base-dungeon-camp",
        name: "营地",
        code: "D7",
        kind: "camp",
        one: "你发现了一处相对安静的角落，可以扎营休息。不过用不了多久，你就会把麻烦引过来。选择其中一项行动：烹饪、搜索或休息。",
        two: "你发现了一处相对安静的角落，可以扎营休息。选择其中一项行动：烹饪、搜索或休息。",
    },
    {
        id: "base-dungeon-merchant",
        name: "商人",
        code: "D8",
        kind: "merchant",
        one: "把店开在地下城深处看似荒谬，可谁会去质疑一个疯子的理智呢？你可以向商人购买物品。",
        two: "把店开在地下城深处看似荒谬，可谁会去质疑一个疯子的理智呢？你可以向商人购买物品。",
    },
    {
        id: "base-dungeon-altar",
        name: "祭坛",
        code: "D9",
        kind: "altar",
        one: "有时，最意想不到的地方反而成为庇护所。你跪在祭坛前，虔诚祈祷，得到：祝福或治疗。",
        two: "有时，最意想不到的地方反而成为庇护所。你跪在祭坛前，虔诚祈祷，得到：祝福或治疗。",
    },
    {
        id: "base-dungeon-clearing",
        name: "空地",
        code: "D10",
        kind: "clearing",
        one: "空地里什么都有可能发生……抽取并结算 1 张剧情卡。",
        two: "空地里什么都有可能发生……抽取并结算 1 张剧情卡。",
    },
];

/** 地牢牌堆 14 张 */
export const DUNGEON_DECK: string[] = [
    "base-dungeon-ambush",
    "base-dungeon-ambush-2",
    "base-dungeon-ambush-3",
    "base-dungeon-skirmish",
    "base-dungeon-skirmish-2",
    "base-dungeon-skirmish-3",
    "base-dungeon-treasure",
    "base-dungeon-maze",
    "base-dungeon-mushroom-path",
    "base-dungeon-arrow-trap",
    "base-dungeon-camp",
    "base-dungeon-merchant",
    "base-dungeon-altar",
    "base-dungeon-clearing",
];

/** 副本 id → 定义的映射（-2 / -3 是重复印张） */
export const DUNGEON_VARIANTS: Record<string, string | undefined> = {
    "base-dungeon-ambush-2": "base-dungeon-ambush",
    "base-dungeon-ambush-3": "base-dungeon-ambush",
    "base-dungeon-skirmish-2": "base-dungeon-skirmish",
    "base-dungeon-skirmish-3": "base-dungeon-skirmish",
};

/* ------------------------------------------------------------------ 剧情 */

export const STORIES: StoryDef[] = [
    {
        id: "base-story-old-woman",
        name: "老妇人",
        code: "PT1",
        eyes: 2,
        text: "你听到阴影中传来呻吟声，发现一位迷路的老妇人。她身体虚弱，嘟囔着在黑暗中丢了东西。",
        choices: [
            {
                label: "带她逃出地下城",
                desc: "你花费大量时间带着老妇人返回地下城入口。她转身向你赐福，然后离去。",
                effect: "失去 1 份口粮与 1 点能量，获得 1 枚祝福，道德值 +1",
            },
            {
                label: "抛下她自行搜刮",
                desc: "你无视这老太婆，转而翻找她可能丢失的东西。",
                effect: "道德值 -1，抽取 1 张战利品卡",
            },
        ],
    },
    {
        id: "base-story-hunter",
        name: "猪人",
        code: "PT2",
        eyes: 1,
        text: "你被一阵动物的呜咽声吸引。你惊讶地发现一只极小的、长着人形的猪样生物被陷阱套住了。",
        choices: [
            {
                label: "释放猪人",
                desc: "当你放走它时，这受惊的小家伙一脸困惑，稍作停顿便用两只脚跑开了。",
                effect: "道德值 +1",
            },
            {
                label: "宰杀猪人",
                desc: "看到猪人，你的肚子咕咕作响，于是动手生火准备料理。",
                effect: "道德值 -1，获得 3 点能量",
            },
        ],
    },
    {
        id: "base-story-shrine",
        name: "圣坛",
        code: "PT3",
        eyes: 3,
        text: "林间空地里，你看见一座被植被覆盖的高耸圣坛。一阵微风拂过，你被一股强大的力量所震撼。",
        choices: [
            {
                label: "接受赐福",
                desc: "获得与你道德值相同数量的祝福标记。",
                effect: "获得等同道德值的祝福标记；道德值不大于 0 时圣坛毫无回应",
            },
        ],
    },
    {
        id: "base-story-secret-passage",
        name: "密道",
        code: "PT4",
        eyes: 1,
        text: "你注意到墙上突出来一块怪异的岩石。你用手拂过时，地面忽然震动起来。尘土飞扬，你被晃得跌倒在地。等你起身，原本墙壁的位置出现了一条隐秘通道。",
        choices: [
            {
                label: "继续深入",
                desc: "再抽一张剧情卡。",
                effect: "额外结算 1 张剧情卡",
            },
        ],
    },
    {
        id: "base-story-traveler",
        name: "旅人",
        code: "PT5",
        eyes: 2,
        text: "一位身披斗篷的人向你走来。你担心发生冲突，手已按在武器上。然而，老人显露出牧师身份，做出和平的手势。他将手搭在你肩上，低声祈祷。",
        choices: [
            {
                label: "接受祈祷",
                desc: "根据你当前的道德值，恢复等量生命或能量。",
                effect: "恢复等同道德值的生命，生命已满的部分转为能量",
            },
        ],
    },
    {
        id: "base-story-hidden-tavern",
        name: "隐秘酒馆",
        code: "PT6",
        eyes: 2,
        text: "你闻到烤肉香味，听见笑声与碗盘碰撞声。竟在这样的地方藏了一家小酒馆。你推开小门，迎来的是一张张友善的面孔。",
        choices: [
            {
                label: "在炉火旁吃顿饭并休息",
                desc: "支付 1 枚金币享用一餐，恢复 2 点生命与 1 点能量。（仅限一次）",
                effect: "支付 1 金币，恢复 2 生命与 1 能量",
            },
            {
                label: "赌一把",
                desc: "花费 1 枚金币进行赌博：掷 2d6，2–6 输掉金币，7–9 获得 1 枚金币，10–12 获得 2 枚金币。一次赢得 5 枚以上会被赶出酒馆。",
                effect: "赌局",
            },
        ],
    },
    {
        id: "base-story-wolf",
        name: "狼",
        code: "PT7",
        eyes: 1,
        text: "你与阴影里一只瘦弱不堪的狼四目相对。它似乎饿得连咆哮的力气都没有了。",
        choices: [
            {
                label: "喂狼",
                desc: "你拿出一份口粮递给它。受惊的狼猛地咬了你一口，让你流血，但旋即低头吃起你的馈赠。",
                effect: "失去 1 份口粮与 2 点生命，道德值 +1，此后所有狼都会无视你",
            },
            {
                label: "不理会它",
                desc: "你转身离开，任它自生自灭。",
                effect: "道德值 -1",
            },
        ],
    },
    {
        id: "base-story-prisoner",
        name: "囚犯",
        code: "PT8",
        eyes: 3,
        text: "你来到一间狭小牢房的门口。一名兽人守卫正趴在桌上熟睡，桌上散落着几枚金币。唯一的囚犯看见你，悄悄指向桌上的钥匙。",
        choices: [
            {
                label: "解救囚犯",
                desc: "你悄悄靠近桌子，但就在你快拿到钥匙时，兽人惊醒。战斗爆发，你获胜。你放走囚犯，他却连声道谢都没有就逃跑了。",
                effect: "失去 1 点能量与 3 点生命，道德值 +1，获得 2 枚金币与 1 张战利品",
            },
            {
                label: "拿了钱就跑",
                desc: "你冲过房间，顺手抓起桌上的金币。兽人困惑地醒来时，你已逃之夭夭。",
                effect: "道德值 -1，获得 2 枚金币",
            },
        ],
    },
    {
        id: "base-story-corpse",
        name: "尸体",
        code: "PT9",
        eyes: 3,
        text: "你被一具同行冒险者的尸体绊倒。踉跄起身时，你认出这是多年前的一位旧友。",
        choices: [
            {
                label: "埋葬尸体",
                desc: "你决定以一场体面的葬礼来致敬你们的友谊。",
                effect: "失去 1 点能量，道德值 +1",
            },
            {
                label: "搜刮后离开",
                desc: "你在尸体上翻找可能有用的东西，然后弃尸而去。",
                effect: "道德值 -1，抽取 1 张战利品卡",
            },
        ],
    },
    /* ------------------------------------------------ 冒险扩展 #1 · 绝望巢穴 */
    {
        id: "a1-story-alchemist",
        name: "炼金术士",
        code: "PT10",
        eyes: 1,
        text: "空地中，你遇见一位身披破袍、双眼蒙布的盲眼老者。他面前铺开的毯子上摆满盛着各色液体的罐子；旁边一只陶碗里孤零零地躺着一枚硬币，旁边木牌写着：「留一枚币，取一份奇迹。」",
        choices: [
            {
                label: "购买药水",
                desc: "你将 1 枚金币投入碗中，取走一瓶药剂。",
                effect: "花费 1 金币，从药剂牌堆随机获得 1 瓶药剂",
            },
            {
                label: "抢劫这位盲人",
                desc: "你搓着贪婪的双手，卷走老人的几件物品。",
                effect: "道德值 -1，获得 1 枚金币与 1 瓶药剂",
            },
        ],
        pack: "a1-despair-lair",
    },
    {
        id: "a1-story-golden-urn",
        name: "黄金瓮",
        code: "PT11",
        eyes: 1,
        text: "石阶把你引向一座由四根柱子支撑的大理石平台。平台中央安放着一只巨大的黄金瓮，里面是一位圆寂僧人的遗骨。瓮底四周散落着供品。",
        choices: [
            {
                label: "是否留下供品？",
                desc: "你将供品置于瓮前。",
                effect: "每弃掉 2 张战利品 / 药剂 / 装备卡获得 1 枚祝福；道德值 +1",
            },
            {
                label: "谁会在意这个？",
                desc: "你把瓮前的物品翻了个遍，找到正合你意的东西。",
                effect: "道德值 -1，抽取 3 张战利品卡保留 1 张，其余弃掉",
            },
        ],
        pack: "a1-despair-lair",
    },
    {
        id: "a1-story-church-monk",
        name: "教会修士",
        code: "PT12",
        eyes: 2,
        text: "一位肤色较深的中年女子向你走来，身着灰色长袍，手持木杖。系住斗篷的「忏悔胸针」表明她乃神职之人；她的目光仿佛一眼便能看透你。",
        choices: [
            {
                label: "接受她的祝福",
                desc: "她伸手按住你的额角，低声念诵。",
                effect: "移除与道德值等量的中毒；道德值 ≥3 获赠忏悔胸针；若已持有胸针则额外获得 1 瓶药剂与 1 枚祝福",
            },
        ],
        pack: "a1-despair-lair",
    },
    /* ---- 冒险扩展包 #2 · 焦黑深窟 ---- */
    {
        id: "a2-story-ancient-treant",
        name: "古榆树",
        code: "PT14",
        eyes: 1,
        text: "空地中央矗立着一棵苍劲的古榆。洞顶裂口透进月光，穿过枝叶，在石地上洒下斑驳阴影。",
        choices: [
            {
                label: "在榆树下歇息？",
                desc: "你蜷进树根处温暖的青苔，沉沉睡去。",
                effect: "获得 3 点能量",
            },
            {
                label: "在榆树四周搜寻？",
                desc: "你在树旁仔细翻找，最终在近处的灌木丛中找到了几朵羊肚菌。",
                effect: "获得 2 份口粮",
            },
        ],
        pack: "a2-scorched-depths",
    },
    {
        id: "a2-story-wandering-elder",
        name: "流浪老者",
        code: "PT15",
        eyes: 1,
        text: "房间中央，一位老人躺在毯子上，手里把玩着一枚金币。他抬头望你，说那枚金币毫无用处，因为他饿得连发霉的面包都买不起。",
        choices: [
            {
                label: "给他一些食物？",
                desc: "你让老人留着金币，并把自己的食物分给他。",
                effect: "失去 1 份口粮，道德值 +1",
            },
            {
                label: "既然他不需要那枚金币……？",
                desc: "你将老人推到一旁，大笑着夺走他手中的金币。",
                effect: "获得 1 枚金币，道德值 -1",
            },
        ],
        pack: "a2-scorched-depths",
    },
    /* ---- 补充扩展包 · 战利品与传说 ---- */
    {
        id: "s1-story-abyss-rift",
        name: "深渊裂口",
        code: "PT19",
        eyes: 1,
        text: "你的脚差点踩空，差点跌下万丈深渊。你听见裂缝对面传来焦急的喊声：「救命！我过桥时绳索断了，我的背包还在那边，请把它扔给我！」",
        choices: [
            {
                label: "把背包扔给陌生人？",
                desc: "你花了几分钟找到背包，然后把它抛向对面，那位陌生人感激地接住。",
                effect: "失去 1 点能量，获得 1 枚祝福，道德值 +1",
            },
            {
                label: "把背包装为己有？",
                desc: "你被贪欲驱使，决定搜刮背包。",
                effect: "获得 1 份口粮与 1 张随机战利品，道德值 -1",
            },
        ],
        pack: "s1-loot-legends",
    },
    {
        id: "s1-story-critical-moment",
        name: "危急关头",
        code: "PT20",
        eyes: 2,
        text: "空地中，刺耳的尖叫声在洞窟石壁间回荡。你看见一个猪形小人被一条巨大的灰蛇逼到死角。",
        choices: [
            {
                label: "是否保护猪人？",
                desc: "你冲上前去拯救这弱小的生物，却发现这条蛇比预想的更凶猛，在给予致命一击前，你被狠狠咬中。",
                effect: "失去 3 点生命并获得 1 层中毒，道德值 +2",
            },
            {
                label: "继续前行？",
                desc: "你决定让猪人自生自灭。当你悄悄溜进下一条通道时，身后传来一声凄厉惨叫，随后归于死寂……",
                effect: "道德值 -1",
            },
        ],
        pack: "s1-loot-legends",
    },
    {
        id: "s1-story-old-well",
        name: "古井",
        code: "PT21",
        eyes: 2,
        text: "空地中央矗立着一口古井。靠近一看，井水清澈甘甜。你敢喝一口吗？",
        choices: [
            {
                label: "从井里喝水（仅一次）？",
                desc: "你捧起井水送入口中，井水的味道在舌尖散开。",
                effect: "掷 1d6：1 获得 2 层中毒 / 2 获得 1 层中毒 / 3 获得 1 枚祝福 / 4 恢复 2 点生命 / 5 获得 2 点能量 / 6 清除全部中毒",
            },
            {
                label: "不渴？",
                desc: "你觉得还是不冒险为好，继续上路。",
                effect: "无事发生",
            },
        ],
        pack: "s1-loot-legends",
    },
    /* ---- 冒险扩展包 #3 · 加尔诺克的迷宫 ---- */
    {
        id: "a3-story-raider",
        name: "突袭者",
        code: "PT16",
        eyes: 1,
        text: "你听见身后窸窣，转身瞬间被硬物砸脸。失去 1 点生命；若你仍未死亡，继续。",
        choices: [
            {
                label: "赶尽杀绝？",
                desc: "你踉跄后退，忍痛眨眼。只见一个手持巨石的年轻人猛冲过来试图再次攻击。你轻易夺石将其摔倒在地。他徒劳挣扎时，你举石审视，这名可悲的袭击者似乎已迷路并在这里被困数周。",
                effect: "事后搜查他的口袋：获得 2 枚金币",
            },
            {
                label: "放他生路？",
                desc: "你弃石指给他出口。",
                effect: "获得 1 枚祝福标记，道德值上升 1 格",
            },
        ],
        pack: "a3-garnok",
    },
    {
        id: "a3-story-revenge",
        name: "复仇",
        code: "PT17",
        eyes: 1,
        text: "你遇到一位中年女子倚墙按摩左臂残肢。你好奇示意，她解释回来只为猎杀罪魁祸首——一只形似宝箱的凶恶怪物。",
        choices: [
            {
                label: "学习辨认真宝箱怪？",
                desc: "她声称付 2 枚金币可授你识破普通宝箱怪的技巧。若接受，可查看战利品牌堆，移除宝箱怪卡，并重洗牌堆。",
                effect: "支付 2 枚金币，移除战利品牌堆中的宝箱怪卡",
            },
            {
                label: "拒绝？",
                desc: "你嗤笑离去。",
                effect: "无事发生",
            },
            {
                label: "已击败宝箱怪？",
                desc: "若已击败宝箱怪，告知她遭遇经过与地点，可获得 2 枚金币。",
                effect: "若墓园中有宝箱怪，获得 2 枚金币",
            },
        ],
        pack: "a3-garnok",
    },
    {
        id: "a3-story-stewpot",
        name: "可疑炖锅",
        code: "PT18",
        eyes: 2,
        text: "酸臭味引你至一消瘦男子处，他正用生锈小锅煮食。他招手解释不确定所采蘑菇是否可食，但饥馑迫使他冒险。他邀你同坐并指锅说：「请自便，朋友。」",
        choices: [
            {
                label: "拒绝？",
                desc: "你祝他好运继续前进。",
                effect: "无事发生",
            },
            {
                label: "喝碗蘑菇汤？",
                desc: "投掷 1 个骰子。偶数：恢复 2 点能量。奇数：恢复 1 点能量，获得 1 层中毒。",
                effect: "掷 1d6：偶数恢复 2 点能量；奇数恢复 1 点能量并中毒 1 层",
            },
            {
                label: "给他口粮？",
                desc: "你踢翻锅并给他 1 份口粮。",
                effect: "失去 1 份口粮，获得 1 枚祝福标记，道德值上升 1 格",
            },
        ],
        pack: "a3-garnok",
    },
    /* ---- 冒险扩展包 #4 · 水晶洞窟 ---- */
    {
        id: "a4-story-hothead",
        name: "暴躁之人",
        code: "PT22",
        eyes: 1,
        text: "空地中一个身影来回踱步，双手不停搓动。走近后，你听见他低声咒骂。他注意到你，粗声喝道：「别管我！我被诅咒了！」",
        choices: [
            {
                label: "与这位迷失的灵魂交谈？",
                desc: "你安抚他，并与他分享食物。你们静坐片刻，他说话不多，但贪婪地吃着。当你准备离开时，他仍坐在那里，但不再喃喃自语了。",
                effect: "失去 1 份口粮，道德值上升 1 格",
            },
            {
                label: "不打扰他？",
                desc: "离开他，无得无失。",
                effect: "无事发生",
            },
            {
                label: "抢劫他？",
                desc: "你暴力逼迫他掏空口袋。",
                effect: "获得 1 瓶药剂，道德值下降 1 格",
            },
        ],
        pack: "a4-crystal-cavern",
    },
    {
        id: "a4-story-ivory-spire",
        name: "象牙尖塔",
        code: "PT23",
        eyes: 3,
        text: "空地中央，一根象牙巨柱直插洞顶夜空。一股强烈冲动驱使你伸手触碰。",
        choices: [
            {
                label: "触碰尖塔？",
                desc: "若道德值为正：指尖触及尖塔，电流穿身，你瘫倒在地。若道德值为零：一股无形的力量将你击退，但除此之外什么都没有发生。若道德值为负：你被巨力震退，身后雷声轰鸣，一道魔法门开启，敌人从中踏出！",
                effect: "道德值为正：获得等值祝福标记；为零：无事发生；为负：抽取 1 张敌人卡（初始伤害 +3、生命 +6）并战斗",
            },
        ],
        pack: "a4-crystal-cavern",
    },
    {
        id: "a4-story-ancient-tome",
        name: "古书",
        code: "PT24",
        eyes: 2,
        text: "空地中，一块齐人高的完美大理石立方体上放着一本巨书，书页在无风中翻动。",
        choices: [
            {
                label: "尝试接近？",
                desc: "你踏出几步，地板下陷！巨刃摆锤袭来，你受到 2 点伤害后艰难靠近。书页空白，你却仿佛读完万卷。",
                effect: "失去 2 点生命，随机获得 1 个技能",
            },
            {
                label: "读书是笨蛋才做的事！",
                desc: "你绕过立方体从另一侧通道离开，安然通过。",
                effect: "无事发生",
            },
        ],
        pack: "a4-crystal-cavern",
    },
];

/** 重担卡（补充扩展包 · 野兽与重担） */

export type BurdenEffect =
    | "noAvoid"
    | "gluttony"
    | "goldLust"
    | "hemophobia"
    | "hysteria"
    | "insomnia"
    | "plague"
    | "weakness";

export interface BurdenDef {
    id: string;
    name: string;
    code: string;
    effect: BurdenEffect;
    text: string;
    pack?: string;
}

export const BURDENS: BurdenDef[] = [
    {
        id: "s2-burden-blind-confidence",
        name: "盲目自信",
        code: "AF8",
        effect: "noAvoid",
        text: "当先抽到伏击卡或遭遇战卡时，必须强制执行该卡牌效果（不可规避）。",
        pack: "s2-beasts-burdens",
    },
    {
        id: "s2-burden-gluttony",
        name: "暴食",
        code: "AF4",
        effect: "gluttony",
        text: "每通过一层地下城后，需消耗 2 份口粮。每缺少 1 份口粮，失去 3 点生命值。",
        pack: "s2-beasts-burdens",
    },
    {
        id: "s2-burden-gold-lust",
        name: "黄金渴求",
        code: "AF1",
        effect: "goldLust",
        text: "与携带金币的敌人战斗时，每消耗 1 点能量进行攻击，额外造成 1 点伤害；但携带金币的敌人攻击你时必然命中。",
        pack: "s2-beasts-burdens",
    },
    {
        id: "s2-burden-hemophobia",
        name: "恐血症",
        code: "AF3",
        effect: "hemophobia",
        text: "抽到带亡灵图标的敌人卡时，自动逃跑并承受伤害（伤害值 = 敌人基础伤害 + 地下城层级数），该敌人牌置入弃牌堆后继续冒险。若在游戏结束时遭遇亡灵首领且仍受此症影响，你立即战败。",
        pack: "s2-beasts-burdens",
    },
    {
        id: "s2-burden-hysteria",
        name: "歇斯底里",
        code: "AF6",
        effect: "hysteria",
        text: "你必须结算第一张地下城卡，并立即弃掉第二张（不得查看）。",
        pack: "s2-beasts-burdens",
    },
    {
        id: "s2-burden-insomnia",
        name: "失眠",
        code: "AF7",
        effect: "insomnia",
        text: "无法在营地执行「烹饪」或「休息」行动。",
        pack: "s2-beasts-burdens",
    },
    {
        id: "s2-burden-plague-ridden",
        name: "瘟疫缠身",
        code: "AF5",
        effect: "plague",
        text: "立即获得 1 层中毒标记。每通过一层地下城后，不再按「2 换 1」追加中毒，而是每层已有多少中毒就再获得多少中毒。",
        pack: "s2-beasts-burdens",
    },
    {
        id: "s2-burden-weakness",
        name: "虚弱无力",
        code: "AF2",
        effect: "weakness",
        text: "最大负重值 -2。若当前物品超重，需丢弃部分以满足新负重上限。",
        pack: "s2-beasts-burdens",
    },
];

export const findBurden = (id: string | null | undefined): BurdenDef | null => {
    if (!id) return null;
    return BURDENS.find((item) => item.id === id) ?? null;
};

/** 环境牌（补充扩展包 · 领域与遗迹）：每层开始抽一张，整层生效 */
export interface EnvironmentDef {
    id: string;
    name: string;
    code: string;
    /** 卡面叙述 */
    flavor: string;
    /** 负面效果（红字） */
    red: string;
    /** 正面效果（白字） */
    white: string;
    pack?: string;
}

export const ENVIRONMENTS: EnvironmentDef[] = [
    {
        id: "s3-env-swampland",
        name: "沼泽地",
        code: "EN1",
        flavor: "浓雾弥漫，刺鼻恶臭笼罩本层地下城。",
        red: "本层所有敌人战斗时伤害额外 +1 点。",
        white: "在营地「搜索」时额外获得 1 份口粮。若遭遇蘑菇小径，额外获得 1 份口粮。",
        pack: "s3-realms-ruins",
    },
    {
        id: "s3-env-scorched-waste",
        name: "焦热荒地",
        code: "EN2",
        flavor: "酷热灼烧下喉咙干涩，双脚在灰烬地面上艰难挪动。",
        red: "本层所有冰霜弱点敌人会在战斗中额外增加 +2 点伤害。在营地无法「搜索」食物，蘑菇小径也不再提供口粮。",
        white: "在祭坛祈求祝福时，额外获得 2 枚祝福标记。本层击败冰霜弱点的敌人可额外获得 1 枚金币。",
        pack: "s3-realms-ruins",
    },
    {
        id: "s3-env-shadow-lands",
        name: "暗影之地",
        code: "EN3",
        flavor: "你竭力睁大眼睛，却仍只能捕捉微弱光线。",
        red: "若本层首张地下城卡是伏击卡，必须按「第二条」规则结算。",
        white: "若在本层结算宝藏卡，额外获得 2 枚金币。本层每击败一名敌人，除原有奖励外，再获得 1 瓶随机药剂。",
        pack: "s3-realms-ruins",
    },
    {
        id: "s3-env-frost-valley",
        name: "霜冻山谷",
        code: "EN4",
        flavor: "进入广阔冰封山谷时，呼吸凝成冰雾，皮肤紧绷。",
        red: "本层所有火焰弱点的敌人会在战斗中额外增加 +2 点伤害。在营地无法「搜索」食物，蘑菇小径也不再提供口粮。",
        white: "若在本层结算宝藏卡，额外获得 1 瓶随机药剂。本层击败火焰弱点的敌人可额外获得 1 枚金币。",
        pack: "s3-realms-ruins",
    },
    {
        id: "s3-env-tomb-of-the-dead",
        name: "亡者墓穴",
        code: "EN5",
        flavor: "当你置身于昏暗的墓穴中，排列着远古迷失灵魂的遗骸，寒意爬上脊背。",
        red: "本层所有亡灵弱点敌人会在战斗中额外增加 +2 点伤害。本层无法结算祭坛卡。",
        white: "抽取剧情卡时抽取 2 张，选择其中 1 张，弃置另 1 张。本层击败亡灵弱点的敌人可额外获得 1 枚金币。",
        pack: "s3-realms-ruins",
    },
    {
        id: "s3-env-abandoned-mine",
        name: "废弃矿坑",
        code: "EN6",
        flavor: "远处滴水的回响是这座被遗忘矿坑中唯一的声音。所有人都去了哪里？",
        red: "箭矢陷阱额外 +2 点伤害并附带 1 层中毒。商人卡视为伏击卡处理。",
        white: "若在本层结算宝藏卡，额外获得 1 枚金币。若在本层结算祭坛卡，除原有奖励外再得 1 枚金币。击败本层的敌人可额外获得 1 枚金币。",
        pack: "s3-realms-ruins",
    },
    {
        id: "s3-env-sacred-grove",
        name: "圣林",
        code: "EN7",
        flavor: "一株雄伟橡树矗立于空地，宁静祥和瞬间充盈灵魂。",
        red: "",
        white: "立即获得 1 枚祝福标记。若在本层结算宝藏卡，额外获得 1 瓶随机药剂。若在本层结算祭坛卡，额外恢复 3 点生命。本层每击败一名敌人，除原有奖励外，再奖励 1 枚祝福标记。",
        pack: "s3-realms-ruins",
    },
    {
        id: "s3-env-peeping-wetland",
        name: "窥视湿地",
        code: "EN8",
        flavor: "脚下地面湿软，空气刺激感官，更可怕的是无数眼睛正紧盯着你。",
        red: "",
        white: "立即获得 1 个眼睛标记。若在本层结算营地卡，再获得 1 个眼睛标记。若在本层结算宝藏卡，额外获得 1 枚祝福标记。",
        pack: "s3-realms-ruins",
    },
    {
        id: "s3-env-wind-eroded-plateau",
        name: "风蚀高台",
        code: "EN9",
        flavor: "凝视广阔崖壁迷宫时，狂风持续刮过身躯。",
        red: "若在本层结算迷宫卡，需额外弃掉 1 份口粮才能逃脱，每缺 1 份口粮失去 3 点生命。",
        white: "若在本层结算祭坛卡，额外恢复等同于当前道德值的生命。若在本层迎战首领，你的攻击总和额外 +2 点伤害。",
        pack: "s3-realms-ruins",
    },
];

export const findEnvironment = (id: string | null | undefined): EnvironmentDef | null => {
    if (!id) return null;
    return ENVIRONMENTS.find((item) => item.id === id) ?? null;
};

/** 随从牌（补充扩展包 · 孤独巨魔酒馆）：在营地（酒馆）花金币雇佣 */
export interface FollowerDef {
    id: string;
    name: string;
    code: string;
    /** 初始士气（同时是士气上限） */
    morale: number;
    /** 雇佣费用（金币） */
    cost: number;
    /** 同伴能力（白字） */
    text: string;
    /** 士气下降 / 离队条件（红字） */
    penalty: string;
    pack?: string;
}

export const FOLLOWERS: FollowerDef[] = [
    {
        id: "s4-follower-boko",
        name: "博科",
        code: "HM1",
        morale: 2,
        cost: 3,
        text: "与博科同行时，在攻击阶段，你可将任意一颗骰子翻至其反面；每层地下城仅限一次。在营地时，他会自动执行「搜索」，额外获得 1 份口粮；你可再行动一次。",
        penalty: "博科不自带口粮。每层结束时他需要进食 1 份口粮；若无法进食，他失去 1 点士气。",
        pack: "s4-troll-tavern",
    },
    {
        id: "s4-follower-matilda",
        name: "玛蒂尔达",
        code: "HM2",
        morale: 4,
        cost: 3,
        text: "所有攻击性药剂额外 +1 伤害，所有治疗药水额外 +1 治疗。在营地时，她会用自带食材自动执行「烹饪」，额外获得 1 点能量与 1 点生命；你可再为自己选择一次行动。",
        penalty: "每当你一次受到 ≥3 点伤害，玛蒂尔达失去 1 点士气；因此损失的士气无法通过支付金币恢复。",
        pack: "s4-troll-tavern",
    },
    {
        id: "s4-follower-yark",
        name: "亚克",
        code: "HM3",
        morale: 3,
        cost: 2,
        text: "亚克可替你背负额外装备，使你的最大负重 +4 点。在营地，若你选择「休息」行动，他会守夜并让你额外获得 1 点能量。",
        penalty: "每当你遭遇亡灵敌人，亚克失去 1 点士气。",
        pack: "s4-troll-tavern",
    },
    {
        id: "s4-follower-edith",
        name: "艾迪斯",
        code: "HM4",
        morale: 1,
        cost: 2,
        text: "攻击总和额外 +1 点伤害；敌人攻击总和 -1 点伤害。在营地时，她会自动执行「搜索」，额外获得 1 份食物。",
        penalty: "每层结束需额外支付 1 金币给艾迪斯，否则她会离开队伍。",
        pack: "s4-troll-tavern",
    },
    {
        id: "s4-follower-bogdana",
        name: "博格丹娜",
        code: "HM5",
        morale: 4,
        cost: 1,
        text: "在蘑菇小径额外获得 1 份口粮。在营地时，她会用自带食材自动执行「烹饪」行动，额外恢复 3 点能量；你可再为自己选择一次行动。",
        penalty: "每当你面对生命值 ≥5 的敌人时，博格丹娜失去 1 点士气。",
        pack: "s4-troll-tavern",
    },
    {
        id: "s4-follower-farzad",
        name: "法尔扎德",
        code: "HM6",
        morale: 5,
        cost: 3,
        text: "与法尔扎德同行时，你能快速穿越迷宫，无需消耗口粮。每层地下城一次，可重掷全部攻击骰子。在营地，他只会休息，不带来额外收益。",
        penalty: "每获得 1 点眼睛，法尔扎德失去 1 点士气。",
        pack: "s4-troll-tavern",
    },
    {
        id: "s4-follower-godfrey",
        name: "戈弗雷",
        code: "HM7B",
        morale: 6,
        cost: 3,
        text: "对抗亡灵时，你的攻击掷骰总和额外 +2 点伤害。在祭坛，戈弗雷会为你「祈祷」，使你获得 2 点能量；你可再为自己选择一次行动。",
        penalty: "每当你击败非亡灵敌人，戈弗雷失去 1 点士气；若你执行会降低道德值的剧情卡行动，戈弗雷会离开队伍。",
        pack: "s4-troll-tavern",
    },
    {
        id: "s4-follower-olive",
        name: "奥利芙",
        code: "HM8",
        morale: 2,
        cost: 1,
        text: "在营地时，她会为你「疗伤」，移除全部中毒标记。",
        penalty: "每当你击败生命 ≥6 的敌人，奥利芙失去 1 点士气。",
        pack: "s4-troll-tavern",
    },
];

export const findFollower = (id: string | null | undefined): FollowerDef | null => {
    if (!id) return null;
    return FOLLOWERS.find((item) => item.id === id) ?? null;
};

/** 商店货架用：同一卡名（重复印张）只保留一条；神器牌不上架 */
export const ITEM_CATALOG: ItemDef[] = ITEMS.filter(
    (item, index, list) =>
        !item.relic && list.findIndex((other) => other.name === item.name) === index,
);

/** 官方基础包封面卡，用作牌堆背面 */
export const CARD_BACK_ID = "base-card-back";

export const findItem = (id: string) =>
    ITEMS.find((item) => item.id === id) ?? null;
export const findEnemy = (id: string) =>
    ENEMIES.find((item) => item.id === id) ??
    BOSSES.find((item) => item.id === id) ??
    null;
export const findSkill = (id: string) =>
    SKILLS.find((item) => item.id === id) ?? null;
export const findDungeon = (id: string) =>
    DUNGEONS.find((item) => item.id === (DUNGEON_VARIANTS[id] ?? id)) ?? null;
export const findStory = (id: string) =>
    STORIES.find((item) => item.id === id) ?? null;
export const findHero = (id: string) =>
    HEROES.find((item) => item.id === id) ?? null;

export const WEAKNESS_META: Record<Weakness, { label: string; color: string }> = {
    undead: { label: "亡灵", color: "#a855f7" },
    fire: { label: "火焰", color: "#f59e0b" },
    ice: { label: "冰霜", color: "#22d3ee" },
};

export const SLOT_META: Record<Slot, { label: string; short: string }> = {
    PH: { label: "主手", short: "主" },
    OH: { label: "副手", short: "副" },
    "2H": { label: "双手", short: "双" },
    HD: { label: "头部", short: "头" },
    BD: { label: "身体", short: "身" },
    AS: { label: "物品", short: "物" },
};

export const SPECIALTY_META: Record<Specialty, string> = {
    agility: "敏捷",
    brawn: "力量",
    mind: "心智",
};
