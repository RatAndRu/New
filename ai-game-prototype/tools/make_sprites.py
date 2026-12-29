"""Procedural pixel-art sprites and animation sheets (Pillow only).

Outputs PNG spritesheets + a JSON atlas to assets/sprites.
Every sprite is 32x32 unless noted; animations are horizontal strips.
"""
import json
import os
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(__file__), "..", "assets", "sprites")
S = 32
PAL = {
    "k": (20, 16, 32, 255),      # outline
    "skin": (242, 196, 150, 255),
    "hair": (96, 52, 28, 255),
    "coat": (48, 110, 190, 255),
    "coatd": (32, 74, 136, 255),
    "boot": (60, 40, 30, 255),
    "gold": (255, 206, 60, 255),
    "goldd": (196, 130, 30, 255),
    "slime": (96, 210, 120, 255),
    "slimed": (50, 150, 84, 255),
    "white": (255, 255, 255, 255),
    "eye": (30, 30, 40, 255),
    "grass": (92, 178, 80, 255),
    "dirt": (130, 88, 52, 255),
    "dirtd": (92, 60, 36, 255),
    "stone": (120, 124, 140, 255),
    "stoned": (84, 88, 104, 255),
    "robe": (150, 60, 170, 255),
    "robed": (104, 36, 128, 255),
    "beard": (230, 230, 230, 255),
}


def px(img, x, y, c):
    if 0 <= x < img.width and 0 <= y < img.height:
        img.putpixel((x, y), PAL[c] if isinstance(c, str) else c)


def rect(img, x0, y0, x1, y1, c):
    for y in range(y0, y1):
        for x in range(x0, x1):
            px(img, x, y, c)


def player_frame(frame):
    """frame: 'idle', or walk 0..3."""
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    bob = 0 if frame in ("idle", 0, 2) else -1
    legs = {"idle": (0, 0), 0: (-2, 2), 1: (-1, 1), 2: (2, -2), 3: (1, -1)}[frame]
    # head
    rect(im, 11, 4 + bob, 21, 14 + bob, "k")
    rect(im, 12, 5 + bob, 20, 13 + bob, "skin")
    rect(im, 11, 4 + bob, 21, 8 + bob, "hair")
    px(im, 14, 10 + bob, "eye"); px(im, 18, 10 + bob, "eye")
    # body (coat)
    rect(im, 10, 14 + bob, 22, 22 + bob, "k")
    rect(im, 11, 15 + bob, 21, 21 + bob, "coat")
    rect(im, 11, 19 + bob, 21, 21 + bob, "coatd")
    px(im, 16, 15 + bob, "gold")
    # arms swing opposite to legs
    a = -legs[0]
    rect(im, 8, 15 + bob + (a // 2), 10, 20 + bob + (a // 2), "k")
    rect(im, 22, 15 + bob - (a // 2), 24, 20 + bob - (a // 2), "k")
    # legs and boots
    lx, rx = 12 + legs[0], 17 + legs[1]
    rect(im, lx, 22, lx + 3, 27, "k"); rect(im, lx + 1, 22, lx + 2, 26, "coatd")
    rect(im, rx, 22, rx + 3, 27, "k"); rect(im, rx + 1, 22, rx + 2, 26, "coatd")
    rect(im, lx - 1, 27, lx + 3, 29, "boot")
    rect(im, rx - 1, 27, rx + 3, 29, "boot")
    return im


def slime_frame(frame):
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    squash = frame  # 0 = normal, 1 = squashed
    top = 12 + squash * 3
    rect(im, 6, top, 26, 28, "k")
    rect(im, 7, top + 1, 25, 27, "slime")
    rect(im, 8, top + 2, 12, top + 5, "white")
    rect(im, 8, top + 8, 25, 27, "slimed")
    px(im, 13, top + 5, "eye"); px(im, 19, top + 5, "eye")
    return im


def coin_frame(frame):
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    w = [12, 9, 5, 9][frame]
    x0 = 16 - w // 2
    rect(im, x0 - 1, 10, x0 + w + 1, 23, "k")
    rect(im, x0, 11, x0 + w, 22, "gold")
    if w >= 9:
        rect(im, x0 + 2, 13, x0 + 3, 20, "goldd")
    return im


def npc_frame(frame):
    """Old keeper with a beard and a robe; frame 0/1 = breathing."""
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    b = frame
    rect(im, 10, 2 + b, 22, 12 + b, "k")
    rect(im, 11, 3 + b, 21, 11 + b, "skin")
    rect(im, 10, 2 + b, 22, 6 + b, "beard")  # white hair cap
    rect(im, 13, 8 + b, 19, 12 + b, "beard")  # beard
    px(im, 14, 7 + b, "eye"); px(im, 18, 7 + b, "eye")
    rect(im, 8, 13 + b, 24, 30, "k")
    rect(im, 9, 14 + b, 23, 29, "robe")
    rect(im, 9, 24, 23, 29, "robed")
    px(im, 16, 18, "gold")
    return im


def tile_ground(kind):
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    if kind == "grass":
        rect(im, 0, 0, S, 8, "grass")
        rect(im, 0, 8, S, S, "dirt")
        for x in range(0, S, 5):
            px(im, x + 2, 9, "dirtd"); px(im, x, 14, "dirtd"); px(im, x + 3, 22, "dirtd")
        for x in range(0, S, 3):
            px(im, x, 7, "grass")
    else:
        rect(im, 0, 0, S, S, "stone")
        for y in (0, 10, 20):
            rect(im, 0, y, S, y + 1, "stoned")
        for y, off in ((0, 0), (10, 8), (20, 4)):
            for x in (off, off + 16):
                rect(im, x, y, x + 1, y + 10, "stoned")
    return im


def background():
    W, H = 640, 360
    im = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(im)
    for y in range(H):  # dusk sky gradient
        t = y / H
        c = (int(40 + 150 * t), int(70 + 100 * t), int(140 + 60 * t), 255)
        d.line([(0, y), (W, y)], fill=c)
    import random
    r = random.Random(7)
    for _ in range(60):
        x, y = r.randrange(W), r.randrange(H // 2)
        d.point((x, y), fill=(255, 255, 230, 255))
    # far hills
    pts = [(0, H)] + [(x, 220 + int(30 * ((x * 37) % 17) / 17)) for x in range(0, W + 40, 40)] + [(W, H)]
    d.polygon(pts, fill=(60, 90, 120, 255))
    pts = [(0, H)] + [(x, 260 + int(24 * ((x * 53) % 13) / 13)) for x in range(0, W + 40, 32)] + [(W, H)]
    d.polygon(pts, fill=(40, 70, 90, 255))
    return im


def strip(frames, name, atlas):
    w = S * len(frames)
    sheet = Image.new("RGBA", (w, S), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        sheet.paste(f, (i * S, 0), f)
    sheet.save(os.path.join(OUT, f"{name}.png"))
    atlas[name] = {"frameWidth": S, "frameHeight": S, "frames": len(frames)}
    print("wrote", name, sheet.size)


def make_all():
    os.makedirs(OUT, exist_ok=True)
    atlas = {}
    strip([player_frame("idle")], "player_idle", atlas)
    strip([player_frame(i) for i in range(4)], "player_walk", atlas)
    strip([slime_frame(0), slime_frame(1)], "slime", atlas)
    strip([coin_frame(i) for i in range(4)], "coin", atlas)
    strip([npc_frame(0), npc_frame(1)], "npc_keeper", atlas)
    tile_ground("grass").save(os.path.join(OUT, "tile_grass.png"))
    tile_ground("stone").save(os.path.join(OUT, "tile_stone.png"))
    background().save(os.path.join(OUT, "background.png"))
    with open(os.path.join(OUT, "atlas.json"), "w") as f:
        json.dump(atlas, f, indent=2)
    print("atlas:", list(atlas))


if __name__ == "__main__":
    make_all()
