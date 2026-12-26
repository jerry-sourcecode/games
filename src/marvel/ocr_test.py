#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""对单张卡做 OCR 测试，输出区域文本"""
import sys
from PIL import Image
from rapidocr_onnxruntime import RapidOCR

ocr = RapidOCR()

path = sys.argv[1] if len(sys.argv) > 1 else \
    r"E:\code\front\Vue\games\public\marvel\cards\core-event-haymaker.webp"

im = Image.open(path).convert("RGB")
W, H = im.size

regions = {
    "top": (0, 0, W, 90),            # 卡名条 + 费用 + 类型标签
    "left_nums": (0, 90, 110, 420),  # 左侧化解/攻击/防御徽记
    "bottom": (0, 400, W, H),        # 正文框 + 右下角集合编号
    "right_nums": (560, 80, W, 200),
}

for name, box in regions.items():
    crop = im.crop(box)
    # 放大提高识别率
    crop = crop.resize((crop.width * 2, crop.height * 2), Image.LANCZOS)
    result, _ = ocr(crop)
    print(f"\n===== {name} {box} =====")
    if result:
        for item in result:
            txt = item[1].strip()
            print(f"  {txt}")
    else:
        print("  (空)")
