#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
从《漫威群英传》基础包素材生成 src/marvel/data/cards.ts。

数据来源：
  G:/PnP/Images/processed/卡片文字稿-漫威群英传-基础包.json（CamScanner OCR 清洗稿）
  G:/PnP/Images/processed/重命名对照-基础包.csv（id / 卡集 / 类型）

卡面徽记数值（费用 / 攻击 / 化解 / 防御 / 生命 / 密谋阈值）不在文字稿中，
由人工读图校对后写在下方 STATS / KNOWN 表中；重新生成数据时沿用。
"""
import json
import re
from pathlib import Path

SRC = Path(r"G:/PnP/Images/processed/卡片文字稿-漫威群英传-基础包.json")
OUT = Path(__file__).resolve().parent / "data" / "cards.ts"

# ---------------------------------------------------------------- 读图校对数值
# 仅列官方基础包卡（190 张中需要数值的卡）。fan 卡不入库数值。
COST = {
    # she-hulk
    "she-hulk-event-gamma-slam": 4, "she-hulk-event-ground-stomp": 2,
    "she-hulk-event-legal-practice": 0, "she-hulk-event-one-two-punch": 1,
    "she-hulk-event-split-personality": 3, "she-hulk-support-superhuman-law-division": 1,
    "she-hulk-upgrade-focused-rage": 3, "she-hulk-upgrade-superhuman-strength": 2,
    # spider-man
    "spider-man-event-backflip": 0, "spider-man-event-enhanced-spider-sense": 1,
    "spider-man-event-swinging-web-kick": 3, "spider-man-support-aunt-may": 1,
    "spider-man-upgrade-spider-tracer": 1, "spider-man-upgrade-web-shooter": 1,
    "spider-man-upgrade-webbed-up": 4,
    # iron-man
    "iron-man-event-repulsor-blast": 1, "iron-man-event-supersonic-punch": 2,
    "iron-man-support-pepper-potts": 3, "iron-man-support-stark-tower": 2,
    "iron-man-upgrade-arc-reactor": 2, "iron-man-upgrade-mark-v-armor": 3,
    "iron-man-upgrade-mark-v-helmet": 1, "iron-man-upgrade-powered-gauntlets": 2,
    "iron-man-upgrade-rocket-boots": 1,
    # black-panther
    "black-panther-event-ancestral-knowledge": 1, "black-panther-event-wakanda-forever": 1,
    "black-panther-support-the-golden-city": 2, "black-panther-upgrade-energy-daggers": 2,
    "black-panther-upgrade-panther-claws": 2, "black-panther-upgrade-tactical-genius": 2,
    "black-panther-upgrade-vibranium-suit": 2,
    # captain-marvel
    "captain-marvel-event-crisis-interdiction": 2, "captain-marvel-event-photonic-blast": 3,
    "captain-marvel-support-alpha-flight-station": 1,
    "captain-marvel-upgrade-captain-marvels-helmet": 2,
    "captain-marvel-upgrade-cosmic-flight": 2, "captain-marvel-upgrade-energy-channel": 0,
    # core
    "core-event-get-behind-me": 1, "core-upgrade-armored-vest": 1, "core-support-med-team": 3,
    "core-event-counter-punch": 0, "core-support-helicarrier": 3,
    "core-support-avengers-mansion": 4, "core-event-first-aid": 1,
    "core-upgrade-tenacity": 2, "core-event-emergency": 0, "core-event-uppercut": 3,
    "core-event-relentless-assault": 2, "core-upgrade-combat-training": 2,
    "core-support-tac-team": 3, "core-event-get-ready": 0, "core-event-lead-from-the-front": 0,
    "core-support-surveillance-team": 2, "core-support-interrogation-room": 1,
    "core-event-for-justice": 2, "core-upgrade-heroic-intuition": 2,
    "core-event-great-responsibility": 0, "core-event-chase-them-down": 2,
    # allies cost
    "she-hulk-ally-hellcat": 3, "spider-man-ally-black-cat": 2, "iron-man-ally-war-machine": 4,
    "black-panther-ally-shuri": 2, "captain-marvel-ally-spider-woman": 3,
    "core-ally-black-widow": 3, "core-ally-luke-cage": 4, "core-ally-mockingbird": 3,
    "core-ally-nick-fury": 4, "core-ally-hulk": 2, "core-ally-vision": 4,
    "core-ally-maria-hill": 2, "core-ally-hawkeye": 3, "core-ally-daredevil": 4,
    "core-ally-jessica-jones": 3,
}

# 盟友：thwart / attack / hp（"thwart": None 表示卡面印的是 "—"）
ALLY_STATS = {
    "she-hulk-ally-hellcat": (2, 1, 3), "spider-man-ally-black-cat": (1, 1, 2),
    "iron-man-ally-war-machine": (1, 2, 4), "black-panther-ally-shuri": (1, 1, 3),
    "captain-marvel-ally-spider-woman": (2, 2, 2), "core-ally-black-widow": (2, 1, 2),
    "core-ally-luke-cage": (1, 2, 5), "core-ally-mockingbird": (1, 1, 3),
    "core-ally-nick-fury": (2, 2, 3), "core-ally-hulk": (None, 3, 5),
    "core-ally-vision": (1, 2, 3), "core-ally-maria-hill": (2, 1, 2),
    "core-ally-hawkeye": (1, 1, 3), "core-ally-daredevil": (2, 2, 3),
    "core-ally-jessica-jones": (1, 2, 3),
}

# 盟友「受到反击」图标：卡图「化解 / 攻击」数值下方的星形图标数量（逐张读图计数）。
# 使用对应基本能力后，盟友自身受到等同于图标数量的伤害；0 = 卡图该处没有图标，不受伤。
ALLY_SELF_DAMAGE = {
    "black-panther-ally-shuri": {"thwart": 1, "attack": 1},
    "captain-marvel-ally-spider-woman": {"thwart": 1, "attack": 1},
    "core-ally-black-widow": {"thwart": 1, "attack": 1},
    "core-ally-daredevil": {"thwart": 1, "attack": 1},
    "core-ally-hawkeye": {"thwart": 1, "attack": 1},
    "core-ally-hulk": {"thwart": 0, "attack": 1},
    "core-ally-jessica-jones": {"thwart": 1, "attack": 1},
    "core-ally-luke-cage": {"thwart": 1, "attack": 1},
    "core-ally-maria-hill": {"thwart": 1, "attack": 1},
    "core-ally-mockingbird": {"thwart": 1, "attack": 1},
    "core-ally-nick-fury": {"thwart": 1, "attack": 1},
    "core-ally-vision": {"thwart": 1, "attack": 1},
    "iron-man-ally-war-machine": {"thwart": 1, "attack": 1},
    "she-hulk-ally-hellcat": {"thwart": 1, "attack": 1},
    "spider-man-ally-black-cat": {"thwart": 1, "attack": 0},
    "firestorm-ally-the-atom": {"thwart": 1, "attack": 1},
    "wonder-woman-ally-steve-trevor": {"thwart": 1, "attack": 1},
}

# 爪牙：scheme / attack / hp
MINION_STATS = {
    "ultron-minion-advanced-ultron-drone": (1, 1, 4),
    "klaw-minion-armored-guard": (0, 1, 3), "klaw-minion-weapons-runner": (1, 1, 2),
    "rhino-minion-hydra-mercenary": (0, 1, 3), "rhino-minion-sandman": (2, 3, 4),
    "rhino-minion-shocker": (1, 2, 3),
    "legions-of-hydra-minion-madame-hydra": (2, 2, 6),
    "legions-of-hydra-minion-hydra-soldier": (1, 2, 4),
    "the-doomsday-chair-minion-m-o-d-o-k": (2, 2, 8),
    "masters-of-evil-minion-radioactive-man": (1, 1, 7),
    "masters-of-evil-minion-whirlwind": (1, 2, 6),
    "masters-of-evil-minion-tiger-shark": (1, 3, 6),
    "masters-of-evil-minion-melter": (1, 3, 5),
    "bomb-scare-minion-hydra-bomber": (1, 1, 2),
    "spider-man-nemesis-minion-vulture": (1, 3, 4),
    "she-hulk-nemesis-minion-titania": (1, 0, 6),  # 攻击 X（等于剩余生命值）
    "captain-marvel-nemesis-minion-yon-rogg": (1, 3, 5),
    "captain-marvel-nemesis-minion-yon-rogg-2": (2, 3, 5),
    "black-panther-nemesis-minion-killmonger": (2, 2, 5),
    "iron-man-nemesis-minion-whiplash": (2, 3, 4),
}

# 主线密谋（仅 B 面计入，数值 = 每名玩家的威胁阈值）
MAIN_SCHEME_VALUE = {
    "rhino-main_scheme-the-break-in": 7,
    "klaw-main_scheme-underground-distribution": 6,
    "klaw-main_scheme-secret-rendezvous": 8,
    "ultron-main_scheme-the-crimson-cowl": 3,
    "ultron-main_scheme-assault-on-norad": 10,
    "ultron-main_scheme-countdown-to-oblivion": 5,
}
# A 面（id 以 -2 结尾）与 B 面对应
A_TO_B = {
    "rhino-main_scheme-the-break-in-2": "rhino-main_scheme-the-break-in",
    "klaw-main_scheme-underground-distribution-2": "klaw-main_scheme-underground-distribution",
    "klaw-main_scheme-secret-rendezvous-2": "klaw-main_scheme-secret-rendezvous",
    "ultron-main_scheme-the-crimson-cowl-2": "ultron-main_scheme-the-crimson-cowl",
    "ultron-main_scheme-assault-on-norad-2": "ultron-main_scheme-assault-on-norad",
    "ultron-main_scheme-countdown-to-oblivion-2": "ultron-main_scheme-countdown-to-oblivion",
}

SIDE_SCHEME_VALUE = {
    "klaw-side_scheme-illegal-arms-factory": 3, "klaw-side_scheme-defense-network": 2,
    "klaw-side_scheme-the-immortal-klaw": 3,
    "rhino-side_scheme-breakin-and-takin": 2, "rhino-side_scheme-crowd-control": 2,
    "ultron-side_scheme-drone-factory": 4, "ultron-side_scheme-invasive-ai": 3,
    "ultron-side_scheme-ultrons-imperative": 2, "under-attack-side_scheme-under-attack": 3,
    "black-panther-nemesis-side_scheme-usurp-the-throne": 3,
    "captain-marvel-nemesis-side_scheme-the-psyche-magnitron": 3,
    "legions-of-hydra-side_scheme-legions-of-hydra": 3,
    "the-doomsday-chair-side_scheme-the-doomsday-chair": 8,
    "she-hulk-nemesis-side_scheme-personal-challenge": 3,
    "masters-of-evil-side_scheme-the-masters-of-evil": 3,
    "bomb-scare-side_scheme-bomb-scare": 2,
    "spider-man-nemesis-side_scheme-highway-robbery": 3,
    "iron-man-nemesis-side_scheme-imminent-overload": 3,
}

# 增效图标数（遭遇牌翻开作为「增效牌」时，每个增效图标 +1 点攻击 / 密谋）
# 78 张官方遭遇牌（爪牙 / 诡计 / 附属 / 支线密谋）逐张读图计数：
#   竖版卡图标在卡图右下角（A 编号上方，紧贴黑边）；侧放的支线密谋卡在卡图左上角。
#   红底白描边的三瓣 / 星形图标，0~3 个（如「推进」「强攻」等 0 个，专家组诡计 2~3 个）。
BOOST = {
    "black-panther-nemesis-minion-killmonger": 2,
    "black-panther-nemesis-side_scheme-usurp-the-throne": 3,
    "black-panther-nemesis-treachery-heart-shaped-herb": 1,
    "black-panther-nemesis-treachery-ritual-combat": 2,
    "bomb-scare-minion-hydra-bomber": 1,
    "bomb-scare-side_scheme-bomb-scare": 2,
    "bomb-scare-treachery-explosion": 2,
    "bomb-scare-treachery-false-alarm": 1,
    "captain-marvel-nemesis-minion-yon-rogg": 2,
    "captain-marvel-nemesis-minion-yon-rogg-2": 2,
    "captain-marvel-nemesis-side_scheme-the-psyche-magnitron": 3,
    "captain-marvel-nemesis-treachery-kree-manipulator": 1,
    "captain-marvel-nemesis-treachery-yon-roggs-treason": 1,
    "expert-treachery-exhaustion": 2,
    "expert-treachery-masterplan": 2,
    "expert-treachery-under-fire": 3,
    "iron-man-nemesis-minion-whiplash": 2,
    "iron-man-nemesis-side_scheme-imminent-overload": 3,
    "iron-man-nemesis-treachery-electric-whip-attack": 1,
    "iron-man-nemesis-treachery-electromagnetic-backlash": 2,
    "klaw-attachment-solid-sound-body": 3,
    "klaw-attachment-sonic-converter": 3,
    "klaw-minion-armored-guard": 1,
    "klaw-minion-weapons-runner": 1,
    "klaw-side_scheme-defense-network": 2,
    "klaw-side_scheme-illegal-arms-factory": 2,
    "klaw-treachery-klaws-vengeance": 1,
    "klaw-treachery-sonic-boom": 1,
    "klaw-treachery-sound-manipulation": 2,
    "legions-of-hydra-minion-hydra-soldier": 1,
    "legions-of-hydra-minion-madame-hydra": 2,
    "legions-of-hydra-side_scheme-legions-of-hydra": 3,
    "masters-of-evil-minion-melter": 1,
    "masters-of-evil-minion-radioactive-man": 1,
    "masters-of-evil-minion-tiger-shark": 1,
    "masters-of-evil-minion-whirlwind": 1,
    "masters-of-evil-side_scheme-the-masters-of-evil": 2,
    "masters-of-evil-treachery-masters-of-mayhem": 2,
    "rhino-attachment-armored-rhino-suit": 0,
    "rhino-attachment-charge": 2,
    "rhino-attachment-enhanced-ivory-horn": 2,
    "rhino-minion-hydra-mercenary": 1,
    "rhino-minion-sandman": 2,
    "rhino-minion-shocker": 2,
    "rhino-side_scheme-breakin-and-takin": 2,
    "rhino-side_scheme-crowd-control": 2,
    "rhino-treachery-hard-to-keep-down": 0,
    "rhino-treachery-hard-to-keep-down-2": 1,
    "rhino-treachery-stampede": 1,
    "she-hulk-nemesis-attachment-genetically-enhanced": 1,
    "she-hulk-nemesis-minion-titania": 2,
    "she-hulk-nemesis-side_scheme-personal-challenge": 3,
    "she-hulk-nemesis-treachery-titanias-fury": 2,
    "spider-man-nemesis-minion-vulture": 2,
    "spider-man-nemesis-side_scheme-highway-robbery": 3,
    "spider-man-nemesis-treachery-sweeping-swoop": 1,
    "spider-man-nemesis-treachery-the-vultures-plans": 2,
    "standard-treachery-advance": 0,
    "standard-treachery-assault": 0,
    "standard-treachery-gang-up": 1,
    "standard-treachery-shadow-of-the-past": 2,
    "the-doomsday-chair-attachment-biomechanical-upgrades": 1,
    "the-doomsday-chair-minion-m-o-d-o-k": 2,
    "the-doomsday-chair-side_scheme-the-doomsday-chair": 3,
    "ultron-attachment-program-transmitter": 1,
    "ultron-attachment-upgraded-drones": 0,
    "ultron-minion-advanced-ultron-drone": 2,
    "ultron-side_scheme-drone-factory": 2,
    "ultron-side_scheme-invasive-ai": 3,
    "ultron-side_scheme-ultrons-imperative": 3,
    "ultron-treachery-android-efficiency": 1,
    "ultron-treachery-rage-of-ultron": 2,
    "ultron-treachery-repair-sequence": 2,
    "ultron-treachery-swarm-attack": 1,
    "under-attack-attachment-concussion-blasters": 1,
    "under-attack-attachment-vibranium-armor": 1,
    "under-attack-side_scheme-under-attack": 3,
    "under-attack-treachery-concussive-blast": 1,
}

# 身份 / 反派（上一轮逐张读图校对，id 因新命名规则做了对应）
KNOWN = {
    "iron-man-hero-iron-man": dict(thwart=2, attack=1, defense=1, hp=9, handSize=1, traits=["复仇者", "科技"]),
    "iron-man-alter_ego-tony-stark": dict(recover=3, hp=9, handSize=6, traits=["天才"]),
    "spider-man-hero-spider-man": dict(thwart=1, attack=2, defense=3, hp=10, handSize=5, traits=["复仇者"]),
    "spider-man-alter_ego-peter-parker": dict(recover=3, hp=10, handSize=6, traits=["天才", "科学家"]),
    "captain-marvel-hero-captain-marvel": dict(thwart=2, attack=2, defense=1, hp=12, handSize=5, traits=["复仇者", "士兵"]),
    "captain-marvel-alter_ego-carol-danvers": dict(recover=4, hp=12, handSize=6, traits=["神盾局", "士兵"]),
    "black-panther-hero-black-panther": dict(thwart=2, attack=2, defense=2, hp=11, handSize=5, traits=["复仇者", "瓦坎达"]),
    "black-panther-alter_ego-tchalla": dict(recover=4, hp=11, handSize=6, traits=["国王", "瓦坎达"]),
    "she-hulk-hero-she-hulk": dict(thwart=1, attack=3, defense=2, hp=15, handSize=4, traits=["复仇者", "伽马"]),
    "she-hulk-alter_ego-jennifer-walters": dict(recover=5, hp=15, handSize=6, traits=["律师", "伽马"]),
    "rhino-villain-rhino": dict(scheme=1, attack=2, hp=14, traits=["凶蛮罪犯"]),
    "klaw-villain-klaw": dict(scheme=2, attack=0, hp=12, traits=["邪恶大师"]),
    "ultron-villain-ultron": dict(scheme=1, attack=2, hp=17, traits=["机械体"]),
}

# 每张玩家牌的印刷资源图标（卡图左下角，按类型与个数逐一读图识别；顺序自下而上）
# 说明：官方玩家卡（盟友 / 事件 / 升级 / 支援 / 资源）与 11 张民间玩家卡均有印刷资源；
#       其余卡牌（身份 / 反派 / 密谋 / 遭遇 / 重担等）不进入手牌，无印刷资源。
RESOURCES = {
    "black-panther-ally-shuri": ["physical"],
    "black-panther-event-ancestral-knowledge": ["mental"],
    "black-panther-event-wakanda-forever": ["energy"],
    "black-panther-resource-vibranium": ["wild", "wild"],
    "black-panther-support-the-golden-city": ["energy"],
    "black-panther-upgrade-energy-daggers": ["mental"],
    "black-panther-upgrade-panther-claws": ["energy"],
    "black-panther-upgrade-tactical-genius": ["physical"],
    "black-panther-upgrade-vibranium-suit": ["mental"],
    "captain-marvel-ally-spider-woman": ["wild"],
    "captain-marvel-event-crisis-interdiction": ["energy"],
    "captain-marvel-event-photonic-blast": ["physical"],
    "captain-marvel-resource-energy-absorption": ["energy", "energy", "energy"],
    "captain-marvel-support-alpha-flight-station": ["mental"],
    "captain-marvel-upgrade-captain-marvels-helmet": ["physical"],
    "captain-marvel-upgrade-cosmic-flight": ["energy"],
    "captain-marvel-upgrade-energy-channel": ["mental"],
    "core-ally-black-widow": ["physical"],
    "core-ally-daredevil": ["physical"],
    "core-ally-hawkeye": ["energy"],
    "core-ally-hulk": ["energy"],
    "core-ally-jessica-jones": ["energy"],
    "core-ally-luke-cage": ["energy"],
    "core-ally-maria-hill": ["mental"],
    "core-ally-mockingbird": ["physical"],
    "core-ally-nick-fury": ["mental"],
    "core-ally-vision": ["physical"],
    "core-event-chase-them-down": ["energy"],
    "core-event-counter-punch": ["physical"],
    "core-event-emergency": ["energy"],
    "core-event-first-aid": ["mental"],
    "core-event-for-justice": ["energy"],
    "core-event-get-behind-me": ["mental"],
    "core-event-get-ready": ["mental"],
    "core-event-great-responsibility": ["mental"],
    "core-event-lead-from-the-front": ["physical"],
    "core-event-relentless-assault": ["energy"],
    "core-event-uppercut": ["physical"],
    "core-resource-energy": ["energy", "energy"],
    "core-resource-genius": ["mental", "mental"],
    "core-resource-strength": ["physical", "physical"],
    "core-resource-the-power-of-justice": ["wild"],
    "core-support-avengers-mansion": ["mental"],
    "core-support-helicarrier": ["physical"],
    "core-support-interrogation-room": ["energy"],
    "core-support-med-team": ["energy"],
    "core-support-surveillance-team": ["mental"],
    "core-support-tac-team": ["energy"],
    "core-upgrade-armored-vest": ["mental"],
    "core-upgrade-combat-training": ["physical"],
    "core-upgrade-heroic-intuition": ["energy"],
    "core-upgrade-tenacity": ["energy"],
    "firestorm-ally-the-atom": ["mental"],
    "firestorm-event-nuclear-blast": ["energy"],
    "firestorm-event-spontaneous-combustion": ["energy"],
    "firestorm-upgrade-atomic-reconstruction": ["wild"],
    "firestorm-upgrade-flame-energy": ["mental"],
    "iron-man-ally-war-machine": ["wild"],
    "iron-man-event-repulsor-blast": ["physical"],
    "iron-man-event-supersonic-punch": ["energy"],
    "iron-man-support-pepper-potts": ["physical"],
    "iron-man-support-stark-tower": ["mental"],
    "iron-man-upgrade-arc-reactor": ["energy"],
    "iron-man-upgrade-mark-v-armor": ["mental"],
    "iron-man-upgrade-mark-v-helmet": ["physical"],
    "iron-man-upgrade-powered-gauntlets": ["energy"],
    "iron-man-upgrade-rocket-boots": ["mental"],
    "she-hulk-ally-hellcat": ["wild"],
    "she-hulk-event-gamma-slam": ["mental"],
    "she-hulk-event-ground-stomp": ["mental"],
    "she-hulk-event-legal-practice": ["physical"],
    "she-hulk-event-one-two-punch": ["physical"],
    "she-hulk-event-split-personality": ["energy"],
    "she-hulk-support-superhuman-law-division": ["physical"],
    "she-hulk-upgrade-focused-rage": ["energy"],
    "she-hulk-upgrade-superhuman-strength": ["mental"],
    "spider-man-ally-black-cat": ["energy"],
    "spider-man-event-backflip": ["physical"],
    "spider-man-event-enhanced-spider-sense": ["mental"],
    "spider-man-event-swinging-web-kick": ["mental"],
    "spider-man-support-aunt-may": ["energy"],
    "spider-man-upgrade-spider-tracer": ["energy"],
    "spider-man-upgrade-web-shooter": ["physical"],
    "spider-man-upgrade-webbed-up": ["physical"],
    "wonder-woman-ally-steve-trevor": ["energy"],
    "wonder-woman-event-amazon-charge": ["mental"],
    "wonder-woman-event-amazon-fury": ["physical"],
    "wonder-woman-support-paradise-island": ["wild"],
    "wonder-woman-upgrade-demigod-physique": ["mental"],
    "wonder-woman-upgrade-lasso-of-truth": ["mental"],
}

# ---------------------------------------------------------------- 民间 DIY 英雄
# 文字稿只收录了民间系列（火风暴 / 神奇女侠）的 11 张玩家牌、重担与劲敌组，
# 没有身份卡；为让两位民间英雄加入对局，站内补齐 4 张身份卡（身份卡数值为站内平衡设定）。
# 11 张玩家牌的费用 / 盟友数值按卡图（G:/PnP/Images/processed/cards）读图校对：
# 费用取卡图左上角数字，盟友化解 / 攻击取蓝 / 红图标、生命取右下角圆圈数字。
DIYTRAITS = {
    "firestorm-ally-the-atom": ["天才", "科学家"],
    "firestorm-event-nuclear-blast": ["超能力"],
    "firestorm-event-spontaneous-combustion": ["攻击"],
    "firestorm-upgrade-atomic-reconstruction": ["超能力"],
    "firestorm-upgrade-flame-energy": ["超能力"],
    "wonder-woman-ally-steve-trevor": ["间谍", "士兵"],
    "wonder-woman-event-amazon-charge": ["亚马逊", "战术"],
    "wonder-woman-event-amazon-fury": ["亚马逊", "战术"],
    "wonder-woman-upgrade-demigod-physique": ["超能力"],
    "wonder-woman-upgrade-lasso-of-truth": ["亚马逊"],
    "wonder-woman-support-paradise-island": ["地点", "岛屿"],
}
COST.update({
    "firestorm-ally-the-atom": 2,
    "firestorm-event-nuclear-blast": 2,
    "firestorm-event-spontaneous-combustion": 0,
    "firestorm-upgrade-atomic-reconstruction": 3,
    "firestorm-upgrade-flame-energy": 1,
    "wonder-woman-ally-steve-trevor": 3,
    "wonder-woman-event-amazon-charge": 0,
    "wonder-woman-event-amazon-fury": 1,
    "wonder-woman-upgrade-demigod-physique": 3,
    "wonder-woman-upgrade-lasso-of-truth": 2,
    "wonder-woman-support-paradise-island": 2,
})
ALLY_STATS.update({
    "firestorm-ally-the-atom": (1, 1, 3),
    "wonder-woman-ally-steve-trevor": (2, 1, 2),
})
# 民间英雄身份卡：源素材（G:/PnP/Images/processed）不含火风暴 / 神奇女侠的身份卡，
# 因此不再补全 4 张身份卡；11 张民间玩家牌仍保留在卡池中（暂无对应可选英雄）。
# 若日后补入真实身份卡，把 card 定义加回此列表并在 HERO_SETS 里重新登记即可。
EXTRA_CARDS = []

# 官方卡 OCR 错名修正（明显错字）
NAME_FIX = {
    "she-hulk-event-gamma-slam": "伽马重击",
    "she-hulk-event-ground-stomp": "裂地重踏",
    "black-panther-event-ancestral-knowledge": "先祖知识",
    "captain-marvel-upgrade-captain-marvels-helmet": "惊奇队长的头盔",
    "iron-man-support-pepper-potts": "“小辣椒”波兹",
    "ultron-main_scheme-countdown-to-oblivion": "湮灭倒计时",
    "ultron-main_scheme-countdown-to-oblivion-2": "湮灭倒计时",
    "rhino-main_scheme-the-break-in": "破门而入！",
    "rhino-main_scheme-the-break-in-2": "破门而入！",
    "klaw-side_scheme-the-immortal-klaw": "“不死者”克劳",
    "ultron-side_scheme-invasive-ai": "AI入侵",
    "black-panther-nemesis-side_scheme-usurp-the-throne": "篡夺王位",
    "core-ally-black-widow": "黑寡妇",
    "core-ally-luke-cage": "卢克·凯奇",
    "core-ally-maria-hill": "玛丽亚·希尔",
    "core-ally-jessica-jones": "杰茜卡·琼斯",
    "rhino-minion-shocker": "惊悚",
    "legions-of-hydra-minion-hydra-soldier": "九头蛇士兵",
    "spider-man-nemesis-minion-vulture": "秃鹫",
    "iron-man-alter_ego-tony-stark": "托尼·史塔克",
    "spider-man-alter_ego-peter-parker": "彼得·帕克",
    "captain-marvel-alter_ego-carol-danvers": "卡罗尔·丹弗斯",
    "she-hulk-alter_ego-jennifer-walters": "珍妮佛·沃尔特斯",
    "klaw-treachery-klaws-vengeance": "克劳的复仇",
    "standard-treachery-shadow-of-the-past": "旧事阴影",
    "masters-of-evil-treachery-masters-of-mayhem": "混乱大师",
    "spider-man-nemesis-treachery-the-vultures-plans": "秃鹫的计划",
    "spider-man-nemesis-treachery-sweeping-swoop": "猛禽俯冲",
    "captain-marvel-nemesis-treachery-yon-roggs-treason": "勇·罗格叛变",
    "iron-man-nemesis-treachery-electromagnetic-backlash": "电磁反噬",
    "iron-man-nemesis-treachery-electric-whip-attack": "电鞭攻击",
    "wonder-woman-upgrade-lasso-of-truth": "真言套锁",
}

KIND_MAP = {
    "hero": "hero", "alter_ego": "alter_ego", "ally": "ally", "event": "event",
    "upgrade": "upgrade", "support": "support", "resource": "resource",
    "obligation": "obligation", "villain": "villain", "main_scheme": "main_scheme",
    "side_scheme": "side_scheme", "minion": "minion", "treachery": "treachery",
    "attachment": "attachment", "environment": "environment", "special": "special",
}

NOISE_LINES = {
    "化解", "攻击", "防御", "恢复", "密谋", "英雄身份", "第二身份", "反派", "爪牙",
    "盟友", "事件", "升级", "支援", "资源", "重担", "诡计", "附属", "环境", "特殊",
    "主线密谋", "主线密课", "支线密谋", "支线密课",
}
FOOTER_RE = re.compile(
    r"^(?:[\u4e00-\u9fa5A-Za-z0-9·\s“”\"']*\(\d+/\d+\)/?(?:生命值\d+)?|"
    r"[\u4e00-\u9fa5A-Za-z0-9·\s“”\"']*\d+/\d+|"
    r"手牌上限\d+/生命值\d+|\d+[AB])$"
)
TEXT_FIX = [
    ("密课", "密谋"), ("破门而几", "破门而入"), ("先租知识", "先祖知识"),
    ("无地重踏", "裂地重踏"), ("惊奇歇长", "惊奇队长"), ("头盛", "头盔"),
]

# 卡面文字里的资源图标（OCR 会直接丢掉，只剩空位）：逐张对照 G:/PnP/Images/processed/cards 卡图补回。
# [能量] = 黄色闪电；[精神] = 蓝紫脑纹；[物理] = 红色握拳；[任意] = 万能星标（可当任意类型）。
TEXT_ICON_FIX = {
    "captain-marvel-hero-captain-marvel": [
        ("花费1个资源并治疗", "花费1个[能量]资源并治疗"),
    ],
    "captain-marvel-event-photonic-blast": [
        ("资源中有，抽取1张卡牌", "资源中有[能量]，抽取1张卡牌"),
    ],
    "captain-marvel-upgrade-energy-channel": [
        ("花费X个资源→在此放置", "花费X个[能量]资源→在此放置"),
    ],
    "captain-marvel-nemesis-treachery-yon-roggs-treason": [
        ("每张拥有资源的卡牌", "每张拥有[能量]资源的卡牌"),
    ],
    "core-ally-black-widow": [
        ("并花费1个资源→取消", "并花费1个[精神]资源→取消"),
    ],
    "core-ally-hulk": [
        (
            "如果该卡牌的印刷资源有\n对1个敌人造成2点伤害。\n对每个角色造成1点伤害。\n弃掉绿巨人。\n以上全部。",
            "如果该卡牌的印刷资源有：\n[物理] 对1个敌人造成2点伤害。\n[能量] 对每个角色造成1点伤害。\n[精神] 弃掉绿巨人。\n[任意] 以上全部。",
        ),
    ],
    "core-ally-vision": [
        ("行动：花费1个资源→选择化解或攻击", "行动：花费1个[能量]资源→选择化解或攻击"),
    ],
    "core-event-for-justice": [
        ("资源中有，改为4点威胁", "资源中有[精神]，改为4点威胁"),
    ],
    "core-event-relentless-assault": [
        ("资源中有，本次攻击获得溢伤", "资源中有[物理]，本次攻击获得溢伤"),
    ],
    "core-upgrade-tenacity": [
        ("花费1个资源并弃掉本卡牌", "花费1个[物理]资源并弃掉本卡牌"),
    ],
    "iron-man-upgrade-rocket-boots": [
        ("花费 1个资源→本环节结束前获得空中特性", "花费 1个[精神]资源→本环节结束前获得空中特性"),
    ],
    "she-hulk-support-superhuman-law-division": [
        ("并花费1个资源→移除1个密谋上的 2点威胁", "并花费1个[精神]资源→移除1个密谋上的 2点威胁"),
    ],
    "spider-man-alter_ego-peter-parker": [
        ("产生1个资源。（每轮仅限一次。）", "产生1个[精神]资源。（每轮仅限一次。）"),
    ],
    "spider-man-upgrade-web-shooter": [
        ("产生1个 资源。", "产生1个[任意]资源。"),
    ],
    "ultron-treachery-android-efficiency": [
        ("花费1个资源，或将你牌库顶", "花费1个[能量]资源，或将你牌库顶"),
    ],
    "klaw-treachery-sonic-boom": [
        ("花费\n资源，或横置每个你", "花费[能量][精神][物理]资源，或横置每个你"),
    ],
    "klaw-attachment-solid-sound-body": [
        ("英雄身份行动：花费资源→弃掉本卡牌。", "英雄身份行动：花费[能量][精神][物理]资源→弃掉本卡牌。"),
    ],
    "klaw-attachment-sonic-converter": [
        ("英雄身份行动：花费资源→弃掉本卡牌。", "英雄身份行动：花费[能量][精神][物理]资源→弃掉本卡牌。"),
    ],
    "rhino-attachment-enhanced-ivory-horn": [
        ("英雄身份行动 花费资源→弃掉本卡牌。", "英雄身份行动 花费[物理][物理][物理]资源→弃掉本卡牌。"),
    ],
    "ultron-attachment-program-transmitter": [
        ("横置你的英雄并花费资资源→弃掉本卡牌。", "横置你的英雄并花费[精神][精神]资源→弃掉本卡牌。"),
    ],
    "ultron-attachment-upgraded-drones": [
        ("花费\n资源→\n弃掉本卡牌。", "花费[能量][精神][物理]资源→弃掉本卡牌。"),
    ],
    "under-attack-attachment-concussion-blasters": [
        ("花\n费\n资源→弃掉本卡牌。", "花费[能量][能量]资源→弃掉本卡牌。"),
    ],
    "under-attack-attachment-vibranium-armor": [
        ("并花费资源→弃掉本卡牌。", "并花费[物理][物理]资源→弃掉本卡牌。"),
    ],
    "firestorm-ally-the-atom": [
        ("花费1点资源→原子侠获得2化解", "花费1点[能量]资源→原子侠获得2化解"),
    ],
}


def clean_text(card):
    kind = KIND_MAP[card["type"].replace("-", "_")]
    name = NAME_FIX.get(card["id"], card["zh"]).strip()
    lines = []
    for raw in card["text"].splitlines():
        line = raw.strip().lstrip("#").strip()
        if not line:
            continue
        if line in NOISE_LINES:
            continue
        if line == name or line.replace("✦", "").replace("+", "").strip() == name:
            continue
        if "MARVEL" in line or line.startswith("©") or line.startswith("Illus"):
            continue
        if FOOTER_RE.match(line):
            continue
        if line in {'"', "“", "--", "—"}:
            continue
        lines.append(line)
    text = "\n".join(lines)
    for a, b in TEXT_FIX:
        text = text.replace(a, b)
    if kind in ("hero", "alter_ego"):
        text = re.sub(r"\n?手牌上限\d+/生命值\d+$", "", text)
    return name, text.strip()


def js(value):
    return json.dumps(value, ensure_ascii=False)


def main():
    payload = json.loads(SRC.read_text(encoding="utf-8"))
    cards = payload["cards"]
    rows = []
    for c in cards:
        cid = c["id"]
        kind = KIND_MAP[c["type"].replace("-", "_")]
        official = bool(c.get("official", True))
        name, text = clean_text(c)
        for old, new in TEXT_ICON_FIX.get(cid, []):
            if old not in text:
                raise SystemExit(f"TEXT_ICON_FIX 未命中 {cid}: {old!r} in {text!r}")
            text = text.replace(old, new)
        entry = {"id": cid, "name": name, "nameEn": c.get("en", "").strip(), "kind": kind}
        if cid in KNOWN:
            k = KNOWN[cid]
            for f in ("thwart", "attack", "defense", "hp", "recover", "handSize", "scheme"):
                if f in k:
                    entry[f] = k[f]
            entry["traits"] = k["traits"]
        if cid in COST:
            entry["cost"] = COST[cid]
        if cid in ALLY_STATS:
            t, a, h = ALLY_STATS[cid]
            if t is not None:
                entry["thwart"] = t
            entry["attack"] = a
            entry["hp"] = h
        if cid in MINION_STATS:
            s, a, h = MINION_STATS[cid]
            entry["scheme"] = s
            entry["attack"] = a
            entry["hp"] = h
        if cid in MAIN_SCHEME_VALUE:
            entry["schemeValue"] = MAIN_SCHEME_VALUE[cid]
        if cid in A_TO_B:
            entry["schemeValue"] = MAIN_SCHEME_VALUE[A_TO_B[cid]]
        if cid in SIDE_SCHEME_VALUE:
            entry["schemeValue"] = SIDE_SCHEME_VALUE[cid]
        if cid in RESOURCES:
            entry["resources"] = list(RESOURCES[cid])
        if cid in ALLY_SELF_DAMAGE:
            entry["selfDamage"] = dict(ALLY_SELF_DAMAGE[cid])
        if cid in BOOST:
            entry["boost"] = BOOST[cid]
        # 属性：核心基础卡 = basic，英雄签名卡 = hero（仅用于展示/组牌，引擎不强校验）
        if official and kind not in ("hero", "alter_ego", "villain", "main_scheme", "side_scheme",
                                     "minion", "treachery", "attachment", "obligation", "environment"):
            entry["aspect"] = "basic" if c["cardSet"] == "core" else "hero"
        entry["text"] = text
        entry["set"] = c["cardSet"]
        entry["official"] = official
        if "nemesis" in c["cardSet"]:
            entry["nemesis"] = True
        rows.append(entry)

    # 民间玩家牌：按卡图补特性标签；额外身份卡从 EXTRA_CARDS 追加（当前为空）
    by_id = {e["id"]: e for e in rows}
    for cid, traits in DIYTRAITS.items():
        if cid in by_id:
            by_id[cid]["traits"] = list(traits)
    for extra in EXTRA_CARDS:
        rows.append(dict(extra))

    # 排序：按卡集（官方在前，core 优先），kind 顺序，id
    kind_order = list(KIND_MAP.values())
    def sort_key(e):
        return (0 if e["official"] else 1, e["set"], kind_order.index(e["kind"]), e["id"])
    rows.sort(key=sort_key)

    out = []
    out.append("/**")
    out.append(" * 《漫威群英传》基础包卡牌数据（233 张 = 190 张官方 + 43 张民间）")
    out.append(" * 民间 43 张含火风暴 / 神奇女侠系列的 11 张玩家牌（源素材无对应身份卡，暂未加入可选英雄）。")
    out.append(" *")
    out.append(" * 由 src/marvel/gen_core_data.py 生成；请勿手改数据字段，改生成脚本后重新生成。")
    out.append(" * 来源：G:/PnP/Images/processed/卡片文字稿-漫威群英传-基础包.json（文本）")
    out.append(" *       + 读图校对表（gen_core_data.py 内 COST / ALLY_STATS / MINION_STATS /")
    out.append(" *         SIDE_SCHEME_VALUE / MAIN_SCHEME_VALUE / KNOWN / RESOURCES / BOOST）。")
    out.append(" */")
    out.append("")
    out.append('import type { CardDef } from "../game/types";')
    out.append("")
    out.append("export const CARDS: CardDef[] = [")
    for e in rows:
        parts = [f'id: {js(e["id"])}', f'name: {js(e["name"])}', f'nameEn: {js(e["nameEn"])}', f'kind: {js(e["kind"])}']
        for f in ("cost", "aspect", "traits", "attack", "thwart", "defense", "hp", "recover",
                  "handSize", "schemeValue", "scheme", "resources", "selfDamage", "boost"):
            if f in e:
                parts.append(f"{f}: {js(e[f])}")
        parts.append(f'text: {js(e["text"])}')
        parts.append(f'set: {js(e["set"])}')
        parts.append(f'official: {"true" if e["official"] else "false"}')
        if e.get("nemesis"):
            parts.append("nemesis: true")
        out.append("    { " + ", ".join(parts) + " },")
    out.append("];")
    out.append("")
    out.append(FOOTER_TS)
    OUT.write_text("\n".join(out), encoding="utf-8")
    print("wrote", OUT, "cards:", len(rows), "official:", sum(1 for e in rows if e["official"]))


FOOTER_TS = r'''
export const findCard = (id: string): CardDef | null =>
    CARDS.find((card) => card.id === id) ?? null;

export const cardImage = (id: string) => `/marvel/cards/${id}.webp`;

/** 官方身份卡（5 位英雄 + 第二身份） */
export const IDENTITIES: CardDef[] = CARDS.filter(
    (c) => c.official && (c.kind === "hero" || c.kind === "alter_ego"),
);

/** 官方反派（3 个） */
export const VILLAINS: CardDef[] = CARDS.filter((c) => c.official && c.kind === "villain");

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

export const HERO_SETUPS: HeroSetup[] = HERO_SETS.map((set) => {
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

export const MODULAR_RECOMMEND: Record<string, string> = {
    rhino: "bomb-scare",
    klaw: "masters-of-evil",
    ultron: "under-attack",
};

const VILLAIN_STAGES: Record<string, { ids: string[]; max: number[] }> = {
    rhino: {
        ids: ["rhino-main_scheme-the-break-in"],
        max: [7],
    },
    klaw: {
        ids: ["klaw-main_scheme-underground-distribution", "klaw-main_scheme-secret-rendezvous"],
        max: [6, 8],
    },
    ultron: {
        ids: [
            "ultron-main_scheme-the-crimson-cowl",
            "ultron-main_scheme-assault-on-norad",
            "ultron-main_scheme-countdown-to-oblivion",
        ],
        max: [3, 10, 5],
    },
};

export const VILLAIN_SETUPS: VillainSetup[] = VILLAINS.map((v) => {
    const stage = VILLAIN_STAGES[v.set]!;
    const sets = [v.set, "standard", MODULAR_RECOMMEND[v.set] ?? ""].filter(Boolean);
    const encounterDeck = CARDS.filter(
        (c) => c.official && sets.includes(c.set) && ENCOUNTER_KINDS.has(c.kind),
    ).map((c) => c.id);
    return {
        villainId: v.id,
        name: v.name,
        mainSchemes: stage.ids,
        mainSchemeMax: stage.max,
        encounterDeck,
    };
});

export const findHeroSetup = (heroId: string): HeroSetup | null =>
    HERO_SETUPS.find((h) => h.heroId === heroId) ?? null;

export const findVillainSetup = (villainId: string): VillainSetup | null =>
    VILLAIN_SETUPS.find((v) => v.villainId === villainId) ?? null;

/** 基础包可选模组遭遇组（全部 5 组） */
export const MODULAR_SETS: { id: string; name: string }[] = [
    { id: "bomb-scare", name: "炸弹惊魂" },
    { id: "masters-of-evil", name: "邪恶大师" },
    { id: "under-attack", name: "大举进攻" },
    { id: "legions-of-hydra", name: "九头蛇军团" },
    { id: "the-doomsday-chair", name: "末日座椅" },
];

/** 按反派 + 模组 + 是否专家模式构建遭遇牌库 */
export function buildEncounterDeck(
    villainId: string,
    modularId: string,
    expert = false,
): string[] {
    const villain = VILLAINS.find((v) => v.id === villainId);
    if (!villain) return [];
    const sets = [
        villain.set,
        "standard",
        modularId,
        ...(expert ? ["expert"] : []),
    ].filter(Boolean);
    return CARDS.filter(
        (c) => c.official && sets.includes(c.set) && ENCOUNTER_KINDS.has(c.kind),
    ).map((c) => c.id);
}
'''

if __name__ == "__main__":
    main()
