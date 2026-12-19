"""Generate a KKC-style 2D Engineering & Internal Hardware Drawing for JalFlow AI / JALSETU (Zero Costing)."""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT_PATH = ROOT / "docs" / "JALSETU_2D_Engineering_and_Internal_Hardware_Drawing.png"
RIG_IMG_PATH = ROOT / "docs" / "assets" / "municipal_water_pipeline_test_rig.jpg"

W, H = 2400, 1600

# Engineering Blueprint Palette (KKC Navy/Cobalt/Yellow + Clean White CAD Sheets)
NAVY_DARK = (5, 22, 58)
NAVY_MID = (11, 52, 128)
COBALT = (21, 94, 204)
PILL_BLUE = (18, 84, 196)
DIM_BLUE = (29, 107, 224)
SKY_LIGHT = (219, 234, 254)
BG_CANVAS = (235, 242, 250)
WHITE = (255, 255, 255)
INK = (15, 23, 42)
INK_MUTED = (71, 85, 105)
STEEL_DARK = (51, 65, 85)
STEEL_LIGHT = (148, 163, 184)
STEEL_PALE = (226, 232, 240)
WATER_BLUE = (56, 189, 248)
COPPER = (217, 119, 6)
COPPER_LIGHT = (251, 191, 36)
GOLD = (250, 204, 21)
GOLD_BRIGHT = (253, 224, 71)
PTFE_ORANGE = (234, 88, 12)
EMERALD = (22, 163, 74)
CABINET_GREY = (203, 213, 225)
SOLAR_BLUE = (30, 58, 138)


def load_font(size: int, bold: bool = False, italic: bool = False) -> ImageFont.FreeTypeFont:
    if bold and italic:
        candidates = [
            "C:/Windows/Fonts/arialbi.ttf",
            "C:/Windows/Fonts/segoeuiz.ttf",
        ]
    elif bold:
        candidates = [
            "C:/Windows/Fonts/segoeui_bold.ttf",
            "C:/Windows/Fonts/segoeuib.ttf",
            "C:/Windows/Fonts/arialbd.ttf",
        ]
    elif italic:
        candidates = [
            "C:/Windows/Fonts/segoeuii.ttf",
            "C:/Windows/Fonts/ariali.ttf",
        ]
    else:
        candidates = [
            "C:/Windows/Fonts/segoeui.ttf",
            "C:/Windows/Fonts/arial.ttf",
        ]
    for path in candidates:
        p = Path(path)
        if p.exists():
            return ImageFont.truetype(str(p), size=size)
    return ImageFont.load_default()


F_HERO = load_font(68, bold=True)
F_HERO_SUB = load_font(29, bold=True, italic=True)
F_BRAND_LG = load_font(34, bold=True)
F_BRAND_SM = load_font(18, bold=False)
F_PILL = load_font(22, bold=True)
F_H3 = load_font(20, bold=True)
F_BODY_B = load_font(16, bold=True)
F_BODY = load_font(15, bold=False)
F_SMALL = load_font(14, bold=False)
F_SMALL_B = load_font(14, bold=True)
F_TINY = load_font(13, bold=False)
F_DIM = load_font(16, bold=True)


def round_rect(draw: ImageDraw.ImageDraw, box, radius: int, fill=None, outline=None, width: int = 1):
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)


def pill_header(draw: ImageDraw.ImageDraw, cx: int, cy: int, text: str, bg=PILL_BLUE, fg=WHITE, pad_x=28, h=42):
    tw = draw.textlength(text, font=F_PILL)
    x0 = int(cx - tw / 2 - pad_x)
    x1 = int(cx + tw / 2 + pad_x)
    y0 = int(cy - h / 2)
    y1 = int(cy + h / 2)
    round_rect(draw, [x0, y0, x1, y1], radius=h // 2, fill=bg, outline=WHITE, width=2)
    draw.text((cx - tw / 2, cy - 13), text, font=F_PILL, fill=fg)


def draw_gradient_bar(img: Image.Image, box, c_left, c_mid, c_right):
    x0, y0, x1, y1 = box
    w = x1 - x0
    overlay = Image.new("RGB", (w, y1 - y0))
    od = ImageDraw.Draw(overlay)
    for i in range(w):
        t = i / max(1, w - 1)
        if t < 0.5:
            u = t * 2.0
            c = tuple(int(c_left[k] * (1 - u) + c_mid[k] * u) for k in range(3))
        else:
            u = (t - 0.5) * 2.0
            c = tuple(int(c_mid[k] * (1 - u) + c_right[k] * u) for k in range(3))
        od.line([(i, 0), (i, y1 - y0)], fill=c)
    img.paste(overlay, (x0, y0))


def dashed_line(draw: ImageDraw.ImageDraw, p1, p2, fill=INK, width=2, dash=10, gap=6):
    x1, y1 = p1
    x2, y2 = p2
    dist = math.hypot(x2 - x1, y2 - y1)
    if dist < 1:
        return
    ux, uy = (x2 - x1) / dist, (y2 - y1) / dist
    cur = 0.0
    while cur < dist:
        nxt = min(dist, cur + dash)
        draw.line(
            [(x1 + ux * cur, y1 + uy * cur), (x1 + ux * nxt, y1 + uy * nxt)],
            fill=fill,
            width=width,
        )
        cur += dash + gap


def center_line(draw: ImageDraw.ImageDraw, p1, p2, fill=COBALT, width=2):
    x1, y1 = p1
    x2, y2 = p2
    dist = math.hypot(x2 - x1, y2 - y1)
    if dist < 1:
        return
    ux, uy = (x2 - x1) / dist, (y2 - y1) / dist
    cur = 0.0
    step = 0
    while cur < dist:
        seg = 18 if step % 2 == 0 else 4
        nxt = min(dist, cur + seg)
        draw.line(
            [(x1 + ux * cur, y1 + uy * cur), (x1 + ux * nxt, y1 + uy * nxt)],
            fill=fill,
            width=width,
        )
        cur = nxt + 5
        step += 1


def arrow_head(draw: ImageDraw.ImageDraw, tip, tail, fill=DIM_BLUE, size=10):
    tx, ty = tip
    fx, fy = tail
    ang = math.atan2(ty - fy, tx - fx)
    p1 = (tx - size * math.cos(ang - 0.42), ty - size * math.sin(ang - 0.42))
    p2 = (tx - size * math.cos(ang + 0.42), ty - size * math.sin(ang + 0.42))
    draw.polygon([tip, p1, p2], fill=fill)


def dim_line_h(draw: ImageDraw.ImageDraw, x1: int, x2: int, y: int, label: str, ext_top: int | None = None, ext_bot: int | None = None):
    if ext_top is not None:
        draw.line([(x1, ext_top), (x1, y + 6)], fill=DIM_BLUE, width=1)
        draw.line([(x2, ext_top), (x2, y + 6)], fill=DIM_BLUE, width=1)
    if ext_bot is not None:
        draw.line([(x1, y - 6), (x1, ext_bot)], fill=DIM_BLUE, width=1)
        draw.line([(x2, y - 6), (x2, ext_bot)], fill=DIM_BLUE, width=1)
    draw.line([(x1, y), (x2, y)], fill=DIM_BLUE, width=2)
    arrow_head(draw, (x1, y), (x2, y), DIM_BLUE, 10)
    arrow_head(draw, (x2, y), (x1, y), DIM_BLUE, 10)
    tw = draw.textlength(label, font=F_DIM)
    pad = 8
    mx = (x1 + x2) // 2
    draw.rectangle([mx - tw / 2 - pad, y - 12, mx + tw / 2 + pad, y + 12], fill=WHITE)
    draw.text((mx - tw / 2, y - 11), label, font=F_DIM, fill=NAVY_MID)


def dim_line_v(draw: ImageDraw.ImageDraw, x: int, y1: int, y2: int, label: str, ext_x: int | None = None):
    if ext_x is not None:
        draw.line([(ext_x, y1), (x + (6 if ext_x < x else -6), y1)], fill=DIM_BLUE, width=1)
        draw.line([(ext_x, y2), (x + (6 if ext_x < x else -6), y2)], fill=DIM_BLUE, width=1)
    draw.line([(x, y1), (x, y2)], fill=DIM_BLUE, width=2)
    arrow_head(draw, (x, y1), (x, y2), DIM_BLUE, 10)
    arrow_head(draw, (x, y2), (x, y1), DIM_BLUE, 10)
    tw = draw.textlength(label, font=F_DIM)
    my = (y1 + y2) // 2
    draw.rectangle([x - tw / 2 - 6, my - 12, x + tw / 2 + 6, my + 12], fill=WHITE)
    draw.text((x - tw / 2, my - 11), label, font=F_DIM, fill=NAVY_MID)


def draw_flange_iso(draw: ImageDraw.ImageDraw, cx: int, cy: int, rx: int, ry: int, vertical=True):
    if vertical:
        draw.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=STEEL_PALE, outline=INK, width=2)
        draw.ellipse([cx - rx // 2, cy - ry // 2, cx + rx // 2, cy + ry // 2], fill=WHITE, outline=INK, width=2)
        for k in range(6):
            ang = k * math.pi / 3
            bx = cx + int(rx * 0.75 * math.cos(ang))
            by = cy + int(ry * 0.75 * math.sin(ang))
            draw.ellipse([bx - 2, by - 2, bx + 2, by + 2], fill=INK)
    else:
        draw.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=STEEL_PALE, outline=INK, width=2)


def draw_tripod(draw: ImageDraw.ImageDraw, top_x: int, top_y: int, leg_h: int = 85, spread: int = 38):
    # Saddle + vertical stem + 3 legs
    draw.rectangle([top_x - 14, top_y - 6, top_x + 14, top_y + 4], fill=WHITE, outline=INK, width=2)
    draw.rectangle([top_x - 4, top_y + 4, top_x + 4, top_y + 22], fill=STEEL_LIGHT, outline=INK, width=2)
    jy = top_y + 22
    by = top_y + leg_h
    draw.line([(top_x, jy), (top_x - spread, by)], fill=INK, width=3)
    draw.line([(top_x, jy), (top_x + spread, by)], fill=INK, width=3)
    draw.line([(top_x, jy), (top_x - 6, by + 8)], fill=STEEL_DARK, width=2)
    draw.line([(top_x - spread // 2, jy + 32), (top_x + spread // 2, jy + 32)], fill=STEEL_DARK, width=2)


def draw_callout_tag(draw: ImageDraw.ImageDraw, num: str, label: str, tag_xy, target_xy, align="left", dark_bg=False):
    tx, ty = target_xy
    bx, by = tag_xy
    # Leader elbow
    mid_x = bx + (22 if align == "left" else -22)
    line_col = GOLD_BRIGHT if dark_bg else COBALT
    if dark_bg:
        draw.line([(bx, by + 16), (tx, ty)], fill=WHITE, width=4)
    draw.line([(bx, by + 16), (tx, ty)], fill=line_col, width=2)
    draw.ellipse([tx - 5, ty - 5, tx + 5, ty + 5], fill=GOLD if dark_bg else COBALT, outline=WHITE, width=2)

    tw = draw.textlength(label, font=F_SMALL_B)
    w = int(tw + 44)
    h = 30
    x0 = bx if align == "left" else bx - w
    round_rect(draw, [x0, by, x0 + w, by + h], 15, fill=WHITE, outline=NAVY_MID, width=2)
    draw.ellipse([x0 + 4, by + 4, x0 + 26, by + 26], fill=NAVY_MID)
    nw = draw.textlength(num, font=F_TINY)
    draw.text((x0 + 15 - nw / 2, by + 6), num, font=F_TINY, fill=WHITE)
    draw.text((x0 + 32, by + 6), label, font=F_SMALL_B, fill=INK)


def draw_cad_gear_badge(draw: ImageDraw.ImageDraw, cx: int, cy: int):
    r_out = 54
    r_in = 42
    pts = []
    teeth = 12
    for i in range(teeth * 2):
        ang = i * math.pi / teeth
        r = r_out if i % 2 == 0 else r_in
        pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
    draw.polygon(pts, fill=WHITE, outline=GOLD)
    draw.ellipse([cx - 34, cy - 34, cx + 34, cy + 34], fill=NAVY_MID, outline=GOLD, width=2)
    # Stylized water drop + pipe cross inside
    drop = [(cx, cy - 22), (cx + 15, cy + 2), (cx, cy + 22), (cx - 15, cy + 2)]
    draw.ellipse([cx - 14, cy - 4, cx + 14, cy + 22], fill=WATER_BLUE)
    draw.polygon([(cx, cy - 22), (cx + 13, cy + 4), (cx - 13, cy + 4)], fill=WATER_BLUE)
    draw.text((cx - 8, cy + 1), "J", font=load_font(16, bold=True), fill=NAVY_DARK)


def build():
    img = Image.new("RGB", (W, H), BG_CANVAS)
    draw = ImageDraw.Draw(img)

    # =========================================================================
    # 1. TOP INDUSTRIAL BANNER (0..176)
    # =========================================================================
    draw_gradient_bar(img, (0, 0, W, 174), NAVY_DARK, NAVY_MID, (7, 36, 94))
    draw.rectangle([0, 170, W, 176], fill=GOLD)

    # Left subtle municipal skyline / tank silhouette
    skyline = [
        (16, 168, 42, 72),
        (46, 168, 74, 96),
        (80, 168, 108, 48),
        (114, 168, 145, 84),
        (150, 168, 182, 60),
    ]
    for sx0, sy1, sx1, sy0 in skyline:
        draw.rectangle([sx0, sy0, sx1, sy1], fill=(16, 66, 152))
    # Overhead municipal tank silhouette
    draw.rectangle([194, 52, 232, 82], fill=(22, 85, 185))
    draw.line([(198, 82), (194, 168)], fill=(22, 85, 185), width=3)
    draw.line([(228, 82), (232, 168)], fill=(22, 85, 185), width=3)

    # Title + Subtitle
    title_txt = "2D SMART WATER NODE DRAWING"
    draw.text((268, 22), title_txt, font=F_HERO, fill=(3, 12, 34))
    draw.text((264, 18), title_txt, font=F_HERO, fill=WHITE)
    draw.text(
        (268, 108),
        "Design  •  Field Sensors  •  Internal Cutaway Hardware  •  Butibori Blueprint",
        font=F_HERO_SUB,
        fill=GOLD_BRIGHT,
    )

    # Right Emblem + Branding
    draw_cad_gear_badge(draw, 1905, 86)
    draw.text((1980, 40), "JALSETU / JALFLOW AI", font=F_BRAND_LG, fill=WHITE)
    draw.text((1980, 88), "PS 1.2 Municipal Water Supply", font=F_BODY_B, fill=GOLD_BRIGHT)
    draw.text((1980, 114), "Hardware & Field Setup (Zero Costing)", font=F_SMALL, fill=SKY_LIGHT)

    # =========================================================================
    # 2. UPPER-LEFT PANEL: CONCEPT ASSEMBLY VIEW (28..1188, 195..847) -> 1160x652 (16:9)
    # =========================================================================
    px0, py0, px1, py1 = 28, 195, 1188, 847
    pw, ph = px1 - px0, py1 - py0
    rig = Image.open(RIG_IMG_PATH).convert("RGB").resize((pw, ph), Image.Resampling.LANCZOS)
    img.paste(rig, (px0, py0))
    draw = ImageDraw.Draw(img)
    round_rect(draw, [px0, py0, px1, py1], 10, fill=None, outline=COBALT, width=4)

    # Reference-style bottom-left pill badge
    round_rect(draw, [px0 + 18, py1 - 56, px0 + 340, py1 - 14], 21, fill=WHITE, outline=COBALT, width=3)
    draw.ellipse([px0 + 30, py1 - 45, px0 + 50, py1 - 25], fill=COBALT)
    draw.text((px0 + 58, py1 - 46), "Concept Assembly View", font=F_PILL, fill=NAVY_DARK)

    # Hardware callout tags placed in open wall/floor whitespace pointing cleanly to rendered parts
    draw_callout_tag(
        draw, "1", "EM Flow Meter (Inline Spool)", (px0 + 370, py0 + 22), (px0 + 602, py0 + 245), align="left", dark_bg=True
    )
    draw_callout_tag(
        draw, "2", "Pressure Transmitter (0–10 bar)", (px0 + 32, py0 + 24), (px0 + 378, py0 + 312), align="left", dark_bg=True
    )
    draw_callout_tag(
        draw, "3", "IP66 Weatherproof Cabinet", (px0 + 1138, py0 + 245), (px0 + 845, py0 + 308), align="right", dark_bg=True
    )
    draw_callout_tag(
        draw, "4", "4G LTE Whip Antenna", (px0 + 1138, py0 + 185), (px0 + 788, py0 + 178), align="right", dark_bg=True
    )
    draw_callout_tag(
        draw, "5", "Monocrystalline Solar Panel", (px0 + 1138, py0 + 24), (px0 + 882, py0 + 88), align="right", dark_bg=True
    )
    draw_callout_tag(
        draw, "6", "Bolted Flanges + Tripod Stands", (px0 + 820, py1 - 62), (px0 + 475, py1 - 102), align="left", dark_bg=True
    )

    # =========================================================================
    # 3. UPPER-RIGHT PANEL: 2D ISOMETRIC & FIELD NODE VIEW (1208..2372, 195..847)
    # =========================================================================
    ix0, iy0, ix1, iy1 = 1208, 195, 2372, 847
    round_rect(draw, [ix0, iy0, ix1, iy1], 10, fill=WHITE, outline=COBALT, width=3)
    pill_header(draw, (ix0 + ix1) // 2, iy0 + 32, "2D Isometric & Field Assembly View")

    # Center Isometric U-loop slightly right so left "1200 mm" label has generous margin
    ox = 36
    # Back arm double-wall strokes
    draw.line([(1320 + ox, 428), (1835 + ox, 338)], fill=INK, width=3)
    draw.line([(1320 + ox, 452), (1835 + ox, 362)], fill=INK, width=3)
    center_line(draw, (1300 + ox, 440), (1850 + ox, 349), fill=COBALT, width=2)
    draw_flange_iso(draw, 1320 + ox, 440, 12, 24)

    # Right bend elbow + connector
    draw.line([(1835 + ox, 338), (1895 + ox, 392)], fill=INK, width=3)
    draw.line([(1835 + ox, 362), (1882 + ox, 412)], fill=INK, width=3)
    draw_flange_iso(draw, 1840 + ox, 350, 10, 20)
    draw_flange_iso(draw, 1898 + ox, 406, 10, 20)

    # Front instrumented arm
    draw.line([(1900 + ox, 394), (1395 + ox, 502)], fill=INK, width=3)
    draw.line([(1900 + ox, 418), (1395 + ox, 528)], fill=INK, width=3)
    center_line(draw, (1920 + ox, 405), (1370 + ox, 516), fill=COBALT, width=2)
    draw_flange_iso(draw, 1395 + ox, 515, 13, 25)

    # Tripods supporting isometric pipe rig
    draw_tripod(draw, 1465 + ox, 438, leg_h=125, spread=42)
    draw_tripod(draw, 1790 + ox, 372, leg_h=120, spread=40)
    draw_tripod(draw, 1510 + ox, 522, leg_h=125, spread=42)
    draw_tripod(draw, 1845 + ox, 424, leg_h=125, spread=40)

    # Inline EM Flow Meter on front isometric pipe at ~(1680+ox, 456)
    round_rect(draw, [1645 + ox, 426, 1720 + ox, 488], 6, fill=SKY_LIGHT, outline=NAVY_MID, width=3)
    draw.line([(1645 + ox, 418), (1645 + ox, 496)], fill=INK, width=4)
    draw.line([(1720 + ox, 418), (1720 + ox, 496)], fill=INK, width=4)
    draw.rectangle([1672 + ox, 396, 1692 + ox, 426], fill=STEEL_LIGHT, outline=INK, width=2)
    round_rect(draw, [1656 + ox, 360, 1708 + ox, 398], 5, fill=COBALT, outline=INK, width=2)
    draw.rectangle([1664 + ox, 368, 1700 + ox, 386], fill=WHITE, outline=INK, width=1)
    draw.text((1668 + ox, 446), "EM", font=F_BODY_B, fill=NAVY_DARK)

    # Pressure Transmitter on front arm at ~(1525+ox, 488)
    draw.rectangle([1519 + ox, 448, 1531 + ox, 476], fill=STEEL_LIGHT, outline=INK, width=2)
    round_rect(draw, [1510 + ox, 416, 1540 + ox, 450], 4, fill=STEEL_PALE, outline=INK, width=2)
    draw.text((1519 + ox, 422), "P", font=F_SMALL_B, fill=NAVY_DARK)

    # Acoustic Clamp-On Lugs (Optional A & B placed clear of tripod legs)
    round_rect(draw, [1586 + ox, 480, 1602 + ox, 496], 3, fill=GOLD_BRIGHT, outline=COPPER, width=2)
    round_rect(draw, [1740 + ox, 446, 1756 + ox, 462], 3, fill=GOLD_BRIGHT, outline=COPPER, width=2)
    draw.text((1584 + ox, 504), "A*", font=F_SMALL_B, fill=COPPER)
    draw.text((1740 + ox, 398), "B*", font=F_SMALL_B, fill=COPPER)

    # Pedestal Post + IP66 Cabinet + 4G Antenna + Solar Panel (Right of rig: x=2065..2330)
    draw.rectangle([2086, 375, 2108, 650], fill=STEEL_PALE, outline=INK, width=2)
    draw.rectangle([2064, 650, 2130, 662], fill=STEEL_LIGHT, outline=INK, width=2)
    # Tilted Solar Panel on top of post
    draw.polygon([(2031, 280), (2161, 260), (2181, 340), (2051, 360)], fill=SOLAR_BLUE, outline=WHITE, width=3)
    draw.line([(2064, 275), (2084, 355)], fill=SKY_LIGHT, width=1)
    draw.line([(2098, 270), (2118, 350)], fill=SKY_LIGHT, width=1)
    draw.line([(2130, 265), (2150, 345)], fill=SKY_LIGHT, width=1)
    draw.line([(2041, 320), (2171, 300)], fill=SKY_LIGHT, width=1)
    # 4G Antenna
    draw.line([(2052, 405), (2052, 338)], fill=INK, width=4)
    draw.ellipse([2048, 333, 2056, 341], fill=COBALT)
    # IP66 Cabinet
    round_rect(draw, [2040, 405, 2154, 535], 6, fill=CABINET_GREY, outline=NAVY_DARK, width=3)
    round_rect(draw, [2052, 420, 2142, 470], 4, fill=WHITE, outline=COBALT, width=2)
    draw.text((2068, 434), "4G RTU", font=F_SMALL_B, fill=NAVY_DARK)
    draw.text((2054, 485), "MPPT + LiFePO4", font=F_TINY, fill=INK)
    draw.text((2062, 505), "IP66 Sealed", font=F_TINY, fill=NAVY_MID)

    # Shielded Signal Conduits from EM + Pressure into IP66 Cabinet
    draw.line([(1682 + ox, 488), (1682 + ox, 578), (2074, 578), (2074, 535)], fill=DIM_BLUE, width=3)
    draw.line([(1525 + ox, 450), (1525 + ox, 594), (2098, 594), (2098, 535)], fill=COPPER, width=2)

    # Blue CAD Dimension Lines on Isometric View (matching KKC style)
    dim_line_h(draw, 1320 + ox, 1840 + ox, 290, "2500 mm (Flow Run)", ext_bot=340)
    dim_line_h(draw, 1395 + ox, 1900 + ox, 622, "2500 mm (Instrumented Line)", ext_top=528)
    dim_line_v(draw, 1280, 440, 515, "1200 mm", ext_x=1320 + ox)
    dim_line_v(draw, 2248, 268, 650, "2100 mm Pole", ext_x=2161)

    # Isometric Callout Key at bottom of Upper-Right card
    round_rect(draw, [ix0 + 24, iy1 - 110, ix1 - 24, iy1 - 18], 8, fill=SKY_LIGHT, outline=COBALT, width=2)
    draw.text(
        (ix0 + 42, iy1 - 96),
        "Pipe Standard: DN100 (4\") Pilot Ref  |  Butibori CSP Range: 75–160 mm  |  Field Pilot Spacing: 250 m / station",
        font=F_BODY_B,
        fill=NAVY_DARK,
    )
    draw.text(
        (ix0 + 42, iy1 - 66),
        "*A / B: Optional Acoustic Vibration Clamps (excluded from base station hardware; add only for meter-level x = (L - c·Δt)/2 pinpointing)",
        font=F_SMALL,
        fill=INK,
    )

    # =========================================================================
    # 4. LOWER-LEFT PANEL: TOP VIEW (PLAN) (28..680, 867..1435)
    # =========================================================================
    tx0, ty0, tx1, ty1 = 28, 867, 680, 1435
    round_rect(draw, [tx0, ty0, tx1, ty1], 10, fill=WHITE, outline=COBALT, width=3)
    pill_header(draw, (tx0 + tx1) // 2, ty0 + 32, "Top View (Plan)")

    # Main Pipe Loop Top Plan
    # Left end flanges at x=90, back leg y=1030, front leg y=1185, U-bend at x=540
    # Back arm (y=1030)
    draw.rectangle([90, 1018, 540, 1042], fill=STEEL_PALE, outline=INK, width=2)
    center_line(draw, (70, 1030), (570, 1030), fill=COBALT, width=2)
    # U-turn vertical connector on right (x=540)
    draw.rectangle([528, 1018, 552, 1197], fill=STEEL_PALE, outline=INK, width=2)
    # Front instrumented arm (y=1185)
    draw.rectangle([90, 1173, 540, 1197], fill=STEEL_PALE, outline=INK, width=2)
    center_line(draw, (70, 1185), (570, 1185), fill=COBALT, width=2)

    # End Flanges & Elbow Flanges
    for fx, fy in [(90, 1030), (90, 1185), (495, 1030), (495, 1185)]:
        draw.rectangle([fx - 5, fy - 20, fx + 5, fy + 20], fill=STEEL_LIGHT, outline=INK, width=2)

    # Isolation Gate Valve Symbol (hourglass ><) on front arm upstream & downstream
    for vx in [155, 445]:
        draw.polygon([(vx - 12, 1168), (vx, 1185), (vx - 12, 1202)], fill=WHITE, outline=INK, width=2)
        draw.polygon([(vx + 12, 1168), (vx, 1185), (vx + 12, 1202)], fill=WHITE, outline=INK, width=2)
        draw.line([(vx, 1162), (vx, 1168)], fill=INK, width=2)
        draw.line([(vx - 8, 1162), (vx + 8, 1162)], fill=INK, width=3)

    # Inline EM Flow Meter (top view circle head) at x=315, y=1185
    draw.rectangle([285, 1165, 345, 1205], fill=SKY_LIGHT, outline=NAVY_MID, width=3)
    draw.ellipse([299, 1169, 331, 1201], fill=COBALT, outline=INK, width=2)
    draw.text((306, 1176), "EM", font=F_TINY, fill=WHITE)
    draw.text((272, 1140), "EM Flow Meter", font=F_SMALL_B, fill=NAVY_DARK)

    # Pressure Boss (top view circle P) at x=220, y=1185
    draw.ellipse([206, 1171, 234, 1199], fill=WHITE, outline=COBALT, width=3)
    draw.text((215, 1176), "P", font=F_SMALL_B, fill=NAVY_DARK)
    draw.text((196, 1214), "0–10 bar", font=F_TINY, fill=INK)

    # IP66 Telemetry Cabinet Base Footing (top plan square at x=410..480, y=1265..1315)
    round_rect(draw, [395, 1270, 485, 1325], 6, fill=CABINET_GREY, outline=NAVY_DARK, width=2)
    draw.text((406, 1288), "IP66 Post", font=F_SMALL_B, fill=NAVY_DARK)
    # Orthogonal conduit routes clearly separated from labels
    draw.line([(315, 1205), (315, 1285), (395, 1285)], fill=DIM_BLUE, width=2)
    draw.line([(220, 1199), (220, 1306), (395, 1306)], fill=COPPER, width=2)

    # Labels on Plan
    draw.text((112, 1138), "Valve", font=F_TINY, fill=INK_MUTED)
    draw.text((426, 1138), "Valve", font=F_TINY, fill=INK_MUTED)
    draw.text((110, 996), "Bypass / Return Loop", font=F_TINY, fill=INK_MUTED)

    # Dimensions on Top View
    dim_line_h(draw, 90, 540, 950, "3000 mm (Rig Footprint)", ext_bot=1018)
    dim_line_v(draw, 610, 1030, 1185, "800 mm", ext_x=552)
    draw.text((tx0 + 26, ty1 - 56), "Maintenance isolation valves let crew unbolt EM spool", font=F_SMALL, fill=INK)
    draw.text((tx0 + 26, ty1 - 34), "without shutting supply across entire ward.", font=F_SMALL, fill=INK_MUTED)

    # =========================================================================
    # 5. LOWER-CENTER PANEL: INTERNAL HARDWARE CUTAWAY (700..1780, 867..1435)
    # =========================================================================
    cx0, cy0, cx1, cy1 = 700, 867, 1780, 1435
    round_rect(draw, [cx0, cy0, cx1, cy1], 10, fill=WHITE, outline=COBALT, width=3)
    pill_header(draw, (cx0 + cx1) // 2, cy0 + 32, "Internal Parts & Hardware Inside (Cutaway)")

    # --- SUB-PANEL A: INSIDE FLOW METER, PRESSURE SENSOR & PIPE (720..1235) ---
    ax0, ay0, ax1, ay1 = 720, 932, 1235, 1412
    round_rect(draw, [ax0, ay0, ax1, ay1], 10, fill=(248, 250, 252), outline=STEEL_LIGHT, width=2)
    draw.text((ax0 + 18, ay0 + 12), "A. Inside Pipe & EM Flow / Pressure Sensors", font=F_H3, fill=NAVY_DARK)

    # Cross-section Pipe + EM Spool Body (shifted +28px down for generous label headroom)
    # Outer pipe wall y=1138..1238, x=748..1208
    draw.rectangle([748, 1138, 1208, 1238], fill=STEEL_DARK, outline=INK, width=2)
    # PTFE Non-Conductive Insulating Liner (y=1148..1228 inside EM spool x=850..1050)
    draw.rectangle([748, 1150, 1208, 1226], fill=WATER_BLUE, outline=INK, width=1)
    draw.rectangle([850, 1142, 1050, 1153], fill=PTFE_ORANGE, outline=INK, width=1)
    draw.rectangle([850, 1223, 1050, 1234], fill=PTFE_ORANGE, outline=INK, width=1)

    # Outer EM Meter Flange Housing (x=850..1050)
    draw.line([(850, 1122), (850, 1254)], fill=INK, width=5)
    draw.line([(1050, 1122), (1050, 1254)], fill=INK, width=5)
    # Excitation Copper Coils Top & Bottom
    round_rect(draw, [908, 1112, 992, 1140], 5, fill=COPPER_LIGHT, outline=COPPER, width=2)
    for k in range(5):
        draw.line([(916 + k * 15, 1114), (916 + k * 15, 1138)], fill=COPPER, width=2)
    round_rect(draw, [908, 1236, 992, 1264], 5, fill=COPPER_LIGHT, outline=COPPER, width=2)
    for k in range(5):
        draw.line([(916 + k * 15, 1238), (916 + k * 15, 1262)], fill=COPPER, width=2)

    # Pair of SS316L Electrodes flush inside water bore (x=944..956)
    draw.rectangle([944, 1148, 956, 1162], fill=STEEL_PALE, outline=INK, width=2)
    draw.rectangle([944, 1214, 956, 1228], fill=STEEL_PALE, outline=INK, width=2)
    # Flow velocity arrows inside water
    for wx in [785, 920, 1080]:
        draw.line([(wx, 1188), (wx + 42, 1188)], fill=WHITE, width=3)
        arrow_head(draw, (wx + 46, 1188), (wx, 1188), WHITE, 8)

    # Transmitter Neck & Digital Head (PCB + LCD)
    draw.rectangle([938, 1082, 962, 1112], fill=STEEL_LIGHT, outline=INK, width=2)
    round_rect(draw, [902, 1012, 998, 1082], 8, fill=COBALT, outline=NAVY_DARK, width=3)
    draw.rectangle([914, 1022, 986, 1050], fill=(224, 242, 254), outline=NAVY_DARK, width=2)
    draw.text((922, 1027), "Q m³/hr", font=F_SMALL_B, fill=NAVY_DARK)
    draw.rectangle([914, 1056, 986, 1072], fill=EMERALD, outline=INK, width=1)
    draw.text((920, 1057), "DSP PCB", font=F_TINY, fill=WHITE)

    # Upright Pressure Transmitter Cutaway on right (x=1120..1164)
    draw.rectangle([1134, 1102, 1150, 1138], fill=STEEL_LIGHT, outline=INK, width=2)  # 1/2" BSP Boss
    round_rect(draw, [1118, 1028, 1166, 1102], 6, fill=STEEL_PALE, outline=INK, width=2)
    draw.line([(1122, 1092), (1162, 1092)], fill=PTFE_ORANGE, width=3)  # SS316L Diaphragm
    draw.rectangle([1126, 1046, 1158, 1080], fill=SKY_LIGHT, outline=COBALT, width=2)  # Piezo Bridge IC
    draw.text((1134, 1055), "IC", font=F_TINY, fill=NAVY_DARK)

    # Callout Labels staggered cleanly in non-overlapping horizontal bands
    draw_callout_tag(draw, "1", "DSP PCB + LCD Head", (ax0 + 14, ay0 + 46), (904, 1042), align="left")
    draw_callout_tag(draw, "2", "Excitation Coils (B)", (ax0 + 14, ay0 + 88), (908, 1126), align="left")
    draw_callout_tag(draw, "3", "PTFE Insulating Bore Liner", (ax0 + 14, ay0 + 306), (885, 1228), align="left")
    draw_callout_tag(draw, "4", "SS316L Electrodes", (ax0 + 310, ay0 + 306), (956, 1222), align="left")
    draw_callout_tag(draw, "5", "SS316L Diaphragm + Piezo", (ax1 - 14, ay0 + 46), (1152, 1064), align="right")

    # Acoustic note strip at bottom of A
    round_rect(draw, [ax0 + 16, ay1 - 72, ax1 - 16, ay1 - 14], 8, fill=(254, 243, 199), outline=COPPER, width=2)
    draw.text((ax0 + 28, ay1 - 63), "Principle: Faraday Voltage E = k·B·D·v (zero moving parts inside bore)", font=F_SMALL_B, fill=INK)
    draw.text((ax0 + 28, ay1 - 40), "Optional Pinpoint Add-on: External Piezo Acoustic Clamps (x = (L - c·Δt)/2)", font=F_SMALL, fill=COPPER)

    # --- SUB-PANEL B: INSIDE IP66 WEATHERPROOF CABINET (1252..1760) ---
    bx0, by0, bx1, by1 = 1252, 932, 1760, 1412
    round_rect(draw, [bx0, by0, bx1, by1], 10, fill=(248, 250, 252), outline=STEEL_LIGHT, width=2)
    draw.text((bx0 + 18, by0 + 12), "B. Inside IP66 Cabinet", font=F_H3, fill=NAVY_DARK)

    # Open IP66 Cabinet Body shifted slightly down & antenna put at top-right roof clear of panel title
    round_rect(draw, [1272, 1004, 1532, 1320], 10, fill=CABINET_GREY, outline=NAVY_DARK, width=4)
    # Rubber Gasket Frame inside
    round_rect(draw, [1284, 1016, 1520, 1308], 6, fill=(241, 245, 249), outline=INK_MUTED, width=2)
    # DIN Rail bar
    draw.rectangle([1292, 1072, 1512, 1084], fill=STEEL_LIGHT, outline=INK_MUTED, width=1)

    # External roof 4G whip antenna cleanly on right roof corner (well clear of title)
    draw.line([(1512, 1004), (1512, 956)], fill=INK, width=5)
    draw.ellipse([1508, 950, 1516, 958], fill=COBALT)

    # Module 1: Industrial 2-Ch Analog-to-4G Gateway (top-left inside box)
    round_rect(draw, [1298, 1028, 1410, 1128], 6, fill=NAVY_MID, outline=INK, width=2)
    draw.text((1310, 1038), "4G RTU", font=F_BODY_B, fill=WHITE)
    draw.text((1308, 1062), "2-Ch 4–20mA", font=F_TINY, fill=SKY_LIGHT)
    draw.text((1308, 1080), "RS485 + SIM", font=F_TINY, fill=GOLD_BRIGHT)
    draw.line([(1512, 1004), (1402, 1028)], fill=INK, width=2)  # Shielded Coax lead

    # Module 2: DIN-Rail Breaker & DC Surge Arrester (SPD) (top-right inside box)
    round_rect(draw, [1422, 1028, 1508, 1128], 6, fill=WHITE, outline=PTFE_ORANGE, width=2)
    draw.text((1434, 1038), "SPD +", font=F_SMALL_B, fill=PTFE_ORANGE)
    draw.text((1432, 1058), "DC Fuse", font=F_SMALL_B, fill=INK)
    draw.text((1430, 1082), "Surge Guard", font=F_TINY, fill=INK_MUTED)

    # Module 3: MPPT Solar Charge Controller (bottom-left inside box)
    round_rect(draw, [1298, 1144, 1402, 1236], 6, fill=(220, 252, 231), outline=EMERALD, width=2)
    draw.text((1312, 1154), "MPPT", font=F_BODY_B, fill=EMERALD)
    draw.text((1310, 1180), "12V/24V Reg", font=F_TINY, fill=INK)
    draw.text((1310, 1198), "PV Solar In", font=F_TINY, fill=INK_MUTED)

    # Module 4: LiFePO4 Battery Pack (bottom-right inside box)
    round_rect(draw, [1412, 1144, 1510, 1258], 6, fill=SOLAR_BLUE, outline=INK, width=2)
    draw.text((1422, 1164), "LiFePO4", font=F_BODY_B, fill=GOLD_BRIGHT)
    draw.text((1422, 1192), "Battery", font=F_SMALL_B, fill=WHITE)
    draw.text((1422, 1216), "24–48h", font=F_TINY, fill=SKY_LIGHT)

    # Module 5: DIN Terminal Strip + IP68 Cable Glands at bottom
    draw.rectangle([1298, 1268, 1508, 1296], fill=STEEL_PALE, outline=INK, width=2)
    draw.text((1322, 1274), "DIN Terminal Strip", font=F_TINY, fill=INK)
    for gx in [1333, 1383, 1433, 1478]:
        draw.rectangle([gx - 10, 1320, gx + 10, 1336], fill=STEEL_DARK, outline=INK, width=2)
        draw.line([(gx, 1336), (gx, 1354)], fill=COBALT, width=2)

    # Internal Cabinet Parts Legend List right alongside the open cabinet (1546..1746)
    f_card_desc = load_font(12, bold=False)
    items_b = [
        ("6", "4G LTE Gateway", "2-Ch 4–20mA / RS485\nuplink to Rust (:8080)"),
        ("7", "DC Surge + Fuse", "Protects RTU against\nlightning & spikes"),
        ("8", "MPPT Controller", "Regulates solar PV\ninput to charge pack"),
        ("9", "LiFePO4 Pack", "24–48h cloudy & night\nbackup autonomy"),
        ("10", "IP68 Glands", "Waterproof conduit\nseal at box bottom"),
    ]
    iy_cur = 980
    for num, title, desc in items_b:
        round_rect(draw, [1546, iy_cur, 1746, iy_cur + 68], 8, fill=WHITE, outline=COBALT, width=1)
        draw.ellipse([1554, iy_cur + 6, 1578, iy_cur + 30], fill=NAVY_MID)
        nw = draw.textlength(num, font=F_TINY)
        draw.text((1566 - nw / 2, iy_cur + 9), num, font=F_TINY, fill=WHITE)
        draw.text((1586, iy_cur + 6), title, font=F_SMALL_B, fill=NAVY_DARK)
        draw.text((1556, iy_cur + 31), desc, font=f_card_desc, fill=INK_MUTED, spacing=2)
        iy_cur += 72

    round_rect(draw, [bx0 + 16, by1 - 50, bx1 - 16, by1 - 12], 8, fill=SKY_LIGHT, outline=COBALT, width=2)
    draw.text((bx0 + 38, by1 - 40), "Software SolarFlow Twin: ESP32 + LoRaWAN / Wi-Fi Option", font=F_SMALL_B, fill=NAVY_DARK)

    # =========================================================================
    # 6. LOWER-RIGHT PANEL: LEGEND & ENGINEERING NOTES (1800..2372, 867..1435)
    # =========================================================================
    # Split cleanly into Legend (1800..2085) & Notes (2100..2372), matching KKC layout!
    lx0, ly0, lx1, ly1 = 1800, 867, 2085, 1435
    nx0, ny0, nx1, ny1 = 2100, 867, 2372, 1435

    round_rect(draw, [lx0, ly0, lx1, ly1], 10, fill=WHITE, outline=COBALT, width=3)
    pill_header(draw, (lx0 + lx1) // 2, ly0 + 32, "Legend")

    legend_rows = [
        ("pipe", "Pipe Line (DN100)"),
        ("center", "Center Line"),
        ("flange", "Flange Coupling"),
        ("valve", "Isolation Valve"),
        ("tripod", "Pipe Tripod Stand"),
        ("em", "EM Flow Meter"),
        ("press", "Pressure (0–10b)"),
        ("ip66", "IP66 4G + Solar"),
    ]
    ry = ly0 + 74
    row_h = 60
    draw.line([(lx0 + 88, ry), (lx0 + 88, ry + row_h * len(legend_rows))], fill=STEEL_LIGHT, width=1)
    for idx, (sym, label) in enumerate(legend_rows):
        y_top = ry + idx * row_h
        y_mid = y_top + row_h // 2
        draw.line([(lx0 + 12, y_top), (lx1 - 12, y_top)], fill=STEEL_LIGHT, width=1)
        sx = lx0 + 50
        if sym == "pipe":
            draw.line([(sx - 26, y_mid), (sx + 26, y_mid)], fill=INK, width=4)
        elif sym == "center":
            center_line(draw, (sx - 26, y_mid), (sx + 26, y_mid), fill=COBALT, width=2)
        elif sym == "flange":
            draw.ellipse([sx - 15, y_mid - 15, sx + 15, y_mid + 15], fill=STEEL_PALE, outline=INK, width=2)
            draw.ellipse([sx - 7, y_mid - 7, sx + 7, y_mid + 7], fill=WHITE, outline=INK, width=2)
        elif sym == "valve":
            draw.polygon([(sx - 16, y_mid - 12), (sx, y_mid), (sx - 16, y_mid + 12)], fill=WHITE, outline=INK, width=2)
            draw.polygon([(sx + 16, y_mid - 12), (sx, y_mid), (sx + 16, y_mid + 12)], fill=WHITE, outline=INK, width=2)
        elif sym == "tripod":
            draw.line([(sx, y_mid - 14), (sx - 16, y_mid + 14)], fill=INK, width=3)
            draw.line([(sx, y_mid - 14), (sx + 16, y_mid + 14)], fill=INK, width=3)
            draw.line([(sx - 12, y_mid + 4), (sx + 12, y_mid + 4)], fill=STEEL_DARK, width=2)
        elif sym == "em":
            round_rect(draw, [sx - 18, y_mid - 13, sx + 18, y_mid + 13], 4, fill=SKY_LIGHT, outline=NAVY_MID, width=2)
            draw.text((sx - 11, y_mid - 9), "EM", font=F_TINY, fill=NAVY_DARK)
        elif sym == "press":
            draw.ellipse([sx - 14, y_mid - 14, sx + 14, y_mid + 14], fill=WHITE, outline=COBALT, width=3)
            draw.text((sx - 5, y_mid - 9), "P", font=F_TINY, fill=NAVY_DARK)
        elif sym == "ip66":
            round_rect(draw, [sx - 15, y_mid - 14, sx + 15, y_mid + 14], 4, fill=CABINET_GREY, outline=NAVY_DARK, width=2)
            draw.line([(sx - 8, y_mid - 14), (sx - 8, y_mid - 22)], fill=INK, width=2)
            draw.rectangle([sx - 5, y_mid - 6, sx + 10, y_mid + 4], fill=SOLAR_BLUE)
        draw.text((lx0 + 100, y_mid - 10), label, font=F_BODY_B, fill=INK)
    draw.line([(lx0 + 12, ry + row_h * len(legend_rows)), (lx1 - 12, ry + row_h * len(legend_rows))], fill=STEEL_LIGHT, width=1)

    # Notes Panel
    round_rect(draw, [nx0, ny0, nx1, ny1], 10, fill=WHITE, outline=COBALT, width=3)
    pill_header(draw, (nx0 + nx1) // 2, ny0 + 32, "Notes")

    notes = [
        "1. All CAD dimensions\n   shown in mm (pilot rig).",
        "2. Pipe Range: 75–160 mm\n   CSP Mains (DN100 Ref).",
        "3. Standard IS / ASME B16.5\n   flanges + EPDM gaskets.",
        "4. Wetted Parts: SS316L\n   & food-grade PTFE liner.",
        "5. Power: Solar PV + MPPT\n   + LiFePO4 + DC SPD.",
        "6. Signal: Shielded 4–20mA\n   / RS485 -> 4G Gateway.",
        "7. Acoustic A/B optional;\n   dashboard demo uses\n   synthetic telemetry.",
    ]
    n_y = ny0 + 78
    for note in notes:
        draw.text((nx0 + 18, n_y), note, font=F_SMALL_B, fill=INK)
        n_y += 66
        if n_y < ny1 - 24:
            draw.line([(nx0 + 16, n_y - 10), (nx1 - 16, n_y - 10)], fill=STEEL_PALE, width=1)

    # =========================================================================
    # 7. BOTTOM ENGINEERING FOOTER BAR (1455..1600)
    # =========================================================================
    draw.rectangle([0, 1450, W, 1456], fill=GOLD)
    draw_gradient_bar(img, (0, 1456, W, H), NAVY_DARK, NAVY_MID, (7, 36, 94))
    draw = ImageDraw.Draw(img)

    # Left engineer helmet icon + project name
    draw.ellipse([28, 1474, 134, 1580], fill=COBALT, outline=GOLD, width=3)
    # Simple hardhat silhouette inside circle
    draw.arc([50, 1488, 112, 1546], start=180, end=360, fill=GOLD_BRIGHT, width=14)
    draw.rectangle([44, 1516, 118, 1524], fill=GOLD)
    draw.ellipse([64, 1524, 98, 1554], fill=(254, 215, 170))
    draw.rectangle([50, 1552, 112, 1574], fill=GOLD_BRIGHT)

    draw.text((156, 1480), "JALSETU • JALFLOW AI", font=F_BRAND_LG, fill=GOLD_BRIGHT)
    draw.text((156, 1528), "PS 1.2 — Butibori Nagar Parishad Smart Water Platform", font=F_BODY_B, fill=WHITE)
    draw.text((156, 1554), "Rust Axum (:8080)  •  SQLite + Polars + good_lp  •  LM Studio Qwen2.5-3B", font=F_SMALL, fill=SKY_LIGHT)

    # Right Golden Brush Pill matching KKC footer
    round_rect(draw, [1635, 1474, 2368, 1582], 24, fill=GOLD_BRIGHT, outline=WHITE, width=3)
    draw.text((1666, 1490), "Engineering Design for Resilient Cities", font=load_font(32, bold=True, italic=True), fill=NAVY_DARK)
    draw.text((1668, 1538), "Field Sensor BOM + Internal Cutaway Architecture (No Costing)", font=F_BODY_B, fill=NAVY_MID)

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    img.save(OUT_PATH, format="PNG")
    print(f"Saved 2D Engineering Sheet to {OUT_PATH}")


if __name__ == "__main__":
    build()
