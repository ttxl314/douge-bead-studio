# SPDX-License-Identifier: MIT
"""生成豆格内置示例图：像素橘猫、像素郁金香、落日山海。
所有示例为项目原创绘制（CC0），可随应用自由分发。
运行：python scripts/make-samples.py
"""
from __future__ import annotations

import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "assets" / "samples"
OUT.mkdir(parents=True, exist_ok=True)


def _hex(c: str) -> tuple[int, int, int]:
    c = c.lstrip("#")
    return int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16)


# --------------------------------------------------------------------------- cat
def make_cat(size: int = 29, scale: int = 16) -> None:
    """29×29 像素橘猫头像（透明底）。"""
    S = size
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    K = _hex("#3A2A21")      # 深棕描边
    O = _hex("#EA8D3A")      # 橘色
    D = _hex("#C36A24")      # 深橘条纹
    L = _hex("#F5B45E")      # 浅橘高光
    W = _hex("#FFF3DC")      # 奶油白
    C = _hex("#F2D9B2")      # 奶油阴影
    P = _hex("#F2A09E")      # 粉色
    G = _hex("#86A95A")      # 绿眼
    E = _hex("#2B211B")      # 眼睛深色
    H = _hex("#FFFDF6")      # 高光
    M = _hex("#6E432B")      # 嘴/胡须
    T = _hex("#2F7A68")      # 项圈
    Y = _hex("#F2C14E")      # 铃铛
    Td = _hex("#215B4E")     # 项圈暗部

    # 耳朵（先画，后被头部覆盖耳根）
    left_ear = [(3, 11), (5, 0), (12, 7)]
    right_ear = [(28 - x, y) for x, y in left_ear]
    for poly in (left_ear, right_ear):
        d.polygon(poly, fill=K)
    d.polygon([(5, 9), (6, 4), (10, 7)], fill=P)
    d.polygon([(28 - 5, 9), (28 - 6, 4), (28 - 10, 7)], fill=P)
    # 耳内边缘一点橘色
    d.polygon([(3, 10), (5, 2), (6, 5), (6, 9)], fill=O)
    d.polygon([(28 - 3, 10), (28 - 5, 2), (28 - 6, 5), (28 - 6, 9)], fill=O)

    # 头部：外圈描边 + 填充
    d.ellipse((2, 6, 26, 26), fill=K)
    d.ellipse((3, 7, 25, 25), fill=O)
    # 左下阴影 / 左上高光
    d.arc((4, 9, 24, 24), 100, 170, fill=L, width=1)
    d.arc((6, 14, 25, 26), 20, 100, fill=D, width=1)

    # 额头条纹
    d.polygon([(13, 7), (16, 7), (16, 10), (14, 12), (13, 10)], fill=D)
    d.polygon([(9, 8), (12, 8), (12, 10), (10, 11), (9, 10)], fill=D)
    d.polygon([(19, 8), (16, 8), (16, 10), (18, 11), (19, 10)], fill=D)
    d.line([(11, 12), (11, 13)], fill=D)
    d.line([(18, 12), (18, 13)], fill=D)

    # 脸颊条纹
    d.line([(4, 15), (6, 16)], fill=D)
    d.line([(4, 18), (6, 18)], fill=D)
    d.line([(24, 15), (22, 16)], fill=D)
    d.line([(24, 18), (22, 18)], fill=D)

    # 腮红
    d.ellipse((5, 18, 8, 21), fill=P)
    d.ellipse((21, 18, 24, 21), fill=P)

    # 眼睛：外描边 + 深色眼 + 绿色虹膜 + 瞳孔 + 高光
    for ex in (10, 18):
        d.ellipse((ex - 3, 11, ex + 3, 18), fill=K)
        d.ellipse((ex - 2, 12, ex + 2, 17), fill=E)
        d.ellipse((ex - 2, 14, ex + 2, 17), fill=G)
        d.ellipse((ex - 1, 14, ex, 16), fill=E)
        d.rectangle((ex - 2, 12, ex - 1, 13), fill=H)
        d.point((ex + 1, 13), fill=H)

    # 口鼻：奶油白
    d.ellipse((6, 18, 16, 25), fill=W)
    d.ellipse((13, 18, 23, 25), fill=W)
    d.ellipse((8, 22, 21, 26), fill=C)
    d.ellipse((8, 18, 21, 24), fill=W)

    # 鼻子
    d.polygon([(13, 19), (16, 19), (14, 21)], fill=P)
    d.line([(13, 19), (16, 19)], fill=K)
    d.point((14, 21), fill=K)

    # 嘴
    d.line([(14, 21), (14, 23)], fill=M)
    d.line([(14, 23), (12, 24)], fill=M)
    d.line([(14, 23), (16, 24)], fill=M)
    d.line([(12, 24), (11, 23)], fill=M)
    d.line([(16, 24), (17, 23)], fill=M)

    # 胡须
    for dy, x0, x1 in ((17, 0, 4), (20, 0, 4), (22, 1, 4)):
        d.line([(x0, dy), (x1, dy)], fill=M)
        d.line([(28 - x0, dy), (28 - x1, dy)], fill=M)

    # 项圈 + 铃铛
    d.rounded_rectangle((5, 22, 23, 26), radius=2, fill=K)
    d.rounded_rectangle((6, 23, 22, 25), radius=1, fill=T)
    d.line([(7, 25), (21, 25)], fill=Td)
    d.ellipse((11, 23, 17, 28), fill=K)
    d.ellipse((12, 24, 16, 27), fill=Y)
    d.point((13, 25), fill=H)
    d.line([(14, 26), (14, 27)], fill=M)

    # 用最近邻放大，保持像素硬边
    img = img.resize((S * scale, S * scale), Image.Resampling.NEAREST)
    img.save(OUT / "cat.png")
    print("saved cat.png", img.size)


# -------------------------------------------------------------------------- tulip
def make_tulip(size: int = 14, scale: int = 28) -> None:
    """14×14 像素郁金香（透明底），用于 14×14 小板演示。"""
    art = [
        "..............",
        ".....KKKK.....",
        "....KRRRRK....",
        "...KRRRRRRK...",
        "...KRPRRRRK...",
        "...KRRPRRRK...",
        "....KRRRRK....",
        ".....KGGK.....",
        "......GG......",
        "..KK..GG..KK..",
        ".KGGK.GG.KGGK.",
        ".KGGGKGGKGGGK.",
        "..KGGKGGKGGK..",
        "...KK.KK.KK...",
    ]
    pal = {
        ".": (0, 0, 0, 0),
        "K": _hex("#4C2A31") + (255,),
        "R": _hex("#E9687E") + (255,),
        "P": _hex("#F8B7C2") + (255,),
        "G": _hex("#4F8F5B") + (255,),
        "L": _hex("#8FBF7A") + (255,),
    }
    # 加一点浅绿高光
    for r, row in enumerate(art):
        for c, ch in enumerate(row):
            if ch == "G" and (c + r) % 6 == 0:
                art[r] = row[:c] + "L" + row[c + 1 :]
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    px = img.load()
    assert len(art) == size, len(art)
    for r, row in enumerate(art):
        assert len(row) == size, (r, len(row))
        for c, ch in enumerate(row):
            px[c, r] = pal[ch]
    img = img.resize((size * scale, size * scale), Image.Resampling.NEAREST)
    img.save(OUT / "tulip.png")
    print("saved tulip.png", img.size)


# ------------------------------------------------------------------------- sunset
def _lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def _gradient_stops(stops, t):
    for i in range(len(stops) - 1):
        p0, c0 = stops[i]
        p1, c1 = stops[i + 1]
        if p0 <= t <= p1:
            local = (t - p0) / max(1e-9, p1 - p0)
            return _lerp(c0, c1, local)
    return stops[-1][1]


def make_sunset(W: int = 1200, H: int = 800, seed: int = 7) -> None:
    random.seed(seed)
    img = Image.new("RGB", (W, H))
    px = img.load()
    horizon = int(H * 0.56)

    sky_stops = [
        (0.0, _hex("#F8EAD2")),
        (0.28, _hex("#F8CFA0")),
        (0.56, _hex("#F39A6D")),
        (0.82, _hex("#E7694D")),
        (1.0, _hex("#D9553F")),
    ]
    for y in range(horizon):
        t = y / max(1, horizon - 1)
        c = _gradient_stops(sky_stops, t)
        for x in range(W):
            px[x, y] = c

    # 太阳光晕与太阳
    sun_x, sun_y = int(W * 0.67), int(H * 0.37)
    sun_r = int(W * 0.105)
    for y in range(max(0, sun_y - sun_r * 3), min(horizon, sun_y + sun_r * 2)):
        for x in range(max(0, sun_x - sun_r * 3), min(W, sun_x + sun_r * 3)):
            dist = math.hypot(x - sun_x, y - sun_y)
            if dist < sun_r * 2.8:
                glow = max(0.0, 1 - dist / (sun_r * 2.8)) ** 1.8
                base = px[x, y]
                px[x, y] = _lerp(base, _hex("#FFE9B0"), glow * 0.55)
    sun = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sun)
    for i in range(sun_r, 0, -1):
        a = 255
        sd.ellipse((sun_x - i, sun_y - i, sun_x + i, sun_y + i), fill=_hex("#FFE7A8") + (a,))
    img.paste(sun, (0, 0), sun)
    # 太阳下缘被远山遮住，后面绘制山

    # 远山：三层剪影
    def ridge(base_y, amp, color, seed_shift=0, step=26):
        rnd = random.Random(seed + seed_shift)
        pts = [(0, H)]
        ys = []
        for x in range(0, W + step, step):
            n = (
                math.sin((x / W) * 5.2 + seed_shift) * amp * 0.55
                + math.sin((x / W) * 11.7 + 1.3 + seed_shift) * amp * 0.28
                + rnd.uniform(-amp * 0.12, amp * 0.12)
            )
            ys.append((x, int(base_y + n)))
        pts += ys
        pts += [(W, H)]
        return pts, ys

    # 最远山
    far_pts, _ = ridge(horizon - 30, 72, None, 1.2)
    d = ImageDraw.Draw(img)
    d.polygon(far_pts, fill=_hex("#CB7C6D"))
    # 中景山
    mid_pts, _ = ridge(horizon - 8, 56, None, 3.1)
    d.polygon(mid_pts, fill=_hex("#9A5E63"))
    # 近景山/岸
    near_pts, _ = ridge(horizon + 22, 42, None, 5.4)
    d.polygon(near_pts, fill=_hex("#4C5B5B"))

    # 水面
    water_stops = [
        (0.0, _hex("#E98661")),
        (0.45, _hex("#C57A6D")),
        (0.8, _hex("#6F8588")),
        (1.0, _hex("#3F5B5E")),
    ]
    for y in range(horizon, H):
        t = (y - horizon) / max(1, H - horizon - 1)
        c = _gradient_stops(water_stops, t)
        for x in range(W):
            px[x, y] = c
    # 水面波光：太阳倒影
    wave = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    wd = ImageDraw.Draw(wave)
    rnd = random.Random(seed + 11)
    for i in range(70):
        yy = horizon + 8 + int((H - horizon - 12) * (i / 70) ** 1.35)
        width = int(26 + 120 * (i / 70))
        cx = sun_x + rnd.randint(-24, 24)
        alpha = int(120 * (1 - i / 88))
        col = _hex("#FFD58A") if i < 46 else _hex("#F8C7A0")
        wd.rounded_rectangle((cx - width // 2, yy, cx + width // 2, yy + 3), radius=2, fill=col + (alpha,))
    # 细碎水面波纹
    for i in range(120):
        yy = horizon + rnd.randint(2, H - horizon - 4)
        x0 = rnd.randint(0, W - 80)
        w = rnd.randint(20, 90)
        alpha = rnd.randint(25, 70)
        col = _hex("#FFF2DC") if rnd.random() < 0.6 else _hex("#2F4E51")
        wd.rounded_rectangle((x0, yy, x0 + w, yy + 1), radius=1, fill=col + (alpha,))
    img.paste(wave, (0, 0), wave)

    # 前景岸线剪影
    shore = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    shd = ImageDraw.Draw(shore)
    shd.polygon(
        [(0, H), (0, int(H * 0.84)), (int(W * 0.14), int(H * 0.80)), (int(W * 0.27), int(H * 0.86)),
         (int(W * 0.42), int(H * 0.90)), (int(W * 0.56), int(H * 0.96)), (int(W * 0.7), H)],
        fill=_hex("#263F3F") + (255,),
    )
    shd.polygon(
        [(W, H), (W, int(H * 0.80)), (int(W * 0.9), int(H * 0.83)), (int(W * 0.8), int(H * 0.90)),
         (int(W * 0.72), int(H * 0.96)), (int(W * 0.66), H)],
        fill=_hex("#2C4746") + (255,),
    )
    img.paste(shore, (0, 0), shore)

    # 小船剪影与倒影
    boat = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    bd = ImageDraw.Draw(boat)
    bx, by = int(W * 0.335), int(H * 0.615)
    bd.polygon([(bx - 24, by), (bx + 30, by), (bx + 18, by + 10), (bx - 14, by + 10)], fill=_hex("#2B3433") + (255,))
    bd.line([(bx + 2, by), (bx + 2, by - 38)], fill=_hex("#2B3433") + (255,), width=2)
    bd.polygon([(bx + 2, by - 36), (bx + 26, by - 8), (bx + 2, by - 8)], fill=_hex("#3A4543") + (255,))
    bd.polygon([(bx + 2, by - 30), (bx - 18, by - 8), (bx + 2, by - 8)], fill=_hex("#4B5653") + (255,))
    # 倒影
    for k in range(1, 6):
        bd.line([(bx - 20 + k * 3, by + 10 + k * 5), (bx + 22 - k * 2, by + 10 + k * 5)], fill=_hex("#2B3433") + (90 - k * 12,), width=2)
    img.paste(boat, (0, 0), boat)

    # 飞鸟
    birds = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    bd2 = ImageDraw.Draw(birds)
    for (bx, by, s) in [(820, 190, 10), (875, 155, 7), (910, 220, 6), (250, 170, 8), (300, 140, 6)]:
        bd2.arc((bx - s, by - s // 2, bx, by + s // 2), 200, 340, fill=_hex("#4A3630") + (230,), width=2)
        bd2.arc((bx, by - s // 2, bx + s, by + s // 2), 200, 340, fill=_hex("#4A3630") + (230,), width=2)
    img.paste(birds, (0, 0), birds)

    # 轻微颗粒，避免渐变色带并模拟插画质感
    import numpy as np

    arr = np.asarray(img).astype(np.float32)
    rng = np.random.default_rng(seed)
    grain = rng.normal(0.0, 3.2, size=(H, W, 1)).astype(np.float32)
    arr = np.clip(arr + grain, 0, 255).astype(np.uint8)
    img = Image.fromarray(arr, "RGB")

    img.save(OUT / "sunset.jpg", quality=89, optimize=True)
    print("saved sunset.jpg", img.size)


if __name__ == "__main__":
    make_cat()
    make_tulip()
    make_sunset()
