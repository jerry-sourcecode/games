#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
从《漫威群英传》扩展包素材生成 src/marvel/data/expansion.ts 并同步卡图。

数据来源（与 gen_core_data.py 同一批素材）：
  G:/PnP/Images/processed/卡片文字稿-漫威群英传-扩展包.json   （CamScanner + RapidOCR 清洗稿，含 stats）
  G:/PnP/Images/processed/重命名对照-扩展包.csv                （旧文件名 → MCDB 文件 / 牌组 / 类型）
  G:/PnP/Images/processed/cards_backup_20261219/*.webp        （卡图，按旧文件名命名）

规则：
  1. 只收官方卡（official=true）；民间卡（火风暴 / 神奇女侠）不入库。
  2. id = 旧文件名去掉 .webp（与基础包 cards.ts 的 id 风格一致：set-kind-...-name）。
     与基础包已有 id 冲突的 2 张卡改用 ID_OVERRIDE 中的人工 id（旧文件名被基础包占用的重名卡）。
  3. CardDef.set 把下划线转成连字符（captain_america → captain-america），与基础包 set 命名一致。
  4. 卡牌数值取 JSON 的 stats（官方卡附 MarvelCDB 校核值）；traits / aspect / resources /
     schemeValue / recover / boost / cost 等素材 OCR 未采集的字段由 data/expansion_patch.json
     补录（来自 MarvelCDB；key = JSON 旧文件名 id，null = 明确无此值）；人工修正写 STATS_PATCH。
  5. 同一张实体卡被重复扫描的行按 DEDUPE_DROP 丢弃（只保留一份）；扫描件文件名串行导致
     id 名不副实的，按 ID_OVERRIDE 改成规范 id。
  6. 同步把卡图拷贝为 public/marvel/cards/<id>.webp，并清理上一版存在、本版已删除的卡图。

用法：python src/marvel/gen_expansion_data.py
"""

import copy
import json
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent                      # src/marvel
PROJECT = ROOT.parent.parent                                # 项目根目录
PROCESSED = Path(r"G:/PnP/Images/processed")
SRC_JSON = PROCESSED / "卡片文字稿-漫威群英传-扩展包.json"
SRC_CSV = PROCESSED / "重命名对照-扩展包.csv"
SRC_IMG = PROCESSED / "cards_backup_20261219"
BASE_TS = ROOT / "data" / "cards.ts"
PATCH_JSON = ROOT / "data" / "expansion_patch.json"
OUT_TS = ROOT / "data" / "expansion.ts"
OUT_IMG = PROJECT / "public" / "marvel" / "cards"

# ---------------------------------------------------------------- 人工覆盖表

# 旧文件名（= JSON 的 id）与基础包已有 id 重名时的改写目标（保持全局唯一）
# 同时把「扫描件文件名串行」导致名不副实的卡改成规范 id（新 id 需全局唯一，可复用被 DEDUPE_DROP 丢弃行的 id）
ID_OVERRIDE = {
    # 快银「搞定他们 / Beat 'Em Up」的旧文件名 core-event-chase-them-down.webp 与基础包同名
    "core-event-chase-them-down": "qsv-event-beat-em-up",
    # 美国队长盟友「奇迹人 / Wonder Man」的旧文件名误标为 thor-ally-hercules-2.webp
    "thor-ally-hercules-2": "cap-ally-wonder-man",
    # 托尔盟友「希芙女士 / Lady Sif」：保留文本最全的扫描（-2），占用被丢弃的规范 id
    "thor-ally-lady-sif-2": "thor-ally-lady-sif",
    # 托尔事件「给我过来！ / Get Over Here!」：原规范 id 被误标给「奇袭挥击 / Mean Swing」
    "thor-event-get-over-here-2": "thor-event-get-over-here",
    "thor-event-get-over-here": "thor-event-mean-swing",
    # 美国队长卡牌（旧文件名误标成 thor-*）
    "thor-upgrade-enhanced-physique-3": "cap-upgrade-enhanced-awareness",
    "thor-upgrade-jarnbjorn": "cap-upgrade-enraged",
    "thor-upgrade-under-surveillance-2": "cap-upgrade-followed",
    "thor-event-second-wind-2": "cap-event-expert-defense",
    # 托尔包内被误标的卡
    "thor-upgrade-under-surveillance-4": "thor-upgrade-enhanced-physique",
    "thor-upgrade-enhanced-physique": "thor-upgrade-jarnbjorn",
    "thor-upgrade-thors-helmet-2": "thor-upgrade-god-of-thunder",
    # 康「时间大师」模组：支线密谋 11023 康的领域 / 11024 压制的扫描件互换
    "kang-side-scheme-kangs-dominion-2": "kang-side-scheme-kangs-dominion",
    "kang-side-scheme-kangs-dominion": "kang-side-scheme-pinned-down",
}

# 重复扫描行（key = JSON 的原始 id / 旧文件名，不是最终卡牌 id；两者可能同名但指向不同卡，
# 例：原始 id "thor-ally-lady-sif" 是猎鹰的二扫，而最终 id "thor-ally-lady-sif" 是希芙女士）。
# 同一张实体卡被扫了多份，只保留文本/数值最干净的一份。
# 判定规则：以实体卡为准（官方编号 newFile/code + 卡面内容 + 人工核对），
# OCR 中文卡名常有误差（如「希芙艾士」/「希芙女士」），不能只凭名称一致与否判断；
# 主/支线密谋的 A/B 面、多阶段，以及同名不同卡（如两组「九头蛇士兵」、康的各个形态）不合并。
DEDUPE_DROP = {
    # 美国队长包
    "thor-ally-lady-sif": "猎鹰 / Falcon（保留 cap-ally-falcon）",
    "thor-ally-lady-sif-4": "海姆达尔 / Heimdall（保留 thor-ally-heimdall）",
    "vision-ally-machine-man": "奇迹人 / Wonder Man（保留 thor-ally-hercules-2 → cap-ally-wonder-man）",
    "thor-support-avengers-mansion": "复仇者大厦 / Avengers Tower（保留 cap-support-avengers-tower）",
    "thor-upgrade-god-of-thunder": "荣誉复仇者 / Honorary Avenger（保留 cap-upgrade-honorary-avenger）",
    "thor-upgrade-enhanced-physique-2": "强化意识 / Enhanced Awareness（保留 -3 → cap-upgrade-enhanced-awareness）",
    "thor-upgrade-jarnbjorn-3": "激怒 / Enraged（保留 thor-upgrade-jarnbjorn → cap-upgrade-enraged）",
    "thor-upgrade-under-surveillance-3": "跟踪 / Followed（保留 -2 → cap-upgrade-followed）",
    # 美国队长劲敌 / 重担
    "captain-america-obligation-man-out-of-time-3": "过时的人 / Man Out of Time（保留 captain-america-obligation-man-out-of-time）",
    "captain-marvel-nemesis-minion-yon-rogg": "泽莫男爵 / Baron Zemo（保留 captain-america-nemesis-minion-baron-zemo）",
    "captain-america-nemesis-side-scheme-hit-squad-3": "恐怖分子 / Hit Squad（保留 captain-america-nemesis-side-scheme-hit-squad）",
    # 托尔包
    "thor-ally-lady-sif-3": "希芙女士 / Lady Sif（保留 thor-ally-lady-sif-2 的扫描，最终 id = thor-ally-lady-sif）",
    "thor-ally-heimdall-2": "松鼠妹 / Squirrel Girl（保留 cap-ally-squirrel-girl；该扫描件误标为 Heimdall）",
    "thor-ally-hercules-3": "赫拉克勒斯 / Hercules（保留 thor-ally-hercules）",
    "thor-ally-valkyrie-2": "瓦尔基里 / Valkyrie（保留 thor-ally-valkyrie）",
    "thor-event-get-over-here-3": "奇袭挥击 / Mean Swing（保留 thor-event-get-over-here → thor-event-mean-swing）",
    "thor-event-lightning-strike-2": "为了阿斯加德！ / For Asgard!（保留 thor-event-for-asgard）",
    "thor-event-hammer-throw-3": "投掷战锤 / Hammer Throw（保留 thor-event-hammer-throw）",
    "thor-event-lightning-strike-3": "雷霆打击 / Lightning Strike（保留 thor-event-lightning-strike）",
    "thor-event-mean-swing": "团队合作 / Teamwork（保留 thor-event-teamwork）",
    "thor-upgrade-jarnbjorn-2": "战斗暴怒 / Battle Fury（保留 thor-upgrade-battle-fury）",
    # 托尔 / 通用卡
    "thor-support-asgard-2": "阿斯加德 / Asgard（保留 thor-support-asgard）",
    "thor-support-asgard-3": "英雄殿堂 / Hall of Heroes（保留 thor-support-hall-of-heroes）",
    "thor-event-teamwork-2": "复仇者集结！ / Avengers Assemble!（保留 cap-event-avengers-assemble）",
    "thor-event-teamwork-3": "人多势众 / Strength In Numbers（保留 cap-event-strength-in-numbers）",
    # 用户核对出的托尔包内重复扫描（同官方编号，OCR 卡名/文本有差异）
    "thor-upgrade-god-of-thunder-2": "雷神的头盔 / Thor's Helmet（保留 thor-upgrade-thors-helmet）",
    "thor-upgrade-under-surveillance-5": "城管巡逻车 / Under Surveillance（保留 thor-upgrade-under-surveillance）",
    "thor-event-chase-them-down": "滚过来！ / Get Over Here!（保留 thor-event-get-over-here-2 → thor-event-get-over-here）",
    "thor-upgrade-god-of-thunder-3": "电能 / God of Thunder（保留 thor-upgrade-thors-helmet-2 → thor-upgrade-god-of-thunder）",
    "thor-upgrade-thors-helmet-3": "雷神之锤 / Mjolnir（保留 thor-upgrade-mjolnir）",
    "thor-event-second-wind-3": "均调气息 / Second Wind（保留 thor-event-second-wind）",
    "thor-event-hammer-throw-2": "九届守护者 / Defender of the Nine Realms（保留 thor-event-defender-of-the-nine-realms）",
    "thor-upgrade-battle-fury-2": "战影斧 / Jarnbjorn（保留 thor-upgrade-enhanced-physique → thor-upgrade-jarnbjorn）",
    "thor-event-second-wind-4": "高能防御 / Expert Defense（保留 thor-event-second-wind-2 → cap-event-expert-defense）",
    # 康剧本
    "kang-side-scheme-pinned-down": "康的领域 / Kang's Dominion（保留 kang-side-scheme-kangs-dominion-2 → kang-side-scheme-kangs-dominion）",
}

# 卡图缺失时的替代来源（key = 旧文件名 id，value = cards_backup_20261219 里实际存在的同卡扫描文件名）
IMG_FALLBACK: dict[str, str] = {}

# 自动补录表 expansion_patch.json（key = JSON 旧文件名 id）：
#   来自 MarvelCDB：traits / aspect / resources / schemeValue / recover / boost(+boostStar) / cost / permanent。
# 下面 STATS_PATCH 是人工最高优先级覆盖（key = 最终卡牌 id），会盖掉 expansion_patch.json 的同名字段。
# 例：{"captain-america-hero-captain-america": {"traits": ["复仇者", "士兵"], "recover": None}}
STATS_PATCH: dict[str, dict] = {
    # 卡名 OCR 误差（以同一张卡另一份扫描的卡名为准）
    "thor-ally-lady-sif": {"name": "希芙女士"},
    "thor-upgrade-mjolnir": {"name": "姆乔尔尼尔"},
    "thor-upgrade-jarnbjorn": {
        "name": "战彪", "nameEn": "Jarnbjorn", "cost": 1, "traits": ["阿斯加德", "武器"],
        "aspect": "aggression", "resources": ["physical"],
        "text": "1\n升级\n战彪\n阿斯加德，武器\n受限。（受限卡牌每位玩家最多2张。）\n响应：你的英雄攻击敌人后，花费1个力量资源→对1个敌人造成2点伤害。\n进攻",
    },
    # 扫描件串行导致 en/set 跟着写错，卡名英文按卡面内容校正
    "thor-event-mean-swing": {"nameEn": "Mean Swing"},
    "thor-upgrade-enhanced-physique": {"nameEn": "Enhanced Physique"},
    "kang-side-scheme-pinned-down": {"nameEn": "Pinned Down"},
}

# 玩家牌类型（可在牌组里打出的卡）
PLAYER_KINDS = ("hero", "alter_ego", "ally", "event", "upgrade", "support", "resource")

# ---------------------------------------------------------------- 扩展包分组

# 英雄包：code → 名称 / 额外牌集 / 形态 / 机制标签
# 说明：
#   - signature 牌集固定为 code 本身；heroIds / alterEgoId 从卡牌数据自动推导
#   - extraSets：同包的属性 / 基础牌集（素材里与专属牌分开编号）
#   - specialSets：独立牌库（如奇异博士的咒术牌库），不洗入玩家牌组
#   - mechanics：引擎需要支持的专属机制标签（阶段 2 排期用）
#   - playable：引擎是否已完整支持（阶段 1 全部为 false，仅数据入库）
HERO_PACK_CFG = [
    dict(code="ant", name="蚁人", extraSets=[], forms=["alter", "tiny", "giant"],
         mechanics=["three-form", "team-up"]),
    dict(code="wasp", name="黄蜂女", extraSets=[], forms=["alter", "tiny", "giant"],
         mechanics=["three-form", "team-up"]),
    dict(code="black_widow", name="黑寡妇", extraSets=["bkw"], forms=["alter", "hero"],
         mechanics=["preparation"]),
    dict(code="captain_america", name="美国队长", extraSets=["cap"], forms=["alter", "hero"],
         mechanics=["retaliate-upgrade"]),
    dict(code="doctor_strange", name="奇异博士", extraSets=["drs"], forms=["alter", "hero"],
         mechanics=["invocation-deck"], specialSets=["doctor_strange_invocation_deck"]),
    dict(code="gamora", name="卡魔拉", extraSets=[], forms=["alter", "hero"], mechanics=[]),
    dict(code="hawkeye", name="鹰眼", extraSets=["trors"], forms=["alter", "hero"],
         mechanics=["arrow-counters"]),
    dict(code="hulk", name="绿巨人", extraSets=["hlk"], forms=["alter", "hero"],
         mechanics=["discard-buff"]),
    dict(code="ms_marvel", name="惊奇女士", extraSets=["msm"], forms=["alter", "hero"],
         mechanics=["event-recur"]),
    dict(code="quicksilver", name="快银", extraSets=[], forms=["alter", "hero"], mechanics=[]),
    dict(code="scarlet_witch", name="猩红女巫", extraSets=[], forms=["alter", "hero"], mechanics=[]),
    dict(code="spider_woman", name="蜘蛛女", extraSets=["trors"], forms=["alter", "hero"],
         mechanics=["double-aspect"]),
    dict(code="star_lord", name="星爵", extraSets=[], forms=["alter", "hero"], mechanics=[]),
    dict(code="thor", name="托尔", extraSets=[], forms=["alter", "hero"], mechanics=[]),
    dict(code="ant_nemesis", name="", extraSets=[], forms=[], mechanics=[]),  # 占位：避免误当英雄包
]

# 素材中英雄包 code 与数据 cardSet 不一致的映射（卡集名 → 英雄包 code）
HERO_SIGNATURE_SET = {
    "ant": "ant",
    "wsp": "wasp",
    "black_widow": "black_widow",
    "captain_america": "captain_america",
    "doctor_strange": "doctor_strange",
    "gam": "gamora",
    "hawkeye": "hawkeye",
    "hulk": "hulk",
    "ms_marvel": "ms_marvel",
    "qsv": "quicksilver",
    "scw": "scarlet_witch",
    "spider_woman": "spider_woman",
    "stld": "star_lord",
    "thor": "thor",
}
HERO_PACK_CFG = [c for c in HERO_PACK_CFG if c["name"]]

# 扩展包模组遭遇组（中文名仅作展示；playable 前不进入可选列表）
MODULAR_SETS_CFG = [
    ("hydra-assault", "九头蛇突袭"),
    ("hydra-patrol", "九头蛇巡逻队"),
    ("weap-master", "武器大师"),
    ("a-mess-of-things", "一团乱麻"),
    ("power-drain", "电力抽取"),
    ("running-interference", "横加干预"),
    ("goblin-gimmicks", "魔怪把戏"),
    ("anachronauts", "错时者联盟"),
    ("temporal", "时空"),
    ("mot", "时间大师"),
]


# ---------------------------------------------------------------- 工具函数

def norm_set(raw: str) -> str:
    return raw.replace("_", "-")


def ts_str(value: str) -> str:
    s = value.replace("\\", "\\\\").replace('"', '\\"').replace("\r", "")
    s = s.replace("\n", "\\n")
    return f'"{s}"'


def fmt_num(value) -> str:
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return str(value)


def read_base_ids() -> set[str]:
    text = BASE_TS.read_text(encoding="utf-8")
    return set(re.findall(r'\{\s*id:\s*"([^"]+)"', text))


def load_source() -> list[dict]:
    data = json.loads(SRC_JSON.read_text(encoding="utf-8"))
    return data["cards"]


def load_patch() -> dict[str, dict]:
    """读取 expansion_patch.json（自动补录表；不存在时返回空表）"""
    if not PATCH_JSON.exists():
        return {}
    return json.loads(PATCH_JSON.read_text(encoding="utf-8"))


def load_csv() -> dict[str, dict]:
    """旧文件名 → 对照行（用于校验 id 来源与文件存在性）"""
    rows: dict[str, dict] = {}
    lines = SRC_CSV.read_text(encoding="utf-8-sig").splitlines()
    header = lines[0].split(",")
    for line in lines[1:]:
        if not line.strip():
            continue
        cols = line.split(",")
        row = dict(zip(header, cols))
        rows[row["旧文件名"]] = row
    return rows


def pick_stats(kind: str, st: dict) -> dict:
    """把素材 stats 映射为 CardDef 的数值字段（缺省不写）"""
    out: dict = {}
    if not st:
        return out

    if kind in ("ally", "event", "upgrade", "support") and "cost" in st:
        out["cost"] = st["cost"]

    if kind in ("hero", "ally", "minion", "villain") and "attack" in st:
        out["attack"] = st["attack"]
    if kind in ("hero", "ally") and "thwart" in st:
        out["thwart"] = st["thwart"]
    if kind == "hero" and "defense" in st:
        out["defense"] = st["defense"]

    if kind in ("hero", "alter_ego", "ally", "minion", "villain"):
        hp = st.get("health", st.get("hp"))
        if hp is not None:
            out["hp"] = hp

    if kind in ("hero", "alter_ego") and "hand_size" in st:
        out["handSize"] = st["hand_size"]

    if kind in ("villain", "minion") and "scheme" in st:
        out["scheme"] = st["scheme"]

    if kind in ("side_scheme", "treachery", "attachment", "minion", "obligation") and "boost" in st:
        out["boost"] = st["boost"]

    return out


def build_cards(raw_cards: list[dict], csv_rows: dict[str, dict], base_ids: set[str], patch_table: dict[str, dict] | None = None):
    cards: list[dict] = []
    seen: dict[str, str] = {}
    skipped_fan = 0
    skipped_dup: list[str] = []
    missing_stat_cards: list[str] = []
    missing_cost: list[str] = []
    missing_hp: list[str] = []
    missing_boost: list[str] = []
    missing_scheme: list[str] = []
    image_missing: list[str] = []
    used_ids: dict[str, str] = {}   # 新 id → 旧文件名
    conflicts: list[str] = []

    for raw in raw_cards:
        kind = raw.get("type", "")
        if not raw.get("official", True):
            skipped_fan += 1
            continue
        old_id = raw["id"]
        if old_id in DEDUPE_DROP:
            skipped_dup.append(old_id)
            continue
        cid = ID_OVERRIDE.get(old_id, old_id)

        if cid in base_ids:
            conflicts.append(f"{cid}（旧名 {old_id}，与基础包冲突且未配置 ID_OVERRIDE）")
            continue
        if cid in seen:
            conflicts.append(f"{cid}（重复：{seen[cid]} / {old_id}）")
            continue

        st = raw.get("stats") or {}
        if not st:
            missing_stat_cards.append(cid)

        card: dict = {
            "id": cid,
            "name": raw["zh"].strip(),
        }
        en = (raw.get("en") or "").strip()
        if en:
            card["nameEn"] = en
        card["official"] = True
        card["kind"] = kind
        card.update(pick_stats(kind, st))

        card["set"] = norm_set(raw.get("cardSet", ""))
        if raw.get("cardSet", "").endswith("_nemesis"):
            card["nemesis"] = True
        text = (raw.get("text") or "").replace("\r", "").strip()
        card["text"] = text

        # 自动补录（expansion_patch.json，key = 旧文件名 id；null = 明确清空该字段 = 卡面无此值）
        auto_patch = (patch_table or {}).get(old_id, {})
        for k, v in auto_patch.items():
            if v is None:
                card.pop(k, None)
            else:
                card[k] = v

        # 人工最高优先级覆盖（STATS_PATCH，key = 最终 id）
        patch = STATS_PATCH.get(cid)
        if patch:
            for k, v in patch.items():
                if v is None:
                    card.pop(k, None)
                else:
                    card[k] = v

        # 数值缺口统计（补录之后仍缺的才计入报告）
        if kind in ("ally", "event", "upgrade", "support") and "cost" not in card and not card.get("permanent"):
            missing_cost.append(cid)
        if kind in ("hero", "alter_ego", "ally", "minion", "villain") and "hp" not in card:
            missing_hp.append(cid)
        if kind in ("side_scheme", "treachery", "attachment", "obligation", "environment") and "boost" not in card and "boost" not in auto_patch:
            missing_boost.append(cid)
        if kind == "minion" and "scheme" not in card:
            missing_scheme.append(cid)

        # 图片存在性（按旧文件名；缺图时按 IMG_FALLBACK 找同卡的其他扫描）
        img_id = old_id if (SRC_IMG / f"{old_id}.webp").exists() else IMG_FALLBACK.get(old_id, old_id)
        if not (SRC_IMG / f"{img_id}.webp").exists():
            image_missing.append(cid)

        seen[cid] = old_id
        used_ids[cid] = img_id
        cards.append(card)

    report = dict(
        total=len(cards),
        skipped_fan=skipped_fan,
        skipped_dup=skipped_dup,
        conflicts=conflicts,
        image_missing=image_missing,
        missing_stat_cards=missing_stat_cards,
        missing_cost=missing_cost,
        missing_hp=missing_hp,
        missing_boost=missing_boost,
        missing_scheme=missing_scheme,
    )
    return cards, used_ids, report


# 阶段 2 第一批已接入引擎的英雄包（其余保持 playable=false，仅入库）
PLAYABLE_HERO_PACKS = {"captain_america", "ms_marvel", "hawkeye", "thor", "hulk", "quicksilver", "black_widow", "gamora", "scarlet_witch"}


def build_hero_packs(cards: list[dict]):
    by_set: dict[str, list[dict]] = {}
    for c in cards:
        by_set.setdefault(c["set"], []).append(c)

    packs = []
    for cfg in HERO_PACK_CFG:
        sig_set = next(
            (norm_set(raw) for raw, code in HERO_SIGNATURE_SET.items() if code == cfg["code"]),
            None,
        )
        if not sig_set:
            raise SystemExit(f"英雄包 {cfg['code']} 找不到对应牌集")
        sig_cards = by_set.get(sig_set, [])
        hero_ids = [c["id"] for c in sig_cards if c["kind"] == "hero"]
        egos = [c["id"] for c in sig_cards if c["kind"] == "alter_ego"]
        if not hero_ids or not egos:
            raise SystemExit(f"英雄包 {cfg['code']}（{sig_set}）缺少身份卡：hero/alter_ego 未找到")
        packs.append(
            dict(
                id=cfg["code"],
                name=cfg["name"],
                signatureSets=[sig_set],
                extraSets=[norm_set(s) for s in cfg.get("extraSets", [])],
                nemesisSet=f"{sig_set}-nemesis",
                specialSets=[norm_set(s) for s in cfg.get("specialSets", [])],
                heroIds=hero_ids,
                alterEgoId=egos[0],
                forms=cfg["forms"],
                mechanics=cfg.get("mechanics", []),
                playable=cfg["code"] in PLAYABLE_HERO_PACKS,
            )
        )
    return packs


def write_ts(cards: list[dict], hero_packs: list[dict], report: dict, stats: dict):
    lines: list[str] = []
    lines.append("/**")
    lines.append(" * 《漫威群英传》扩展包卡牌数据（自动生成，请勿手改）")
    lines.append(" *")
    lines.append(" * 由 src/marvel/gen_expansion_data.py 生成：改脚本后重新运行。")
    lines.append(" * 来源：G:/PnP/Images/processed/卡片文字稿-漫威群英传-扩展包.json")
    lines.append(" *       + 重命名对照-扩展包.csv + cards_backup_20261219/*.webp（卡图已同步到 public/marvel/cards/）")
    lines.append(" *       + data/expansion_patch.json（MarvelCDB 补录：traits/aspect/resources/schemeValue/recover/boost/cost）")
    lines.append(" *")
    lines.append(f" * 当前收录官方卡 {len(cards)} 张（民间卡 {report['skipped_fan']} 张未收录）。")
    lines.append(" * boost = 卡面增效图标数（含 ★ 星标计 1 个，与基础包 BOOST 表口径一致）；boostStar 标记 ★ 星标增效。")
    lines.append(" * 引擎未完全支持前，英雄包 playable 一律为 false（仅数据入库，不进入可选列表）。")
    lines.append(" */")
    lines.append("")
    lines.append('import type { CardDef, HeroPackDef } from "../game/types";')
    lines.append("")
    lines.append("/** 扩展包官方卡牌 */")
    lines.append("export const EXPANSION_CARDS: CardDef[] = [")
    for c in cards:
        parts = [f'id: {ts_str(c["id"])}', f'name: {ts_str(c["name"])}']
        if "nameEn" in c:
            parts.append(f'nameEn: {ts_str(c["nameEn"])}')
        parts.append("official: true")
        parts.append(f'kind: {ts_str(c["kind"])}')
        for key in ("cost", "attack", "thwart", "defense", "hp", "recover", "handSize", "schemeValue", "scheme", "boost"):
            if key in c:
                parts.append(f"{key}: {fmt_num(c[key])}")
        if "aspect" in c:
            parts.append(f'aspect: {ts_str(c["aspect"])}')
        if "traits" in c:
            parts.append("traits: [" + ", ".join(ts_str(t) for t in c["traits"]) + "]")
        parts.append(f'set: {ts_str(c["set"])}')
        if c.get("nemesis"):
            parts.append("nemesis: true")
        if c.get("boostStar"):
            parts.append("boostStar: true")
        if c.get("permanent"):
            parts.append("permanent: true")
        if "resources" in c:
            parts.append("resources: [" + ", ".join(ts_str(r) for r in c["resources"]) + "]")
        parts.append(f'text: {ts_str(c["text"])}')
        lines.append("    { " + ", ".join(parts) + " },")
    lines.append("];")
    lines.append("")
    lines.append("/** 扩展包英雄包（14 个；playable=false 时仅数据入库） */")
    lines.append("export const EXPANSION_HERO_PACKS: HeroPackDef[] = [")
    for p in hero_packs:
        def arr(key, values):
            return "[" + ", ".join(ts_str(v) for v in values) + "]"
        lines.append(
            "    { "
            f'id: {ts_str(p["id"])}, name: {ts_str(p["name"])}, '
            f'signatureSets: {arr("signatureSets", p["signatureSets"])}, '
            f'extraSets: {arr("extraSets", p["extraSets"])}, '
            f'nemesisSet: {ts_str(p["nemesisSet"])}, '
            f'specialSets: {arr("specialSets", p["specialSets"])}, '
            f'heroIds: {arr("heroIds", p["heroIds"])}, '
            f'alterEgoId: {ts_str(p["alterEgoId"])}, '
            f'forms: {arr("forms", p["forms"])}, '
            f'mechanics: {arr("mechanics", p["mechanics"])}, '
            f"playable: {'true' if p['playable'] else 'false'} "
            "},"
        )
    lines.append("];")
    lines.append("")
    lines.append("/** 扩展包模组遭遇组（仅展示用；阶段 2 接入可选列表） */")
    lines.append("export const EXPANSION_MODULAR_SETS: { id: string; name: string }[] = [")
    for mid, mname in MODULAR_SETS_CFG:
        lines.append(f'    {{ id: {ts_str(mid)}, name: {ts_str(mname)} }},')
    lines.append("];")
    lines.append("")
    OUT_TS.write_text("\n".join(lines), encoding="utf-8")


def read_prev_ids() -> set[str]:
    """读取上一次生成的 expansion.ts 里的卡牌 id（用于清理被删卡牌的残留卡图）"""
    if not OUT_TS.exists():
        return set()
    return set(re.findall(r'\{\s*id:\s*"([^"]+)"', OUT_TS.read_text(encoding="utf-8")))


def prune_image_cache(old_ids: set[str], new_ids: set[str]) -> int:
    """删除上一版有、这一版已移除的卡图（仅限 expansion.ts 里出现过的 id，不动基础包卡图）"""
    removed = 0
    for cid in sorted(old_ids - new_ids):
        fp = OUT_IMG / f"{cid}.webp"
        if fp.exists():
            fp.unlink()
            removed += 1
    return removed


def copy_images(used_ids: dict[str, str]) -> int:
    OUT_IMG.mkdir(parents=True, exist_ok=True)
    copied = 0
    for cid, old_id in used_ids.items():
        src = SRC_IMG / f"{old_id}.webp"
        dst = OUT_IMG / f"{cid}.webp"
        if not src.exists():
            continue
        if not dst.exists() or src.stat().st_mtime > dst.stat().st_mtime or src.stat().st_size != dst.stat().st_size:
            shutil.copy2(src, dst)
            copied += 1
    return copied


def main():
    raw_cards = load_source()
    csv_rows = load_csv()
    base_ids = read_base_ids()

    # 去重/改名配置校验：DEDUPE_DROP 的 key 必须都能在素材里找到，避免手误静默失效
    all_ids = {r["id"] for r in raw_cards}
    for miss in sorted((set(DEDUPE_DROP) | set(ID_OVERRIDE)) - all_ids):
        print(f"配置校验失败：{miss} 不在素材 JSON 中")
        sys.exit(1)
    overlap = set(DEDUPE_DROP) & set(ID_OVERRIDE)
    if overlap:
        print("配置校验失败：同一旧文件名同时出现在 DEDUPE_DROP 与 ID_OVERRIDE：", ", ".join(sorted(overlap)))
        sys.exit(1)

    # CSV 校验：确认 JSON 的每张卡都能在对照表里找到且图片文件存在
    csv_errors = []
    for raw in raw_cards:
        old_file = f"{raw['id']}.webp"
        if old_file not in csv_rows:
            csv_errors.append(f"对照表缺少 {old_file}")
    if csv_errors:
        print("CSV 校验失败：")
        for e in csv_errors[:10]:
            print("  -", e)
        sys.exit(1)

    cards, used_ids, report = build_cards(raw_cards, csv_rows, base_ids, load_patch())
    if report["conflicts"]:
        print("id 冲突（请加入 ID_OVERRIDE）：")
        for c in report["conflicts"]:
            print("  -", c)
        sys.exit(1)

    hero_packs = build_hero_packs(cards)
    prev_ids = read_prev_ids()
    write_ts(cards, hero_packs, report, {})
    copied = copy_images(used_ids)
    pruned = prune_image_cache(prev_ids, set(used_ids))

    # ---------------- 摘要输出
    by_kind: dict[str, int] = {}
    by_set: dict[str, int] = {}
    for c in cards:
        by_kind[c["kind"]] = by_kind.get(c["kind"], 0) + 1
        by_set[c["set"]] = by_set.get(c["set"], 0) + 1

    print(f"生成 {OUT_TS.relative_to(PROJECT)}：{len(cards)} 张卡，{len(hero_packs)} 个英雄包，{len(MODULAR_SETS_CFG)} 个模组组")
    print(f"去重丢弃重复扫描行：{len(report['skipped_dup'])} 条")
    print(f"卡图同步：{copied} 张新拷贝，清理残留 {pruned} 张 / 共 {len(used_ids)} 张")
    print("按类型：", ", ".join(f"{k}={v}" for k, v in sorted(by_kind.items(), key=lambda kv: -kv[1])))
    print("原始牌集数：", len(by_set))

    def has(c, key):
        return 1 if key in c else 0

    print("--- 补录字段覆盖 ---")
    print(f"  traits：{sum(has(c, 'traits') for c in cards)} 张 | aspect：{sum(has(c, 'aspect') for c in cards)} 张 | resources：{sum(has(c, 'resources') for c in cards)} 张")
    print(f"  schemeValue：{sum(has(c, 'schemeValue') for c in cards)} 张 | recover：{sum(has(c, 'recover') for c in cards)} 张 | boost：{sum(has(c, 'boost') for c in cards)} 张（其中 ★星标 {sum(has(c, 'boostStar') for c in cards)}）")

    print("--- 缺口统计（补录后仍缺）---")
    print(f"  stats 完全缺失：{len(report['missing_stat_cards'])} 张")
    print(f"  缺 cost：{len(report['missing_cost'])} 张")
    print(f"  缺 hp：{len(report['missing_hp'])} 张")
    print(f"  缺 boost：{len(report['missing_boost'])} 张")
    print(f"  爪牙缺 scheme：{len(report['missing_scheme'])} 张")
    print(f"  图片缺失：{len(report['image_missing'])} 张")
    if report["missing_cost"]:
        print("    缺 cost：", ", ".join(report["missing_cost"][:10]))
    if report["missing_boost"]:
        print("    缺 boost：", ", ".join(report["missing_boost"][:10]))
    if report["image_missing"]:
        print("   ", ", ".join(report["image_missing"][:20]))
    print("英雄包：")
    for p in hero_packs:
        print(f"  - {p['id']:15s} {p['name']:6s} 身份卡 {len(p['heroIds'])} 张 | 附加牌集 {','.join(p['extraSets']) or '—'} | 机制 {','.join(p['mechanics']) or '—'}")


if __name__ == "__main__":
    main()
