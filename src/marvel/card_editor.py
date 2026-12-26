#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
《漫威群英传》卡牌数据校对器（GUI）

用途：
  1. 逐张显示 public/marvel/cards 下的卡图（233 张核心包）
  2. 让你人工看图，校对 / 录入每张卡的数值
  3. 从「命名对照表.csv」自动预填中文卡名、类型、所属卡集
  4. 支持把文件重命名为规范语义文件名（修复切图错位）
  5. 一键导出为 TypeScript 数据文件（cards.ts）

运行：
  D:\\Python\\Python311\\python.exe card_editor.py
  或
  python card_editor.py

依赖：tkinter（标准库）+ Pillow（PIL，用于显示 webp 卡图）
"""
import csv
import json
import os
import sys
import tkinter as tk
from tkinter import ttk, messagebox, filedialog

from PIL import Image, ImageTk

# ----------------------------------------------------------------------------
# 配置（按需修改）
# ----------------------------------------------------------------------------
CARD_DIR = r"E:\code\front\Vue\games\public\marvel\cards"          # 卡图目录
NAMED_CSV = r"G:\PnP\Images\processed\命名对照表.csv"               # 命名对照表
DATA_JSON = r"E:\code\front\Vue\games\.marvel_cards.json"           # 进度保存
EXPORT_TS = r"E:\code\front\Vue\games\src\marvel\data\cards.ts"     # 导出目标

# 卡牌类型（对应 types.ts 的 CardKind）
KINDS = [
    "hero", "alter_ego", "ally", "event", "upgrade", "support",
    "resource", "obligation", "villain", "main_scheme", "side_scheme",
    "minion", "treachery", "attachment", "environment",
]
# 属性（Aspect）
ASPECTS = ["aggression", "justice", "protection", "leadership", "basic", "hero"]
# 资源类型
RESOURCE_TYPES = ["energy", "physical", "mental", "wild"]

# 英文类型 → CardKind 映射（用于从命名对照表预填）
TYPE_MAP = {
    "hero": "hero", "alter ego": "alter_ego", "ally": "ally", "event": "event",
    "upgrade": "upgrade", "support": "support", "resource": "resource",
    "obligation": "obligation", "villain": "villain", "main scheme": "main_scheme",
    "side scheme": "side_scheme", "minion": "minion", "treachery": "treachery",
    "attachment": "attachment", "environment": "environment",
}

# 已录入好的初始数据（来自现有 cards.ts，避免重录）
INITIAL_DATA = {
    "iron-man-hero-iron-man": {"name": "钢铁侠", "kind": "hero", "aspect": "basic",
        "thwart": 2, "attack": 1, "defense": 1, "hp": 9, "handSize": 1,
        "traits": ["复仇者", "科技"],
        "text": "你每控制一个科技升级，你得到 +1 手牌上限（手牌上限最多 7 张）。", "set": "iron_man"},
    "iron-man-alter-ego-tony-stark": {"name": "托尼·史塔克", "kind": "alter_ego",
        "aspect": "basic", "recover": 3, "hp": 9, "handSize": 6, "traits": ["天才"],
        "text": "未来学家行动：查看你牌库顶 3 张卡牌。将其中 1 张加入你的手牌并弃掉其余卡牌。（每轮仅限一次。）",
        "set": "iron_man"},
    "spider-man-hero-spider-man": {"name": "蜘蛛侠", "kind": "hero",
        "aspect": "protection", "thwart": 1, "attack": 2, "defense": 3, "hp": 10,
        "handSize": 5, "traits": ["复仇者"],
        "text": "蜘蛛感应—打断：反派对你发动攻击时抽取 1 张卡牌。", "set": "spider_man"},
    "spider-man-alter-ego-peter-parker": {"name": "彼得·帕克", "kind": "alter_ego",
        "aspect": "protection", "recover": 3, "hp": 10, "handSize": 6,
        "traits": ["天才", "科学家"],
        "text": "资源：产生 1 个科技资源。（每轮仅限一次。）", "set": "spider_man"},
    "captain-marvel-hero-captain-marvel": {"name": "惊奇队长", "kind": "hero",
        "aspect": "leadership", "thwart": 2, "attack": 2, "defense": 1, "hp": 12,
        "handSize": 5, "traits": ["复仇者", "士兵"],
        "text": "能量重导—行动：花费 1 个能量资源并治疗惊奇队长的 1 点伤害→抽取 1 张卡牌。（每轮仅限一次。）",
        "set": "captain_marvel"},
    "captain-marvel-alter-ego-carol-danvers": {"name": "卡罗尔·丹弗斯",
        "kind": "alter_ego", "aspect": "leadership", "recover": 4, "hp": 12,
        "handSize": 6, "traits": ["神盾局", "士兵"],
        "text": "指挥官—行动：选择一位玩家抽取 1 张卡牌。（每轮仅限一次。）",
        "set": "captain_marvel"},
    "black-panther-hero-black-panther": {"name": "黑豹", "kind": "hero",
        "aspect": "protection", "thwart": 2, "attack": 2, "defense": 2, "hp": 11,
        "handSize": 5, "traits": ["复仇者", "瓦坎达"],
        "text": "回击 1（本角色被攻击后，对进行攻击的角色造成 1 点伤害。）",
        "set": "black_panther"},
    "black-panther-alter-ego-tchalla": {"name": "特查拉", "kind": "alter_ego",
        "aspect": "protection", "recover": 4, "hp": 11, "handSize": 6,
        "traits": ["国王", "瓦坎达"],
        "text": "远见—游戏准备：在你的牌库里查找一张黑豹升级并将其加入你的手牌。混洗你的牌库。",
        "set": "black_panther"},
    "she-hulk-hero-she-hulk": {"name": "女绿巨人", "kind": "hero",
        "aspect": "aggression", "thwart": 1, "attack": 3, "defense": 2, "hp": 15,
        "handSize": 4, "traits": ["复仇者", "伽马"],
        "text": "响应：变换到本身份后，对 1 个敌人造成 2 点伤害。", "set": "she_hulk"},
    "she-hulk-alter-ego-jennifer-walters": {"name": "珍妮佛·沃尔特斯",
        "kind": "alter_ego", "aspect": "aggression", "recover": 5, "hp": 15,
        "handSize": 6, "traits": ["律师", "伽马"],
        "text": "打断：威胁将要放置到密谋上时，防止其中 1 点威胁。（每轮仅限一次。）",
        "set": "she_hulk"},
    "rhino-villain-rhino": {"name": "犀牛人", "kind": "villain", "attack": 2,
        "scheme": 2, "hp": 14, "traits": ["凶蛮罪犯"],
        "text": "我是犀牛人。我就要搞破坏。因为这是我的使命，因为这就是我。", "set": "rhino"},
    "klaw-villain-klaw": {"name": "克劳", "kind": "villain", "attack": 0,
        "scheme": 2, "hp": 12, "traits": ["邪恶大师"],
        "text": "强制打断—克劳攻击时，本次激活中给予他额外 1 张增效卡牌。", "set": "klaw"},
    "ultron-villain-ultron": {"name": "奥创", "kind": "villain", "attack": 2,
        "scheme": 1, "hp": 17, "traits": ["机械体"],
        "text": "强制响应：奥创攻击你后，选择：在主线密谋上放置 1 点威胁，或将你牌库顶的一张卡牌正面朝下放置进场，将其作为一个无人机爪牙与你交战。",
        "set": "ultron"},
}


# ----------------------------------------------------------------------------
# 工具函数
# ----------------------------------------------------------------------------
def load_named_table():
    """读取命名对照表，返回 {新文件名: {cn, type, set, ext}}（核心包 233 条）"""
    out = {}
    if not os.path.exists(NAMED_CSV):
        return out
    with open(NAMED_CSV, encoding="utf-8-sig") as f:
        rows = list(csv.reader(f))
    for r in rows[1:]:
        if len(r) < 8:
            continue
        newfile, cn, en, etype, cardset, deck, ext = (r[1], r[2], r[3], r[4], r[5], r[6], r[7])
        if "Core Set" not in ext:
            continue
        fname = newfile.strip().replace(".webp", "")
        out[fname] = {
            "cn": cn.strip(),
            "en": en.strip(),
            "type": etype.strip(),
            "set": cardset.strip().replace("-", "_"),
            "ext": ext.strip(),
        }
    return out


def kind_from_type(etype):
    """英文类型字符串 → CardKind"""
    e = etype.lower()
    for k, v in TYPE_MAP.items():
        if k in e:
            return v
    return ""


def empty_card():
    """返回空白卡数据"""
    return {"name": "", "kind": "", "cost": "", "aspect": "", "attack": "",
            "thwart": "", "defense": "", "hp": "", "recover": "", "handSize": "",
            "schemeValue": "", "scheme": "", "traits": "", "text": "", "set": "",
            "nemesis": False, "resource": "", "resourceCount": ""}


# ----------------------------------------------------------------------------
# 主 GUI
# ----------------------------------------------------------------------------
class CardEditor(tk.Tk):
    def __init__(self):
        super().__init__()
        self.title("漫威群英传 · 卡牌数据校对器")
        self.geometry("1280x800")
        self.configure(bg="#1a1b1e")

        # 数据
        self.named = load_named_table()
        self.files = sorted(f for f in os.listdir(CARD_DIR) if f.endswith(".webp"))
        self.data = self._load_data()
        self.idx = 0
        self._photo = None  # 防 GC

        self._build_ui()
        self._build_bindings()
        self._show_current()

    # ---------------- 数据持久化 ----------------
    def _load_data(self):
        d = {}
        if os.path.exists(DATA_JSON):
            with open(DATA_JSON, encoding="utf-8") as f:
                d = json.load(f)
        # 合并初始数据
        for k, v in INITIAL_DATA.items():
            if k not in d:
                d[k] = dict(v)
        return d

    def _save_data(self):
        with open(DATA_JSON, "w", encoding="utf-8") as f:
            json.dump(self.data, f, ensure_ascii=False, indent=2)

    # ---------------- UI 构建 ----------------
    def _build_ui(self):
        style = ttk.Style(self)
        try:
            style.theme_use("clam")
        except Exception:
            pass
        style.configure(".", background="#1a1b1e", foreground="#e8e6e1",
                        fieldbackground="#242528", bordercolor="#3a3b40")
        style.configure("TLabel", background="#1a1b1e", foreground="#e8e6e1")
        style.configure("TButton", background="#2c2d33", foreground="#e8e6e1")
        style.configure("TEntry", fieldbackground="#242528", foreground="#e8e6e1")
        style.configure("TCombobox", fieldbackground="#242528", foreground="#e8e6e1")
        style.map("TButton", background=[("active", "#3d3e46")])

        # 主分割：左图 / 右表单
        self.paned = ttk.PanedWindow(self, orient="horizontal")
        self.paned.pack(fill="both", expand=True, padx=6, pady=6)

        # ---- 左：图片预览 ----
        left = ttk.Frame(self.paned)
        self.paned.add(left, weight=1)
        self.img_label = tk.Label(left, bg="#1a1b1e")
        self.img_label.pack(fill="both", expand=True)
        self.img_name = tk.Label(left, text="", bg="#1a1b1e", fg="#d8b45c",
                                 font=("Microsoft YaHei", 12), wraplength=430,
                                 justify="center")
        self.img_name.pack(pady=4)

        # ---- 右：表单 ----
        right = ttk.Frame(self.paned)
        self.paned.add(right, weight=2)

        # 顶部工具栏
        top = ttk.Frame(right)
        top.pack(fill="x", padx=8, pady=6)
        ttk.Label(top, text="从命名对照表选卡（自动填名/类型/卡集）").pack(side="left")
        self.search_var = tk.StringVar()
        self.search_combo = ttk.Combobox(top, textvariable=self.search_var, width=34)
        self.search_combo.pack(side="left", padx=6)
        self.search_combo["values"] = [f"{v['cn']} ({k})" for k, v in self.named.items()]
        ttk.Button(top, text="填入", command=self.apply_named).pack(side="left", padx=4)

        # 滚动表单
        canvas = tk.Canvas(right, bg="#1a1b1e", highlightthickness=0)
        vsb = ttk.Scrollbar(right, orient="vertical", command=canvas.yview)
        canvas.configure(yscrollcommand=vsb.set)
        canvas.pack(side="left", fill="both", expand=True)
        vsb.pack(side="right", fill="y")
        self.form = ttk.Frame(canvas)
        canvas.create_window((0, 0), window=self.form, anchor="nw")
        self.form.bind("<Configure>", lambda e: canvas.configure(scrollregion=canvas.bbox("all")))
        self.canvas = canvas

        self._build_form()

        # 底部导航
        bottom = ttk.Frame(right)
        bottom.pack(fill="x", padx=8, pady=6)
        ttk.Button(bottom, text="⏮ 首张", command=lambda: self.goto(0)).pack(side="left")
        ttk.Button(bottom, text="◀ 上一张", command=self.prev).pack(side="left", padx=2)
        ttk.Button(bottom, text="下一张 ▶", command=self.next).pack(side="left", padx=2)
        ttk.Button(bottom, text="末张 ⏭", command=lambda: self.goto(len(self.files) - 1)).pack(side="left")
        ttk.Label(bottom, text="跳转:").pack(side="left", padx=(14, 2))
        self.jump_var = tk.StringVar()
        e = ttk.Entry(bottom, textvariable=self.jump_var, width=5)
        e.pack(side="left")
        e.bind("<Return>", lambda ev: self.jump())
        self.pos_label = ttk.Label(bottom, text="")
        self.pos_label.pack(side="left", padx=10)

        ttk.Button(bottom, text="💾 保存当前", command=self.save).pack(side="right", padx=2)
        ttk.Button(bottom, text="🔤 重命名文件", command=self.rename_file).pack(side="right", padx=2)
        ttk.Button(bottom, text="📤 导出 TS", command=self.export_ts).pack(side="right", padx=2)

    def _build_form(self):
        """构建表单字段（对应 CardDef）"""
        self.vars = {}
        # (label, key, widget_type, options)
        fields = [
            ("文件名(id)", "filename", "entry", None),
            ("中文卡名", "name", "entry", None),
            ("类型 kind", "kind", "combo", KINDS),
            ("费用 cost", "cost", "entry", None),
            ("属性 aspect", "aspect", "combo", ASPECTS),
            ("攻击 attack", "attack", "entry", None),
            ("化解 thwart", "thwart", "entry", None),
            ("防御 defense", "defense", "entry", None),
            ("生命 hp", "hp", "entry", None),
            ("恢复 recover", "recover", "entry", None),
            ("手牌上限 handSize", "handSize", "entry", None),
            ("密谋阈值 schemeValue", "schemeValue", "entry", None),
            ("基础密谋 scheme", "scheme", "entry", None),
            ("特性 traits", "traits", "entry", None),
            ("所属卡集 set", "set", "entry", None),
            ("资源类型 resource", "resource", "combo", ["", *RESOURCE_TYPES]),
            ("资源数量 resourceCount", "resourceCount", "entry", None),
        ]
        for row, (label, key, wtype, opts) in enumerate(fields):
            ttk.Label(self.form, text=label, width=16).grid(
                row=row, column=0, sticky="e", padx=4, pady=3)
            var = tk.StringVar()
            self.vars[key] = var
            if wtype == "combo":
                w = ttk.Combobox(self.form, textvariable=var, values=opts or [], width=30)
            else:
                w = ttk.Entry(self.form, textvariable=var, width=32)
            w.grid(row=row, column=1, sticky="w", padx=4, pady=3)
        # 劲敌 nemesis（复选框）
        r = len(fields)
        ttk.Label(self.form, text="劲敌 nemesis", width=16).grid(
            row=r, column=0, sticky="e", padx=4, pady=3)
        self.nemesis_var = tk.BooleanVar()
        ttk.Checkbutton(self.form, variable=self.nemesis_var).grid(
            row=r, column=1, sticky="w", padx=4, pady=3)
        # 正文 text（多行）
        r += 1
        ttk.Label(self.form, text="卡面正文 text", width=16).grid(
            row=r, column=0, sticky="ne", padx=4, pady=3)
        self.text_widget = tk.Text(self.form, width=34, height=9, bg="#242528",
                                   fg="#e8e6e1", insertbackground="#e8e6e1",
                                   font=("Microsoft YaHei", 10), wrap="word")
        self.text_widget.grid(row=r, column=1, sticky="w", padx=4, pady=3)

    def _build_bindings(self):
        self.bind("<Left>", lambda e: self.prev())
        self.bind("<Right>", lambda e: self.next())
        self.bind("<Control-s>", lambda e: self.save())

    # ---------------- 导航 ----------------
    def prev(self):
        self.goto(self.idx - 1)

    def next(self):
        self.goto(self.idx + 1)

    def jump(self):
        try:
            n = int(self.jump_var.get()) - 1
            self.goto(n)
        except ValueError:
            pass

    def goto(self, idx):
        idx = max(0, min(len(self.files) - 1, idx))
        self.idx = idx
        self._show_current()

    # ---------------- 显示 ----------------
    def _show_current(self):
        fname = self.files[self.idx]
        self._cur_file = fname
        path = os.path.join(CARD_DIR, fname)
        # 图片
        try:
            img = Image.open(path)
            img.thumbnail((470, 650))
            self._photo = ImageTk.PhotoImage(img)
            self.img_label.configure(image=self._photo)
        except Exception as e:
            self.img_label.configure(image="", text=f"图片加载失败\n{e}")
        self.img_name.configure(text=fname)
        self.pos_label.configure(text=f"{self.idx + 1} / {len(self.files)}")
        self.jump_var.set(str(self.idx + 1))
        # 数据填充
        card_id = fname.replace(".webp", "")
        d = self.data.get(card_id, empty_card())
        for k, var in self.vars.items():
            if k == "filename":
                var.set(card_id)
            else:
                var.set(str(d.get(k, "")))
        self.nemesis_var.set(bool(d.get("nemesis", False)))
        self.text_widget.delete("1.0", "end")
        self.text_widget.insert("1.0", d.get("text", ""))
        self._card_id = card_id

    # ---------------- 读取表单 ----------------
    def _collect(self):
        d = {}
        for k, var in self.vars.items():
            v = var.get().strip()
            if k == "filename":
                continue
            d[k] = v
        d["nemesis"] = self.nemesis_var.get()
        d["text"] = self.text_widget.get("1.0", "end").strip()
        return d

    # ---------------- 操作 ----------------
    def apply_named(self):
        """从命名对照表选中项预填 name/kind/set"""
        sel = self.search_var.get()
        if not sel:
            return
        fname = sel.split(" (")[-1].rstrip(")")
        info = self.named.get(fname)
        if not info:
            return
        self.vars["name"].set(info["cn"])
        self.vars["set"].set(info["set"])
        kind = kind_from_type(info["type"])
        if kind:
            self.vars["kind"].set(kind)

    def save(self):
        d = self._collect()
        card_id = self._card_id
        self.data[card_id] = d
        self._save_data()
        # 标记
        self.pos_label.configure(text=f"{self.idx + 1} / {len(self.files)} ✓")

    def rename_file(self):
        """把当前文件重命名为表单里填写的文件名"""
        new_id = self.vars["filename"].get().strip()
        if not new_id:
            messagebox.showwarning("提示", "文件名不能为空")
            return
        old_id = self._card_id
        if new_id == old_id:
            messagebox.showinfo("提示", "文件名未变化")
            return
        old_path = os.path.join(CARD_DIR, old_id + ".webp")
        new_path = os.path.join(CARD_DIR, new_id + ".webp")
        if os.path.exists(new_path):
            messagebox.showerror("错误", f"目标已存在：{new_id}.webp")
            return
        os.rename(old_path, new_path)
        # 更新列表
        self.files[self.idx] = new_id + ".webp"
        self.files = sorted(self.files)
        self._card_id = new_id
        # 迁移数据
        if old_id in self.data:
            self.data[new_id] = self.data.pop(old_id)
        self._save_data()
        self.idx = self.files.index(new_id + ".webp")
        messagebox.showinfo("成功", f"已重命名为 {new_id}.webp")

    def export_ts(self):
        """导出为 TypeScript 数据文件"""
        if not messagebox.askyesno("导出", "导出为 cards.ts？将覆盖现有文件。"):
            return
        self._save_data()
        # 生成数组
        lines = []
        lines.append("/**")
        lines.append(" * 《漫威群英传》核心包卡牌数据")
        lines.append(" * 由 card_editor.py 导出，数据经人工逐张校对。")
        lines.append(" */")
        lines.append("")
        lines.append('import type { CardDef } from "../game/types";')
        lines.append("")
        lines.append("export const CARDS: CardDef[] = [")
        for fname in self.files:
            cid = fname.replace(".webp", "")
            d = self.data.get(cid)
            if not d:
                continue
            obj = self._ts_entry(cid, d)
            if obj:
                lines.append("    " + obj + ",")
        lines.append("];")
        lines.append("")
        lines.append("export const findCard = (id: string): CardDef | null =>")
        lines.append("    CARDS.find((card) => card.id === id) ?? null;")
        lines.append("")
        lines.append("export const cardImage = (id: string) => `/marvel/cards/${id}.webp`;")
        lines.append("")
        content = "\n".join(lines)
        with open(EXPORT_TS, "w", encoding="utf-8") as f:
            f.write(content)
        messagebox.showinfo("成功", f"已导出 {len(self.files)} 张卡到\n{EXPORT_TS}")

    def _ts_entry(self, cid, d):
        """生成单张卡 CardDef 的 TS 对象字面量"""
        def num(k):
            v = d.get(k, "")
            if v == "" or v is None:
                return None
            try:
                return int(float(v))
            except (ValueError, TypeError):
                return None

        def s(k):
            v = d.get(k, "")
            return str(v).strip() if v else ""

        parts = [f'id: "{cid}"', f'name: "{self._js(s("name"))}"']
        kind = s("kind") or s("kind")
        if kind:
            parts.append(f'kind: "{kind}"')
        # 数值字段
        for k in ["cost", "attack", "thwart", "defense", "hp", "recover",
                  "handSize", "schemeValue", "scheme", "resourceCount"]:
            n = num(k)
            if n is not None:
                parts.append(f"{k}: {n}")
        aspect = s("aspect")
        if aspect:
            parts.append(f'aspect: "{aspect}"')
        traits = [t.strip() for t in s("traits").replace("，", ",").split(",") if t.strip()]
        if traits:
            parts.append(f'traits: [{", ".join(self._js(t) for t in traits)}]')
        resource = s("resource")
        if resource:
            parts.append(f'resource: "{resource}"')
        st = s("set")
        if st:
            parts.append(f'set: "{st}"')
        if d.get("nemesis"):
            parts.append("nemesis: true")
        text = self.text_widget.get("1.0", "end").strip() or s("text")
        if text:
            parts.append(f'text: "{self._js(text)}"')
        return "{" + ", ".join(parts) + "}"

    def _js(self, s):
        """转义 TS 字符串"""
        return s.replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\n")


# ----------------------------------------------------------------------------
if __name__ == "__main__":
    # 简单自检模式：python card_editor.py --check
    if "--check" in sys.argv:
        print("named table entries:", len(load_named_table()))
        print("card files:", len([f for f in os.listdir(CARD_DIR) if f.endswith('.webp')]))
        print("OK")
        sys.exit(0)
    app = CardEditor()
    app.mainloop()
