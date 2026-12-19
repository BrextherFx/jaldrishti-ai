"""Generate the comprehensive 12-slide Hackathon Presentation Deck for JALSETU / JalFlow AI.

Covers Problem Statement (PS 1.2 Butibori), Solution, System Architecture, Geospatial Map,
Hydraulic & Acoustic Leak Detection, Polars Demand Forecasting & Anomaly Detection,
good_lp Constrained Allocation, SolarFlow Energy & Local Qwen2.5-3B AI,
JALSETU Phased Cost Plan, Agile Validation Roadmap, and Live Demo Flow.
"""

from pathlib import Path
from pptx import Presentation
from pptx.chart.data import CategoryChartData
from pptx.dml.color import RGBColor
from pptx.enum.chart import XL_CHART_TYPE, XL_LABEL_POSITION, XL_LEGEND_POSITION
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Inches, Pt

# Cohesive White + Royal/Cobalt Blue Corporate & Timeline Palette
WHITE = RGBColor(255, 255, 255)
NAVY = RGBColor(10, 36, 99)       # #0A2463
ROYAL = RGBColor(29, 78, 216)     # #1D4ED8
COBALT = RGBColor(37, 99, 235)    # #2563EB
SKY = RGBColor(14, 165, 233)      # #0EA5E9
ICE = RGBColor(239, 246, 255)     # #EFF6FF
SOFT_BG = RGBColor(248, 250, 252) # #F8FAFC
SLATE_900 = RGBColor(15, 23, 42)
SLATE_700 = RGBColor(51, 65, 85)
SLATE_500 = RGBColor(100, 116, 139)
BORDER = RGBColor(203, 213, 225)
BLUE_LIGHT = RGBColor(147, 197, 253)
AMBER = RGBColor(217, 119, 6)
AMBER_BG = RGBColor(255, 251, 235)
GREEN = RGBColor(22, 163, 74)
GREEN_BG = RGBColor(240, 253, 244)
RED = RGBColor(220, 38, 38)
RED_BG = RGBColor(254, 242, 242)

FONT_HEAD = "Segoe UI"
FONT_BODY = "Segoe UI"


def set_slide_bg(slide, color: RGBColor):
    fill = slide.background.fill
    fill.solid()
    fill.fore_color.rgb = color


def add_rect(slide, x, y, w, h, fill_color, border_color=None, border_pt=1.0, rounded=False):
    shape_type = MSO_SHAPE.ROUNDED_RECTANGLE if rounded else MSO_SHAPE.RECTANGLE
    shp = slide.shapes.add_shape(shape_type, Inches(x), Inches(y), Inches(w), Inches(h))
    shp.shadow.inherit = False
    if rounded:
        shp.adjustments[0] = 0.05
    shp.fill.solid()
    shp.fill.fore_color.rgb = fill_color
    if border_color is not None:
        shp.line.color.rgb = border_color
        shp.line.width = Pt(border_pt)
    else:
        shp.line.fill.background()
    return shp


def add_textbox(
    slide,
    x,
    y,
    w,
    h,
    text,
    font_size=12,
    bold=False,
    color=SLATE_900,
    align=PP_ALIGN.LEFT,
    valign=MSO_ANCHOR.TOP,
    font_name=FONT_BODY,
):
    tb = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = valign
    tf.margin_left = Inches(0.04)
    tf.margin_right = Inches(0.04)
    tf.margin_top = Inches(0.02)
    tf.margin_bottom = Inches(0.02)
    p = tf.paragraphs[0]
    p.alignment = align
    run = p.add_run()
    run.text = text
    run.font.name = font_name
    run.font.size = Pt(font_size)
    run.font.bold = bold
    run.font.color.rgb = color
    return tb


def add_bullets(slide, x, y, w, h, items, font_size=11, color=SLATE_700, space_after=5, lead_color=NAVY):
    tb = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.margin_left = Inches(0.04)
    tf.margin_right = Inches(0.04)
    tf.margin_top = Inches(0.02)
    tf.margin_bottom = Inches(0.02)
    for idx, (lead, body) in enumerate(items):
        p = tf.paragraphs[0] if idx == 0 else tf.add_paragraph()
        p.space_after = Pt(space_after)
        r1 = p.add_run()
        r1.text = f"▪  {lead}: " if lead else "▪  "
        r1.font.name = FONT_BODY
        r1.font.size = Pt(font_size)
        r1.font.bold = True
        r1.font.color.rgb = lead_color if lead else COBALT

        r2 = p.add_run()
        r2.text = body
        r2.font.name = FONT_BODY
        r2.font.size = Pt(font_size)
        r2.font.bold = False
        r2.font.color.rgb = color
    return tb


def add_header(slide, kicker, title, slide_num, dark=False):
    if not dark:
        add_rect(slide, 0, 0, 13.333, 1.08, WHITE)
        add_rect(slide, 0, 1.07, 13.333, 0.018, BORDER)
        add_rect(slide, 0.55, 0.24, 0.08, 0.62, ROYAL)
        add_textbox(slide, 0.74, 0.17, 9.2, 0.26, kicker.upper(), font_size=9.5, bold=True, color=COBALT)
        add_textbox(slide, 0.74, 0.42, 10.6, 0.50, title, font_size=21, bold=True, color=NAVY, font_name=FONT_HEAD)
        add_textbox(
            slide,
            11.2,
            0.34,
            1.60,
            0.35,
            f"JALSETU  |  {slide_num:02d}",
            font_size=10,
            bold=True,
            color=SLATE_500,
            align=PP_ALIGN.RIGHT,
        )
    else:
        add_rect(slide, 0, 0, 13.333, 1.12, NAVY)
        add_rect(slide, 0.55, 0.24, 0.08, 0.64, SKY)
        add_textbox(slide, 0.74, 0.17, 9.2, 0.26, kicker.upper(), font_size=9.5, bold=True, color=BLUE_LIGHT)
        add_textbox(slide, 0.74, 0.42, 10.6, 0.52, title, font_size=21, bold=True, color=WHITE, font_name=FONT_HEAD)
        add_textbox(
            slide,
            11.2,
            0.34,
            1.60,
            0.35,
            f"JALSETU  |  {slide_num:02d}",
            font_size=10,
            bold=True,
            color=BLUE_LIGHT,
            align=PP_ALIGN.RIGHT,
        )


def add_footer(slide, text="JALSETU / JalFlow AI · PS 1.2 Butibori Nagar Parishad · Synthetic Demo + INR Cost Plan"):
    add_rect(slide, 0.55, 7.12, 12.23, 0.015, BORDER)
    add_textbox(slide, 0.55, 7.16, 12.23, 0.26, text, font_size=8.5, color=SLATE_500)


def style_table(table, col_widths, total_last_row=False, align_cols_right_from=1):
    for i, w in enumerate(col_widths):
        table.columns[i].width = Inches(w)

    n_rows = len(table.rows)
    for r_idx, row in enumerate(table.rows):
        is_header = r_idx == 0
        is_total = total_last_row and (r_idx == n_rows - 1)
        for c_idx, cell in enumerate(row.cells):
            cell.vertical_anchor = MSO_ANCHOR.MIDDLE
            cell.margin_left = Inches(0.10)
            cell.margin_right = Inches(0.10)
            cell.margin_top = Inches(0.05)
            cell.margin_bottom = Inches(0.05)
            fill = cell.fill
            fill.solid()
            if is_header:
                fill.fore_color.rgb = NAVY
            elif is_total:
                fill.fore_color.rgb = ICE
            elif r_idx % 2 == 1:
                fill.fore_color.rgb = WHITE
            else:
                fill.fore_color.rgb = SOFT_BG

            for p in cell.text_frame.paragraphs:
                p.alignment = PP_ALIGN.RIGHT if (c_idx >= align_cols_right_from) else PP_ALIGN.LEFT
                for run in p.runs:
                    run.font.name = FONT_BODY
                    run.font.size = Pt(10)
                    run.font.bold = is_header or is_total
                    if is_header:
                        run.font.color.rgb = WHITE
                    elif is_total:
                        run.font.color.rgb = NAVY
                    else:
                        run.font.color.rgb = SLATE_900 if c_idx == 0 else SLATE_700


def build_hackathon_deck(output_path: Path):
    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    blank = prs.slide_layouts[6]

    # =========================================================================
    # SLIDE 1: Hackathon Pitch Title Cover
    # =========================================================================
    s1 = prs.slides.add_slide(blank)
    set_slide_bg(s1, WHITE)

    add_rect(s1, 7.60, 0, 5.733, 7.5, NAVY)
    for offset, col, width in [(7.30, ROYAL, 0.42), (7.90, COBALT, 0.22), (8.28, SKY, 0.10)]:
        stripe = s1.shapes.add_shape(MSO_SHAPE.PARALLELOGRAM, Inches(offset), Inches(-0.2), Inches(width), Inches(7.9))
        stripe.shadow.inherit = False
        stripe.adjustments[0] = 0.22
        stripe.fill.solid()
        stripe.fill.fore_color.rgb = col
        stripe.line.fill.background()

    # Right Navy Platform Capabilities Card
    add_rect(s1, 8.70, 1.15, 4.05, 5.20, RGBColor(15, 48, 122), border_color=SKY, border_pt=1.2, rounded=True)
    add_textbox(s1, 8.95, 1.38, 3.55, 0.30, "SYSTEM HIGHLIGHTS", font_size=10, bold=True, color=BLUE_LIGHT)
    highlights = [
        ("Geospatial Grid", "8 Butibori & MIDC Zones · 12 Road Pipelines"),
        ("Deterministic Core", "Rust + Axum + SQLite + Polars + good_lp"),
        ("Hydraulic Physics", "Bernoulli, Continuity, Darcy & Acoustic Pin"),
        ("Solar IoT Ready", "8 SolarFlow Nodes (ESP32 + LiFePO4 + 4G)"),
        ("Local Private AI", "LM Studio Qwen2.5-3B + Offline Fallback"),
        ("Phased Cost Plan", "₹4.36 L 1 km Pilot → ₹99.36 L Rollout"),
    ]
    hy = 1.82
    for lbl, val in highlights:
        add_textbox(s1, 8.95, hy, 3.55, 0.22, lbl, font_size=9.5, color=BLUE_LIGHT)
        add_textbox(s1, 8.95, hy + 0.20, 3.55, 0.28, val, font_size=11.5, bold=True, color=WHITE)
        add_rect(s1, 8.95, hy + 0.54, 3.55, 0.012, RGBColor(59, 130, 246))
        hy += 0.68

    add_rect(s1, 0.70, 0.85, 0.95, 0.08, COBALT)
    add_textbox(s1, 0.70, 1.05, 6.2, 0.32, "PS 1.2 · BUTIBORI NAGAR PARISHAD · HACKATHON PITCH", font_size=10.5, bold=True, color=COBALT)
    add_textbox(s1, 0.70, 1.48, 6.3, 1.45, "JALSETU | JalFlow AI\nSmart Water Intelligence", font_size=34, bold=True, color=NAVY, font_name=FONT_HEAD)
    add_textbox(
        s1,
        0.70,
        3.08,
        6.1,
        1.05,
        "An end-to-end municipal water monitoring, demand forecasting, hydraulic leak localization, and constrained LP allocation platform built for Butibori, Nagpur.",
        font_size=14,
        color=SLATE_700,
    )

    meta = [
        ("PROBLEM STATEMENT", "PS 1.2 Butibori", "55 km CSP distribution grid"),
        ("CORE ENGINE", "Rust + React + GIS", "11/11 backend tests passing"),
        ("PILOT BUDGET", "₹4.36 L First Step", "1 km · 5 solar-4G stations"),
    ]
    for i, (h, v, sub) in enumerate(meta):
        cx = 0.70 + i * 2.15
        add_rect(s1, cx, 5.05, 1.98, 0.04, COBALT)
        add_textbox(s1, cx, 5.18, 1.98, 0.24, h, font_size=9, bold=True, color=SLATE_500)
        add_textbox(s1, cx, 5.44, 2.08, 0.34, v, font_size=13, bold=True, color=NAVY)
        add_textbox(s1, cx, 5.82, 2.08, 0.38, sub, font_size=9.5, color=SLATE_700)

    # =========================================================================
    # SLIDE 2: Problem Statement & Municipal Need
    # =========================================================================
    s2 = prs.slides.add_slide(blank)
    set_slide_bg(s2, WHITE)
    add_header(s2, "01 · Problem Context", "Why Butibori Nagar Parishad Needs Smart Water Intelligence", 2, dark=True)

    # Top Context Strip
    add_rect(s2, 0.55, 1.38, 12.23, 0.92, ICE, border_color=BLUE_LIGHT, rounded=True)
    add_textbox(
        s2,
        0.80,
        1.52,
        11.7,
        0.66,
        "Butibori’s City Sanitation Plan (Ch. 6, Sec 6.13.4) records a 55 km historical municipal network (75–160 mm pipes) serving growing town wards alongside adjacent MIDC Phase I & II industrial corridors. Managing shortages and losses manually leaves operators reactive rather than predictive.",
        font_size=11.5,
        color=SLATE_900,
    )

    challenges = [
        ("Unseen Distribution Losses", "Without paired inlet/outlet telemetry across 250 m stretches, non-revenue water loss goes unnoticed until pressure collapses.", RED, RED_BG),
        ("Unfair Shortage Cuts", "During supply deficits, proportional cuts treat critical civic/hospital zones identically to industrial loads, risking essential services.", AMBER, AMBER_BG),
        ("No Demand Forecasting", "Operators lack diurnal hourly/daily forecasts distinguishing residential morning/evening peaks from MIDC daytime plateaus.", ROYAL, ICE),
        ("Unsafe CapEx & AI Risk", "Municipalities cannot risk crore-scale hardware deployments or unverified cloud LLM hallucinations on critical water infrastructure.", NAVY, SOFT_BG),
    ]
    for i, (ct, cd, acc, bg) in enumerate(challenges):
        col = i % 2
        row = i // 2
        cx = 0.55 + col * 6.24
        cy = 2.55 + row * 2.15
        add_rect(s2, cx, cy, 5.99, 1.92, bg, border_color=BORDER, rounded=True)
        add_rect(s2, cx, cy, 0.10, 1.92, acc)
        add_textbox(s2, cx + 0.28, cy + 0.22, 5.45, 0.35, ct, font_size=14, bold=True, color=NAVY)
        add_textbox(s2, cx + 0.28, cy + 0.65, 5.45, 1.05, cd, font_size=11.5, color=SLATE_700)
    add_footer(s2)

    # =========================================================================
    # SLIDE 3: Our Solution — JALSETU / JalFlow AI
    # =========================================================================
    s3 = prs.slides.add_slide(blank)
    set_slide_bg(s3, WHITE)
    add_header(s3, "02 · Our Solution", "JALSETU + JalFlow AI: Software-First Intelligence + Phased Hardware", 3)

    pillars = [
        ("01", "Live GIS Network Digital Twin", "Interactive MapLibre GL JS command centre mapped to real Butibori/MIDC OSM/Google roads, 6 chowks/roundabouts, and animated flow particles.", COBALT),
        ("02", "Deterministic Rust Analytics", "Polars demand forecasting, Z-score & mass-balance anomaly alerts, 4-equation hydraulic leak physics, and good_lp constrained allocation.", NAVY),
        ("03", "Solar-Powered Field Nodes", "8 SolarFlow stations (SOL-A–SOL-H) modeling solar generation, LiFePO4 battery autonomy, and LoRaWAN/4G uptime isolated from water math.", SKY),
        ("04", "Grounded Local AI + Clear ROI", "Private LM Studio (Qwen2.5-3B) explanations grounded in verified Rust snapshots, backed by a ₹4.36 L 1 km pilot validation plan.", ROYAL),
    ]
    for i, (num, pt, pd, col) in enumerate(pillars):
        px = 0.55 + i * 3.12
        add_rect(s3, px, 1.42, 2.92, 3.65, SOFT_BG, border_color=BORDER, rounded=True)
        add_rect(s3, px, 1.42, 2.92, 0.08, col)
        badge = s3.shapes.add_shape(MSO_SHAPE.OVAL, Inches(px + 0.20), Inches(1.68), Inches(0.48), Inches(0.48))
        badge.shadow.inherit = False
        badge.fill.solid()
        badge.fill.fore_color.rgb = col
        badge.line.fill.background()
        add_textbox(s3, px + 0.20, 1.75, 0.48, 0.32, num, font_size=12, bold=True, color=WHITE, align=PP_ALIGN.CENTER)
        add_textbox(s3, px + 0.20, 2.30, 2.52, 0.55, pt, font_size=13.5, bold=True, color=NAVY)
        add_textbox(s3, px + 0.20, 2.92, 2.52, 1.95, pd, font_size=11, color=SLATE_700)

    # Bottom Engineering Honesty Strip
    add_rect(s3, 0.55, 5.32, 12.23, 1.50, NAVY, rounded=True)
    add_textbox(s3, 0.82, 5.48, 11.7, 0.32, "BUILT AS A WORKING FULL-STACK PROTOTYPE — ZERO STATIC MOCKUPS", font_size=12, bold=True, color=BLUE_LIGHT)
    add_bullets(
        s3,
        0.82,
        5.84,
        11.7,
        0.88,
        [
            ("Strict Data Integrity", "All demo telemetry is flagged is_simulated = true; no invented municipal readings are ever represented as verified Butibori field blueprints."),
            ("Production Stack", "Rust (Axum, Tokio, SQLx, Polars, good_lp) + React 19 + TypeScript + Vite + MapLibre GL JS + Recharts + LM Studio."),
        ],
        font_size=10.8,
        color=WHITE,
        lead_color=SKY,
        space_after=4,
    )
    add_footer(s3)

    # =========================================================================
    # SLIDE 4: End-to-End System Architecture
    # =========================================================================
    s4 = prs.slides.add_slide(blank)
    set_slide_bg(s4, WHITE)
    add_header(s4, "03 · System Architecture", "Modular 5-Layer Architecture: Deterministic Rust Core & Private AI Proxy", 4)

    layers = [
        ("1. Telemetry Layer", "32 Synthetic Flow, Level & Pressure Sensors + 8 SolarFlow IoT Nodes", "Unit-consistent m³/hr, %, kPa, W, Wh", ICE, COBALT),
        ("2. Rust API & Persistence", "Axum REST (/api/v1/*) + /ws/live WebSocket + SQLite (SQLx) + CARTO Proxy", "Parameterized SQL · OpenAPI /docs · CORS", SOFT_BG, NAVY),
        ("3. Intelligence Engines", "Polars Forecasting · Anomaly Detection · good_lp LP · Hydraulic Physics", "100% deterministic Rust math (no LLM math)", ICE, ROYAL),
        ("4. Local AI Gateway", "Backend-only LM Studio Proxy (Qwen2.5-3B-Instruct, 127.0.0.1:1234/v1)", "SSE streaming · Read-only context · Fallback", SOFT_BG, SKY),
        ("5. Command Centre UI", "React 19 + TS + MapLibre GL JS + Recharts + Motion + Zustand (11 Routes)", "Unslop dark obsidian UI · CSV & PDF export", ICE, NAVY),
    ]
    for i, (lt, lm, lb, bg, acc) in enumerate(layers):
        lx = 0.55 + i * 2.48
        add_rect(s4, lx, 1.48, 2.30, 3.45, bg, border_color=BORDER, rounded=True)
        add_rect(s4, lx, 1.48, 2.30, 0.42, acc)
        add_textbox(s4, lx + 0.10, 1.54, 2.10, 0.30, lt, font_size=11, bold=True, color=WHITE, align=PP_ALIGN.CENTER)
        add_textbox(s4, lx + 0.14, 2.08, 2.02, 1.65, lm, font_size=11, bold=True, color=SLATE_900)
        add_rect(s4, lx + 0.14, 3.88, 2.02, 0.015, BORDER)
        add_textbox(s4, lx + 0.14, 4.00, 2.02, 0.78, lb, font_size=9.8, color=SLATE_700)
        if i < 4:
            arr = s4.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, Inches(lx + 2.32), Inches(3.05), Inches(0.14), Inches(0.24))
            arr.shadow.inherit = False
            arr.fill.solid()
            arr.fill.fore_color.rgb = COBALT
            arr.line.fill.background()

    # Security & Guardrails Panel
    add_rect(s4, 0.55, 5.18, 12.23, 1.65, SOFT_BG, border_color=BORDER, rounded=True)
    add_textbox(s4, 0.80, 5.32, 11.7, 0.30, "Architectural Guardrails & Separation of Concerns", font_size=13, bold=True, color=NAVY)
    add_bullets(
        s4,
        0.80,
        5.66,
        11.7,
        1.05,
        [
            ("Zero Exposed Keys", "Both the LM Studio local endpoint and CARTO Basemaps API key remain strictly on the Rust server (loaded via .env / tile proxy)."),
            ("AI Safety Boundary", "Qwen2.5-3B receives a read-only validated JSON/text snapshot; it never generates sensor readings, executes SQL, or alters allocations."),
            ("Graceful Resilience", "If LM Studio is offline, the Rust proxy seamlessly delivers a deterministic operational summary so municipal operators never lose visibility."),
        ],
        font_size=10.5,
    )
    add_footer(s4)

    # =========================================================================
    # SLIDE 5: Geospatial Command Map & 8-Zone Road Network
    # =========================================================================
    s5 = prs.slides.add_slide(blank)
    set_slide_bg(s5, WHITE)
    add_header(s5, "04 · Geospatial Digital Twin", "Road-Aligned Butibori & MIDC Network Across 8 Supply Zones", 5)

    # Left: 8-Zone Table
    add_textbox(s5, 0.55, 1.32, 6.9, 0.32, "8 Illustrative Distribution Zones (Google/OSM Corridors)", font_size=13, bold=True, color=NAVY)
    t_zones = s5.shapes.add_table(9, 3, Inches(0.55), Inches(1.70), Inches(7.15), Inches(4.25)).table
    z_rows = [
        ("Zone & Locality", "Corridor Focus", "Priority"),
        ("Zone A · Butibori Town & Bus Stand", "Urban Residential & NH-44 Core", "0.85"),
        ("Zone B · MIDC Phase I · Bharkas", "MDR39 Industrial & Logistics", "0.65"),
        ("Zone C · Takalghat Town", "Southern Residential & Peri-Urban", "0.75"),
        ("Zone D · NH-44 Civil & Hospital Hub", "Critical Civic & Healthcare Load", "1.00"),
        ("Zone E · MIDC Phase II · J-Layout A/B", "Phase II Industrial Sectors A & B", "0.70"),
        ("Zone F · MIDC Phase II · Pipri C/D & BSF", "Sectors C/D, Water Tank & BSF Area", "0.80"),
        ("Zone G · Mandawa & Kanholibara Rd", "Samruddhi / Kanholibara Transition", "0.72"),
        ("Zone H · Kolar & Umred Road East", "SH-264 Eastern Growth Corridor", "0.78"),
    ]
    for r, row in enumerate(z_rows):
        for c, val in enumerate(row):
            t_zones.cell(r, c).text = val
    style_table(t_zones, [3.25, 2.95, 0.95], total_last_row=False, align_cols_right_from=2)

    add_rect(s5, 0.55, 6.10, 7.15, 0.78, ICE, border_color=BLUE_LIGHT, rounded=True)
    add_textbox(
        s5,
        0.75,
        6.20,
        6.75,
        0.58,
        "Map Features: 12 pipelines routed along actual OSRM road curves & 6 chowks/roundabouts, animated directional flow droplets, 2D/3D pitch toggle, layer toggles (zones, pipes, tanks, meters, solar, acoustic leak pins), and live inspector.",
        font_size=10,
        color=SLATE_700,
    )

    # Right: Donut Chart of 130-Station Allocation
    add_rect(s5, 7.95, 1.32, 4.83, 5.56, SOFT_BG, border_color=BORDER, rounded=True)
    add_textbox(s5, 8.18, 1.48, 4.4, 0.35, "130 Planned Stations by Zone Role", font_size=13, bold=True, color=NAVY)
    z_chart_data = CategoryChartData()
    z_chart_data.categories = ["High-Risk (50)", "Residential (40)", "Main Supply (25)", "Junctions (15)"]
    z_chart_data.add_series("Stations", (50, 40, 25, 15))
    zc_frame = s5.shapes.add_chart(
        XL_CHART_TYPE.DOUGHNUT, Inches(8.15), Inches(1.90), Inches(4.42), Inches(3.85), z_chart_data
    )
    zc = zc_frame.chart
    zc.has_title = False
    zc.has_legend = True
    zc.legend.position = XL_LEGEND_POSITION.BOTTOM
    zc.legend.include_in_layout = False
    zc.legend.font.size = Pt(9.5)
    zp = zc.plots[0]
    zp.has_data_labels = True
    zp.data_labels.show_percentage = True
    zp.data_labels.show_value = False
    zp.data_labels.font.size = Pt(10)
    zp.data_labels.font.bold = True
    zp.data_labels.font.color.rgb = WHITE
    for i, col in enumerate([NAVY, ROYAL, SKY, BLUE_LIGHT]):
        pt = zp.series[0].points[i]
        pt.format.fill.solid()
        pt.format.fill.fore_color.rgb = col

    add_textbox(
        s5,
        8.20,
        5.90,
        4.35,
        0.82,
        "2 Reservoirs (Turkmari WTP & Takalghat) · 3 Pump Stations · 32 Flow/Tank Sensors · CARTO Dark Matter tiles via Rust proxy.",
        font_size=10,
        color=SLATE_700,
        align=PP_ALIGN.CENTER,
    )
    add_footer(s5)

    # =========================================================================
    # SLIDE 6: Hydraulic & Acoustic Leak Localization Engine
    # =========================================================================
    s6 = prs.slides.add_slide(blank)
    set_slide_bg(s6, WHITE)
    add_header(s6, "05 · Physics-Based Leak Localization", "Bernoulli, Continuity, Darcy–Weisbach & Acoustic Wave Pinpointing", 6)

    eqs = [
        ("1. Bernoulli’s Principle", "H = P/(ρg) + v²/(2g) + z", "Tracks upstream-to-downstream total hydraulic energy head & elevation drop across each segment."),
        ("2. Continuity Equation", "ΔQ = Q_in − Q_out = A·Δv", "Measures volumetric flow deficit (m³/hr & %) between segment inlet and outlet flow meters."),
        ("3. Darcy–Weisbach", "h_f = f · (L/D) · (v²/2g)", "Computes expected pipe friction pressure drop to isolate excess anomalous ΔP_excess (kPa)."),
        ("4. Acoustic Propagation", "x = (L − c · Δt) / 2", "Converts arrival time offset Δt and pipe wave speed c into exact distance x (m) from Sensor A."),
    ]
    for i, (et, ef, ed) in enumerate(eqs):
        ex = 0.55 + i * 3.12
        add_rect(s6, ex, 1.38, 2.92, 2.15, SOFT_BG, border_color=BORDER, rounded=True)
        add_rect(s6, ex, 1.38, 2.92, 0.08, RED if i == 3 else ROYAL)
        add_textbox(s6, ex + 0.16, 1.54, 2.60, 0.28, et, font_size=11.5, bold=True, color=NAVY)
        add_textbox(s6, ex + 0.16, 1.88, 2.60, 0.36, ef, font_size=12.5, bold=True, color=COBALT if i < 3 else RED)
        add_textbox(s6, ex + 0.16, 2.34, 2.60, 1.05, ed, font_size=10, color=SLATE_700)

    # Bottom Interactive Pipe Pinpointing Schematic
    add_rect(s6, 0.55, 3.74, 12.23, 2.25, ICE, border_color=BLUE_LIGHT, rounded=True)
    add_textbox(s6, 0.80, 3.88, 11.7, 0.30, "Acoustic Cross-Correlation Mapped Directly Onto GeoJSON Pipelines (/leaks & /map)", font_size=13, bold=True, color=NAVY)

    # Pipe graphic inside schematic
    add_rect(s6, 1.55, 4.86, 10.2, 0.18, NAVY)
    add_rect(s6, 1.55, 4.86, 6.45, 0.18, COBALT)
    s_a = s6.shapes.add_shape(MSO_SHAPE.OVAL, Inches(1.32), Inches(4.68), Inches(0.52), Inches(0.52))
    s_a.shadow.inherit = False
    s_a.fill.solid()
    s_a.fill.fore_color.rgb = COBALT
    s_a.line.color.rgb = WHITE
    s_a.line.width = Pt(2)
    add_textbox(s6, 1.32, 4.78, 0.52, 0.30, "A", font_size=12, bold=True, color=WHITE, align=PP_ALIGN.CENTER)
    add_textbox(s6, 0.85, 5.26, 1.5, 0.45, "Upstream Sensor A\nP₁, Q_in, t_A", font_size=9.5, bold=True, color=NAVY, align=PP_ALIGN.CENTER)

    s_b = s6.shapes.add_shape(MSO_SHAPE.OVAL, Inches(11.48), Inches(4.68), Inches(0.52), Inches(0.52))
    s_b.shadow.inherit = False
    s_b.fill.solid()
    s_b.fill.fore_color.rgb = SKY
    s_b.line.color.rgb = WHITE
    s_b.line.width = Pt(2)
    add_textbox(s6, 11.48, 4.78, 0.52, 0.30, "B", font_size=12, bold=True, color=WHITE, align=PP_ALIGN.CENTER)
    add_textbox(s6, 10.95, 5.26, 1.55, 0.45, "Downstream Sensor B\nP₂, Q_out, t_B", font_size=9.5, bold=True, color=NAVY, align=PP_ALIGN.CENTER)

    leak_pin = s6.shapes.add_shape(MSO_SHAPE.OVAL, Inches(7.80), Inches(4.73), Inches(0.42), Inches(0.42))
    leak_pin.shadow.inherit = False
    leak_pin.fill.solid()
    leak_pin.fill.fore_color.rgb = RED
    leak_pin.line.color.rgb = WHITE
    leak_pin.line.width = Pt(2)
    add_textbox(s6, 6.75, 4.28, 2.5, 0.35, "Pinpointed Suspected Leak [lat, lng]", font_size=10, bold=True, color=RED, align=PP_ALIGN.CENTER)
    add_textbox(s6, 3.80, 5.25, 2.6, 0.30, "← x = (L − c·Δt)/2 →", font_size=10.5, bold=True, color=NAVY, align=PP_ALIGN.CENTER)
    add_textbox(s6, 8.80, 5.25, 2.1, 0.30, "← L − x →", font_size=10.5, bold=True, color=SLATE_700, align=PP_ALIGN.CENTER)

    # Safety note
    add_rect(s6, 0.55, 6.18, 12.23, 0.68, AMBER_BG, border_color=AMBER, rounded=True)
    add_textbox(
        s6,
        0.80,
        6.30,
        11.7,
        0.44,
        "Safety & Engineering Rule: Acoustic & hydraulic residuals are flagged strictly as investigation indicators for field crew dispatch—never presented as proof of an actual municipal pipe break.",
        font_size=10.5,
        bold=True,
        color=SLATE_900,
    )
    add_footer(s6)

    # =========================================================================
    # SLIDE 7: Demand Forecasting & Anomaly Detection
    # =========================================================================
    s7 = prs.slides.add_slide(blank)
    set_slide_bg(s7, WHITE)
    add_header(s7, "06 · Predictive Analytics", "Polars Demand Forecasting & Multi-Signal Anomaly Detection", 7)

    # Left: Demand Forecasting
    add_rect(s7, 0.55, 1.38, 6.00, 5.45, SOFT_BG, border_color=BORDER, rounded=True)
    add_rect(s7, 0.55, 1.38, 6.00, 0.08, COBALT)
    add_textbox(s7, 0.80, 1.58, 5.5, 0.35, "Demand Forecasting Engine (Rust + Polars)", font_size=14, bold=True, color=NAVY)
    add_bullets(
        s7,
        0.80,
        2.05,
        5.5,
        4.5,
        [
            ("Two-Model Benchmark", "Pairs a Polars rolling moving-average baseline against a 7-feature Ridge Harmonic Autoregressive model (ridge-harmonic-ar1-v1.0)."),
            ("Diurnal Feature Engineering", "Captures fundamental & bimodal morning/evening cycles via sin/cos harmonics plus lag-1 and rolling average anchors."),
            ("Withheld Holdout Validation", "Automatically scores MAE, RMSE, and MAPE against withheld synthetic observations before generating forward predictions."),
            ("Multi-Horizon Output", "Produces 24-hour hourly forecasts and 7-day daily averages with 90% confidence intervals, visually distinct from measured values."),
        ],
        font_size=11,
        space_after=10,
    )

    # Right: Anomaly Detection
    add_rect(s7, 6.78, 1.38, 6.00, 5.45, SOFT_BG, border_color=BORDER, rounded=True)
    add_rect(s7, 6.78, 1.38, 6.00, 0.08, AMBER)
    add_textbox(s7, 7.03, 1.58, 5.5, 0.35, "Anomaly Detection & Alert Workflow", font_size=14, bold=True, color=NAVY)
    add_bullets(
        s7,
        7.03,
        2.05,
        5.5,
        4.5,
        [
            ("Polars Trailing Z-Score", "Detects sudden flow spikes (> 2.4σ) against each zone’s trailing 24-point rolling mean and standard deviation."),
            ("Mass-Balance Residual", "Monitors outlet_flow vs zone_consumption divergence; flags >14% unexplained distribution gaps (e.g., MIDC Zone B demo)."),
            ("Low-Reserve & Isolation Index", "Combines tank reserve thresholds (<30%) and multivariate isolation scoring into low/medium/high/critical alerts."),
            ("Operator Triage Loop", "Alerts enter SQLite with deduplication and full status lifecycle: Open → Investigating → Resolved / Dismissed."),
        ],
        font_size=11,
        space_after=10,
    )
    add_footer(s7)

    # =========================================================================
    # SLIDE 8: Deterministic Constrained Water Allocation (good_lp)
    # =========================================================================
    s8 = prs.slides.add_slide(blank)
    set_slide_bg(s8, WHITE)
    add_header(s8, "07 · Water Allocation Optimisation", "Deterministic LP Engine (good_lp) Protects Essential Zones Under Shortage", 8)

    # Left: LP formulation + benefits
    add_rect(s8, 0.55, 1.38, 5.55, 2.50, NAVY, rounded=True)
    add_textbox(s8, 0.80, 1.54, 5.05, 0.30, "MATHEMATICAL FORMULATION (MICROLP SOLVER)", font_size=10, bold=True, color=BLUE_LIGHT)
    add_textbox(s8, 0.80, 1.88, 5.05, 0.42, "Minimise  ∑ wᵢ · (Demandᵢ − Allocatedᵢ)", font_size=15, bold=True, color=WHITE)
    add_bullets(
        s8,
        0.80,
        2.38,
        5.05,
        1.40,
        [
            ("Supply Cap", "∑ Allocatedᵢ ≤ Available Supply (m³/hr)"),
            ("Demand Bounds", "0 ≤ Allocatedᵢ ≤ Forecast Demandᵢ"),
            ("Essential Floor", "Allocatedᵢ ≥ min(MinServiceᵢ, Demandᵢ) with priority slack if emergency deficit"),
        ],
        font_size=10.5,
        color=WHITE,
        lead_color=SKY,
        space_after=4,
    )

    add_rect(s8, 0.55, 4.05, 5.55, 2.80, ICE, border_color=BLUE_LIGHT, rounded=True)
    add_textbox(s8, 0.80, 4.22, 5.05, 0.32, "Why LP Beats Proportional Rationing", font_size=13, bold=True, color=NAVY)
    add_bullets(
        s8,
        0.80,
        4.60,
        5.05,
        2.10,
        [
            ("Critical Hub Protected", "In a 450 m³/hr shortage demo, Zone D (Civic & Hospital, priority 1.00) keeps 100% of demand vs ~22% cut under proportional rationing."),
            ("Lower Weighted Unmet", "Reduces priority-weighted unmet demand immediately while guaranteeing minimum essential service floors across every zone."),
            ("Audit Trail & Speed", "Pure-Rust LP solves in milliseconds and persists every run to SQLite for before/after municipal audit."),
        ],
        font_size=10.5,
        space_after=5,
    )

    # Right: Column Chart illustrating Proportional vs LP under 450 m3/hr Shortage
    add_rect(s8, 6.32, 1.38, 6.46, 5.47, SOFT_BG, border_color=BORDER, rounded=True)
    add_textbox(s8, 6.56, 1.54, 6.0, 0.32, "Illustrative Shortage Demo (450 m³/hr Available vs 577 m³/hr Demand)", font_size=12.5, bold=True, color=NAVY)
    lp_data = CategoryChartData()
    lp_data.categories = ["Zone D (Civic)", "Zone A (Town)", "Zone C (Takalghat)", "Zone B (MIDC)"]
    lp_data.add_series("Forecast Demand", (76.3, 197.9, 120.0, 183.1))
    lp_data.add_series("Proportional Cut", (59.5, 154.3, 93.6, 142.7))
    lp_data.add_series("Optimised Rust LP", (76.3, 197.9, 105.8, 70.0))
    lp_frame = s8.shapes.add_chart(
        XL_CHART_TYPE.COLUMN_CLUSTERED, Inches(6.48), Inches(1.96), Inches(6.14), Inches(4.70), lp_data
    )
    lpc = lp_frame.chart
    lpc.has_title = False
    lpc.has_legend = True
    lpc.legend.position = XL_LEGEND_POSITION.TOP
    lpc.legend.include_in_layout = False
    lpc.legend.font.size = Pt(9.5)
    lpc.category_axis.tick_labels.font.size = Pt(9.5)
    lpc.category_axis.tick_labels.font.color.rgb = SLATE_700
    lpc.value_axis.tick_labels.font.size = Pt(9)
    lpc.value_axis.tick_labels.font.color.rgb = SLATE_500
    lpc.value_axis.major_gridlines.format.line.color.rgb = BORDER
    lpp = lpc.plots[0]
    lpp.has_data_labels = True
    lpp.data_labels.number_format = '0'
    lpp.data_labels.font.size = Pt(8.5)
    lpp.series[0].format.fill.solid()
    lpp.series[0].format.fill.fore_color.rgb = SLATE_500
    lpp.series[1].format.fill.solid()
    lpp.series[1].format.fill.fore_color.rgb = AMBER
    lpp.series[2].format.fill.solid()
    lpp.series[2].format.fill.fore_color.rgb = ROYAL
    add_footer(s8)

    # =========================================================================
    # SLIDE 9: SolarFlow IoT Power & Local Qwen2.5-3B AI Assistant
    # =========================================================================
    s9 = prs.slides.add_slide(blank)
    set_slide_bg(s9, WHITE)
    add_header(s9, "08 · Field Autonomy & Local AI", "Solar-Powered IoT Stations & Offline-Resilient Local LLM", 9)

    # Left: SolarFlow Energy Module
    add_rect(s9, 0.55, 1.38, 6.00, 5.45, SOFT_BG, border_color=BORDER, rounded=True)
    add_rect(s9, 0.55, 1.38, 6.00, 0.08, SKY)
    add_textbox(s9, 0.80, 1.56, 5.5, 0.35, "SolarFlow Field Power Intelligence (/energy)", font_size=14, bold=True, color=NAVY)
    add_bullets(
        s9,
        0.80,
        2.00,
        5.5,
        2.65,
        [
            ("8 Field Nodes (SOL-A to SOL-H)", "Hardware blueprint per station: ESP32 controller, solar panel (150–250 W), LiFePO4 battery (800–1,280 Wh), flow/pressure meters & LoRaWAN/4G."),
            ("Autonomy & Outage Stress Tests", "Simulates day/night solar curves, cloud attenuation, battery SoC %, backup hours remaining, and low-battery alerts."),
            ("Strict Isolation", "Power metrics reside in dedicated tables (solar_stations, energy_readings) and never alter hydraulic flow calculations."),
        ],
        font_size=10.8,
        space_after=8,
    )
    add_rect(s9, 0.80, 5.00, 5.50, 1.55, ICE, border_color=BLUE_LIGHT, rounded=True)
    add_textbox(s9, 1.00, 5.14, 5.10, 0.28, "Real-Time Telemetry Isolation & Map Layer", font_size=11.5, bold=True, color=NAVY)
    add_textbox(
        s9,
        1.00,
        5.46,
        5.10,
        0.95,
        "Toggleable Solar Monitoring layer on the MapLibre GIS view shows live station uptime, signal RSSI (dBm), and battery reserve alongside hydraulic zones.",
        font_size=10.5,
        color=SLATE_700,
    )

    # Right: JalFlow Intelligence Local AI
    add_rect(s9, 6.78, 1.38, 6.00, 5.45, NAVY, rounded=True)
    add_textbox(s9, 7.03, 1.56, 5.5, 0.35, "JalFlow Intelligence — LM Studio Proxy (/ai-assistant)", font_size=14, bold=True, color=WHITE)
    add_bullets(
        s9,
        7.03,
        2.00,
        5.5,
        2.75,
        [
            ("Local OpenAI-Compatible Inference", "Rust backend calls LM Studio (127.0.0.1:1234/v1) running Qwen2.5-3B-Instruct (temp 0.3, max 1200 tokens, SSE streaming)."),
            ("Grounded in Real Backend Context", "Every prompt receives current zone flows, forecasts, anomaly scores, and LP allocation rationale straight from SQLite."),
            ("Zero-Trust AI Guardrails", "Model cannot fabricate measurements, issue DB queries, or override Rust LP decisions; deterministic fallback activates automatically if offline."),
        ],
        font_size=10.8,
        color=WHITE,
        lead_color=SKY,
        space_after=8,
    )
    add_rect(s9, 7.03, 4.95, 5.50, 1.60, RGBColor(15, 48, 122), border_color=SKY, border_pt=1.0, rounded=True)
    add_textbox(s9, 7.25, 5.08, 5.05, 0.28, "EXAMPLE OPERATOR QUERIES", font_size=10, bold=True, color=BLUE_LIGHT)
    add_textbox(
        s9,
        7.25,
        5.38,
        5.05,
        1.05,
        "• \"Which zone has the highest predicted water demand?\"\n• \"Why is Zone B showing an abnormal flow?\"\n• \"Explain today's water allocation under shortage.\"",
        font_size=10.5,
        color=WHITE,
    )
    add_footer(s9)

    # =========================================================================
    # SLIDE 10: Phased Cost & Expenditure Plan (JALSETU)
    # =========================================================================
    s10 = prs.slides.add_slide(blank)
    set_slide_bg(s10, WHITE)
    add_header(s10, "09 · Project Cost & Expenditures", "JALSETU Phased Budget: ₹4.36 L Pilot → ₹99.36 L Rollout", 10)

    # Left: Combined Upfront + OPEX table
    add_textbox(s10, 0.55, 1.32, 6.6, 0.30, "Upfront CapEx & Annual OPEX Summary (INR)", font_size=13, bold=True, color=NAVY)
    t_cost = s10.shapes.add_table(8, 3, Inches(0.55), Inches(1.68), Inches(6.65), Inches(4.00)).table
    cost_rows = [
        ("Budget Category", "1 km Pilot (5)", "Municipal 130 (inc. Pilot)"),
        ("Hardware BOM (₹57,200 / station)", "₹2,86,000", "₹74,36,000"),
        ("Installation, fittings & civil work", "₹75,000", "₹15,00,000"),
        ("Dashboard integration & cloud setup", "₹50,000", "₹5,00,000"),
        ("Testing and contingency", "₹25,000", "₹5,00,000"),
        ("Total Upfront Expenditure", "₹4,36,000", "₹99,36,000"),
        ("Annual OPEX (SIM, Cloud, Calib., Spares)", "—", "₹6,06,000 / yr"),
        ("5-Year TCO (Upfront + 5 × ₹6.06 L)", "—", "₹1,29,66,000"),
    ]
    for r, row in enumerate(cost_rows):
        for c, val in enumerate(row):
            t_cost.cell(r, c).text = val
    style_table(t_cost, [3.35, 1.45, 1.85], total_last_row=True)

    add_rect(s10, 0.55, 5.86, 6.65, 1.02, AMBER_BG, border_color=AMBER, rounded=True)
    add_textbox(
        s10,
        0.75,
        5.96,
        6.25,
        0.84,
        "No Double-Counting: Pilot is part of the ₹99.36 L rollout. Excludes GST, dedicated staff, road restoration, acoustic hardware & repairs. Uniform 250 m over 55 km = ~220 stations (~₹1.26 Cr hardware alone).",
        font_size=10,
        color=SLATE_700,
    )

    # Right: Column Chart of Municipal CapEx & 5-Yr TCO
    add_rect(s10, 7.42, 1.32, 5.36, 5.56, SOFT_BG, border_color=BORDER, rounded=True)
    add_textbox(s10, 7.64, 1.48, 4.95, 0.32, "Financial Progression (₹ Lakhs)", font_size=13, bold=True, color=NAVY)
    fin_data = CategoryChartData()
    fin_data.categories = ["1 km Pilot", "Rollout CapEx", "Year 1 Total", "5-Yr TCO"]
    fin_data.add_series("Cost (₹ Lakhs)", (4.36, 99.36, 105.42, 129.66))
    fin_frame = s10.shapes.add_chart(
        XL_CHART_TYPE.COLUMN_CLUSTERED, Inches(7.55), Inches(1.90), Inches(5.10), Inches(4.78), fin_data
    )
    fc = fin_frame.chart
    fc.has_title = False
    fc.has_legend = False
    fc.category_axis.tick_labels.font.size = Pt(10)
    fc.category_axis.tick_labels.font.color.rgb = SLATE_700
    fc.value_axis.tick_labels.font.size = Pt(9.5)
    fc.value_axis.tick_labels.font.color.rgb = SLATE_500
    fc.value_axis.major_gridlines.format.line.color.rgb = BORDER
    fp = fc.plots[0]
    fp.has_data_labels = True
    fp.data_labels.number_format = '₹0.00" L"'
    fp.data_labels.font.size = Pt(9.5)
    fp.data_labels.font.bold = True
    fp.data_labels.font.color.rgb = NAVY
    for i, col in enumerate([SKY, ROYAL, COBALT, NAVY]):
        pt = fp.series[0].points[i]
        pt.format.fill.solid()
        pt.format.fill.fore_color.rgb = col
    add_footer(s10)

    # =========================================================================
    # SLIDE 11: Agile Rollout Roadmap & Pilot Validation Gate
    # =========================================================================
    s11 = prs.slides.add_slide(blank)
    set_slide_bg(s11, WHITE)
    add_header(s11, "10 · Implementation Roadmap", "Stage-Gate Pilot Plan & Pre-Scale Engineering Checks", 11)

    add_rect(s11, 0.55, 1.38, 12.23, 2.75, SOFT_BG, border_color=BORDER, rounded=True)
    add_textbox(s11, 0.80, 1.50, 5.0, 0.30, "AGILE ROLLOUT TIMELINE", font_size=11.5, bold=True, color=COBALT)
    hdrs = [("PHASE 1 · SURVEY & PILOT", 3.0), ("PHASE 2 · AUDIT GATE", 2.6), ("PHASE 3 · SCALE 130", 3.4), ("PHASE 4 · STEADY OPS", 2.7)]
    hx = 0.80
    for idx, (pname, pw) in enumerate(hdrs):
        add_rect(s11, hx, 1.86, pw - 0.06, 0.32, NAVY if idx % 2 == 0 else COBALT)
        add_textbox(s11, hx, 1.89, pw - 0.06, 0.26, pname, font_size=9.2, bold=True, color=WHITE, align=PP_ALIGN.CENTER)
        hx += pw

    bars = [
        (0.80, 2.94, 2.28, "Pipe survey (75–160 mm) & 5-station pilot (₹4.36 L)", COBALT),
        (3.80, 2.54, 2.72, "Verify false alarms, leaks & saved water", SKY),
        (6.40, 3.34, 3.16, "Deploy 125 more sites + civil & cloud (₹95.00 L)", ROYAL),
        (9.80, 2.64, 3.60, "Annual calibration, SIM & spares (₹6.06 L/yr)", NAVY),
    ]
    for bx, bw, by, btxt, bcol in bars:
        add_rect(s11, bx, by, bw, 0.38, bcol, rounded=True)
        add_textbox(s11, bx + 0.08, by + 0.02, bw - 0.16, 0.34, btxt, font_size=9, bold=True, color=WHITE, valign=MSO_ANCHOR.MIDDLE)

    # Bottom 5 Validation Checks + Vendor Benchmarks
    add_rect(s11, 0.55, 4.35, 12.23, 2.50, WHITE, border_color=BORDER, rounded=True)
    add_textbox(s11, 0.80, 4.48, 11.7, 0.30, "5 MANDATORY PILOT METRICS BEFORE EXPANDING OR CLAIMING PAYBACK", font_size=11.5, bold=True, color=NAVY)
    add_rect(s11, 1.10, 5.15, 11.1, 0.025, SLATE_500)
    gates = [
        ("1. Installed Cost", "Actual site CapEx vs ₹87.2k avg"),
        ("2. False Alarms", "Noise vs real flow alerts"),
        ("3. Confirmed Leaks", "Field losses found per km"),
        ("4. Repair Speed", "Crew isolation turnaround"),
        ("5. Water Saved", "Verified value vs ₹6.06 L/yr"),
    ]
    for i, (gt, gd) in enumerate(gates):
        gx = 0.80 + i * 2.40
        dot = s11.shapes.add_shape(MSO_SHAPE.OVAL, Inches(gx + 0.25), Inches(5.03), Inches(0.24), Inches(0.24))
        dot.shadow.inherit = False
        dot.fill.solid()
        dot.fill.fore_color.rgb = COBALT
        dot.line.color.rgb = WHITE
        dot.line.width = Pt(2)
        add_textbox(s11, gx, 5.38, 2.25, 0.30, gt, font_size=11, bold=True, color=NAVY)
        add_textbox(s11, gx, 5.68, 2.25, 0.85, gd, font_size=10, color=SLATE_700)
    add_footer(s11)

    # =========================================================================
    # SLIDE 12: Live Demo Flow & Closing Hackathon Ask
    # =========================================================================
    s12 = prs.slides.add_slide(blank)
    set_slide_bg(s12, NAVY)

    diag = s12.shapes.add_shape(MSO_SHAPE.PARALLELOGRAM, Inches(-0.4), Inches(-0.2), Inches(1.2), Inches(7.9))
    diag.shadow.inherit = False
    diag.adjustments[0] = 0.25
    diag.fill.solid()
    diag.fill.fore_color.rgb = ROYAL
    diag.line.fill.background()

    add_textbox(s12, 1.30, 0.90, 11.2, 0.32, "LIVE DEMONSTRATION & DECISION ASK", font_size=11, bold=True, color=BLUE_LIGHT)
    add_textbox(s12, 1.30, 1.30, 11.2, 1.05, "JALSETU / JalFlow AI: Working Software Today,\n₹4.36 Lakh Pilot Ready for Butibori Tomorrow", font_size=28, bold=True, color=WHITE, font_name=FONT_HEAD)

    demo_steps = [
        ("01  Live GIS Map", "Inspect 8 Butibori/MIDC zones, 12 road-aligned pipes & live WebSocket flows on CARTO Dark."),
        ("02  Leak Localization", "Trigger hydraulic & acoustic pinpointing (Bernoulli, Darcy & wave speed) on pipe segments."),
        ("03  Shortage LP Demo", "Drop supply by 38% and watch good_lp protect Zone D Hospital at 100% automatically."),
        ("04  Local AI & Reports", "Query Qwen2.5-3B via LM Studio and export instant Polars CSV / PDF municipal reports."),
    ]
    for i, (st, sd) in enumerate(demo_steps):
        sx = 1.30 + i * 2.86
        add_rect(s12, sx, 2.75, 2.66, 2.55, RGBColor(15, 48, 122), border_color=SKY, border_pt=1.0, rounded=True)
        add_textbox(s12, sx + 0.18, 2.98, 2.30, 0.36, st, font_size=13, bold=True, color=SKY)
        add_textbox(s12, sx + 0.18, 3.45, 2.30, 1.65, sd, font_size=11, color=WHITE)

    add_rect(s12, 1.30, 5.65, 11.25, 1.05, RGBColor(18, 56, 145), border_color=BLUE_LIGHT, border_pt=0.8, rounded=True)
    add_textbox(
        s12,
        1.55,
        5.78,
        10.75,
        0.32,
        "Repository: https://github.com/BrextherFx/jaldrishti-ai   |   Verified: 11/11 Rust Unit & Integration Tests Passing",
        font_size=11.5,
        bold=True,
        color=WHITE,
    )
    add_textbox(
        s12,
        1.55,
        6.16,
        10.75,
        0.36,
        "References: Butibori City Sanitation Plan (Ch. 6, Sec 6.13.4, amrut.mohua.gov.in) · JALSETU Cost Plan (19 Dec 2026) · Synthetic Demo Telemetry",
        font_size=10,
        color=BLUE_LIGHT,
    )

    output_path.parent.mkdir(parents=True, exist_ok=True)
    prs.save(str(output_path))
    print(f"Saved hackathon presentation to {output_path} ({len(prs.slides)} slides)")


if __name__ == "__main__":
    out = Path(__file__).resolve().parent / "JALSETU_JalFlow_Hackathon_Presentation.pptx"
    build_hackathon_deck(out)
