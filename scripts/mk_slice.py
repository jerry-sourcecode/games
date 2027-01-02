"""从 G:/PnP/Images/Images 切出《MK》第一轮素材到 public/mk。"""
from __future__ import annotations

import json
from pathlib import Path
from PIL import Image

SRC = Path(r"G:\PnP\Images\Images")
OUT = Path(r"E:\code\front\Vue\games\public\mk")

# 由 mk2 盘点得到的固定文件名（源目录按 Steam UGC 文件名命名）
ARTIFACT_SHEET = "httpcloud3steamusercontentcomugc799864653447514752FD09F07E1C412EE91604D22C596BFB1449712234.jpg"
SKILL_SHEET = "httpcloud3steamusercontentcomugc799864653447523674EA614B51A5DEE1129FBDCD70085326359DD6CEA8.jpg"


def save_jpg(im: Image.Image, dest: Path, size: tuple[int, int], quality: int = 85) -> None:
    im = im.convert("RGBA")
    bg = Image.new("RGB", im.size, (245, 238, 222))
    bg.paste(im, mask=im.split()[3])
    bg.thumbnail(size, Image.Resampling.LANCZOS)
    dest.parent.mkdir(parents=True, exist_ok=True)
    bg.save(dest, quality=quality, optimize=True)


def main() -> None:
    manifest: dict[str, list[str]] = {"heroes": [], "artifacts": [], "skills": [], "tokens": [], "maps": [], "terrain": [], "cards": [], "tactics": []}

    # 1. 英雄肖像 431x708
    all_files = sorted(f.name for f in SRC.iterdir() if f.is_file())
    hero_by_prefix = [n for n in all_files if n.startswith("httpcloud3steamusercontentcomugc4181190045") and n.lower().endswith(".jpg")]
    # 按尺寸 431x708 精确定位
    hero_exact: list[str] = []
    for n in all_files:
        with Image.open(SRC / n) as im:
            if im.size == (431, 708):
                hero_exact.append(n)
    hero_exact.sort()
    assert len(hero_exact) == 9, f"expected 9 heroes, got {len(hero_exact)}"
    for i, n in enumerate(hero_exact, 1):
        with Image.open(SRC / n) as im:
            save_jpg(im, OUT / "heroes" / f"hero-{i:02d}.jpg", (360, 592))
            manifest["heroes"].append(f"heroes/hero-{i:02d}.jpg")
    print("heroes", hero_exact)

    # 2. 中文神器 5x5 = 25
    with Image.open(SRC / ARTIFACT_SHEET) as im:
        w, h = im.size
        for r in range(5):
            for c in range(5):
                idx = r * 5 + c + 1
                box = (round(c * w / 5), round(r * h / 5), round((c + 1) * w / 5), round((r + 1) * h / 5))
                save_jpg(im.crop(box), OUT / "artifacts" / f"art-{idx:02d}.jpg", (380, 530))
                manifest["artifacts"].append(f"artifacts/art-{idx:02d}.jpg")

    # 3. 中文技能 8x6 = 48，最后一行仅前 4 张有效（后 3 空 + 1 封面）
    with Image.open(SRC / SKILL_SHEET) as im:
        w, h = im.size
        idx = 0
        for r in range(6):
            for c in range(8):
                if r == 5 and c >= 4:
                    continue
                idx += 1
                box = (round(c * w / 8), round(r * h / 6), round((c + 1) * w / 8), round((r + 1) * h / 6))
                save_jpg(im.crop(box), OUT / "skills" / f"skill-{idx:02d}.jpg", (340, 474))
                manifest["skills"].append(f"skills/skill-{idx:02d}.jpg")

    # 4. 圆形 token 512x512
    tok_files = []
    for n in all_files:
        with Image.open(SRC / n) as im:
            if im.size == (512, 512):
                tok_files.append(n)
    for i, n in enumerate(tok_files):
        with Image.open(SRC / n) as im:
            save_jpg(im, OUT / "tokens" / f"tok-{i:03d}.jpg", (256, 256), quality=82)
            manifest["tokens"].append(f"tokens/tok-{i:03d}.jpg")

    # 5. 地图板块 4096x1700
    map_files = []
    for n in all_files:
        with Image.open(SRC / n) as im:
            if im.size == (4096, 1700):
                map_files.append(n)
    for i, n in enumerate(sorted(map_files), 1):
        with Image.open(SRC / n) as im:
            save_jpg(im, OUT / "maps" / f"map-{i:02d}.jpg", (1200, 498), quality=80)
            manifest["maps"].append(f"maps/map-{i:02d}.jpg")

    # 6. 地形纹理：从 1024x1024 前 8 张取中心局部
    sq_files = []
    for n in all_files:
        with Image.open(SRC / n) as im:
            if im.size == (1024, 1024):
                sq_files.append(n)
    for i, n in enumerate(sorted(sq_files)[:8], 1):
        with Image.open(SRC / n) as im:
            crop = im.crop((350, 350, 674, 674))
            save_jpg(crop, OUT / "terrain" / f"terrain-{i:02d}.jpg", (200, 200), quality=80)
            manifest["terrain"].append(f"terrain/terrain-{i:02d}.jpg")

    # 7. 中文基础行动牌 7x4 = 28（原画卡面）
    CARD_SHEET = "httpcloud3steamusercontentcomugc799864653447512356A8EF963C0CFF6F82FB4C45F1F1993062FA14301E.jpg"
    with Image.open(SRC / CARD_SHEET) as im:
        w, h = im.size
        idx = 0
        for r in range(4):
            for c in range(7):
                idx += 1
                box = (round(c * w / 7), round(r * h / 4), round((c + 1) * w / 7), round((r + 1) * h / 4))
                save_jpg(im.crop(box), OUT / "cards" / f"card-{idx:02d}.jpg", (360, 504), quality=86)
                manifest["cards"].append(f"cards/card-{idx:02d}.jpg")

    # 8. 中文战术牌 3x2 x2：IMG026 白昼（金背）、IMG025 黑夜（紫背）
    TACTIC_SHEETS = [
        ("httpcloud3steamusercontentcomugc79986465344752273430228930116E89604E1BF563D7DE8AB6456779DD.jpg", "day"),
        ("httpcloud3steamusercontentcomugc799864653447521865BD1BFBE3B4BD1ADBC1805B90E69C4BB4C0F80F1B.jpg", "night"),
    ]
    for sheet, side in TACTIC_SHEETS:
        with Image.open(SRC / sheet) as im:
            w, h = im.size
            for r in range(2):
                for c in range(3):
                    idx = r * 3 + c + 1
                    box = (round(c * w / 3), round(r * h / 2), round((c + 1) * w / 3), round((r + 1) * h / 2))
                    save_jpg(im.crop(box), OUT / "tactics" / f"tactic-{side}-{idx}.jpg", (360, 504), quality=86)
                    manifest["tactics"].append(f"tactics/tactic-{side}-{idx}.jpg")

    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    for k, v in manifest.items():
        print(k, len(v))


if __name__ == "__main__":
    main()
