/**
 * 《漫威群英传》基础包卡牌数据（233 张 = 190 张官方 + 43 张民间）
 * 民间 43 张含火风暴 / 神奇女侠系列的 11 张玩家牌（源素材无对应身份卡，暂未加入可选英雄）。
 *
 * 由 src/marvel/gen_core_data.py 生成；请勿手改数据字段，改生成脚本后重新生成。
 * 来源：G:/PnP/Images/processed/卡片文字稿-漫威群英传-基础包.json（文本）
 *       + 读图校对表（gen_core_data.py 内 COST / ALLY_STATS / MINION_STATS /
 *         SIDE_SCHEME_VALUE / MAIN_SCHEME_VALUE / KNOWN / RESOURCES / BOOST）。
 */

import type { CardDef } from "../game/types";
import { EXPANSION_CARDS, EXPANSION_HERO_PACKS, EXPANSION_MODULAR_SETS } from "./expansion";
import { EXPANSION_MODULAR_IDS, findScenarioByVillain, scenarioEncounterSets } from "./scenarios";

export { EXPANSION_CARDS, EXPANSION_HERO_PACKS, EXPANSION_MODULAR_SETS };

export const CARDS: CardDef[] = [
    { id: "black-panther-hero-black-panther", name: "黑豹", nameEn: "Black Panther", kind: "hero", traits: ["复仇者", "瓦坎达"], attack: 2, thwart: 2, defense: 2, hp: 11, handSize: 5, text: "复仇者 瓦坎达\n回击1（本角色被攻击后 对进行攻击的角色造成1点伤害。）\n\"攻击我就是攻击瓦坎达。", set: "black-panther", official: true },
    { id: "black-panther-alter_ego-tchalla", name: "特查拉", nameEn: "T'Challa", kind: "alter_ego", traits: ["国王", "瓦坎达"], hp: 11, recover: 4, handSize: 6, text: "国王，瓦坎达\n远见游戏准备 在你的牌库里查找一张黑豹升级并将其加入你的手牌。混洗你的牌库。", set: "black-panther", official: true },
    { id: "black-panther-ally-shuri", name: "舒莉", nameEn: "Shuri", kind: "ally", cost: 2, aspect: "hero", attack: 1, thwart: 1, hp: 3, resources: ["physical"], selfDamage: {"thwart": 1, "attack": 1}, text: "舒新\n天才\n瓦坎达\n响应\n舒莉进场后\n在你的牌库里查找\n一张升级并将其加入你的手牌。混洗你\n的牌库。\n\"没有我你会输的，哥哥！\n黑豹", set: "black-panther", official: true },
    { id: "black-panther-event-ancestral-knowledge", name: "先祖知识", nameEn: "Ancestral Knowledge", kind: "event", cost: 1, aspect: "hero", resources: ["mental"], text: "第二身份行动 选择你弃牌堆中最多3张不同的卡牌并将其洗入你的牌库。\n在瓦坎达，我们从我们祖先的知识中汲取力量。--特查拉", set: "black-panther", official: true },
    { id: "black-panther-event-wakanda-forever", name: "瓦坎达万岁！", nameEn: "Wakanda Forever!", kind: "event", cost: 1, aspect: "hero", resources: ["energy"], text: "战术\n英雄身份行动.以任意顺序结算你控制的每张黑豹升级上的\"特殊\"异能。（每个异能的结算是本次流程中的一个步骤。）", set: "black-panther", official: true },
    { id: "black-panther-upgrade-energy-daggers", name: "能量匕首", nameEn: "Energy Daggers", kind: "upgrade", cost: 2, aspect: "hero", resources: ["mental"], text: "黑豹，武器\n特殊：选择一位玩家。对反派和与该玩家交战的每个敌人造成1点伤害（如果这是本次流程中最后的步骤则改为2点伤害）。\n（打出\"瓦坎达万岁！事件来使用本异能。）", set: "black-panther", official: true },
    { id: "black-panther-upgrade-panther-claws", name: "黑豹之爪", nameEn: "Panther Claws", kind: "upgrade", cost: 2, aspect: "hero", resources: ["energy"], text: "黑豹，武器\n特殊（攻击）：对1个敌人造成2点伤害（如果这是本次流程中最后的步骤则改为4点伤害）。\n（打出\"瓦坎达万岁！事件来使用本异能。）", set: "black-panther", official: true },
    { id: "black-panther-upgrade-tactical-genius", name: "战术天才", nameEn: "Tactical Genius", kind: "upgrade", cost: 2, aspect: "hero", resources: ["physical"], text: "黑豹，技能\n特殊（化解）：移除1个密谋上的1点威\n胁（如果这是本次流程中最后的步骤）\n则改为2点威胁)。\n（打出\"瓦坎达万岁！事件来使用本）\n异能。)\n黑豹", set: "black-panther", official: true },
    { id: "black-panther-upgrade-vibranium-suit", name: "振金战服", nameEn: "Vibranium Suit", kind: "upgrade", cost: 2, aspect: "hero", resources: ["mental"], text: "护甲 黑豹\n特殊（攻击）：将你英雄的1点伤害移动到1个敌人上（如果这是本次流程中最后的步骤则改为2点伤害）。\n（打出\"瓦坎达万岁！事件来使用本异能。）", set: "black-panther", official: true },
    { id: "black-panther-support-the-golden-city", name: "黄金之城", nameEn: "The Golden City", kind: "support", cost: 2, aspect: "hero", resources: ["energy"], text: "地点 瓦坎达\n第二身份行动·横置黄金之城→抽取2张卡牌。\n瓦坎达的首都是建筑学和科技上无与伦比的奇迹。", set: "black-panther", official: true },
    { id: "black-panther-resource-vibranium", name: "振金", nameEn: "Vibranium", kind: "resource", aspect: "hero", resources: ["wild", "wild"], text: "\"自从巴圣加时代以来 我们就掌控了自己的命运，很少有其他国家能做到这一点。", set: "black-panther", official: true },
    { id: "black-panther-obligation-affairs-of-state", name: "国家事务", nameEn: "Affairs of State", kind: "obligation", text: "给予特查拉玩家。\n你可以翻至第二身份。选择一项：\n· 横置特查拉→从游戏中移除国家事务。\n选择并弃掉1个你控制的黑豹升级。弃掉本卡牌。\n黑豹", set: "black-panther", official: true },
    { id: "black-panther-nemesis-side_scheme-usurp-the-throne", name: "篡夺王位", nameEn: "Usurp The Throne", kind: "side_scheme", schemeValue: 3, boost: 3, text: "谋黛王位\n克尔芒戈已经变节 他正在领导\n一场政变，想要夺取百坎达的控\n制权。", set: "black-panther-nemesis", official: true, nemesis: true },
    { id: "black-panther-nemesis-minion-killmonger", name: "克尔芒戈", nameEn: "Killmonger", kind: "minion", attack: 2, hp: 5, scheme: 2, boost: 2, text: "刺客，精英，佣兵\n克尔芒戈无法受到来自黑豹升级的伤害。\n\"登上王位的人应该是我！", set: "black-panther-nemesis", official: true, nemesis: true },
    { id: "black-panther-nemesis-treachery-heart-shaped-herb", name: "心形草药", nameEn: "Heart-Shaped Herb", kind: "treachery", boost: 1, text: "涌动。（本卡牌结算后，翻开额外1张遭遇卡牌。）\n翻开时·给予反派和每个与你交战的爪牙1张不屈状态卡牌。\n★增效：给予反派1张不屈状态卡牌。", set: "black-panther-nemesis", official: true, nemesis: true },
    { id: "black-panther-nemesis-treachery-ritual-combat", name: "格斗仪式", nameEn: "Ritual Combat", kind: "treachery", boost: 2, text: "翻开时：弃掉遭遇牌库顶1张卡牌。随后 选择 对你的英雄造成X点伤害 或在主线密谋上放置X点威胁。X为弃掉的遭遇卡牌上增效图标数量+1", set: "black-panther-nemesis", official: true, nemesis: true },
    { id: "bomb-scare-side_scheme-bomb-scare", name: "炸弹惊魂", nameEn: "Bomb Scare", kind: "side_scheme", schemeValue: 2, boost: 2, text: "有报告说九头蛇特工在附近的一家旅馆里安装了炸弹。\n翻开时 在此放置额外12点威胁。\n（加速图标 在反派环节开始时在主线密谋上放置的威胁+1。）", set: "bomb-scare", official: true },
    { id: "bomb-scare-minion-hydra-bomber", name: "九头蛇炸弹手", nameEn: "Hydra Bomber", kind: "minion", attack: 1, hp: 2, scheme: 1, boost: 1, text: "密谋\n九头蛇\n翻开时·选择：承受2点伤害，或在主线密谋上放置1点威胁。\n\"我知道每次我们砍了它一个头 又会长出两个来 但如果我们炸了它呢？\n女绿巨人", set: "bomb-scare", official: true },
    { id: "bomb-scare-treachery-explosion", name: "爆炸", nameEn: "Explosion", kind: "treachery", boost: 2, text: "翻开时·如果炸弹惊魂在场，将X点伤害分配给英雄和盟友 其中X为炸弹惊魂上威胁的数量。如果炸弹惊魂不在场，本卡牌获得涌动。", set: "bomb-scare", official: true },
    { id: "bomb-scare-treachery-false-alarm", name: "虚假警报", nameEn: "False Alarm", kind: "treachery", boost: 1, text: "翻开时：你受到困惑。如果你已经受到困惑，本卡牌获得涌动。\n\"没什么好看的，都散了吧！\n钢铁侠", set: "bomb-scare", official: true },
    { id: "captain-marvel-hero-captain-marvel", name: "惊奇队长", nameEn: "Captain Marvel", kind: "hero", traits: ["复仇者", "士兵"], attack: 2, thwart: 2, defense: 1, hp: 12, handSize: 5, text: "复仇者 士兵\n能量重导行动：花费1个[能量]资源并治疗惊奇队长的1点伤害→抽取1张卡牌。（每轮仅限一次。）\n\"我永不退缩。", set: "captain-marvel", official: true },
    { id: "captain-marvel-alter_ego-carol-danvers", name: "卡罗尔·丹弗斯", nameEn: "Carol Danvers", kind: "alter_ego", traits: ["神盾局", "士兵"], hp: 12, recover: 4, handSize: 6, text: "卡罗尔 丹弗斯\n神盾局 士兵\n指挥官行动：选择一位玩家抽取1张卡牌。（每轮仅限一次。）\n保护地球和上面每一个人是我的工作。", set: "captain-marvel", official: true },
    { id: "captain-marvel-ally-spider-woman", name: "蜘蛛女", nameEn: "Spider-Woman", kind: "ally", cost: 3, aspect: "hero", attack: 2, thwart: 2, hp: 2, resources: ["wild"], selfDamage: {"thwart": 1, "attack": 1}, text: "蜘蛛艾\n杰西卡：德鲁\n2化解\n复仇者 间谍\n响应：蜘蛛女进场后，困惑反派。\n\"把恶人打到住院，这样帮助无辜群众就是我的心愿。", set: "captain-marvel", official: true },
    { id: "captain-marvel-event-crisis-interdiction", name: "危机封禁", nameEn: "Crisis Interdiction", kind: "event", cost: 2, aspect: "hero", resources: ["energy"], text: "英雄身份行动（化解）：移除1个密谋上的 2点威胁。随后 如果你拥有空中特性，移除另外1个密谋上的2点威胁。\n\"这可是我见过最烂的烂摊子了 --卡\n罗尔 丹弗斯", set: "captain-marvel", official: true },
    { id: "captain-marvel-event-photonic-blast", name: "光子爆破", nameEn: "Photonic Blast", kind: "event", cost: 3, aspect: "hero", resources: ["physical"], text: "攻击 超能力\n英雄身份行动（攻击）：对1个敌人造成5点伤害。如果你用来支付本卡牌费用的资源中有[能量]，抽取1张卡牌。", set: "captain-marvel", official: true },
    { id: "captain-marvel-upgrade-captain-marvels-helmet", name: "惊奇队长的头盔", nameEn: "Captain Marvel's Helmet", kind: "upgrade", cost: 2, aspect: "hero", resources: ["physical"], text: "护甲，科技\n惊奇队长得到+1防御（如果你拥有空中特性，改为+2防御）。\n\"这太酷了！--杰西卡 德鲁", set: "captain-marvel", official: true },
    { id: "captain-marvel-upgrade-cosmic-flight", name: "宇宙飞行", nameEn: "Cosmic Flight", kind: "upgrade", cost: 2, aspect: "hero", resources: ["energy"], text: "超能力\n惊奇队长获得空中特性。\n英雄身份打断（防御）：惊奇队长将要承受伤害时 弃掉宇宙飞行→防止 3点该伤害。", set: "captain-marvel", official: true },
    { id: "captain-marvel-upgrade-energy-channel", name: "能量引导", nameEn: "Energy Channel", kind: "upgrade", cost: 0, aspect: "hero", resources: ["mental"], text: "超能力\n每位玩家最多1张。\n行动 花费X个[能量]资源→在此放置X个能量指示物。\n英雄身份行动（攻击）：弃掉能量引导→对1个敌人造成伤害，此处每有一个能量指示物造成2点伤害（最多10点）。", set: "captain-marvel", official: true },
    { id: "captain-marvel-support-alpha-flight-station", name: "阿尔法空间站", nameEn: "Alpha Flight Station", kind: "support", cost: 1, aspect: "hero", resources: ["mental"], text: "地点 神盾局\n行动 横置阿尔法空间站 选择并弃掉 1张手牌→抽取1张卡牌（如果你是卡罗尔·丹弗斯改为抽取2张卡牌）。\n这个低空轨道空间站可以利用光束与三叉戟大楼之间传送人员和货物。", set: "captain-marvel", official: true },
    { id: "captain-marvel-resource-energy-absorption", name: "能量吸收", nameEn: "Energy Absorption", kind: "resource", aspect: "hero", resources: ["energy", "energy", "energy"], text: "\"够了！\"--惊奇队长", set: "captain-marvel", official: true },
    { id: "captain-marvel-obligation-family-emergency", name: "家庭变故", nameEn: "Family Emergency", kind: "obligation", text: "给予卡罗尔·丹弗斯玩家。\n你可以翻至第二身份。选择一项：\n横置卡罗尔·丹弗斯→从游戏中移除家庭变故。\n你被击晕。本卡牌获得涌动。弃掉本卡牌。\n惊奇队长", set: "captain-marvel", official: true },
    { id: "captain-marvel-nemesis-side_scheme-the-psyche-magnitron", name: "精神磁控管", nameEn: "The Psyche-Magnitron", kind: "side_scheme", schemeValue: 3, boost: 3, text: "精神磁控管是克里人的一种装置，它可以将思维变成现实。如果落在勇·罗格手里，那将是一件毁灭性的武器。\n翻开时·在此放置额外1点威胁。", set: "captain-marvel-nemesis", official: true, nemesis: true },
    { id: "captain-marvel-nemesis-minion-yon-rogg", name: "泽莫男爵", nameEn: "Yon-Rogg", kind: "minion", attack: 3, hp: 5, scheme: 1, boost: 2, text: "九头蛇 精英\n迅击。\n泽莫男爵与你交战时，你无法化解。\n（美国队长的劲敌爪牙）\n\"我要为我的父亲报仇，美国队长必须付出代价。\"", set: "captain-marvel-nemesis", official: true, nemesis: true },
    { id: "captain-marvel-nemesis-minion-yon-rogg-2", name: "勇-罗格", nameEn: "Yon-Rogg", kind: "minion", attack: 3, hp: 5, scheme: 2, boost: 2, text: "粤-罗格\n精英，克里\n★强制响应：勇-罗格攻击后，在精神磁控管上放置1点威胁。\n如果他们不怕你 那就不是真正的力量。", set: "captain-marvel-nemesis", official: true, nemesis: true },
    { id: "captain-marvel-nemesis-treachery-kree-manipulator", name: "克里操纵器", nameEn: "Kree Manipulator", kind: "treachery", boost: 1, text: "涌动。（本卡牌结算后，翻开额外1张遭遇卡牌。）\n翻开时·在主线密谋上放置1点威胁。\n★增效：如果反派进行的攻击无人防御，在主线密谋上放置1点威胁。", set: "captain-marvel-nemesis", official: true, nemesis: true },
    { id: "captain-marvel-nemesis-treachery-yon-roggs-treason", name: "勇·罗格叛变", nameEn: "Yon-Rogg's Treason", kind: "treachery", boost: 1, text: "勇-罗格叛变\n翻开时·弃掉你手牌中每张拥有[能量]资源的卡牌。如果没有以此方式弃掉卡牌，本卡牌获得涌动。\n\"这个世界现在属于克里帝国了！\n---罗", set: "captain-marvel-nemesis", official: true, nemesis: true },
    { id: "core-ally-black-widow", name: "黑寡妇", nameEn: "Black Widow", kind: "ally", cost: 3, aspect: "basic", attack: 1, thwart: 2, hp: 2, resources: ["physical"], selfDamage: {"thwart": 1, "attack": 1}, text: "娜塔莎·罗曼诺夫\n神盾局\n间谍\n打断·从遭遇牌库中翻开一张卡牌时\n横\n置黑寡妇并花费1个[精神]资源→取消该卡牌\n效果并将其弃掉。随后\n从遭遇牌库翻\n开另一张卡牌。\n防护", set: "core", official: true },
    { id: "core-ally-daredevil", name: "超胆侠", nameEn: "Daredevil", kind: "ally", cost: 4, aspect: "basic", attack: 2, thwart: 2, hp: 3, resources: ["physical"], selfDamage: {"thwart": 1, "attack": 1}, text: "马特·默多克\n捍卫者\n响应：超胆侠化解后对1个敌人造成1点伤害。\n\"有时候，我觉得我这双拳头比我的律师事务所还管用。\n正义", set: "core", official: true },
    { id: "core-ally-hawkeye", name: "鹰眼", nameEn: "Hawkeye", kind: "ally", cost: 3, aspect: "basic", attack: 1, thwart: 1, hp: 3, resources: ["energy"], selfDamage: {"thwart": 1, "attack": 1}, text: "克林特·巴顿\n复仇者\n鹰眼进场时拥有4个箭矢指示物。\n响应：1个爪牙进场后移除鹰眼的1个箭\n矢指示物→对该爪牙造成2点伤害。\n领袖", set: "core", official: true },
    { id: "core-ally-hulk", name: "绿巨人", nameEn: "Hulk", kind: "ally", cost: 2, aspect: "basic", attack: 3, hp: 5, resources: ["energy"], selfDamage: {"thwart": 0, "attack": 1}, text: "布鲁斯·班纳\n复仇者\n伽马\n强制响应：绿巨人攻击后弃掉你牌库顶\n1张卡牌。如果该卡牌的印刷资源有：\n[物理] 对1个敌人造成2点伤害。\n[能量] 对每个角色造成1点伤害。\n[精神] 弃掉绿巨人。\n[任意] 以上全部。\n进攻", set: "core", official: true },
    { id: "core-ally-jessica-jones", name: "杰茜卡·琼斯", nameEn: "Jessica Jones", kind: "ally", cost: 3, aspect: "basic", attack: 2, thwart: 1, hp: 3, resources: ["energy"], selfDamage: {"thwart": 1, "attack": 1}, text: "杰茜卡 琼斯\n捍卫者\n场上每有一张支线密谋，杰茜卡·琼斯得到+1化解。\n\"我就擅长找人。\n正义", set: "core", official: true },
    { id: "core-ally-luke-cage", name: "卢克·凯奇", nameEn: "Luke Cage", kind: "ally", cost: 4, aspect: "basic", attack: 2, thwart: 1, hp: 5, resources: ["energy"], selfDamage: {"thwart": 1, "attack": 1}, text: "卢克 凯奇\n捍卫者\n坚韧。（本角色进场时拥有1张不屈状态卡牌。）\n\"如果想雇个厉害的人--那就是凯奇了\n防护", set: "core", official: true },
    { id: "core-ally-maria-hill", name: "玛丽亚·希尔", nameEn: "Maria Hill", kind: "ally", cost: 2, aspect: "basic", attack: 1, thwart: 2, hp: 2, resources: ["mental"], selfDamage: {"thwart": 1, "attack": 1}, text: "玛利亚 希尔\n神盾局\n响应 玛利亚·希尔进场后 每位玩家抽取1张卡牌。\n\"不管你信不信，我们的目标是一致的。\n领袖", set: "core", official: true },
    { id: "core-ally-mockingbird", name: "仿声鸟", nameEn: "Mockingbird", kind: "ally", cost: 3, aspect: "basic", attack: 1, thwart: 1, hp: 3, resources: ["physical"], selfDamage: {"thwart": 1, "attack": 1}, text: "波比·摩尔斯\n神盾局\n间谍\n响应：\n仿声鸟进场后\n击晕1个敌人。\n\"你管那叫科学？!\n基础", set: "core", official: true },
    { id: "core-ally-nick-fury", name: "尼克弗瑞", nameEn: "Nick Fury", kind: "ally", cost: 4, aspect: "basic", attack: 2, thwart: 2, hp: 3, resources: ["mental"], selfDamage: {"thwart": 1, "attack": 1}, text: "尼克 瑞\n神盾局 间谍\n强制响应：尼克·弗瑞进场后 选择一项：移除1个密谋上的2点威胁、抽取3张卡牌、对1个敌人造成4点伤害。在本轮结束时 如果尼克·弗瑞仍在场上 将其弃掉。\n基础", set: "core", official: true },
    { id: "core-ally-vision", name: "幻视", nameEn: "Vision", kind: "ally", cost: 4, aspect: "basic", attack: 2, thwart: 1, hp: 3, resources: ["physical"], selfDamage: {"thwart": 1, "attack": 1}, text: "机械体，复仇者\n行动：花费1个[能量]资源→选择化解或攻击。\n本环节结束前 幻视得到+2所选能力。\n（每轮仅限一次。）\n\"让我来。\n领袖", set: "core", official: true },
    { id: "core-event-chase-them-down", name: "搞定他们", nameEn: "Chase Them Down", kind: "event", cost: 2, aspect: "basic", resources: ["energy"], text: "战术\n英雄身份行动：对反派和每个与你交战的爪牙造成1点伤害。\n\"太轻松了。\"--女绿巨人\n基础", set: "core", official: true },
    { id: "core-event-counter-punch", name: "重拳反击", nameEn: "Counter-Punch", kind: "event", cost: 0, aspect: "basic", resources: ["physical"], text: "响应（攻击）：你的英雄防御了一次敌人的攻击后 对该敌人造成等同于你英雄攻击的伤害。\n\"你这是自作自受！--铁拳\n防护", set: "core", official: true },
    { id: "core-event-emergency", name: "应急", nameEn: "Emergency", kind: "event", cost: 0, aspect: "basic", resources: ["energy"], text: "打断（化解）：反派进行密谋时 放置到密谋上的威胁数量减少1点。\n\"呼叫所有单位！呼叫所有单位！\n基础", set: "core", official: true },
    { id: "core-event-first-aid", name: "急救", nameEn: "First Aid", kind: "event", cost: 1, aspect: "basic", resources: ["mental"], text: "行动：治疗任意一个角色的2点伤害。\n\"如果你是个慢性子 那到底还算不算急救？--克林特 巴顿\n基础", set: "core", official: true },
    { id: "core-event-for-justice", name: "为了正义！", nameEn: "For Justice!", kind: "event", cost: 2, aspect: "basic", resources: ["energy"], text: "英雄身份行动（化解）：移除1个密谋上的 3点威胁（如果你用来支付本卡牌费用的资源中有[精神]，改为4点威胁）。\n你输了 而且你要为你的行为付出代价 --美国队长\n正义", set: "core", official: true },
    { id: "core-event-get-behind-me", name: "到我身后！", nameEn: "Get Behind Me!", kind: "event", cost: 1, aspect: "basic", resources: ["mental"], text: "英雄身份打断·从遭遇牌库翻开一张诡计卡牌时 取消其\"翻开时\"效果。改为反派攻击你。\n咳咳！市民们 请靠边站！--惊奇女士\n防护", set: "core", official: true },
    { id: "core-event-get-ready", name: "紧急联络", nameEn: "Get Ready", kind: "event", cost: 0, aspect: "basic", resources: ["mental"], text: "行动 支付任意玩家弃牌堆中1个盟友的印刷费用→将该盟友放置进场 置于你的控制之下。\n\"是红色警戒！所有人员听命！--玛利亚希尔\n领袖", set: "core", official: true },
    { id: "core-event-great-responsibility", name: "责任越大", nameEn: "Great Responsibility", kind: "event", cost: 0, aspect: "basic", resources: ["mental"], text: "英雄身份打断 任意数量的威胁将要放置到密谋上时 改为你承受这些数量的伤害。\n\"能力越大，责任越大 -蜘蛛侠\n正义", set: "core", official: true },
    { id: "core-event-lead-from-the-front", name: "整装待发", nameEn: "Lead from the Front", kind: "event", cost: 0, aspect: "basic", resources: ["physical"], text: "行动：重整1个盟友。\n\"我们每天都艰苦训练 就是为了在时机成熟的时候做足了万全的准备。--史蒂夫罗杰斯\n领袖", set: "core", official: true },
    { id: "core-event-relentless-assault", name: "无情突袭", nameEn: "Relentless Assault", kind: "event", cost: 2, aspect: "basic", resources: ["energy"], text: "英雄身份行动（攻击）：对1个爪牙造成5点伤害。如果你用来支付本卡牌费用的资源中有[物理]，本次攻击获得溢伤。（本次攻击伤害的超出部分由反派承受。）\n进攻", set: "core", official: true },
    { id: "core-event-uppercut", name: "上勾拳", nameEn: "Uppercut", kind: "event", cost: 3, aspect: "basic", resources: ["physical"], text: "英雄身份行动（攻击）：对1个敌人造成5点伤害。\n啪！\n进攻", set: "core", official: true },
    { id: "core-upgrade-armored-vest", name: "防弹背心", nameEn: "Armored Vest", kind: "upgrade", cost: 1, aspect: "basic", resources: ["mental"], text: "护甲\n打出置于任意玩家的控制之下。每位玩家最多1张。\n你的英雄得到+1防御。\n既安全又拉风。\n防护", set: "core", official: true },
    { id: "core-upgrade-combat-training", name: "战斗训练", nameEn: "Combat Training", kind: "upgrade", cost: 2, aspect: "basic", resources: ["physical"], text: "技能\n打出置于任意玩家的控制之下。\n每位玩家最多1张。\n你的英雄得到+1攻击。\n\"托尼！她又来了！--珍妮特 范 _____戴因\n进攻", set: "core", official: true },
    { id: "core-upgrade-heroic-intuition", name: "英雄直觉", nameEn: "Heroic Intuition", kind: "upgrade", cost: 2, aspect: "basic", resources: ["energy"], text: "技能\n打出置于任意玩家的控制之下。每位玩家最多1张。\n你的英雄得到+1化解。\n正义", set: "core", official: true },
    { id: "core-upgrade-tenacity", name: "顽强", nameEn: "Tenacity", kind: "upgrade", cost: 2, aspect: "basic", resources: ["energy"], text: "状况\n英雄身份行动：花费1个[物理]资源并弃掉本卡牌→重整你的英雄。\n基础", set: "core", official: true },
    { id: "core-support-avengers-mansion", name: "复仇者公馆", nameEn: "Avengers Mansion", kind: "support", cost: 4, aspect: "basic", resources: ["mental"], text: "复仇者 点\n每位玩家最多1张。\n行动 横置复仇者公馆→选择一位玩家。该玩家抽取1张卡牌。\n\"你没忘了关炉子吧？\n--珍妮特 范 因因\n基础", set: "core", official: true },
    { id: "core-support-helicarrier", name: "浮空母舰", nameEn: "Helicarrier", kind: "support", cost: 3, aspect: "basic", resources: ["physical"], text: "地点，神盾局\n每位玩家最多1张。\n行动·横置浮空母舰→选择一位玩家。\n该玩家在本环节打出的下一张卡牌资源\n费用减少1点。\n\"飞在天上的航空母舰？你在开玩笑，\n是吧？\n珍妮佛·沃尔特斯\n基础", set: "core", official: true },
    { id: "core-support-interrogation-room", name: "审讯室", nameEn: "Interrogation Room", kind: "support", cost: 1, aspect: "basic", resources: ["energy"], text: "地点\n每位玩家最多1张。\n响应：你击败1个爪牙后 横置审讯室→移除1个密谋上的1点威胁。\n\"哦，她很抱歉！我来拿钥匙，再帮你叫辆车吧。--迷雾骑士\n正义", set: "core", official: true },
    { id: "core-support-med-team", name: "医疗小组", nameEn: "Med Team", kind: "support", cost: 3, aspect: "basic", resources: ["energy"], text: "神盾局\n使用（3个医疗指示物）。（进场时拥有3个）\n指示物。这些指示物用完后 弃掉本卡\n牌。)\n行动 横置医疗小组并移除它的1个医\n疗指示物→治疗1个友方角色的2点\n伤害。\n防护", set: "core", official: true },
    { id: "core-support-surveillance-team", name: "监视小组", nameEn: "Surveillance Team", kind: "support", cost: 2, aspect: "basic", resources: ["mental"], text: "神盾局\n使用（3个探查指示物）。（进场时拥有3个指示物 这些指示物用完后 弃掉本卡牌。）\n行动 横置监视小组并移除它的1个探查指示物→移除1个密谋上的1点威胁。\n正义", set: "core", official: true },
    { id: "core-support-tac-team", name: "战术小组", nameEn: "Tac Team", kind: "support", cost: 3, aspect: "basic", resources: ["energy"], text: "神盾局\n使用（3个攻击指示物）。（进场时拥有3个指示物。这些指示物用完后 弃掉本卡牌。）\n行动 横置战术小组并移除它的1个攻击指示物→对1个敌人造成2点伤害。\n进攻", set: "core", official: true },
    { id: "core-resource-energy", name: "能量", nameEn: "Energy", kind: "resource", aspect: "basic", resources: ["energy", "energy"], text: "每套牌库最多1张。\n基础", set: "core", official: true },
    { id: "core-resource-genius", name: "天才", nameEn: "Genius", kind: "resource", aspect: "basic", resources: ["mental", "mental"], text: "每套牌库最多1张。\n基础", set: "core", official: true },
    { id: "core-resource-strength", name: "巨力", nameEn: "Strength", kind: "resource", aspect: "basic", resources: ["physical", "physical"], text: "每套牌库最多1张。\n基础", set: "core", official: true },
    { id: "core-resource-the-power-of-justice", name: "正义力量", nameEn: "The Power of Justice", kind: "resource", aspect: "basic", resources: ["wild"], text: "每套牌库最多2张。\n当支付正义（黄色）卡牌时 本卡牌产生的资源数量翻倍。\n正义", set: "core", official: true },
    { id: "expert-treachery-exhaustion", name: "筋疲力竭", nameEn: "Exhaustion", kind: "treachery", boost: 2, text: "涌动。\n翻开时·横置你的身份卡牌。", set: "expert", official: true },
    { id: "expert-treachery-masterplan", name: "总体规划", nameEn: "Masterplan", kind: "treachery", boost: 2, text: "翻开时 在每个支线密谋上放置4点威胁。如果没有支线密谋在场 从遭遇牌库顶弃掉卡牌，直到弃掉1个支线密谋。翻开该支线密谋。", set: "expert", official: true },
    { id: "expert-treachery-under-fire", name: "承受火力", nameEn: "Under Fire", kind: "treachery", boost: 3, text: "涌动。\n翻开时·翻开遭遇牌库顶1张卡牌。\n\"等等，还没完！--克劳", set: "expert", official: true },
    { id: "iron-man-hero-iron-man", name: "钢铁侠", nameEn: "Iron Man", kind: "hero", traits: ["复仇者", "科技"], attack: 1, thwart: 2, defense: 1, hp: 9, handSize: 1, text: "复仇者\n你每控制一个科技升级，你得到+1手牌上限（手牌上限最多7张）。\n\"我是钢铁侠。", set: "iron-man", official: true },
    { id: "iron-man-alter_ego-tony-stark", name: "托尼·史塔克", nameEn: "Tony Stark", kind: "alter_ego", traits: ["天才"], hp: 9, recover: 3, handSize: 6, text: "托尼 史塔克\n天才\n未来学家\n行动：查看你牌库顶3张卡\n牌。将其中1张加入你的手牌并弃掉其余\n卡牌。（每轮仅限一次。）\n\"显然我这么做不是为了钱", set: "iron-man", official: true },
    { id: "iron-man-ally-war-machine", name: "战争机器", nameEn: "War Machine", kind: "ally", cost: 4, aspect: "hero", attack: 2, thwart: 1, hp: 4, resources: ["wild"], selfDamage: {"thwart": 1, "attack": 1}, text: "詹姆斯·罗德斯\n神盾局 士兵\n行动：横置战争机器并对其造成2点伤害 →对每个敌人造成1点伤害。\n这是你一个人的战争--还是所有人的", set: "iron-man", official: true },
    { id: "iron-man-event-repulsor-blast", name: "冲击爆破", nameEn: "Repulsor Blast", kind: "event", cost: 1, aspect: "hero", resources: ["physical"], text: "攻击 超能力\n英雄身份行动（攻击）：对1个敌人造成1点伤害并弃掉你牌库顶5张卡牌。以此方式弃掉的卡牌上每有一个印刷资源，对该敌人造成额外2点伤害。", set: "iron-man", official: true },
    { id: "iron-man-event-supersonic-punch", name: "超音速重拳", nameEn: "Supersonic Punch", kind: "event", cost: 2, aspect: "hero", resources: ["energy"], text: "英雄身份行动（攻击）：对1个敌人造成4点伤害（如果你拥有空中特性 改为8点伤害）。\n\"很不错的技术，但如果你也想这么做你只会受伤更重。--托尼 史塔克", set: "iron-man", official: true },
    { id: "iron-man-upgrade-arc-reactor", name: "方舟反应堆", nameEn: "Arc Reactor", kind: "upgrade", cost: 2, aspect: "hero", resources: ["energy"], text: "方舟反应谁\n物品，科技\n英雄身份行动：横置方舟反应堆→重整钢铁侠。\n\"我穿上这套护甲时 我的力量要远超任何人类……但我的责任之重，恐怕我心无法承受。---托尼 史塔克", set: "iron-man", official: true },
    { id: "iron-man-upgrade-mark-v-armor", name: "马克5号装甲", nameEn: "Mark V Armor", kind: "upgrade", cost: 3, aspect: "hero", resources: ["mental"], text: "护甲，科技\n你得到+6生命值。\n\"你就这点本事？\n托尼\n史塔克\n钢铁侠", set: "iron-man", official: true },
    { id: "iron-man-upgrade-mark-v-helmet", name: "马克5号头盔", nameEn: "Mark V Helmet", kind: "upgrade", cost: 1, aspect: "hero", resources: ["physical"], text: "马克 5头盔\n护甲，科技\n英雄身份行动（化解）：横置马克5号头盔→移除1个密谋上的1点威胁（如果你拥有空中特性，改为每个密谋）。\n\"托尼，你确定想要这么做吗？\n<u>--</u>\"小辣椒\"", set: "iron-man", official: true },
    { id: "iron-man-upgrade-powered-gauntlets", name: "动力护手", nameEn: "Powered Gauntlets", kind: "upgrade", cost: 2, aspect: "hero", resources: ["energy"], text: "护甲，科技\n英雄身份行动（攻击）：横置动力护手 →对1个敌人造成1点伤害（如果你拥有空中特性，改为2点伤害）。\n\"来 让我来助你 一臂之力\"\n--托尼 史塔克", set: "iron-man", official: true },
    { id: "iron-man-upgrade-rocket-boots", name: "火箭铁靴", nameEn: "Rocket Boots", kind: "upgrade", cost: 1, aspect: "hero", resources: ["mental"], text: "护甲 科技\n你得到+1生命值。\n英雄身份行动：横置火箭铁靴并花费 1个[精神]资源→本环节结束前获得空中特性。", set: "iron-man", official: true },
    { id: "iron-man-support-pepper-potts", name: "“小辣椒”波兹", nameEn: "Pepper Potts", kind: "support", cost: 3, aspect: "hero", resources: ["physical"], text: "\"小辣椒\"波兹\n人物\n资源：横置 小辣椒\"波兹→产生你弃牌堆顶的1张卡牌上的资源。\n\"做好你自己的事。这个交给我", set: "iron-man", official: true },
    { id: "iron-man-support-stark-tower", name: "史塔克大厦", nameEn: "Stark Tower", kind: "support", cost: 2, aspect: "hero", resources: ["mental"], text: "地点\n第二身份行动 横置史塔克大厦→选择一位玩家。该玩家将其弃牌堆最顶部的一张科技升级返回其手牌。\n\"我还以为会更大一点，不过这也行 --托尼 史塔克", set: "iron-man", official: true },
    { id: "iron-man-obligation-business-problems", name: "商务问题", nameEn: "Business Problems", kind: "obligation", text: "给予托尼·史塔克玩家。\n你可以翻至第二身份。选择一项：\n横置托尼·史塔克→从游戏中移除商务问题。\n横置你控制的每个升级 弃掉本卡牌。\n钢铁侠", set: "iron-man", official: true },
    { id: "iron-man-nemesis-side_scheme-imminent-overload", name: "电力超载", nameEn: "Imminent Overload", kind: "side_scheme", schemeValue: 3, boost: 3, text: "鞭索控制了一个发电厂 他威胁说如果他的要求得不到满足，他就要让变压器组超载。\n翻开时：在此放置额外1点威胁。", set: "iron-man-nemesis", official: true, nemesis: true },
    { id: "iron-man-nemesis-minion-whiplash", name: "鞭索", nameEn: "Whiplash", kind: "minion", attack: 3, hp: 4, scheme: 2, boost: 2, text: "罪犯\n回击1（本角色被攻击后，对进行攻击的角色造成1点伤害。）\n这是你起的头收尾。\n托尼\n我只是来", set: "iron-man-nemesis", official: true, nemesis: true },
    { id: "iron-man-nemesis-treachery-electric-whip-attack", name: "电鞭攻击", nameEn: "Electric Whip Attack", kind: "treachery", boost: 1, text: "电力鞭击\n翻开时·选择：你每控制一个升级，对你的英雄造成1点伤害，或选择并弃掉你控制的1个升级。\n★增效：如果反派进行的攻击无人防御，选择并弃掉你控制的1个升级。", set: "iron-man-nemesis", official: true, nemesis: true },
    { id: "iron-man-nemesis-treachery-electromagnetic-backlash", name: "电磁反噬", nameEn: "Electromagnetic Backlash", kind: "treachery", boost: 2, text: "电磁反控\n翻开时·每位玩家弃掉其牌库顶5张卡牌。以此方式弃掉的卡牌上每有一个印刷资源，该玩家承受1点伤害。\n五、四、三、一", set: "iron-man-nemesis", official: true, nemesis: true },
    { id: "klaw-villain-klaw", name: "克劳", nameEn: "Klaw", kind: "villain", traits: ["邪恶大师"], attack: 0, hp: 12, scheme: 2, text: "邪恶大师\n强制打断·克劳攻击时 本次激活中\n给予他额外1张增效卡牌。\n\"过来受死！", set: "klaw", official: true },
    { id: "klaw-main_scheme-secret-rendezvous", name: "秘密会面", nameEn: "Secret Rendezvous", kind: "main_scheme", schemeValue: 8, text: "与克劳见面的是绯红斗篷 你刚遇到克劳和这个神秘人，他们就窜到了暗影里，只留下克劳的爪牙掩护他们逃脱。\n如果本阶段完成 玩家游戏失败。", set: "klaw", official: true },
    { id: "klaw-main_scheme-secret-rendezvous-2", name: "秘密会面", nameEn: "Secret Rendezvous", kind: "main_scheme", schemeValue: 8, text: "克劳为他的非法武器找到了一个买\n家要阻止这场交易只能靠你了，但\n这次集会上到处都是克劳的亲信\n翻开时·从遭遇牌库弃掉卡牌，\n直到弃掉1个爪牙 将该爪牙放\n置进场，与起始玩家交战。推进\n到阶段2B。", set: "klaw", official: true },
    { id: "klaw-main_scheme-underground-distribution", name: "地下交易", nameEn: "Underground Distribution", kind: "main_scheme", schemeValue: 6, text: "经过调查，你发现经营这个犯罪集团的是复仇者联盟的一个宿敌，克劳！\n翻开时·从遭遇牌库弃掉卡牌，直到弃掉1个爪牙 将该爪牙放置进场，与起始玩家交战。", set: "klaw", official: true },
    { id: "klaw-main_scheme-underground-distribution-2", name: "地下交易", nameEn: "Underground Distribution", kind: "main_scheme", schemeValue: 6, text: "这次针对神盾局设施的攻击牵扯出了一个地下武器交易网络。\n剧本配置：克劳(1)和克劳(11)。[专家模式改为克劳（11和克劳(111)]克劳遭遇组和普通遭遇组。一个可选遭遇组（推荐：邪恶大师）。）\n游戏准备·在遭遇牌库中查找防御网络支线密谋并将其翻开。混洗遭遇牌库。推进到阶段1B。", set: "klaw", official: true },
    { id: "klaw-side_scheme-defense-network", name: "防御网络", nameEn: "Defense Network", kind: "side_scheme", schemeValue: 2, boost: 2, text: "克劳的犯罪集团受到一群雇佣兵的保护。\n翻开时 在此放置额外1点威胁。", set: "klaw", official: true },
    { id: "klaw-side_scheme-illegal-arms-factory", name: "非法兵工厂", nameEn: "Illegal Arms Factory", kind: "side_scheme", schemeValue: 3, boost: 2, text: "克劳的秘密兵工厂正源源不断为反派们提供先进的军械。\n翻开时：在此放置额外1点威胁。", set: "klaw", official: true },
    { id: "klaw-side_scheme-the-immortal-klaw", name: "“不死者”克劳", nameEn: "The \"Immortal\" Klaw", kind: "side_scheme", schemeValue: 3, text: "\"不死者\"克劳\n克劳能控制声波 他仅凭意志就可以恢复他的实体。\n克劳得到+10生命值。（击败本密谋时，克劳失去这些生命值。）", set: "klaw", official: true },
    { id: "klaw-minion-armored-guard", name: "武装守卫", nameEn: "Armored Guard", kind: "minion", attack: 1, hp: 3, scheme: 0, boost: 1, text: "佣兵\n守护。（当本爪牙与你交战时，你无法攻击反派。）\n坚韧。（本角色进场时拥有1张不屈状态卡牌。）", set: "klaw", official: true },
    { id: "klaw-minion-weapons-runner", name: "武器偷运者", nameEn: "Weapons Runner", kind: "minion", attack: 1, hp: 2, scheme: 1, boost: 1, text: "佣兵\n涌动。（翻开本卡牌后，翻开额外1张遭遇卡牌。）\n增效：将武器偷运者放置进场，与\n你交战。", set: "klaw", official: true },
    { id: "klaw-treachery-klaws-vengeance", name: "克劳的复仇", nameEn: "Klaw's Vengeance", kind: "treachery", boost: 1, text: "翻开时（第二身份）随机弃掉你的1张手牌。\n翻开时（英雄身份）·克劳攻击你。如果本次攻击造成了伤害 在主线密谋上放置 1点威胁。", set: "klaw", official: true },
    { id: "klaw-treachery-sonic-boom", name: "音波轰鸣", nameEn: "Sonic Boom", kind: "treachery", boost: 1, text: "翻开时·花费[能量][精神][物理]资源，或横置每个你\n控制的角色。\n★增效：如果本次激活对你造成了伤\n害，横置你的英雄。", set: "klaw", official: true },
    { id: "klaw-treachery-sound-manipulation", name: "操纵声音", nameEn: "Sound Manipulation", kind: "treachery", boost: 2, text: "翻开时（第二身份）克劳治疗4点伤害。如果没有以此方式治疗的伤害 本卡牌获得涌动。\n翻开时（英雄身份）承受2点伤害。克劳治疗2点伤害。", set: "klaw", official: true },
    { id: "klaw-attachment-solid-sound-body", name: "固态声音躯体", nameEn: "Solid-Sound Body", kind: "attachment", boost: 3, text: "欢\n状况\n附属到克劳上。\n克劳获得回击1（本角色被攻击后，对进行攻击的角色造成1点伤害。）\n英雄身份行动：花费[能量][精神][物理]资源→弃掉本卡牌。", set: "klaw", official: true },
    { id: "klaw-attachment-sonic-converter", name: "音波转换器", nameEn: "Sonic Converter", kind: "attachment", boost: 3, text: "时属\n武器\n附属到克劳上。\n强制响应：克劳攻击一个角色并对其造成伤害后，击晕该角色。\n英雄身份行动：花费[能量][精神][物理]资源→弃掉本卡牌。", set: "klaw", official: true },
    { id: "legions-of-hydra-side_scheme-legions-of-hydra", name: "九头蛇军团", nameEn: "Legions of Hydra", kind: "side_scheme", schemeValue: 3, boost: 3, text: "翻开时 如果九头蛇夫人不在场上，在遭遇牌库和弃牌堆中查找九头蛇夫人并将其放置进场，与你交战，随后混洗遭遇牌库。场上每有一个九头蛇敌人，在此放置额外2点威胁。", set: "legions-of-hydra", official: true },
    { id: "legions-of-hydra-minion-hydra-soldier", name: "九头蛇士兵", nameEn: "Hydra Soldier", kind: "minion", attack: 2, hp: 4, scheme: 1, boost: 1, text: "九头蛇\n守护。（当本爪牙与你交战时，你无法攻击反派。）\n击败时·对与之交战的玩家发放1张遭遇卡牌。", set: "legions-of-hydra", official: true },
    { id: "legions-of-hydra-minion-madame-hydra", name: "九头蛇夫人", nameEn: "Madame Hydra", kind: "minion", attack: 2, hp: 6, scheme: 2, boost: 2, text: "十九头蛇夫人\n精英，九头蛇\n当九头蛇军团支线密谋在场时 头蛇夫人无法受到伤害。\n强制响应：九头蛇夫人进行密谋或攻击后 在九头蛇军团支线密谋上放置 2点威胁。", set: "legions-of-hydra", official: true },
    { id: "masters-of-evil-side_scheme-the-masters-of-evil", name: "邪恶大师", nameEn: "The Masters of Evil", kind: "side_scheme", schemeValue: 3, boost: 2, text: "邪恶大师赶到 开始攻击众位英雄！\n翻开时·从遭遇牌库弃掉卡牌，直到弃掉1个邪恶大师爪牙 将该爪牙放置进场 与起始玩家交战。", set: "masters-of-evil", official: true },
    { id: "masters-of-evil-minion-melter", name: "熔炼者", nameEn: "Melter", kind: "minion", attack: 3, hp: 5, scheme: 1, boost: 1, text: "邪恶大师\n★如果可能，与熔炼者交战的玩家必须使用其控制的一个盟友来防御熔炼者的攻击。\n★增效：横置你控制的每个盟友。", set: "masters-of-evil", official: true },
    { id: "masters-of-evil-minion-radioactive-man", name: "辐射人", nameEn: "Radioactive Man", kind: "minion", attack: 1, hp: 7, scheme: 1, boost: 1, text: "精英，邪恶大师\n强制响应：辐射人攻击你后随机弃掉你的1张手牌。\n增效：随机弃掉你的1张手牌。", set: "masters-of-evil", official: true },
    { id: "masters-of-evil-minion-tiger-shark", name: "虎鲨", nameEn: "Tiger Shark", kind: "minion", attack: 3, hp: 6, scheme: 1, boost: 1, text: "邪恶大师\n★制响应：虎鲨攻击后给予他1张\n不屈状态卡牌。\n增 效 : 给予反派1张不屈状态卡牌。", set: "masters-of-evil", official: true },
    { id: "masters-of-evil-minion-whirlwind", name: "旋风", nameEn: "Whirlwind", kind: "minion", attack: 2, hp: 6, scheme: 1, boost: 1, text: "邪恶大师\n★强制打断·旋风攻击你时 同样对每位其他英雄结算其攻击。\n★增效：对每位英雄造成1点伤害。", set: "masters-of-evil", official: true },
    { id: "masters-of-evil-treachery-masters-of-mayhem", name: "混乱大师", nameEn: "Masters of Mayhem", kind: "treachery", boost: 2, text: "骚乱大师\n翻开时·每个邪恶大师爪牙攻击与其交战的英雄。如果没有以此方式进行的攻击，在遭遇牌库和弃牌堆中查找1个邪恶大师爪牙并将其放置进场 与你交战，随后混洗遭遇牌库。", set: "masters-of-evil", official: true },
    { id: "rhino-villain-rhino", name: "犀牛人", nameEn: "Rhino", kind: "villain", traits: ["凶蛮罪犯"], attack: 2, hp: 14, scheme: 1, text: "凶蛮\n罪犯\n\"我是犀牛人。我就要搞破坏。因为这\n是我的使命，因为这就是我。", set: "rhino", official: true },
    { id: "rhino-main_scheme-the-break-in", name: "破门而入！", nameEn: "The Break-In!", kind: "main_scheme", schemeValue: 7, text: "破门而入！\n犀牛人想要破坏设施内的墙体，并盗走一批振金。你必须阻止他！\n如果本阶段完成，玩家游戏失败。", set: "rhino", official: true },
    { id: "rhino-main_scheme-the-break-in-2", name: "破门而入！", nameEn: "The Break-In!", kind: "main_scheme", schemeValue: 7, text: "破门而入！\n犀牛人正在攻击神盾局的设施！\n剧本配置：犀牛人(1)和犀牛人(11)。[专家模式改为犀牛人(11)和犀牛人(111)]犀牛人遭遇组和普通遭遇组。一个可选遭遇组（推荐：炸弹惊魂）。\n游戏准备·推进到阶段1B。", set: "rhino", official: true },
    { id: "rhino-side_scheme-breakin-and-takin", name: "破坏与劫掠", nameEn: "Breakin' & Takin'", kind: "side_scheme", schemeValue: 2, boost: 2, text: "犀牛人正在大肆破坏，疯狂劫掠。\n翻开时 在此放置额外1点威胁。\n（凶险图标：反派环节发放的遭遇卡牌+1。）", set: "rhino", official: true },
    { id: "rhino-side_scheme-crowd-control", name: "人群控制", nameEn: "Crowd Control", kind: "side_scheme", schemeValue: 2, boost: 2, text: "这里桥满了恐慌的市民。要想正面与犀牛人交锋，又不危及人群，实在太困难了 快把人们带去安全地带！\n（危机图标：当本密谋在场时，你无法移除主线密谋上的威胁。）", set: "rhino", official: true },
    { id: "rhino-minion-hydra-mercenary", name: "九头蛇雇佣兵", nameEn: "Hydra Mercenary", kind: "minion", attack: 1, hp: 3, scheme: 0, boost: 1, text: "九头蛇\n守护。（当本爪牙与你交战时，你无法攻击反派。）\n\"九头蛇在这里搞什么？--卡罗尔丹弗斯", set: "rhino", official: true },
    { id: "rhino-minion-sandman", name: "沙人", nameEn: "Sandman", kind: "minion", attack: 3, hp: 4, scheme: 2, boost: 2, text: "罪犯，精英\n坚韧。（本角色进场时拥有1张不屈状态卡牌。）\n\"我只想要我的钱！", set: "rhino", official: true },
    { id: "rhino-minion-shocker", name: "惊悚", nameEn: "Shocker", kind: "minion", attack: 2, hp: 3, scheme: 1, boost: 2, text: "罪犯\n翻开时·对每位英雄造成1点伤害。\n我打赌你看到我时一定觉得很惊悚。", set: "rhino", official: true },
    { id: "rhino-treachery-hard-to-keep-down", name: "横冲直撞", nameEn: "Hard to Keep Down", kind: "treachery", boost: 0, text: "翻开时·犀牛人治疗4点伤害。如果没有以此方式治疗的伤害，本卡牌获得涌动。\n\"你觉得你能阻止我？开什么玩笑！\n-犀牛人", set: "rhino", official: true },
    { id: "rhino-treachery-hard-to-keep-down-2", name: "攻其不备", nameEn: "Hard to Keep Down", kind: "treachery", boost: 1, text: "翻开时·弃掉1张你控制的升级或支援。如果没有以此方式弃掉卡牌，本卡牌获得涌动。", set: "rhino", official: true },
    { id: "rhino-treachery-im-tough", name: "宁死不屈！", nameEn: "\"I'm Tough\"", kind: "treachery", text: "\"宁死不屈！\"\n翻开时·给予犀牛人1张不屈状态卡牌。如果犀牛人已经拥有不屈状态卡牌，本卡牌获得涌动。\n\"放马过来！--犀牛人", set: "rhino", official: true },
    { id: "rhino-treachery-stampede", name: "猛冲", nameEn: "Stampede", kind: "treachery", boost: 1, text: "翻开时（第二身份）：本卡牌获得涌动。\n翻开时（英雄身份）：犀牛人攻击你。如果本次攻击对1个角色造成伤害 击晕该角色。", set: "rhino", official: true },
    { id: "rhino-attachment-armored-rhino-suit", name: "犀牛人装甲", nameEn: "Armored Rhino Suit", kind: "attachment", boost: 0, text: "护甲\n附属到犀牛人上。\n强制打断·将要对犀牛人造成任意数量的伤害时 改为将该伤害放置在此。随后 如果此处至少有5点伤害，弃掉犀牛人装甲。", set: "rhino", official: true },
    { id: "rhino-attachment-charge", name: "冲锋", nameEn: "Charge", kind: "attachment", boost: 2, text: "附属到犀牛人上。\n★强强制打断·犀牛人攻击时 此次攻击获得溢伤（本次攻击对盟友造成伤害的超出部分由盟友的控制者承受）在本次攻击结束时 掉冲锋。", set: "rhino", official: true },
    { id: "rhino-attachment-enhanced-ivory-horn", name: "强化象牙角", nameEn: "Enhanced Ivory Horn", kind: "attachment", boost: 2, text: "强化桑牙角\n武器\n附属到犀牛人上。\n英雄身份行动 花费[物理][物理][物理]资源→弃掉本卡牌。", set: "rhino", official: true },
    { id: "she-hulk-hero-she-hulk", name: "女绿巨人", nameEn: "She-Hulk", kind: "hero", traits: ["复仇者", "伽马"], attack: 3, thwart: 1, defense: 2, hp: 15, handSize: 4, text: "艾绿巨人\n复仇者，伽马\n\"你抬得动吗？\n响应：变换到本身份\n后对1个敌人造成2点伤害。\n\"我有6英尺7英寸\n全身发绿！不管我穿\n什么衣服，人们都会盯着我看的。", set: "she-hulk", official: true },
    { id: "she-hulk-alter_ego-jennifer-walters", name: "珍妮佛·沃尔特斯", nameEn: "Jennifer Walters", kind: "alter_ego", traits: ["律师", "伽马"], hp: 15, recover: 5, handSize: 6, text: "趁妮佛 沃尔特斯\n辩护律师，伽马\n\"我反对！\n打断·威胁将要放置到\n密谋上时 防止其中1点威胁。（每轮仅限）\n一次。)\n\"我随时都可以变身成绿巨人，但可以这\n么做不代表就应该这么做。\"", set: "she-hulk", official: true },
    { id: "she-hulk-ally-hellcat", name: "地狱猫", nameEn: "Hellcat", kind: "ally", cost: 3, aspect: "hero", attack: 1, thwart: 2, hp: 3, resources: ["wild"], selfDamage: {"thwart": 1, "attack": 1}, text: "帕齐·沃克\n复仇者\n行动：将地狱猫返回你的手牌。\n\"回头，先生们，来见见我--狱猫", set: "she-hulk", official: true },
    { id: "she-hulk-event-gamma-slam", name: "伽马重击", nameEn: "Gamma Slam", kind: "event", cost: 4, aspect: "hero", resources: ["mental"], text: "伽马重捶\n攻击 超能力\n英雄身份行动（攻击）：对1个敌人造成X点伤害（最多15点）。X为你累计的伤害数量。\n\"你们挑错目标了！--女绿巨人", set: "she-hulk", official: true },
    { id: "she-hulk-event-ground-stomp", name: "裂地重踏", nameEn: "Ground Stomp", kind: "event", cost: 2, aspect: "hero", resources: ["mental"], text: "超能力\n英雄身份行动：对每个敌人造成1点伤害。\n\"这双鞋子就是用来跺脚的\n--女绿\n巨人", set: "she-hulk", official: true },
    { id: "she-hulk-event-legal-practice", name: "法律实践", nameEn: "Legal Practice", kind: "event", cost: 0, aspect: "hero", resources: ["physical"], text: "技能，化解\n第二身份行动（化解）：选择并弃掉你最多 5张手牌→移除1个密谋上的若干点威胁，每有一张以此方式弃掉的卡牌，移除1点威胁。\n\"这还是我第一次看到有人只动口不动手就解决了问题。 -蜘蛛侠", set: "she-hulk", official: true },
    { id: "she-hulk-event-one-two-punch", name: "一二连击", nameEn: "One-Two Punch", kind: "event", cost: 1, aspect: "hero", resources: ["physical"], text: "技能\n响应 你（使用你的攻击值）进行基础攻击后，重整女绿巨人。\n\"我只是不喜欢满嘴脏话的男人。\n--珍妮佛 沃尔特斯", set: "she-hulk", official: true },
    { id: "she-hulk-event-split-personality", name: "人格分裂", nameEn: "Split Personality", kind: "event", cost: 3, aspect: "hero", resources: ["energy"], text: "行动·变换你的身份（将你的身份卡牌翻面）。随后 抽取卡牌，直至手牌数量等于你的印刷手牌上限。\n\"我对愤怒略知--那种狂怒 --定会把别人卷进来，不然不会消退。\n--妮佛·沃尔特斯", set: "she-hulk", official: true },
    { id: "she-hulk-upgrade-focused-rage", name: "集中怒火", nameEn: "Focused Rage", kind: "upgrade", cost: 3, aspect: "hero", resources: ["energy"], text: "技能\n英雄身份行动·横置集中怒火并承受 1点伤害→抽取1张卡牌。\n\"跟布鲁斯一样，我也以为我能控制自己的力量，自己的怒火。--妮佛·沃尔特斯", set: "she-hulk", official: true },
    { id: "she-hulk-upgrade-superhuman-strength", name: "非凡巨力", nameEn: "Superhuman Strength", kind: "upgrade", cost: 2, aspect: "hero", resources: ["mental"], text: "超能力\n女绿巨人得到+2攻击。\n强制响应：女绿巨人攻击后 弃掉非凡巨力→击晕受到攻击的敌人。", set: "she-hulk", official: true },
    { id: "she-hulk-support-superhuman-law-division", name: "超级英雄法务部", nameEn: "Superhuman Law Division", kind: "support", cost: 1, aspect: "hero", resources: ["physical"], text: "地点\n第二身份行动（化解）：横置超级英雄法务部并花费1个[精神]资源→移除1个密谋上的 2点威胁。\n\"我会把账单寄给你的。最近我的时间很宝贵 --珍妮佛 沃尔特斯", set: "she-hulk", official: true },
    { id: "she-hulk-obligation-legal-work", name: "法务工作", nameEn: "Legal Work", kind: "obligation", text: "给予珍妮佛·沃尔特斯玩家。\n你可以翻至第二身份。选择一项：\n横置珍妮佛·沃尔特斯→从游戏中移除法务工作。\n给予主线密谋1个加速标记 弃掉本卡牌。\n女绿巨人", set: "she-hulk", official: true },
    { id: "she-hulk-nemesis-side_scheme-personal-challenge", name: "个人挑战", nameEn: "Personal Challenge", kind: "side_scheme", schemeValue: 3, boost: 3, text: "泰坦尼亚对女绿巨人怀恨多年。\n除非她能夺回面子 不然她不会\n罢休。\n翻开时\n在此放置额外1点\n威胁。", set: "she-hulk-nemesis", official: true, nemesis: true },
    { id: "she-hulk-nemesis-minion-titania", name: "泰坦尼亚", nameEn: "Titania", kind: "minion", attack: 0, hp: 6, scheme: 1, boost: 2, text: "凶蛮 精英\nX等于泰坦尼亚剩余的生命值。\n面对现实吧，小绿妞 这世界上只容得下一个最强的女人……那不是你！", set: "she-hulk-nemesis", official: true, nemesis: true },
    { id: "she-hulk-nemesis-treachery-titanias-fury", name: "泰坦尼亚之怒", nameEn: "Titania's Fury", kind: "treachery", boost: 2, text: "翻开时 泰坦尼亚攻击你的英雄。如果泰坦尼亚没有攻击 治疗泰坦尼亚所有伤害且本卡牌获得涌动。\n★增效：本次激活中给予反派额外1张增效卡牌。", set: "she-hulk-nemesis", official: true, nemesis: true },
    { id: "she-hulk-nemesis-attachment-genetically-enhanced", name: "基因强化", nameEn: "Genetically Enhanced", kind: "attachment", boost: 1, text: "状况\n附属到印刷生命值最高的爪牙上。\n如果没有爪牙在场 本卡牌获得涌动。\n被附属的爪牙得到+3生命值。", set: "she-hulk-nemesis", official: true, nemesis: true },
    { id: "spider-man-hero-spider-man", name: "蜘蛛侠", nameEn: "Spider-Man", kind: "hero", traits: ["复仇者"], attack: 2, thwart: 1, defense: 3, hp: 10, handSize: 5, text: "复仇者\n蜘蛛感应-打断·反派对你发动攻击时抽取1张卡牌。\n\"是你的好邻居蜘蛛侠！", set: "spider-man", official: true },
    { id: "spider-man-alter_ego-peter-parker", name: "彼得·帕克", nameEn: "Peter Parker", kind: "alter_ego", traits: ["天才", "科学家"], hp: 10, recover: 3, handSize: 6, text: "被得帕克\n天才\n科学家资源：产生1个[精神]资源。（每轮仅限一次。）\n\"现在，我只想放下所有蜘蛛侠的东西，坐在摇椅上好好看会儿书。", set: "spider-man", official: true },
    { id: "spider-man-ally-black-cat", name: "黑猫", nameEn: "Black Cat", kind: "ally", cost: 2, aspect: "hero", attack: 1, thwart: 1, hp: 2, resources: ["energy"], selfDamage: {"thwart": 1, "attack": 0}, text: "非丽西亚·哈代\n黑友\n受雇英雄\n强制响应：你打出黑猫后弃掉你牌库顶\n2张卡牌。将每张以此方式弃掉的印刷有\n资源的卡牌加入你的手牌。\n\"我不是什么英雄，只是个小偷。", set: "spider-man", official: true },
    { id: "spider-man-event-backflip", name: "倒翻筋斗", nameEn: "Backflip", kind: "event", cost: 0, aspect: "hero", resources: ["physical"], text: "防御 技能\n打断（防御）：你将要承受任意数量的攻击伤害时 防止该次所有伤害。\n\"你平时一直在接受训练吧？因为刚才那下差点就打到我了 -蜘蜘侠", set: "spider-man", official: true },
    { id: "spider-man-event-enhanced-spider-sense", name: "强化蜘蛛感应", nameEn: "Enhanced Spider-Sense", kind: "event", cost: 1, aspect: "hero", resources: ["mental"], text: "超能力\n英雄身份打断·从遭遇牌库翻开一张诡计卡牌时 取消其\"翻开时\"效果。\n\"我的蜘蛛感应在警告我！--蜘蛛侠", set: "spider-man", official: true },
    { id: "spider-man-event-swinging-web-kick", name: "摆网飞踢", nameEn: "Swinging Web Kick", kind: "event", cost: 3, aspect: "hero", resources: ["mental"], text: "空中攻击超能力\n英雄身份行动（攻击）：对1个敌人造成8点\n伤害。\n\"哇呼！\n--蜘蛛侠", set: "spider-man", official: true },
    { id: "spider-man-upgrade-spider-tracer", name: "蜘蛛追踪器", nameEn: "Spider-Tracer", kind: "upgrade", cost: 1, aspect: "hero", resources: ["energy"], text: "物品，科技\n附属到1个爪牙上。\n强制打断·被附属的爪牙被击败时移除1个密谋上的3点威胁。", set: "spider-man", official: true },
    { id: "spider-man-upgrade-web-shooter", name: "蛛网发射器", nameEn: "Web-Shooter", kind: "upgrade", cost: 1, aspect: "hero", resources: ["physical"], text: "物品，科技\n使用（3个蛛网指示物）。（进场时拥有 3个指示物。这些指示物用完后 弃掉本卡牌。）\n英雄身份资源 横置蛛网发射器并移除它的1个蛛网指示物→产生1个[任意]资源。", set: "spider-man", official: true },
    { id: "spider-man-upgrade-webbed-up", name: "蛛网缠身", nameEn: "Webbed Up", kind: "upgrade", cost: 4, aspect: "hero", resources: ["physical"], text: "状况\n仅限英雄身份。附属到1个敌人上。每\n个敌人最多1张。\n强制打断被附属的敌人将要攻击\n时改为弃掉蛛网缠身。随后击晕该\n敌人。", set: "spider-man", official: true },
    { id: "spider-man-support-aunt-may", name: "梅婶", nameEn: "Aunt May", kind: "support", cost: 1, aspect: "hero", resources: ["energy"], text: "人物\n第二身份行动\n横置梅婶→治疗彼得·帕\n克的4点伤害。\n\"天呐\n彼得！你最近怎么总是笨手笨\n脚的。", set: "spider-man", official: true },
    { id: "spider-man-obligation-eviction-notice", name: "停租通知", nameEn: "Eviction Notice", kind: "obligation", text: "RENT PAST DUE\n给予彼得·帕克玩家。\n你可以翻至第二身份。选择一项：\n横置彼得·帕克→从游戏中移除停租通知。\n随机弃掉你的1张手牌。本卡牌获得涌动。弃掉本卡牌。\n蜘蛛侠", set: "spider-man", official: true },
    { id: "spider-man-nemesis-side_scheme-highway-robbery", name: "公路抢劫", nameEn: "Highway Robbery", kind: "side_scheme", schemeValue: 3, boost: 3, text: "翻开时·每位玩家将1张随机手牌正面朝下置于此处。\n击败时·将此处每张正面朝下的卡牌返回各自所有者的手牌。", set: "spider-man-nemesis", official: true, nemesis: true },
    { id: "spider-man-nemesis-minion-vulture", name: "秃鹫", nameEn: "Vulture", kind: "minion", attack: 3, hp: 4, scheme: 1, boost: 2, text: "秀鹭\n罪犯\n迅击。（本爪牙与你英雄交战后，它进行攻击。）\n\"以我的速度、力量和智慧，一百个同龄人加起来也比不上！", set: "spider-man-nemesis", official: true, nemesis: true },
    { id: "spider-man-nemesis-treachery-sweeping-swoop", name: "猛禽俯冲", nameEn: "Sweeping Swoop", kind: "treachery", boost: 1, text: "猛势俯冲\n翻开时·击晕你的英雄。如果秃鹫在场，本卡牌获得涌动\n★增效：如果本次激活中对1个友方角色造成伤害，击晕该角色。", set: "spider-man-nemesis", official: true, nemesis: true },
    { id: "spider-man-nemesis-treachery-the-vultures-plans", name: "秃鹫的计划", nameEn: "The Vulture's Plans", kind: "treachery", boost: 2, text: "翻开时·随机弃掉每位玩家的1张手牌。以此方式弃掉的卡牌上每有一种不同的资源类型，在主线密谋上放置1点威胁。\n\"蜘蛛侠干扰了我的计划，我会要他付出代价的！ --秃鹫", set: "spider-man-nemesis", official: true, nemesis: true },
    { id: "standard-treachery-advance", name: "推进", nameEn: "Advance", kind: "treachery", boost: 0, text: "翻开时·反派进行密谋。\n\"这世界迟早会归我所有！--红骷髅", set: "standard", official: true },
    { id: "standard-treachery-assault", name: "突袭", nameEn: "Assault", kind: "treachery", boost: 0, text: "翻开时（第二身份）：本卡牌获得涌动。\n翻开时（英雄身份）：反派攻击你。\n\"去死吧！--毒液", set: "standard", official: true },
    { id: "standard-treachery-gang-up", name: "围殴", nameEn: "Gang-Up", kind: "treachery", boost: 1, text: "围段\n翻开时（第二身份）：本卡牌获得涌动。\n翻开时（英雄身份）反派和每个与你交战的爪牙攻击你。", set: "standard", official: true },
    { id: "standard-treachery-shadow-of-the-past", name: "旧事阴影", nameEn: "Shadow of the Past", kind: "treachery", boost: 2, text: "旧事明影\n翻开时：翻开你放在一边的劲敌爪牙并将其放置进场 与你交战。翻开你放在一边的劲敌支线密谋并将其放置进场。将你放在一边的其余劲敌遭遇组洗入遭遇牌库。如果没有你的劲敌爪牙以此方式放置进场，本卡牌获得涌动。", set: "standard", official: true },
    { id: "the-doomsday-chair-side_scheme-the-doomsday-chair", name: "末日座椅", nameEn: "The Doomsday Chair", kind: "side_scheme", schemeValue: 8, boost: 3, text: "未日座椅\n翻开时：如果魔多客不在场上，在遭遇牌库和弃牌堆中查找魔多客并将其放置进场，与你交战，随后混洗遭遇牌库。", set: "the-doomsday-chair", official: true },
    { id: "the-doomsday-chair-minion-m-o-d-o-k", name: "魔多客", nameEn: "M.O.D.O.K.", kind: "minion", attack: 2, hp: 8, scheme: 2, boost: 2, text: "魔名客\n改造人 精英\n反击2。（本角色被攻击后，对进行攻击的角色造成2点伤害。）\n\"你就应该躲在那块石头底下 不应该爬出来！", set: "the-doomsday-chair", official: true },
    { id: "the-doomsday-chair-attachment-biomechanical-upgrades", name: "生物机械升级", nameEn: "Biomechanical Upgrades", kind: "attachment", boost: 1, text: "科技\n涌动。\n附属到印刷生命值最高且未附属生物机械升级的爪牙上。\n强制打断：被附属的爪牙将要被击败时 改为治疗它所有的伤害，随后弃掉本卡牌。", set: "the-doomsday-chair", official: true },
    { id: "ultron-villain-ultron", name: "奥创", nameEn: "Ultron", kind: "villain", traits: ["机械体"], attack: 2, hp: 17, scheme: 1, text: "机械体\n强制响应：奥创攻击你后，选择：在主\n线密谋上放置1点威胁，或将你牌库顶\n的一张卡牌正面朝下放置进场，将其作\n为一个无人机爪牙与你交战。", set: "ultron", official: true },
    { id: "ultron-main_scheme-assault-on-norad", name: "突袭 NORAD", nameEn: "Assault on NORAD", kind: "main_scheme", schemeValue: 10, text: "主线密谋如果让奥创控制了NORAC，他就\n如果让奥创控制了NORAC，他就\n能使用美国的弹道导弹指挥系\n统！\n强制响应：在反派环节步骤1中，\n在此放置威胁后 每位玩家必须\n选择：在此放置2点威胁，或将其\n牌库顶的一张卡牌正面朝下放\n置进场 将其作为一个无人机\n爪牙与自己交战。", set: "ultron", official: true },
    { id: "ultron-main_scheme-assault-on-norad-2", name: "突袭 NORAD", nameEn: "Assault on NORAD", kind: "main_scheme", schemeValue: 10, text: "在你追击奥创的途中 你\n突然收到位于科罗拉多州\n的北美空防司令部的紧急来\n电。他们正受到一群奥创无人\n机的围攻！\n翻开时·每位玩家将其牌库顶\n的 张卡牌正面朝下放置进\n场，将其作为一个无人机爪牙与\n自己交战。推进到阶段2B。", set: "ultron", official: true },
    { id: "ultron-main_scheme-countdown-to-oblivion", name: "湮灭倒计时", nameEn: "Countdown to Oblivion", kind: "main_scheme", schemeValue: 5, text: "核弹的威胁迫在眉睫，现在就靠你拯救世界了！\n本密谋上的威胁无法移除。\n如果本阶段完成 玩家游戏失败。", set: "ultron", official: true },
    { id: "ultron-main_scheme-countdown-to-oblivion-2", name: "湮灭倒计时", nameEn: "Countdown to Oblivion", kind: "main_scheme", schemeValue: 5, text: "奥创已经完全控制了NORAD。对他\n来说，破解指挥系统，发射核弹，这\n一切都只是时间问题了\n翻开时·每位玩家将其牌库顶的\n一张卡牌正面朝下放置进场，将\n其作为一个无人机爪牙与自己交\n战。推进到阶段3B。", set: "ultron", official: true },
    { id: "ultron-main_scheme-the-crimson-cowl", name: "绯红斗篷", nameEn: "The Crimson Cowl", kind: "main_scheme", schemeValue: 3, text: "3绯红斗篷\n奥创正使用克劳交付给他的元器件组建一支奥创无人机大军。\n翻开时 每位玩家将其牌库顶的一张卡牌正面朝下放置进场，将其作为一个无人机爪牙与自己交战。", set: "ultron", official: true },
    { id: "ultron-main_scheme-the-crimson-cowl-2", name: "绯红斗篷", nameEn: "The Crimson Cowl", kind: "main_scheme", schemeValue: 3, text: "克劳这个披着红色斗篷的神秘买主原来是灭绝人性的机械体奥创。\n剧本配置：奥创(1)和奥创(11)。[专家模式改为奥创(11)和奥创(11)]奥创遭遇组和普通遭遇组。一个可选遭遇组（推荐：大举进攻）。\n游戏准备·将奥创无人机环境卡牌放置进场。混洗遭遇牌库。推进到阶段1B。", set: "ultron", official: true },
    { id: "ultron-side_scheme-drone-factory", name: "无人机工厂", nameEn: "Drone Factory", kind: "side_scheme", schemeValue: 4, boost: 2, text: "翻开时·每位玩家将其牌库顶\n的一张卡牌正面朝下放置进场，\n将其作为一个无人机爪牙与自\n己交战。场上每有一个无人机爪\n牙 在此放置1点威胁。", set: "ultron", official: true },
    { id: "ultron-side_scheme-invasive-ai", name: "AI入侵", nameEn: "Invasive AI", kind: "side_scheme", schemeValue: 3, boost: 3, text: "AI 几侵\n奥创正在破解全球无线网络 来\n制造一场全球危机。\n翻开时·每位玩家弃掉其牌库顶\n3张卡牌。", set: "ultron", official: true },
    { id: "ultron-side_scheme-ultrons-imperative", name: "奥创之令", nameEn: "Ultron's Imperative", kind: "side_scheme", schemeValue: 2, boost: 3, text: "奥创通过蜂窝网络指挥着他的无人机大军。\n翻开时 起始玩家将其牌库顶 2张卡牌正面朝下放置进场 将其各作为一个无人机爪牙与自己交战。", set: "ultron", official: true },
    { id: "ultron-minion-advanced-ultron-drone", name: "高级奥创无人机", nameEn: "Advanced Ultron Drone", kind: "minion", attack: 1, hp: 4, scheme: 1, boost: 2, text: "无人机\n守护。\n强制打断·高级奥创无人机被击败时与之交战的玩家将其牌库顶的一张卡牌正面朝下放置进场，将其作为一个无人机爪牙与自己交战。", set: "ultron", official: true },
    { id: "ultron-treachery-android-efficiency", name: "高效机械体", nameEn: "Android Efficiency", kind: "treachery", boost: 1, text: "翻开时·每位玩家将其牌库顶的一张卡牌正面朝下放置进场 将其作为一个无人机爪牙与自己交战。\n★增效：选择：花费1个[能量]资源，或将你牌库顶的一张卡牌正面朝下放置进场，将其作为一个无人机爪牙与你交战。", set: "ultron", official: true },
    { id: "ultron-treachery-rage-of-ultron", name: "奥创之怒", nameEn: "Rage of Ultron", kind: "treachery", boost: 2, text: "翻开时（第二身份）：奥创进行密谋。每有一点以此方式放置的威胁，弃掉你牌库顶1张卡牌。\n翻开时（英雄身份）：奥创攻击你。每有一点以此方式造成的伤害，弃掉你牌库顶 1张卡牌。", set: "ultron", official: true },
    { id: "ultron-treachery-repair-sequence", name: "修理序列", nameEn: "Repair Sequence", kind: "treachery", boost: 2, text: "翻开时·每有一个与你交战的无人机爪牙 奥创治疗2点伤害。如果没有以此方式治疗的伤害，本卡牌获得涌动。\n★增效：每有一个与你交战的无人机爪牙 奥创治疗1点伤害。", set: "ultron", official: true },
    { id: "ultron-treachery-swarm-attack", name: "集群进攻", nameEn: "Swarm Attack", kind: "treachery", boost: 1, text: "翻开时·每个与你英雄交战的无人机爪牙攻击 如果没有以此方式进行的攻击 将你牌库顶的一张卡牌正面朝下放置进场 将其作为一个无人机爪牙与你交战。", set: "ultron", official: true },
    { id: "ultron-attachment-program-transmitter", name: "程序传送器", nameEn: "Program Transmitter", kind: "attachment", boost: 1, text: "物品，科技\n附属到奥创上。\n强制响应：奥创进行密谋后 在每个支线密谋上放置1点威胁。\n英雄身份行动 横置你的英雄并花费[精神][精神]资源→弃掉本卡牌。", set: "ultron", official: true },
    { id: "ultron-attachment-upgraded-drones", name: "无人机升级", nameEn: "Upgraded Drones", kind: "attachment", boost: 0, text: "状况\n附属到奥创无人机环境卡牌上。\n每个正面朝下的无人机爪牙得到+1\n攻击和+1生命值。\n英雄身份行动：花费[能量][精神][物理]资源→弃掉本卡牌。", set: "ultron", official: true },
    { id: "ultron-environment-ultron-drones", name: "奥创无人机", nameEn: "Ultron Drones", kind: "environment", text: "每个与玩家交战的正面朝下的无人机爪牙拥有1点基础密谋值，1点基础攻击值和1点基础生命值。\n强制响应：正面朝下的无人机爪牙被击败后 将该卡牌置于其拥有者的弃牌堆。", set: "ultron", official: true },
    { id: "under-attack-side_scheme-under-attack", name: "大举进攻", nameEn: "Under Attack", kind: "side_scheme", schemeValue: 3, boost: 3, text: "市民们正遭受攻击。他们亟需你的帮助！\n翻开时·每位玩家选择 在此放置2点威胁，或对其英雄造成3点伤害。", set: "under-attack", official: true },
    { id: "under-attack-treachery-concussive-blast", name: "震荡爆破", nameEn: "Concussive Blast", kind: "treachery", boost: 1, text: "翻开时·对每个友方角色造成1点伤害。\n★增效：对你控制的每个角色造成1点伤害。", set: "under-attack", official: true },
    { id: "under-attack-attachment-concussion-blasters", name: "震荡爆破器", nameEn: "Concussion Blasters", kind: "attachment", boost: 1, text: "震汤爆破器\n武器\n附属到反派上。\n反派获得回击1\n英雄身份行动 横置你的英雄并花费[能量][能量]资源→弃掉本卡牌。", set: "under-attack", official: true },
    { id: "under-attack-attachment-vibranium-armor", name: "振金护甲", nameEn: "Vibranium Armor", kind: "attachment", boost: 1, text: "护甲\n附属到反派上。\n强制响应：反派承受伤害后 给予它 1张不屈状态卡牌。\n英雄身份行动 横置你的英雄并花费[物理][物理]资源→弃掉本卡牌。", set: "under-attack", official: true },
    { id: "ebony-maw-main-scheme-control-doctor-strange", name: "控制奇异博士", nameEn: "Control Doctor Strange", kind: "main_scheme", text: "如果乌木喉控制了奇异博士的思想，他将得知灵魂宝石的确切位置！\n强制响应：反派密谋时，在增加威胁之前，对奇异博士造成等于威胁数量的伤害。\n强制响应：如果奇异博士被击败，推进到3A", set: "ebony-maw", official: false },
    { id: "ebony-maw-main-scheme-searching-for-the-soul-gem", name: "搜寻灵魂宝石", nameEn: "Searching for the Soul Gem", kind: "main_scheme", text: "鸟木喉计划获取灵魂宝石，他正在找寻知晓灵魂宝石位置的人，在他找到之前阻止他！\n强制打断：当一个盟友获得背叛，根据该盟友的化解值，增加等量的威胁到此处。", set: "ebony-maw", official: false },
    { id: "ebony-maw-main-scheme-searching-stranges-mind", name: "搜寻奇异博士的思想", nameEn: "Searching Strange's Mind", kind: "main_scheme", text: "鸟木喉的搜索正在加速，这次我们一定要赢！\n强制响应：反派阶段开始时防止威胁时，所有玩家必须弃掉一张牌并防止1点威胁在此处\n如果此密谋完成，英雄们输掉这场游戏。", set: "ebony-maw", official: false },
    { id: "ebony-maw-side-scheme-the-weak-submit", name: "弱者臣服于我", nameEn: "The Weak Submit", kind: "side_scheme", text: "翻开时：每有一个化解值3点以下的英雄增加2点威胁到此牌上。\n盟友不能使用基础化解，盟友不能攻击乌木喉", set: "ebony-maw", official: false },
    { id: "ebony-maw-side-scheme-whispers-of-evil", name: "恶魔的呢喃", nameEn: "Whispers of Evil", kind: "side_scheme", text: "翻开时：每有一个爪牙在场增加两点威胁到此处。所有爪牙获得+1密谋\n爪牙密谋时治疗1点伤害。", set: "ebony-maw", official: false },
    { id: "ebony-maw-expert-side-scheme-seal-shuma-gorath", name: "封印眼魔", nameEn: "Seal Shuma-Gorath", kind: "side_scheme", text: "翻开时：增加3到此牌上。\n强制响应：弃置此牌改为将此牌和眼魔一起放置于一边", set: "ebony-maw-expert", official: false },
    { id: "ebony-maw-expert-side-scheme-summon-shuma-gorath", name: "召唤眼魔", nameEn: "Summon Shuma-Gorath", kind: "side_scheme", text: "强制响应：乌木喉密谋时，\n也在此处放置等量的威胁。\n强制响应：此牌上的威胁数\n量达到10时时，眼魔进场，\n此牌放置于一边。\n强制响应：弃置此牌改为将\n此牌放置于一边", set: "ebony-maw-expert", official: false },
    { id: "ebony-maw-expert-minion-shuma-gorath", name: "眼魔", nameEn: "Shuma-Gorath", kind: "minion", text: "触手\n庞大（此爪牙进场后视为与所有玩家交战，反派阶段他会依次攻击玩家）不能被击败\n不会获得背叛卡\n出现时：将封印眼魔支线密谋放置进场。", set: "ebony-maw-expert", official: false },
    { id: "firestorm-ally-the-atom", name: "原子侠", nameEn: "The Atom", kind: "ally", cost: 2, traits: ["天才", "科学家"], attack: 1, thwart: 1, hp: 3, resources: ["mental"], selfDamage: {"thwart": 1, "attack": 1}, text: "雷·帕尔默\n1化解\n1攻击\n天才科学家\n缩小-行动：花费1点[能量]资源→原子侠获得2化解直到回合结束。", set: "firestorm", official: false },
    { id: "firestorm-event-nuclear-blast", name: "核爆", nameEn: "Nuclear Blast", kind: "event", cost: 2, traits: ["超能力"], resources: ["energy"], text: "超能力\n英雄身份行动：对每个敌人造成2点伤害，给予他们2个点燃标记。\n\"你的熔点是多少？\"", set: "firestorm", official: false },
    { id: "firestorm-event-spontaneous-combustion", name: "自燃", nameEn: "Spontaneous Combustion", kind: "event", cost: 0, traits: ["攻击"], resources: ["energy"], text: "英雄身份行动：对任意一名带有点燃标记的角色造成等同于标记数量的伤害，然后移除一个点燃标记。", set: "firestorm", official: false },
    { id: "firestorm-upgrade-atomic-reconstruction", name: "原子重建", nameEn: "Atomic Reconstruction", kind: "upgrade", cost: 3, traits: ["超能力"], resources: ["wild"], text: "超能力\n附属到一名敌人\n被附属角色可以获得比通常情况+1的点燃标记\n英雄身份打断：这名角色攻击火风暴时，火风暴可以移除一个点燃标记，这次伤害降低为2（一回合一次）", set: "firestorm", official: false },
    { id: "firestorm-upgrade-flame-energy", name: "火焰能量", nameEn: "Flame Energy", kind: "upgrade", cost: 1, traits: ["超能力"], resources: ["mental"], text: "超能力\n英雄身份响应：一名敌人攻击你之后，横置火焰能量→攻击者获得1个点燃标记。", set: "firestorm", official: false },
    { id: "firestorm-obligation-personality-disorder", name: "人格障碍", nameEn: "Personality Disorder", kind: "obligation", text: "交给罗纳德·雷蒙德/马丁·斯坦玩家\n你需要转换身份到第二身份并选择：\n· 横置你的英雄，从游戏中移除此牌\n· 移除任意一张第二身份牌，从游戏中移除此牌。\n火风暴", set: "firestorm", official: false },
    { id: "firestorm-special-nuclear-fire", name: "核能火焰", nameEn: "Nuclear Fire", kind: "special", text: "一名角色最多可以有3个点燃标记\n强制打断：当反派阶段结束时，对每名带有点燃标记的角色造成等同于标记数量的伤害，然后移除一个点燃标记。\n火风暴（特殊）", set: "firestorm", official: false },
    { id: "firestorm-nemesis-side-scheme-blizzard", name: "暴风雪", nameEn: "Blizzard", kind: "side_scheme", text: "\"现在是冰霜的时代，你将被摧毁！\"\n当你为英雄身份时，你不能转换身份\n翻开时：放置1威胁标记在此密谋上", set: "firestorm-nemesis", official: false, nemesis: true },
    { id: "firestorm-nemesis-minion-killer-frost", name: "冰霜杀手", nameEn: "Killer Frost", kind: "minion", text: "科学家秘社\n冰霜杀手上不会放置任何标记。\n强制响应：反派阶段开始时，如果暴风雪\n密谋在场，对所有英雄盟友造成1点伤害。\n强制响应：冰霜杀手造成伤害后，回复1点伤害", set: "firestorm-nemesis", official: false, nemesis: true },
    { id: "firestorm-nemesis-treachery-ice-storm", name: "碎冰风暴", nameEn: "Ice Storm", kind: "treachery", text: "涌动（结算完后额外翻开一张遭遇牌）翻开时：降低你的1点防御直到下回合结束。\n增益：如果现在反派在进行攻击，降低你的1点防御直到下回合结束", set: "firestorm-nemesis", official: false, nemesis: true },
    { id: "firestorm-nemesis-attachment-flash-freeze", name: "急速冷却", nameEn: "Flash Freeze", kind: "attachment", text: "附属给你\n你不能转变身份\n强制打断：反派阶段开始时，弃掉\n此牌。\n增益：反派获得一张不屈牌。", set: "firestorm-nemesis", official: false, nemesis: true },
    { id: "hydra-agent-minion-bob-agent-of-hydra", name: "九头蛇鲍勃", nameEn: "Bob, Agent of Hydra", kind: "minion", text: "九头蛇 盟友 负担\n翻开时：这个爪牙变为你的特殊盟友（当他进入你的手牌是也触发此效果）\n强制打断：当这张牌离场后，将他洗入起始玩家牌库\n强制打断：当你解决一张遭遇牌后，此角色收到1点伤害\n此角色无法进行防御\n增益：此角色登场。", set: "hydra-agent", official: false },
    { id: "hydra-agent-treachery-difference-of-opinion", name: "意见分歧", nameEn: "Difference of Opinion", kind: "treachery", text: "翻开时：如果九头蛇鲍勃在场则横置他，如果他不在场，你必须弃掉1张牌将九头蛇鲍勃放置进场\n★增益：如果鲍勃在场上，他进行密谋\"朋友们，不要互相攻击！\"", set: "hydra-agent", official: false },
    { id: "hydra-agent-treachery-found-evidence", name: "找到证据", nameEn: "Found Evidence", kind: "treachery", text: "FIND A JOB\nINSURANCE,\nALREADADY…?\n翻开时：如果九头蛇鲍勃在场则控制他玩家需要让他闭嘴，然后横置他，如果他不在场，此牌获得涌动\n增益：如果鲍勃在场上，控制它的玩家减少1点化解直到鲍勃离场", set: "hydra-agent", official: false },
    { id: "hydra-agent-attachment-whats-going-on", name: "这到底是怎么回事", nameEn: "What's Going On?", kind: "attachment", text: "WHOOOHOOO!\nWEAPONS!\n这到底是怎么回事？\n附属给九头蛇鲍勃，如果九头蛇鲍勃不在场，附属给任意一名盟友，现在他的名字叫做九头蛇鲍勃，如果仍然不行，此牌获得涌动。\n强制打断：如果此盟友横置，弃掉此卡牌，你的英雄受到等于其当前生命值的伤害", set: "hydra-agent", official: false },
    { id: "suicide-squad-side-scheme-locked-on", name: "锁定目标", nameEn: "Locked On", kind: "side_scheme", text: "如果自杀小队爪牙在场，此密谋上的威胁不能被移除。\n强制响应：自杀小队爪牙被击败后，移除游戏。然后从遭遇牌堆展示3张牌，如果其中有自杀小队，选择一个进场与起始玩家交战。\n翻开时：放置2威胁标记在此密谋上", set: "suicide-squad", official: false },
    { id: "suicide-squad-minion-captain-boomerang", name: "回旋镖队长", nameEn: "Captain Boomerang", kind: "minion", text: "自杀小队\n讯击（此爪牙出现时，立即进行一次攻击）\n强制响应：回旋镖队长攻击你后，攻击你控制的所有盟友\n增益：对你和你控制的所有盟友造成 1点伤害", set: "suicide-squad", official: false },
    { id: "suicide-squad-minion-deadshot", name: "死亡射手", nameEn: "Deadshot", kind: "minion", text: "自杀小队\n隐藏3（放置3个威胁在此处，如果此爪牙上有威胁，你不能攻击他。你可以像化解密谋上的威胁一样来移除威胁。）\n强制响应：死亡射手攻击你后，你选择一项：将你的英雄横置，或者死亡射手再次攻击\n增益：你受到2点伤害", set: "suicide-squad", official: false },
    { id: "suicide-squad-minion-harley-quinn", name: "哈莉·奎恩", nameEn: "Harley Quinn", kind: "minion", text: "自杀小队\n翻开时：你获得困惑卡。\n强制响应：哈莉·奎恩攻击后获得一张困惑卡。\n增益：你获得一张困惑卡", set: "suicide-squad", official: false },
    { id: "suicide-squad-minion-katana", name: "武士刀", nameEn: "Katana", kind: "minion", text: "自杀小队\n伪装（英雄和盟友无法防御此角色的攻击）\n强制响应：武士刀对你造成伤害后，降低你的所有基础能力1点，直到你的下回合结束。\n增益：如果你防御这次反派的攻击，反派造成的伤害不会降低", set: "suicide-squad", official: false },
    { id: "suicide-squad-minion-king-shark", name: "鲨鱼王", nameEn: "King Shark", kind: "minion", text: "自杀小队\n溢伤（此爪牙造成超出盟友承受的伤害会转移到英雄身上）\n强制响应：鲨鱼王击败一个盟友后，回复所有生命值并把被击败的盟友永久移除游戏\n★增益：给予反派一张不屈", set: "suicide-squad", official: false },
    { id: "suicide-squad-attachment-welcome-to-the-suicide-squad", name: "欢迎来到自杀小队", nameEn: "Welcome to the Suicide Squad", kind: "attachment", text: "翻开时：从遭遇牌堆和弃牌堆找到锁定目标支线密谋放置进场。\n将你的劲敌放置进场与你战斗，并将此牌附属给他。\n此牌附属的爪牙获得自杀小队标签", set: "suicide-squad", official: false },
    { id: "vanguard-side-scheme-hunting-the-vanguard", name: "先锋卫狩猎", nameEn: "Hunting the Vanguard", kind: "side_scheme", text: "翻开时：每有一个有先锋卫标签的角色在场在此处增加1点威胁。\n强制响应：一名玩家击败一个先锋卫后，从遭遇牌库或弃牌堆查找一名先锋卫放置进场与该玩家交战，洗混遭遇牌库。", set: "vanguard", official: false },
    { id: "vanguard-minion-vanguard", name: "先锋卫", nameEn: "Vanguard", kind: "minion", text: "主线密谋在1B阶段时，此爪牙密谋+1\n\"先锋卫不是自然产生的，而是生产的\"", set: "vanguard", official: false },
    { id: "vanguard-treachery-vanguard-concealment", name: "先锋卫隐身", nameEn: "Vanguard Concealment", kind: "treachery", text: "翻开时：下个英雄回合结束前，不能攻击带有先锋卫标签的角色，如果场上没有先锋卫，从遭遇牌库或弃牌堆查找一张先锋卫放置进场与你交战，重洗遭遇牌库。", set: "vanguard", official: false },
    { id: "wonder-woman-ally-steve-trevor", name: "史蒂夫·特雷弗", nameEn: "Steve Trevor", kind: "ally", cost: 3, traits: ["间谍", "士兵"], attack: 1, thwart: 2, hp: 2, resources: ["energy"], selfDamage: {"thwart": 1, "attack": 1}, text: "间谍\n士兵\n响应：被当这张牌被攻击后弃置时，对攻击者\n造成2点伤害并弃掉一张密谋上的2点威胁。\n神奇女侠[1/15]\n红", set: "wonder-woman", official: false },
    { id: "wonder-woman-event-amazon-charge", name: "亚马逊冲锋", nameEn: "Amazon Charge", kind: "event", cost: 0, traits: ["亚马逊", "战术"], resources: ["mental"], text: "亚马逊 战术\n第二身份行动：弃掉任意数量含有 亚马逊的卡牌，每弃掉一张，可以从一张密谋卡上移除2点威胁。\n神奇女侠[7/15]", set: "wonder-woman", official: false },
    { id: "wonder-woman-event-amazon-fury", name: "亚马逊怒火", nameEn: "Amazon Fury", kind: "event", cost: 1, traits: ["亚马逊", "战术"], resources: ["physical"], text: "亚马逊 战术\n英雄身份行动（攻击）：对一个敌人造成等同于弃牌堆中含有 亚马逊 卡牌数量的伤害。\n神奇女侠[11/15]", set: "wonder-woman", official: false },
    { id: "wonder-woman-upgrade-demigod-physique", name: "半神之体", nameEn: "Demigod Physique", kind: "upgrade", cost: 3, traits: ["超能力"], resources: ["mental"], text: "超能力\n玩家阶段开始时，恢复1点生命值\n英雄身份响应：你的回合内第一次打出\n· 牌时，摸一张牌。\n神奇女侠[3/15]", set: "wonder-woman", official: false },
    { id: "wonder-woman-upgrade-lasso-of-truth", name: "真言套锁", nameEn: "Lasso of Truth", kind: "upgrade", cost: 2, traits: ["亚马逊"], resources: ["mental"], text: "亚马逊 穿戴附属到反派上\n强制打断：被附属反派密谋时，弃掉此牌，击晕反派。\n强制打断：被附属反派攻击时，弃掉此牌，困惑反派\n神奇女侠[5/15]", set: "wonder-woman", official: false },
    { id: "wonder-woman-support-paradise-island", name: "亚马逊天堂岛", nameEn: "Paradise Island", kind: "support", cost: 2, traits: ["地点", "岛屿"], resources: ["wild"], text: "地点岛屿\n第二身份行动：横置此牌并弃置一张牌→查找你牌组一张有亚马逊的其他卡牌，加入手牌。\n神奇女侠[2/15]", set: "wonder-woman", official: false },
    { id: "wonder-woman-nemesis-side-scheme-paradise-island-crisis", name: "天堂岛危机", nameEn: "Paradise Island Crisis", kind: "side_scheme", text: "强制打断：当神奇女侠之外的玩家清除此牌上的威胁时，如果瑟茜在场，清除的威胁减半（向下取整）\n翻开时：放置1Ω数量的威胁在此牌上", set: "wonder-woman-nemesis", official: false, nemesis: true },
    { id: "wonder-woman-nemesis-minion-circe", name: "瑟茜", nameEn: "Circe", kind: "minion", text: "诡\n不朽\n女巫\n与你交战的玩家打出事件牌的费用+1\n强制响应：当瑟茜被击败时，将她洗回\n遭遇牌堆。", set: "wonder-woman-nemesis", official: false, nemesis: true },
    { id: "wonder-woman-nemesis-treachery-curse-of-weakness", name: "虚弱诅咒", nameEn: "Curse of Weakness", kind: "treachery", text: "翻开时：弃掉所有·手牌。如果没有弃掉任何一张牌，此牌获得 涌动。\n增效：随机弃掉一张的手牌。", set: "wonder-woman-nemesis", official: false, nemesis: true },
    { id: "wonder-woman-nemesis-treachery-lethal-damage", name: "致命伤害", nameEn: "Lethal Damage", kind: "treachery", text: "翻开时：你可以弃掉任意张手牌，然后你留下几张手牌就增加几点威胁到主线密谋反牌上。", set: "wonder-woman-nemesis", official: false, nemesis: true },
];


/** 全部卡牌（基础包 + 扩展包官方卡；可选英雄与剧本由 HERO_SETUPS / VILLAIN_SETUPS 控制） */
export const ALL_CARDS: CardDef[] = [...CARDS, ...EXPANSION_CARDS];

export const findCard = (id: string): CardDef | null =>
    CARDS.find((card) => card.id === id) ??
    EXPANSION_CARDS.find((card) => card.id === id) ??
    null;

export const cardImage = (id: string) => `/marvel/cards/${id}.webp`;

/** 官方身份卡（5 位英雄 + 第二身份） */
export const IDENTITIES: CardDef[] = ALL_CARDS.filter(
    (c) => c.official && (c.kind === "hero" || c.kind === "alter_ego"),
);

/** 官方反派（已登记为可玩剧本的反派） */
export const VILLAINS: CardDef[] = ALL_CARDS.filter(
    (c) => c.official && c.kind === "villain" && findScenarioByVillain(c.id)?.playable,
);

export interface HeroSetup {
    /** 英雄卡 id */
    heroId: string;
    /** 第二身份卡 id */
    alterEgoId: string;
    /** 中文名（英雄形态） */
    name: string;
    /** 预组牌库（英雄签名卡 + 核心基础卡池，去重各 1 张的简化预组） */
    deck: string[];
}

export interface VillainSetup {
    villainId: string;
    name: string;
    /** 主线密谋阶段（按顺序，取 B 面卡图/数值） */
    mainSchemes: string[];
    /** 每阶段威胁阈值（单人） */
    mainSchemeMax: number[];
    /** 遭遇牌库 */
    encounterDeck: string[];
}

/**
 * 可选英雄（5 位官方）
 * 民间玩家牌（火风暴 / 神奇女侠系列）仍在卡池中，但源素材不含对应身份卡，暂不提供可选英雄。
 */
const HERO_SETS = [
    "iron-man",
    "spider-man",
    "captain-marvel",
    "black-panther",
    "she-hulk",
] as const;
const HERO_ALTER_EGO: Record<string, string> = {
    "iron-man": "iron-man-alter_ego-tony-stark",
    "spider-man": "spider-man-alter_ego-peter-parker",
    "captain-marvel": "captain-marvel-alter_ego-carol-danvers",
    "black-panther": "black-panther-alter_ego-tchalla",
    "she-hulk": "she-hulk-alter_ego-jennifer-walters",
};

const PLAYER_KINDS = new Set(["ally", "event", "upgrade", "support", "resource"]);
const ENCOUNTER_KINDS = new Set(["minion", "treachery", "side_scheme", "attachment"]);

/** 核心基础卡池（set = core 的官方玩家卡） */
const CORE_BASIC = CARDS.filter(
    (c) => c.official && c.set === "core" && PLAYER_KINDS.has(c.kind),
).map((c) => c.id);

const CORE_HERO_SETUPS: HeroSetup[] = HERO_SETS.map((set) => {
    const hero = CARDS.find((c) => c.set === set && c.kind === "hero")!;
    const sig = CARDS.filter(
        (c) => c.set === set && PLAYER_KINDS.has(c.kind),
    ).map((c) => c.id);
    const obligation = CARDS.find(
        (c) => c.set === set && c.kind === "obligation",
    );
    return {
        heroId: hero.id,
        alterEgoId: HERO_ALTER_EGO[set]!,
        name: hero.name,
        deck: [...sig, ...(obligation ? [obligation.id] : []), ...CORE_BASIC],
    };
});

/** 扩展包英雄预组（签名牌集 + 同包属性牌集 + 重担 + 核心基础卡池） */
const EXPANSION_HERO_SETUPS: HeroSetup[] = EXPANSION_HERO_PACKS.filter(
    (p) => p.playable,
).map((pack) => {
    const sets = [...pack.signatureSets, ...pack.extraSets];
    const hero = ALL_CARDS.find((c) => c.id === pack.heroIds[0])!;
    const sig = ALL_CARDS.filter(
        (c) => c.official && sets.includes(c.set) && PLAYER_KINDS.has(c.kind),
    ).map((c) => c.id);
    const obligation = ALL_CARDS.find(
        (c) => c.set === pack.signatureSets[0] && c.kind === "obligation",
    );
    return {
        heroId: hero.id,
        alterEgoId: pack.alterEgoId,
        name: hero.name,
        deck: [...sig, ...(obligation ? [obligation.id] : []), ...CORE_BASIC],
    };
});

export const HERO_SETUPS: HeroSetup[] = [
    ...CORE_HERO_SETUPS,
    ...EXPANSION_HERO_SETUPS,
];

/** 每个反派 set 的默认推荐模组组（来自剧本注册表 data/scenarios.ts） */
export const MODULAR_RECOMMEND: Record<string, string> = Object.fromEntries(
    VILLAINS.map((v) => [v.set, findScenarioByVillain(v.id)?.recommendedModular ?? ""]).filter(
        ([, modular]) => !!modular,
    ),
);

/** 可选反派剧本（由剧本注册表派生，保持与 VILLAINS 同序） */
export const VILLAIN_SETUPS: VillainSetup[] = VILLAINS.flatMap((v) => {
    const scenario = findScenarioByVillain(v.id);
    if (!scenario || !scenario.playable) return [];
    const encounterDeck = buildEncounterDeck(
        v.id,
        scenario.recommendedModular ?? "",
        false,
    );
    return [
        {
            villainId: v.id,
            name: v.name,
            mainSchemes: scenario.stages.map((s) => s.mainSchemeId),
            mainSchemeMax: scenario.stages.map((s) => s.maxThreat),
            encounterDeck,
        },
    ];
});

export const findHeroSetup = (heroId: string): HeroSetup | null =>
    HERO_SETUPS.find((h) => h.heroId === heroId) ?? null;

export const findVillainSetup = (villainId: string): VillainSetup | null =>
    VILLAIN_SETUPS.find((v) => v.villainId === villainId) ?? null;

/** 基础包可选模组遭遇组（全部 5 组） */
const CORE_MODULAR_SETS: { id: string; name: string }[] = [
    { id: "bomb-scare", name: "炸弹惊魂" },
    { id: "masters-of-evil", name: "邪恶大师" },
    { id: "under-attack", name: "大举进攻" },
    { id: "legions-of-hydra", name: "九头蛇军团" },
    { id: "the-doomsday-chair", name: "末日座椅" },
];

/** 全部可选模组遭遇组（基础 5 + 扩展 10） */
export const MODULAR_SETS: { id: string; name: string }[] = [
    ...CORE_MODULAR_SETS,
    ...EXPANSION_MODULAR_SETS.filter((m) => EXPANSION_MODULAR_IDS.includes(m.id)),
];

/** 按反派 + 模组 + 是否专家模式构建遭遇牌库（牌集列表来自剧本注册表） */
export function buildEncounterDeck(
    villainId: string,
    modularId: string,
    expert = false,
): string[] {
    const scenario = findScenarioByVillain(villainId);
    if (!scenario) return [];
    const sets = scenarioEncounterSets(scenario, modularId, expert);
    const kinds = new Set(ENCOUNTER_KINDS);
    if (scenario.mechanics.includes("environment-traits")) kinds.add("environment");
    return ALL_CARDS.filter(
        (c) => c.official && sets.includes(c.set) && kinds.has(c.kind),
    ).map((c) => c.id);
}
