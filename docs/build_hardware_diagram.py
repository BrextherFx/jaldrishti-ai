"""Generate a crisp 2400x1350 (16:9) Hardware & System Setup Diagram PNG for JALSETU / JalFlow AI.

Matches the white + royal/cobalt blue visual system and uses 2x supersampling for
razor-sharp typography, schematics, and arrows.
"""

from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

W, H = 2400, 1350

# Colors
WHITE = "#FFFFFF"
NAVY = "#0A2463"
ROYAL = "#1D4ED8"
COBALT = "#2563EB"
SKY = "#0EA5E9"
ICE = "#EFF6FF"
SOFT_BG = "#F8FAFC"
BORDER = "#CBD5E1"
SLATE_900 = "#0F172A"
SLATE_700 = "#334155"
SLATE_500 = "#64748B"
AMBER = "#D97706"
AMBER_BG = "#FFFBEB"
RED = "#DC2626"
RED_BG = "#FEF2F2"
GREEN = "#16A34A"
BLUE_LIGHT = "#93C5FD"


def load_font(size: int, bold: bool = False, mono: bool = False) -> ImageFont.FreeTypeFont:
    candidates = []
    if mono:
        candidates = [
            "C:/Windows/Fonts/consolab.ttf" if bold else "C:/Windows/Fonts/consola.ttf",
            "C:/Windows/Fonts/courbd.ttf" if bold else "C:/Windows/Fonts/cour.ttf",
        ]
    else:
        candidates = [
            "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
            "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
        ]
    for path in candidates:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def round_rect(draw: ImageDraw.ImageDraw, xy, r, fill, outline=None, width=2):
    draw.rounded_rectangle(xy, radius=r, fill=fill, outline=outline, width=width)


def draw_wrapped(
    draw: ImageDraw.ImageDraw,
    text: str,
    x: int,
    y: int,
    max_w: int,
    font: ImageFont.FreeTypeFont,
    fill: str,
    line_spacing: int = 8,
):
    words = text.split(" ")
    lines = []
    curr = ""
    for w in words:
        test = f"{curr} {w}".strip()
        bbox = draw.textbbox((0, 0), test, font=font)
        if bbox[2] - bbox[0] <= max_w or not curr:
            curr = test
        else:
            lines.append(curr)
            curr = w
    if curr:
        lines.append(curr)

    cy = y
    for line in lines:
        draw.text((x, cy), line, font=font, fill=fill)
        bbox = draw.textbbox((0, 0), line, font=font)
        cy += (bbox[3] - bbox[1]) + line_spacing
    return cy


def draw_arrow_right(draw: ImageDraw.ImageDraw, x1: int, y: int, x2: int, color: str, width: int = 5):
    draw.line([(x1, y), (x2 - 14, y)], fill=color, width=width)
    draw.polygon([(x2, y), (x2 - 18, y - 10), (x2 - 18, y + 10)], fill=color)


def draw_arrow_down(draw: ImageDraw.ImageDraw, x: int, y1: int, y2: int, color: str, width: int = 4):
    draw.line([(x, y1), (x, y2 - 12)], fill=color, width=width)
    draw.polygon([(x, y2), (x - 9, y2 - 16), (x + 9, y2 - 16)], fill=color)


def build_diagram(out_path: Path):
    img = Image.new("RGB", (W, H), WHITE)
    draw = ImageDraw.Draw(img)

    f_kicker = load_font(20, bold=True)
    f_title = load_font(42, bold=True)
    f_sub = load_font(22, bold=False)
    f_h2 = load_font(26, bold=True)
    f_h3 = load_font(21, bold=True)
    f_body = load_font(19, bold=False)
    f_small = load_font(17, bold=False)
    f_mono = load_font(20, bold=True, mono=True)
    f_big_num = load_font(34, bold=True, mono=True)

    # Top Royal Navy Header Banner
    draw.rectangle([0, 0, W, 150], fill=NAVY)
    draw.rectangle([60, 32, 74, 118], fill=SKY)
    draw.text((96, 26), "JALSETU + JALFLOW AI  |  BUTIBORI NAGAR PARISHAD (PS 1.2)", font=f_kicker, fill=BLUE_LIGHT)
    draw.text((96, 58), "Hardware Bill of Materials, 1 km Field Pilot & Full-Stack Setup", font=f_title, fill=WHITE)
    round_rect(draw, [1935, 38, 2340, 112], 14, fill="#123585", outline=SKY, width=2)
    draw.text((1965, 50), "PILOT FIRST STEP", font=load_font(16, bold=True), fill=BLUE_LIGHT)
    draw.text((1965, 74), "₹4.36 Lakh (5 Stations)", font=load_font(22, bold=True), fill=WHITE)

    # =========================================================================
    # COLUMN 1: PER-STATION HARDWARE & FIELD ENCLOSURE (x: 60 .. 830)
    # =========================================================================
    round_rect(draw, [60, 185, 830, 1255], 18, fill=SOFT_BG, outline=BORDER, width=2)
    draw.rectangle([60, 185, 830, 200], fill=COBALT)
    draw.text((90, 220), "1. SINGLE FIELD STATION HARDWARE", font=f_h2, fill=NAVY)
    draw.text((90, 256), "Base BOM: ₹57,200 / station (130 stations = ₹74.36 L)", font=f_sub, fill=ROYAL)

    # Solar Panel + Battery Schematic Box
    round_rect(draw, [90, 305, 800, 465], 14, fill=WHITE, outline=BORDER, width=2)
    # Draw mini solar icon
    draw.polygon([(125, 345), (215, 330), (235, 395), (145, 410)], fill=NAVY, outline=SKY)
    draw.line([(170, 338), (190, 403)], fill=BLUE_LIGHT, width=2)
    draw.line([(135, 377), (225, 362)], fill=BLUE_LIGHT, width=2)
    draw.text((260, 322), "Solar Panel & LiFePO4 Battery", font=f_h3, fill=NAVY)
    draw.text((645, 322), "₹5,000", font=f_mono, fill=COBALT)
    draw_wrapped(
        draw,
        "Cost allowance ₹5,000/site. Software SolarFlow models 150–250 W panel + 800–1,280 Wh battery backup & MPPT.",
        260,
        358,
        520,
        f_small,
        SLATE_700,
    )

    # Weatherproof Cabinet + 4G Gateway Box
    round_rect(draw, [90, 490, 800, 695], 14, fill=WHITE, outline=BORDER, width=2)
    # Mini enclosure + gateway icon
    round_rect(draw, [125, 520, 225, 650], 10, fill=ICE, outline=COBALT, width=3)
    draw.rectangle([142, 540, 208, 585], fill=NAVY)
    draw.text((152, 553), "4G", font=load_font(20, bold=True), fill=WHITE)
    draw.line([(175, 520), (175, 498)], fill=NAVY, width=4)
    draw.ellipse([169, 492, 181, 504], fill=SKY)
    draw.text((260, 508), "Industrial 4G Gateway + Enclosure", font=f_h3, fill=NAVY)
    draw.text((640, 508), "₹15,000", font=f_mono, fill=COBALT)
    draw_wrapped(
        draw,
        "2-channel analog-to-4G Ethernet gateway (₹13,000) + weatherproof IP enclosure & wiring (₹2,000).",
        260,
        544,
        520,
        f_small,
        SLATE_700,
    )
    round_rect(draw, [260, 622, 775, 675], 10, fill=ICE, outline=BLUE_LIGHT, width=1)
    draw.text((276, 636), "Uplink: 4G LTE (SIM ₹100/mo) / LoRaWAN edge telemetry", font=f_small, fill=NAVY)

    # Underground Pipe Cutaway Box (Flow Meter + Pressure Transmitter)
    round_rect(draw, [90, 720, 800, 1085], 14, fill=WHITE, outline=ROYAL, width=2)
    draw.text((115, 734), "Underground Pipe Tap (75–160 mm CSP)", font=f_h3, fill=NAVY)

    # Pipe Graphic (shifted slightly down to leave clean title headroom)
    draw.rectangle([115, 825, 775, 875], fill=NAVY)
    draw.rectangle([115, 835, 775, 865], fill=SKY)
    # Flow Meter Flange
    round_rect(draw, [235, 805, 345, 895], 10, fill=ROYAL, outline=WHITE, width=3)
    draw.text((268, 836), "EM", font=load_font(22, bold=True), fill=WHITE)
    # Pressure Transmitter Stem
    draw.rectangle([635, 785, 655, 825], fill=SLATE_700)
    draw.ellipse([618, 745, 672, 795], fill=WHITE, outline=COBALT, width=4)
    draw.text((637, 756), "P", font=load_font(20, bold=True), fill=NAVY)

    # Wiring up from sensors to gateway (routed around the box title)
    draw.line([(290, 805), (290, 782), (102, 782), (102, 708), (175, 708), (175, 650)], fill=COBALT, width=3)
    draw.line([(645, 745), (645, 700), (192, 700), (192, 650)], fill=SKY, width=3)

    draw.text((115, 905), "Electromagnetic Flow Meter (100 mm ref)", font=f_h3, fill=NAVY)
    draw.text((645, 905), "₹32,000", font=f_mono, fill=COBALT)
    draw_wrapped(draw, "Saitechflow reference (55.9% of hardware). Confirm 75–160 mm pipe quotes.", 115, 938, 650, f_small, SLATE_700)

    draw.text((115, 990), "Water Pressure Transmitter (0–10 bar)", font=f_h3, fill=NAVY)
    draw.text((645, 990), "₹5,200", font=f_mono, fill=COBALT)
    draw_wrapped(draw, "Nagpur listing starting price. Verify potable-water compatibility & range.", 115, 1022, 650, f_small, SLATE_700)

    # Optional Acoustic Add-on Callout
    round_rect(draw, [90, 1105, 800, 1230], 12, fill=AMBER_BG, outline=AMBER, width=2)
    draw.text((115, 1122), "Optional Acoustic Pinpoint Sensors (Excluded from Base Cost)", font=load_font(18, bold=True), fill=NAVY)
    draw_wrapped(
        draw,
        "250 m flow spacing flags section loss. Exact leak distance x = (L - c·Δt)/2 requires optional paired vibration/acoustic sensors.",
        115,
        1154,
        660,
        f_small,
        SLATE_700,
    )

    # Arrow Col 1 -> Col 2
    draw_arrow_right(draw, 835, 680, 890, COBALT, width=6)

    # =========================================================================
    # COLUMN 2: FIELD PILOT & MUNICIPAL ROLLOUT TOPOLOGY (x: 895 .. 1605)
    # =========================================================================
    round_rect(draw, [895, 185, 1605, 1255], 18, fill=SOFT_BG, outline=BORDER, width=2)
    draw.rectangle([895, 185, 1605, 200], fill=SKY)
    draw.text((925, 220), "2. FIELD DEPLOYMENT TOPOLOGY", font=f_h2, fill=NAVY)
    draw.text((925, 256), "Pilot First (₹4.36 L) → Municipal Scale (₹99.36 L)", font=f_sub, fill=ROYAL)

    # 1 km Linear Pilot Card
    round_rect(draw, [925, 305, 1575, 645], 14, fill=WHITE, outline=BORDER, width=2)
    draw.text((950, 324), "Phase 1: 1 km Field Pilot (5 Stations)", font=f_h3, fill=NAVY)
    draw.text((1425, 324), "₹4,36,000", font=f_mono, fill=COBALT)

    # 5 station linear diagram
    draw.rectangle([975, 425, 1525, 441], fill=COBALT)
    pts = ["0 m", "250 m", "500 m", "750 m", "1 km"]
    for i, lbl in enumerate(pts):
        px = 975 + i * 135
        col_pt = NAVY if i in (0, 4) else SKY
        draw.ellipse([px - 16, 417, px + 16, 449], fill=col_pt, outline=WHITE, width=3)
        draw.text((px - 22, 458), lbl, font=load_font(16, bold=True), fill=SLATE_900)
        draw.text((px - 18, 390), f"S{i+1}", font=load_font(15, bold=True), fill=ROYAL)

    draw_wrapped(
        draw,
        "• Hardware (5 × ₹57.2k): ₹2,86,000  |  Install & Civil: ₹75,000\n"
        "• Cloud & Dashboard: ₹50,000  |  Testing & Contingency: ₹25,000\n"
        "• Validates installed cost, false alarms, confirmed leaks & savings.",
        950,
        510,
        600,
        f_small,
        SLATE_700,
    )

    # Municipal Rollout 130 Stations Card
    round_rect(draw, [925, 670, 1575, 1045], 14, fill=WHITE, outline=BORDER, width=2)
    draw.text((950, 688), "Phase 2: Municipal Rollout (130 Sites)", font=f_h3, fill=NAVY)
    draw.text((1415, 688), "₹99,36,000", font=f_mono, fill=NAVY)
    draw_wrapped(
        draw,
        "Priority allocation across Butibori’s 55 km CSP network (pilot included; excludes MIDC):",
        950,
        724,
        600,
        f_small,
        SLATE_700,
    )
    alloc_bars = [
        ("High-Risk Stretches", 50, 130, NAVY),
        ("Residential Areas", 40, 130, ROYAL),
        ("Main Supply Lines", 25, 130, COBALT),
        ("Major Junctions", 15, 130, SKY),
    ]
    by = 785
    for label, count, total, col in alloc_bars:
        draw.text((950, by), label, font=f_small, fill=SLATE_900)
        bar_w = int((count / total) * 260)
        round_rect(draw, [1175, by + 3, 1435, by + 23], 6, fill="#E2E8F0")
        round_rect(draw, [1175, by + 3, 1175 + bar_w, by + 23], 6, fill=col)
        draw.text((1452, by), f"{count} sites", font=load_font(17, bold=True), fill=NAVY)
        by += 44

    draw_wrapped(
        draw,
        "Equipment: ₹74.36 L · Civil: ₹15 L · Cloud: ₹5 L · Contingency: ₹5 L",
        950,
        980,
        600,
        f_small,
        ROYAL,
    )

    # OPEX & 5-Yr TCO Card
    round_rect(draw, [925, 1070, 1575, 1230], 14, fill=NAVY, outline=SKY, width=2)
    draw.text((950, 1090), "ILLUSTRATIVE OPEX & MULTI-YEAR TCO", font=load_font(17, bold=True), fill=BLUE_LIGHT)
    draw.text((950, 1126), "₹6,06,000 / yr", font=f_big_num, fill=WHITE)
    draw.text((1265, 1126), "5-Yr TCO: ₹1.30 Cr", font=load_font(26, bold=True), fill=SKY)
    draw.text((950, 1180), "SIM (₹1.56L) · Cloud (₹0.60L) · Calib (₹2.60L) · Spares (₹1.30L) | Yr 1: ₹1.05 Cr", font=f_small, fill=BLUE_LIGHT)

    # Arrow Col 2 -> Col 3
    draw_arrow_right(draw, 1610, 680, 1665, COBALT, width=6)

    # =========================================================================
    # COLUMN 3: SOFTWARE, DETERMINISTIC RUST ENGINES & LOCAL AI (x: 1670 .. 2340)
    # =========================================================================
    round_rect(draw, [1670, 185, 2340, 1255], 18, fill=SOFT_BG, outline=BORDER, width=2)
    draw.rectangle([1670, 185, 2340, 200], fill=NAVY)
    draw.text((1700, 220), "3. JALFLOW AI SOFTWARE STACK", font=f_h2, fill=NAVY)
    draw.text((1700, 256), "Local-First Rust + MapLibre + Qwen2.5-3B", font=f_sub, fill=ROYAL)

    stack_cards = [
        (
            "Rust + Axum Gateway (:8080)",
            "REST (/api/v1/*) · Live /ws/live WebSocket · SQLite (SQLx) WAL persistence · OpenAPI /docs · CARTO tile proxy.",
            WHITE,
            COBALT,
        ),
        (
            "Deterministic Analytics & Physics",
            "• Forecasting: Polars MA vs Ridge Harmonic AR(1)\n• Anomalies: Z-score + Mass-balance residual\n• Allocation: good_lp (microlp) constrained LP\n• Leaks: Bernoulli, Continuity, Darcy & Acoustic",
            ICE,
            ROYAL,
        ),
        (
            "LM Studio Local AI (:1234/v1)",
            "Qwen2.5-3B-Instruct (temp 0.3) grounded in verified Rust snapshots. Never invents data or runs SQL; automatic offline fallback.",
            NAVY,
            SKY,
        ),
        (
            "React 19 + MapLibre GIS UI (:5173)",
            "11 operational modules: 8 Butibori/MIDC zones, 12 road-following pipes, 6 chowks, SolarFlow energy & CSV/PDF reports.",
            WHITE,
            NAVY,
        ),
    ]

    sy = 305
    for idx, (stitle, sbody, sbg, sacc) in enumerate(stack_cards):
        h_box = 225 if idx == 1 else 185
        if idx == 2:
            h_box = 195
        if idx == 3:
            h_box = 195
        round_rect(draw, [1700, sy, 2310, sy + h_box], 14, fill=sbg, outline=sacc if sbg == NAVY else BORDER, width=2)
        draw.rectangle([1700, sy, 1712, sy + h_box], fill=sacc)
        txt_title_col = WHITE if sbg == NAVY else NAVY
        txt_body_col = BLUE_LIGHT if sbg == NAVY else SLATE_700
        draw.text((1730, sy + 18), stitle, font=f_h3, fill=txt_title_col)
        draw_wrapped(draw, sbody, 1730, sy + 56, 555, f_small, txt_body_col, line_spacing=6)
        if idx < 3:
            draw_arrow_down(draw, 2005, sy + h_box + 2, sy + h_box + 28, COBALT, width=4)
        sy += h_box + 32

    # Bottom Footer
    draw.rectangle([0, 1285, W, H], fill="#F1F5F9")
    draw.text(
        (60, 1306),
        "Source: JALSETU_Project_Cost_and_Expenditures.md & JalFlow AI (github.com/BrextherFx/jaldrishti-ai)  |  Planning estimates in INR (₹); demo telemetry is synthetic.",
        font=f_small,
        fill=SLATE_500,
    )

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(str(out_path), format="PNG", dpi=(300, 300))
    print(f"Saved hardware & setup diagram to {out_path}")


if __name__ == "__main__":
    build_diagram(Path(__file__).resolve().parent / "JALSETU_Hardware_and_Setup_Diagram.png")
