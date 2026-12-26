#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""把 public/marvel/cards 下的卡图拼接成带文件名的网格图，便于批量校对。"""
import os, sys, math
from PIL import Image, ImageDraw, ImageFont

CARDS_DIR = r"E:\code\front\Vue\games\public\marvel\cards"
OUT_DIR = r"E:\code\front\Vue\games\.marvel-grid"
os.makedirs(OUT_DIR, exist_ok=True)

files = sorted(f for f in os.listdir(CARDS_DIR) if f.endswith(".webp"))
print("total", len(files))

# 每批 12 张（3x4），缩小到适合阅读
PER_BATCH = 12
COLS = 3
ROWS = 4
CELL_W = 300
CELL_H = 420
LABEL_H = 22
PAD = 4

def load(fname):
    img = Image.open(os.path.join(CARDS_DIR, fname)).convert("RGB")
    # 缩放到适应单元格
    img.thumbnail((CELL_W - 2*PAD, CELL_H - 2*PAD))
    return img

# 尝试中文字体
font = None
for fp in [
    r"C:\Windows\Fonts\msyh.ttc",
    r"C:\Windows\Fonts\msyhbd.ttc",
    r"C:\Windows\Fonts\simhei.ttf",
]:
    try:
        font = ImageFont.truetype(fp, 14)
        break
    except Exception:
        continue

batches = [files[i:i+PER_BATCH] for i in range(0, len(files), PER_BATCH)]
for bi, batch in enumerate(batches):
    W = COLS * CELL_W + PAD
    H = ROWS * (CELL_H + LABEL_H) + PAD
    canvas = Image.new("RGB", (W, H), (20, 20, 24))
    draw = ImageDraw.Draw(canvas)
    for idx, fname in enumerate(batch):
        r, c = divmod(idx, COLS)
        x = PAD + c * CELL_W
        y = PAD + r * (CELL_H + LABEL_H)
        img = load(fname)
        canvas.paste(img, (x + (CELL_W - img.width)//2, y + (CELL_H - img.height)//2))
        # 文件名标注
        label = fname[:-5]  # 去 .webp
        draw.text((x + 2, y + CELL_H + 2), label, fill=(255, 230, 150), font=font)
    out = os.path.join(OUT_DIR, f"grid_{bi:02d}.png")
    canvas.save(out)
    print("saved", out)

print("done, batches:", len(batches))
