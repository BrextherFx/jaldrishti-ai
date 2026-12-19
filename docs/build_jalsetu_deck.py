"""Generate the JALSETU Project Cost & Expenditures executive PowerPoint deck.

Styled after clean white + royal/cobalt blue corporate infographic templates,
grounded strictly in C:\\Users\\thril\\Downloads\\JALSETU_Project_Cost_and_Expenditures.md.
"""

from pathlib import Path
from pptx import Presentation
from pptx.chart.data import CategoryChartData
from pptx.dml.color import RGBColor
from pptx.enum.chart import XL_CHART_TYPE, XL_LABEL_POSITION, XL_LEGEND_POSITION
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Inches, Pt

# Palette (matching uploaded white + cobalt/royal blue + timeline templates)
WHITE = RGBColor(255, 255, 255)
NAVY = RGBColor(10, 36, 99)       # #0A2463
ROYAL = RGBColor(29, 78, 216)     # #1D4ED8
COBALT = RGBColor(37, 99, 235)    # #2563EB
SKY = RGBColor(14, 165, 233)      # #0EA5E9
ICE = RGBColor(239, 246, 255)     # #EFF6FF
SOFT_BG = RGBColor(248, 250, 252) # #F8FAFC
SLATE_900 = RGBColor(15, 23, 42)  # #0F172A
SLATE_700 = RGBColor(51, 65, 85)  # #334155
SLATE_500 = RGBColor(100, 116, 139)
BORDER = RGBColor(203, 213, 225)  # #CBD5E1
BLUE_LIGHT = RGBColor(147, 197, 253)
AMBER = RGBColor(217, 119, 6)
AMBER_BG = RGBColor(255, 251, 235)
GREEN = RGBColor(22, 163, 74)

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
        shp.adjustments[0] = 0.06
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


def add_bullets(slide, x, y, w, h, items, font_size=11.5, color=SLATE_700, space_after=6):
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
        r1.font.color.rgb = NAVY if lead else COBALT

        r2 = p.add_run()
        r2.text = body
        r2.font.name = FONT_BODY
        r2.font.size = Pt(font_size)
        r2.font.bold = False
        r2.font.color.rgb = color
    return tb


def add_header(slide, kicker, title, slide_num, dark=False):
    if not dark:
        add_rect(slide, 0, 0, 13.333, 1.12, WHITE)
        add_rect(slide, 0, 1.10, 13.333, 0.02, BORDER)
        add_rect(slide, 0.55, 0.25, 0.09, 0.65, ROYAL)
        add_textbox(slide, 0.75, 0.18, 8.5, 0.28, kicker.upper(), font_size=9.5, bold=True, color=COBALT)
        add_textbox(slide, 0.75, 0.43, 10.5, 0.55, title, font_size=22, bold=True, color=NAVY, font_name=FONT_HEAD)
        add_textbox(
            slide,
            11.4,
            0.35,
            1.45,
            0.4,
            f"JALSETU  |  {slide_num:02d}",
            font_size=10,
            bold=True,
            color=SLATE_500,
            align=PP_ALIGN.RIGHT,
        )
    else:
        add_rect(slide, 0, 0, 13.333, 1.15, NAVY)
        add_rect(slide, 0.55, 0.25, 0.09, 0.65, SKY)
        add_textbox(slide, 0.75, 0.18, 8.5, 0.28, kicker.upper(), font_size=9.5, bold=True, color=BLUE_LIGHT)
        add_textbox(slide, 0.75, 0.43, 10.5, 0.55, title, font_size=22, bold=True, color=WHITE, font_name=FONT_HEAD)
        add_textbox(
            slide,
            11.4,
            0.35,
            1.45,
            0.4,
            f"JALSETU  |  {slide_num:02d}",
            font_size=10,
            bold=True,
            color=BLUE_LIGHT,
            align=PP_ALIGN.RIGHT,
        )


def add_footer(slide, text="Planning estimates in INR (₹) · Source: JALSETU_Project_Cost_and_Expenditures.md · 19 Dec 2026"):
    add_rect(slide, 0.55, 7.10, 12.23, 0.015, BORDER)
    add_textbox(slide, 0.55, 7.14, 12.23, 0.28, text, font_size=8.5, color=SLATE_500)


def style_table(table, col_widths, header_bg=NAVY, zebra_bg=SOFT_BG, total_last_row=False):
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
            cell.margin_top = Inches(0.06)
            cell.margin_bottom = Inches(0.06)
            fill = cell.fill
            fill.solid()
            if is_header:
                fill.fore_color.rgb = header_bg
            elif is_total:
                fill.fore_color.rgb = ICE
            elif r_idx % 2 == 1:
                fill.fore_color.rgb = WHITE
            else:
                fill.fore_color.rgb = zebra_bg

            for p in cell.text_frame.paragraphs:
                p.alignment = PP_ALIGN.RIGHT if (c_idx > 0) else PP_ALIGN.LEFT
                for run in p.runs:
                    run.font.name = FONT_BODY
                    run.font.size = Pt(10.5 if is_header else 10.5)
                    run.font.bold = is_header or is_total
                    if is_header:
                        run.font.color.rgb = WHITE
                    elif is_total:
                        run.font.color.rgb = NAVY
                    else:
                        run.font.color.rgb = SLATE_900 if c_idx == 0 else SLATE_700


def build_deck(output_path: Path):
    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    blank = prs.slide_layouts[6]

    # =========================================================================
    # SLIDE 1: Cover Hero (Inspired by Image 1 white + diagonal blue stripes)
    # =========================================================================
    s1 = prs.slides.add_slide(blank)
    set_slide_bg(s1, WHITE)

    # Right navy geometric panel + diagonal accents
    add_rect(s1, 7.65, 0, 5.683, 7.5, NAVY)
    for offset, col, width in [(7.35, ROYAL, 0.42), (7.95, COBALT, 0.22), (8.32, SKY, 0.10)]:
        stripe = s1.shapes.add_shape(MSO_SHAPE.PARALLELOGRAM, Inches(offset), Inches(-0.2), Inches(width), Inches(7.9))
        stripe.adjustments[0] = 0.22
        stripe.fill.solid()
        stripe.fill.fore_color.rgb = col
        stripe.line.fill.background()

    # Right-side clean telemetry summary card inside Navy panel
    add_rect(s1, 8.75, 1.35, 3.95, 4.85, RGBColor(15, 48, 122), border_color=SKY, border_pt=1.2, rounded=True)
    add_textbox(s1, 9.0, 1.58, 3.5, 0.32, "DEPLOYMENT SNAPSHOT", font_size=10, bold=True, color=BLUE_LIGHT)
    snap_items = [
        ("Target Municipality", "Butibori, Nagpur (55 km CSP)"),
        ("Recommended Pilot", "1 km · 5 stations · ₹4.36 Lakh"),
        ("Municipal Rollout", "130 priority sites · ₹99.36 Lakh"),
        ("Hardware / Station", "₹57,200 (EM Flow + Pressure + 4G)"),
        ("Annual Operating Cost", "₹6.06 Lakh / year (illustrative)"),
        ("5-Year TCO (inc. setup)", "₹1,29,66,000"),
    ]
    y_cur = 2.05
    for lbl, val in snap_items:
        add_textbox(s1, 9.0, y_cur, 3.45, 0.22, lbl, font_size=9.5, color=BLUE_LIGHT)
        add_textbox(s1, 9.0, y_cur + 0.20, 3.45, 0.30, val, font_size=12, bold=True, color=WHITE)
        add_rect(s1, 9.0, y_cur + 0.56, 3.45, 0.012, RGBColor(59, 130, 246))
        y_cur += 0.66

    # Left hero copy
    add_rect(s1, 0.7, 0.85, 0.9, 0.08, COBALT)
    add_textbox(s1, 0.7, 1.05, 6.2, 0.35, "JALSETU  |  HACKATHON PROPOSAL", font_size=11, bold=True, color=COBALT)
    add_textbox(s1, 0.7, 1.50, 6.4, 1.35, "Smart Water Monitoring\nCost & Expenditure Plan", font_size=34, bold=True, color=NAVY, font_name=FONT_HEAD)
    add_textbox(
        s1,
        0.7,
        3.05,
        6.1,
        0.95,
        "Phased telemetry hardware, civil deployment, cloud integration, and 5-year operating budget for Butibori’s municipal water distribution network.",
        font_size=14,
        color=SLATE_700,
    )

    # Bottom 3 metadata columns (When / Where / First Step) matching Image 1
    meta_cols = [
        ("WHERE", "Butibori, Nagpur", "55 km historical network (CSP)"),
        ("FIRST STEP", "₹4.36 Lakh Pilot", "1 km stretch · 5 stations"),
        ("DATE", "19 Dec 2026", "Planning estimates in INR (₹)"),
    ]
    for i, (h, v, sub) in enumerate(meta_cols):
        cx = 0.7 + i * 2.15
        add_rect(s1, cx, 4.95, 1.95, 0.04, COBALT)
        add_textbox(s1, cx, 5.08, 1.95, 0.25, h, font_size=9.5, bold=True, color=SLATE_500)
        add_textbox(s1, cx, 5.34, 1.95, 0.35, v, font_size=15, bold=True, color=NAVY)
        add_textbox(s1, cx, 5.68, 2.0, 0.40, sub, font_size=9.5, color=SLATE_700)

    # =========================================================================
    # SLIDE 2: Executive Summary & Phased Strategy
    # =========================================================================
    s2 = prs.slides.add_slide(blank)
    set_slide_bg(s2, WHITE)
    add_header(s2, "Executive Overview", "Phased Investment Strategy: Pilot First, Scale on Proof", 2, dark=True)

    kpis = [
        ("RECOMMENDED FIRST STEP", "₹4.36 Lakh", "1 km field pilot (5 stations @ 250 m spacing)", COBALT),
        ("MUNICIPAL ROLLOUT (INC. PILOT)", "₹99.36 Lakh", "130 priority stations across critical stretches", NAVY),
        ("ANNUAL OPERATING COST", "₹6.06 Lakh/yr", "Illustrative OPEX (SIM, cloud, calibration, spares)", SKY),
        ("HISTORICAL PIPE NETWORK", "55 km", "Butibori CSP Ch. 6 Sec 6.13.4 (excl. MIDC)", ROYAL),
    ]
    for idx, (lbl, val, sub, acc) in enumerate(kpis):
        kx = 0.55 + idx * 3.12
        add_rect(s2, kx, 1.50, 2.92, 2.15, SOFT_BG, border_color=BORDER, rounded=True)
        add_rect(s2, kx, 1.50, 2.92, 0.09, acc)
        add_textbox(s2, kx + 0.18, 1.72, 2.56, 0.30, lbl, font_size=9.5, bold=True, color=SLATE_500)
        add_textbox(s2, kx + 0.18, 2.10, 2.56, 0.65, val, font_size=26, bold=True, color=NAVY)
        add_textbox(s2, kx + 0.18, 2.85, 2.56, 0.60, sub, font_size=10.5, color=SLATE_700)

    # Bottom 2 structured strategy panels
    add_rect(s2, 0.55, 4.00, 6.00, 2.75, ICE, border_color=BLUE_LIGHT, border_pt=1.2, rounded=True)
    add_textbox(s2, 0.80, 4.20, 5.5, 0.35, "Budget Integrity: Pilot Is Included in Municipal Total", font_size=14, bold=True, color=NAVY)
    add_bullets(
        s2,
        0.80,
        4.65,
        5.5,
        1.95,
        [
            ("No Double-Counting", "The ₹4.36 lakh 1 km pilot is already part of the ₹99.36 lakh municipal rollout when pilot stations and cloud setup are reused."),
            ("Incremental Scale-Up", "Expanding from the validated 5-station pilot to 130 municipal stations requires ₹95.00 lakh incremental CapEx."),
            ("Survey Before Tender", "Confirm actual pipe diameters (75–160 mm in CSP Table 6.1) and existing meter inventory before procurement."),
        ],
        font_size=11,
    )

    add_rect(s2, 6.78, 4.00, 6.00, 2.75, SOFT_BG, border_color=BORDER, border_pt=1.2, rounded=True)
    add_textbox(s2, 7.03, 4.20, 5.5, 0.35, "Multi-Year Financial Commitment (130 Stations)", font_size=14, bold=True, color=NAVY)
    add_bullets(
        s2,
        7.03,
        4.65,
        5.5,
        1.95,
        [
            ("Year 1 Total (Setup + OPEX)", "₹1,05,42,000 (₹99.36 L upfront + ₹6.06 L Year 1 operations)."),
            ("5-Year TCO (Setup + 5 Yrs OPEX)", "₹1,29,66,000 (₹99.36 L upfront + ₹30.30 L cumulative OPEX)."),
            ("Conservative Basis", "Zero unverified water savings deducted; GST, dedicated staff, and physical pipe repairs budgeted separately."),
        ],
        font_size=11,
    )
    add_footer(s2)

    # =========================================================================
    # SLIDE 3: Scope, Coverage & 130-Station Allocation (Donut Chart)
    # =========================================================================
    s3 = prs.slides.add_slide(blank)
    set_slide_bg(s3, WHITE)
    add_header(s3, "Section 01 · Scope & Coverage", "Targeted 130-Station Allocation Across 55 km Network", 3)

    add_rect(s3, 0.55, 1.40, 6.05, 5.45, SOFT_BG, border_color=BORDER, rounded=True)
    add_textbox(s3, 0.80, 1.58, 5.5, 0.35, "130 Proposed Monitoring Stations by Zone Type", font_size=13.5, bold=True, color=NAVY)

    chart_data = CategoryChartData()
    chart_data.categories = [
        "High-Risk Stretches (50)",
        "Residential Areas (40)",
        "Main Supply Lines (25)",
        "Major Junctions (15)",
    ]
    chart_data.add_series("Stations", (50, 40, 25, 15))
    chart_frame = s3.shapes.add_chart(
        XL_CHART_TYPE.DOUGHNUT, Inches(0.85), Inches(2.05), Inches(5.45), Inches(4.55), chart_data
    )
    chart = chart_frame.chart
    chart.has_title = False
    chart.has_legend = True
    chart.legend.position = XL_LEGEND_POSITION.BOTTOM
    chart.legend.include_in_layout = False
    chart.legend.font.size = Pt(10)
    plot = chart.plots[0]
    plot.has_data_labels = True
    plot.data_labels.show_percentage = True
    plot.data_labels.show_value = False
    plot.data_labels.font.size = Pt(10.5)
    plot.data_labels.font.bold = True
    plot.data_labels.font.color.rgb = WHITE
    donut_colors = [NAVY, ROYAL, SKY, BLUE_LIGHT]
    for i, col in enumerate(donut_colors):
        pt = plot.series[0].points[i]
        pt.format.fill.solid()
        pt.format.fill.fore_color.rgb = col

    # Right scope explanation cards
    scope_cards = [
        (
            "Historical Network Baseline — 55 km",
            "Butibori City Sanitation Plan (Chapter 6, Section 6.13.4) records a 55 km municipal distribution network. This scope explicitly excludes the separate MIDC industrial pipeline network.",
            ICE,
            BLUE_LIGHT,
        ),
        (
            "Priority Risk-Based Siting (130 Sites)",
            "Stations are counted once per site (50 high-risk + 40 residential + 25 main supply + 15 junctions = 130). These are planning assumptions; a physical survey must confirm exact coverage stretches.",
            SOFT_BG,
            BORDER,
        ),
        (
            "Why Not Uniform 250 m Spacing Across All 55 km?",
            "Covering every 250 m interval uniformly over 55 km would require ~220 intervals and ~₹1.26 crore in hardware alone (plus branches/endpoints). Priority siting cuts hardware CapEx by 41%.",
            AMBER_BG,
            AMBER,
        ),
    ]
    cy = 1.40
    for title_txt, desc_txt, bg, bdr in scope_cards:
        add_rect(s3, 6.85, cy, 5.93, 1.65, bg, border_color=bdr, border_pt=1.2, rounded=True)
        add_textbox(s3, 7.10, cy + 0.16, 5.45, 0.35, title_txt, font_size=13, bold=True, color=NAVY)
        add_textbox(s3, 7.10, cy + 0.56, 5.45, 0.95, desc_txt, font_size=11, color=SLATE_700)
        cy += 1.90
    add_footer(s3)

    # =========================================================================
    # SLIDE 4: 1 km Field Pilot Architecture (5 Stations @ 250 m spacing)
    # =========================================================================
    s4 = prs.slides.add_slide(blank)
    set_slide_bg(s4, WHITE)
    add_header(s4, "Recommended First Step · ₹4.36 Lakh", "1 km Field Pilot: 5-Station Layout & Section Monitoring", 4)

    # Visual 1 km linear pipe schematic
    add_rect(s4, 0.55, 1.38, 12.23, 2.35, SOFT_BG, border_color=BORDER, rounded=True)
    add_textbox(
        s4,
        0.80,
        1.52,
        11.7,
        0.32,
        "1 km Straight Unbranched Pilot Corridor (Adjacent 250 m Sections Share Boundary Stations)",
        font_size=13,
        bold=True,
        color=NAVY,
    )
    # Pipe bar
    add_rect(s4, 1.35, 2.42, 10.6, 0.14, COBALT)
    positions = ["0 m\nStation 1", "250 m\nStation 2", "500 m\nStation 3", "750 m\nStation 4", "1,000 m\nStation 5"]
    for i, label in enumerate(positions):
        nx = 1.20 + i * 2.62
        if i < 4:
            add_textbox(
                s4,
                nx + 0.55,
                2.04,
                2.0,
                0.28,
                f"Section {i + 1} (250 m)",
                font_size=9.5,
                bold=True,
                color=COBALT,
                align=PP_ALIGN.CENTER,
            )
        node = s4.shapes.add_shape(MSO_SHAPE.OVAL, Inches(nx), Inches(2.26), Inches(0.46), Inches(0.46))
        node.fill.solid()
        node.fill.fore_color.rgb = NAVY if i in (0, 4) else SKY
        node.line.color.rgb = WHITE
        node.line.width = Pt(2)
        add_textbox(
            s4,
            nx - 0.35,
            2.80,
            1.16,
            0.55,
            label,
            font_size=10,
            bold=True,
            color=SLATE_900,
            align=PP_ALIGN.CENTER,
        )

    # Bottom 2 columns: Pilot Table + Technical Scope/Caveat
    add_textbox(s4, 0.55, 3.92, 6.0, 0.35, "1 km Pilot Upfront Cost Breakdown", font_size=14, bold=True, color=NAVY)
    t_pilot = s4.shapes.add_table(6, 2, Inches(0.55), Inches(4.32), Inches(6.05), Inches(2.45)).table
    pilot_rows = [
        ("Pilot Budget Component", "Cost (INR)"),
        ("Equipment (5 stations × ₹57,200)", "₹2,86,000"),
        ("Installation, fittings & civil work", "₹75,000"),
        ("Dashboard integration & initial cloud setup", "₹50,000"),
        ("Testing and contingency", "₹25,000"),
        ("Total Pilot Upfront Investment", "₹4,36,000"),
    ]
    for r, (k, v) in enumerate(pilot_rows):
        t_pilot.cell(r, 0).text = k
        t_pilot.cell(r, 1).text = v
    style_table(t_pilot, [4.25, 1.80], total_last_row=True)

    add_rect(s4, 6.85, 3.92, 5.93, 2.85, ICE, border_color=BLUE_LIGHT, border_pt=1.2, rounded=True)
    add_textbox(s4, 7.10, 4.10, 5.45, 0.35, "What the Pilot Proves — And What It Doesn’t", font_size=13.5, bold=True, color=NAVY)
    add_bullets(
        s4,
        7.10,
        4.52,
        5.45,
        2.10,
        [
            ("Section-Level Flagging", "Suspected water loss is flagged within a 250 m section after deducting legitimate downstream consumption."),
            ("Spacing Caveat", "250 m meter spacing does NOT guarantee an exact pinpoint leak coordinate; optional acoustic correlation is needed for pinpointing."),
            ("Scale Decision Gate", "Captures real installed cost/site, cellular reliability, false alarms, and verified leaks before committing ₹95 L more."),
        ],
        font_size=10.8,
    )
    add_footer(s4)

    # =========================================================================
    # SLIDE 5: Equipment BOM (₹57,200/Station)
    # =========================================================================
    s5 = prs.slides.add_slide(blank)
    set_slide_bg(s5, WHITE)
    add_header(s5, "Section 02 · Hardware Bill of Materials", "Per-Station Hardware Cost (₹57,200) & Scale Totals", 5)

    # Left: Horizontal bar chart of per-station BOM
    add_rect(s5, 0.55, 1.40, 5.40, 5.45, SOFT_BG, border_color=BORDER, rounded=True)
    add_textbox(s5, 0.78, 1.56, 4.95, 0.32, "Unit Hardware Share (₹57,200 / Station)", font_size=13, bold=True, color=NAVY)
    bom_chart_data = CategoryChartData()
    bom_chart_data.categories = [
        "Enclosure & Wiring",
        "Solar & Battery",
        "Pressure Transmitter",
        "Industrial 4G Gateway",
        "EM Flow Meter (100mm)",
    ]
    bom_chart_data.add_series("INR per Station", (2000, 5000, 5200, 13000, 32000))
    bom_frame = s5.shapes.add_chart(
        XL_CHART_TYPE.BAR_CLUSTERED, Inches(0.70), Inches(1.98), Inches(5.10), Inches(4.65), bom_chart_data
    )
    bchart = bom_frame.chart
    bchart.has_title = False
    bchart.has_legend = False
    bchart.category_axis.tick_labels.font.size = Pt(10)
    bchart.category_axis.tick_labels.font.color.rgb = SLATE_700
    bchart.value_axis.tick_labels.font.size = Pt(9)
    bchart.value_axis.tick_labels.font.color.rgb = SLATE_500
    bchart.value_axis.tick_labels.number_format = '₹#,##0'
    bchart.value_axis.major_gridlines.format.line.color.rgb = BORDER
    bplot = bchart.plots[0]
    bplot.has_data_labels = True
    bplot.data_labels.position = XL_LABEL_POSITION.OUTSIDE_END
    bplot.data_labels.number_format = '₹#,##0'
    bplot.data_labels.font.size = Pt(9.5)
    bplot.data_labels.font.bold = True
    bplot.data_labels.font.color.rgb = NAVY
    bplot.series[0].format.fill.solid()
    bplot.series[0].format.fill.fore_color.rgb = ROYAL

    # Right: Full Equipment Budget Table
    add_textbox(s5, 6.20, 1.40, 6.55, 0.35, "Hardware Budget: Unit vs Pilot vs Municipal Rollout", font_size=14, bold=True, color=NAVY)
    t_bom = s5.shapes.add_table(7, 4, Inches(6.20), Inches(1.85), Inches(6.58), Inches(3.85)).table
    bom_rows = [
        ("Equipment Item", "1 Station", "Pilot (5)", "Municipal (130)"),
        ("Electromagnetic flow meter (100 mm ref)", "₹32,000", "₹1,60,000", "₹41,60,000"),
        ("Water pressure transmitter (0–10 bar)", "₹5,200", "₹26,000", "₹6,76,000"),
        ("Industrial 4G gateway (2-channel)", "₹13,000", "₹65,000", "₹16,90,000"),
        ("Solar panel & battery allowance", "₹5,000", "₹25,000", "₹6,50,000"),
        ("Enclosure & wiring allowance", "₹2,000", "₹10,000", "₹2,60,000"),
        ("Hardware Total", "₹57,200", "₹2,86,000", "₹74,36,000"),
    ]
    for r, row in enumerate(bom_rows):
        for c, val in enumerate(row):
            t_bom.cell(r, c).text = val
    style_table(t_bom, [2.98, 1.10, 1.15, 1.35], total_last_row=True)

    add_rect(s5, 6.20, 5.90, 6.58, 0.95, ICE, border_color=BLUE_LIGHT, rounded=True)
    add_textbox(
        s5,
        6.40,
        6.03,
        6.18,
        0.70,
        "Key Cost Driver: Electromagnetic flow meters account for 55.9% of station hardware (₹32,000/unit). CSP Table 6.1 records 75–160 mm distribution pipes—size-specific quotes are mandatory before tendering.",
        font_size=10.5,
        color=SLATE_700,
    )
    add_footer(s5)

    # =========================================================================
    # SLIDE 6: One-Time Capital Expenditure (Pilot vs Municipal)
    # =========================================================================
    s6 = prs.slides.add_slide(blank)
    set_slide_bg(s6, WHITE)
    add_header(s6, "Section 03 · One-Time Expenditure", "Upfront CapEx: ₹4.36 Lakh Pilot vs ₹99.36 Lakh Rollout", 6)

    add_textbox(s6, 0.55, 1.40, 6.4, 0.35, "Provisional Capital Budget Comparison", font_size=14, bold=True, color=NAVY)
    t_capex = s6.shapes.add_table(6, 3, Inches(0.55), Inches(1.85), Inches(6.50), Inches(3.45)).table
    capex_rows = [
        ("Budget Item", "1 km Pilot", "Municipal (inc. Pilot)"),
        ("Equipment (from Section 2)", "₹2,86,000", "₹74,36,000"),
        ("Installation, fittings & civil work", "₹75,000", "₹15,00,000"),
        ("Dashboard integration & cloud setup", "₹50,000", "₹5,00,000"),
        ("Testing and contingency", "₹25,000", "₹5,00,000"),
        ("Total Upfront Expenditure", "₹4,36,000", "₹99,36,000"),
    ]
    for r, row in enumerate(capex_rows):
        for c, val in enumerate(row):
            t_capex.cell(r, c).text = val
    style_table(t_capex, [3.20, 1.45, 1.85], total_last_row=True)

    add_rect(s6, 0.55, 5.52, 6.50, 1.32, AMBER_BG, border_color=AMBER, rounded=True)
    add_textbox(s6, 0.78, 5.64, 6.05, 0.30, "Provisional Allowances & Uniform Coverage Benchmark", font_size=12, bold=True, color=NAVY)
    add_textbox(
        s6,
        0.78,
        5.96,
        6.05,
        0.78,
        "Non-equipment costs (₹25.00 L in municipal rollout) are provisional allowances. By comparison, uniform 250 m spacing over all 55 km (~220 stations) would cost ~₹1.26 crore for hardware alone.",
        font_size=10.5,
        color=SLATE_700,
    )

    # Right: Column Chart comparing Municipal CapEx components (in ₹ Lakhs)
    add_rect(s6, 7.28, 1.40, 5.50, 5.45, SOFT_BG, border_color=BORDER, rounded=True)
    add_textbox(s6, 7.52, 1.56, 5.05, 0.32, "Municipal Upfront Breakdown (₹ Lakhs)", font_size=13, bold=True, color=NAVY)
    capex_chart_data = CategoryChartData()
    capex_chart_data.categories = ["Equipment", "Civil", "Cloud", "Testing"]
    capex_chart_data.add_series("1 km Pilot (₹ L)", (2.86, 0.75, 0.50, 0.25))
    capex_chart_data.add_series("Municipal 130 (₹ L)", (74.36, 15.00, 5.00, 5.00))
    c_frame = s6.shapes.add_chart(
        XL_CHART_TYPE.COLUMN_CLUSTERED, Inches(7.42), Inches(1.96), Inches(5.22), Inches(4.65), capex_chart_data
    )
    cchart = c_frame.chart
    cchart.has_title = False
    cchart.has_legend = True
    cchart.legend.position = XL_LEGEND_POSITION.TOP
    cchart.legend.include_in_layout = False
    cchart.legend.font.size = Pt(10)
    cchart.category_axis.tick_labels.font.size = Pt(10.5)
    cchart.category_axis.tick_labels.font.color.rgb = SLATE_700
    cchart.value_axis.tick_labels.font.size = Pt(9.5)
    cchart.value_axis.tick_labels.font.color.rgb = SLATE_500
    cchart.value_axis.major_gridlines.format.line.color.rgb = BORDER
    cplot = cchart.plots[0]
    cplot.has_data_labels = True
    cplot.data_labels.number_format = '0.00'
    cplot.data_labels.font.size = Pt(9)
    cplot.data_labels.font.color.rgb = SLATE_900
    cplot.series[0].format.fill.solid()
    cplot.series[0].format.fill.fore_color.rgb = SKY
    cplot.series[1].format.fill.solid()
    cplot.series[1].format.fill.fore_color.rgb = NAVY
    add_footer(s6)

    # =========================================================================
    # SLIDE 7: Annual Operating Expenditure & 5-Year TCO
    # =========================================================================
    s7 = prs.slides.add_slide(blank)
    set_slide_bg(s7, WHITE)
    add_header(s7, "Section 04 · Operating Expenditure & TCO", "Annual OPEX (₹6.06 Lakh/Yr) & 5-Year Total Cost", 7)

    # Left: OPEX Donut + Table
    add_rect(s7, 0.55, 1.40, 6.35, 5.45, SOFT_BG, border_color=BORDER, rounded=True)
    add_textbox(s7, 0.80, 1.56, 5.8, 0.32, "Illustrative Annual Operating Budget — 130 Stations", font_size=13, bold=True, color=NAVY)
    opex_data = CategoryChartData()
    opex_data.categories = ["Inspection & Calib.", "SIM & Data", "Spares & Battery", "Hosting & Alerts"]
    opex_data.add_series("Annual INR", (260000, 156000, 130000, 60000))
    o_frame = s7.shapes.add_chart(
        XL_CHART_TYPE.DOUGHNUT, Inches(0.85), Inches(1.90), Inches(5.75), Inches(2.55), opex_data
    )
    ochart = o_frame.chart
    ochart.has_title = False
    ochart.has_legend = True
    ochart.legend.position = XL_LEGEND_POSITION.RIGHT
    ochart.legend.include_in_layout = False
    ochart.legend.font.size = Pt(9.5)
    oplot = ochart.plots[0]
    oplot.has_data_labels = True
    oplot.data_labels.show_percentage = True
    oplot.data_labels.show_value = False
    oplot.data_labels.font.size = Pt(9.5)
    oplot.data_labels.font.bold = True
    oplot.data_labels.font.color.rgb = WHITE
    for i, col in enumerate([NAVY, ROYAL, SKY, BLUE_LIGHT]):
        pt = oplot.series[0].points[i]
        pt.format.fill.solid()
        pt.format.fill.fore_color.rgb = col

    t_opex = s7.shapes.add_table(6, 3, Inches(0.75), Inches(4.52), Inches(5.95), Inches(2.18)).table
    opex_rows = [
        ("Operating Expense", "Basis", "Annual Cost"),
        ("Inspection & calibration", "130 × ₹2,000 / yr", "₹2,60,000"),
        ("SIM cards & mobile data", "130 × ₹100 × 12 mo", "₹1,56,000"),
        ("Spares & battery reserve", "130 × ₹1,000 / yr", "₹1,30,000"),
        ("Hosting, backups & alerts", "₹5,000 × 12 mo", "₹60,000"),
        ("Total Annual OPEX", "Illustrative rate", "₹6,06,000"),
    ]
    for r, row in enumerate(opex_rows):
        for c, val in enumerate(row):
            t_opex.cell(r, c).text = val
    style_table(t_opex, [2.45, 1.95, 1.55], total_last_row=True)

    # Right: Year 1 & 5-Year TCO Cards + Exclusions
    add_rect(s7, 7.15, 1.40, 5.63, 1.45, NAVY, rounded=True)
    add_textbox(s7, 7.42, 1.58, 5.1, 0.28, "FIRST FULL YEAR (SETUP + YEAR 1 OPEX)", font_size=10, bold=True, color=BLUE_LIGHT)
    add_textbox(s7, 7.42, 1.90, 5.1, 0.55, "₹1,05,42,000", font_size=28, bold=True, color=WHITE)
    add_textbox(s7, 7.42, 2.45, 5.1, 0.28, "₹99,36,000 upfront + ₹6,06,000 Year 1 OPEX", font_size=10.5, color=BLUE_LIGHT)

    add_rect(s7, 7.15, 3.02, 5.63, 1.45, ROYAL, rounded=True)
    add_textbox(s7, 7.42, 3.20, 5.1, 0.28, "FIVE-YEAR TOTAL COST OF OWNERSHIP", font_size=10, bold=True, color=BLUE_LIGHT)
    add_textbox(s7, 7.42, 3.52, 5.1, 0.55, "₹1,29,66,000", font_size=28, bold=True, color=WHITE)
    add_textbox(s7, 7.42, 4.07, 5.1, 0.28, "₹99,36,000 upfront + 5 × ₹6,06,000 (₹30,30,000) OPEX", font_size=10.5, color=BLUE_LIGHT)

    add_rect(s7, 7.15, 4.65, 5.63, 2.20, AMBER_BG, border_color=AMBER, rounded=True)
    add_textbox(s7, 7.40, 4.82, 5.15, 0.32, "Scope Assumptions & Explicit Exclusions", font_size=12.5, bold=True, color=NAVY)
    add_bullets(
        s7,
        7.40,
        5.18,
        5.15,
        1.55,
        [
            ("Constant Rates", "Assumes all 130 stations run continuously without deducting projected water savings."),
            ("Excluded Items", "GST adjustments, dedicated staff salaries, major road restoration, optional acoustic sensors, and physical leak repairs."),
        ],
        font_size=10.5,
    )
    add_footer(s7)

    # =========================================================================
    # SLIDE 8: Agile Rollout Timeline & Milestones (Image 3 style!)
    # =========================================================================
    s8 = prs.slides.add_slide(blank)
    set_slide_bg(s8, WHITE)
    add_header(s8, "Implementation Roadmap", "Agile Execution Timeline & Stage-Gate Milestones", 8)

    # Top Agile Timeline Matrix (Inspired by Image 3 Agile Timeline)
    add_rect(s8, 0.55, 1.38, 12.23, 2.85, SOFT_BG, border_color=BORDER, rounded=True)
    add_textbox(s8, 0.80, 1.50, 5.0, 0.32, "AGILE ROLLOUT SCHEDULE", font_size=12, bold=True, color=COBALT)

    phases_hdr = [("PHASE 1 · PILOT", 3.0), ("PHASE 2 · GATE", 2.5), ("PHASE 3 · SCALE", 3.5), ("PHASE 4 · OPS", 2.7)]
    hx = 0.80
    for idx, (pname, pw) in enumerate(phases_hdr):
        add_rect(s8, hx, 1.88, pw - 0.06, 0.34, NAVY if idx % 2 == 0 else COBALT)
        add_textbox(s8, hx, 1.92, pw - 0.06, 0.28, pname, font_size=9.5, bold=True, color=WHITE, align=PP_ALIGN.CENTER)
        hx += pw

    gantt_bars = [
        (0.80, 2.94, 2.30, "Survey, 75–160 mm quotes & 5-station pilot (₹4.36 L)", COBALT),
        (3.80, 2.44, 2.77, "Record cost, false alarms & confirmed leaks", SKY),
        (6.30, 3.44, 3.24, "Deploy 125 more sites + civil & cloud (₹95.00 L)", ROYAL),
        (9.80, 2.64, 3.71, "Steady-state monitoring & calibration (₹6.06 L/yr)", NAVY),
    ]
    for bx, bw, by, btxt, bcol in gantt_bars:
        add_rect(s8, bx, by, bw, 0.42, bcol, rounded=True)
        add_textbox(
            s8,
            bx + 0.10,
            by + 0.02,
            bw - 0.20,
            0.38,
            btxt,
            font_size=9.2,
            bold=True,
            color=WHITE,
            valign=MSO_ANCHOR.MIDDLE,
        )

    # Bottom Milestones Track (Inspired by Image 3 Milestones)
    add_rect(s8, 0.55, 4.42, 12.23, 2.45, WHITE, border_color=BORDER, rounded=True)
    add_textbox(s8, 0.80, 4.56, 5.0, 0.32, "STAGE-GATE MILESTONES", font_size=12, bold=True, color=COBALT)
    add_rect(s8, 1.10, 5.35, 11.1, 0.03, SLATE_500)

    milestones = [
        ("M1 · Pilot Go-Live", "Deploy 5 stations (0–1,000 m), 4G telemetry & JalFlow dashboard integration."),
        ("M2 · Evidence Audit", "Verify water saved vs ₹6.06 L/yr OPEX & confirm sensor/solar uptime."),
        ("M3 · 130-Site Rollout", "Prioritise 50 high-risk, 40 residential, 25 main & 15 junction stations."),
        ("M4 · Payback Review", "Evaluate verified NRW reduction before claiming financial payback."),
    ]
    for i, (mtitle, mdesc) in enumerate(milestones):
        mx = 0.85 + i * 3.00
        dot = s8.shapes.add_shape(MSO_SHAPE.OVAL, Inches(mx + 0.20), Inches(5.23), Inches(0.26), Inches(0.26))
        dot.fill.solid()
        dot.fill.fore_color.rgb = COBALT
        dot.line.color.rgb = WHITE
        dot.line.width = Pt(2)
        add_textbox(s8, mx, 5.58, 2.75, 0.30, mtitle, font_size=11.5, bold=True, color=NAVY)
        add_textbox(s8, mx, 5.88, 2.75, 0.85, mdesc, font_size=10, color=SLATE_700)
    add_footer(s8)

    # =========================================================================
    # SLIDE 9: Vendor Price References & Engineering Validation Gate
    # =========================================================================
    s9 = prs.slides.add_slide(blank)
    set_slide_bg(s9, WHITE)
    add_header(s9, "Section 05 · Procurement & Validation", "Vendor Price Benchmarks & Pre-Scale Verification Rules", 9)

    vendors = [
        (
            "Saitechflow 100 mm EM Flow Meter",
            "₹32,000 reference price",
            "CSP Table 6.1 lists 75–160 mm distribution pipes. Obtain diameter-specific vendor quotes before final BOM lock.",
            "tradeindia.com/products/100mm-electromagnetic-flow-meter-c12624168.html",
        ),
        (
            "Nagpur Pressure Transmitter (0–10 bar)",
            "₹5,200 starting price",
            "Confirm operating pressure rating, IP protection, and potable-water food-grade certification before ordering.",
            "sparessource.net/pressure-transmitter.html",
        ),
        (
            "Two-Channel 4G Ethernet Gateway",
            "₹12,999 rounded to ₹13,000",
            "Validate local 4G cellular signal strength at site and verify gateway peak draw before sizing solar panel & battery.",
            "indiamart.com/proddetail/2-channel-analog-to-4g-ethernet-gateway-2850571101662.html",
        ),
    ]
    for i, (vname, vprice, vcheck, vurl) in enumerate(vendors):
        vx = 0.55 + i * 4.15
        add_rect(s9, vx, 1.40, 3.92, 2.75, SOFT_BG, border_color=BORDER, rounded=True)
        add_rect(s9, vx, 1.40, 3.92, 0.08, ROYAL)
        add_textbox(s9, vx + 0.18, 1.58, 3.55, 0.45, vname, font_size=12.5, bold=True, color=NAVY)
        add_textbox(s9, vx + 0.18, 2.08, 3.55, 0.35, vprice, font_size=14, bold=True, color=COBALT)
        add_textbox(s9, vx + 0.18, 2.48, 3.55, 1.05, vcheck, font_size=10.5, color=SLATE_700)
        add_textbox(s9, vx + 0.18, 3.60, 3.55, 0.45, vurl, font_size=8.2, color=SLATE_500)

    # Bottom Validation Gate Panel
    add_rect(s9, 0.55, 4.40, 12.23, 2.45, NAVY, rounded=True)
    add_textbox(
        s9,
        0.85,
        4.60,
        11.6,
        0.35,
        "MANDATORY PILOT VALIDATION METRICS (RECORD BEFORE EXPANDING OR CLAIMING PAYBACK)",
        font_size=12,
        bold=True,
        color=BLUE_LIGHT,
    )
    gates = [
        ("1. Installed Cost / Site", "Actual hardware + civil outlay vs ₹87.2k pilot avg"),
        ("2. False Alarm Rate", "Ratio of non-leak alerts vs true flow anomalies"),
        ("3. Confirmed Leaks", "Verified field losses localized within 250 m stretches"),
        ("4. Repair Response Time", "Dispatch-to-isolation turnaround by field crew"),
        ("5. Measured Water Saved", "Verified savings compared directly against ₹6.06 L/yr OPEX"),
    ]
    for i, (gt, gd) in enumerate(gates):
        gx = 0.85 + i * 2.38
        add_rect(s9, gx, 5.10, 2.24, 1.48, RGBColor(18, 53, 133), border_color=SKY, border_pt=0.8, rounded=True)
        add_textbox(s9, gx + 0.12, 5.22, 2.00, 0.40, gt, font_size=10.5, bold=True, color=WHITE)
        add_textbox(s9, gx + 0.12, 5.66, 2.00, 0.80, gd, font_size=9.5, color=BLUE_LIGHT)
    add_footer(s9)

    # =========================================================================
    # SLIDE 10: Closing Decision Ask (Image 1 bold royal blue closing slide)
    # =========================================================================
    s10 = prs.slides.add_slide(blank)
    set_slide_bg(s10, NAVY)

    # Clean diagonal accent on left edge
    diag = s10.shapes.add_shape(MSO_SHAPE.PARALLELOGRAM, Inches(-0.4), Inches(-0.2), Inches(1.3), Inches(7.9))
    diag.adjustments[0] = 0.25
    diag.fill.solid()
    diag.fill.fore_color.rgb = ROYAL
    diag.line.fill.background()

    add_textbox(s10, 1.35, 1.15, 10.8, 0.35, "DECISION ASK  ·  BUTIBORI NAGAR PARISHAD", font_size=11, bold=True, color=BLUE_LIGHT)
    add_textbox(s10, 1.35, 1.58, 10.8, 1.15, "Approve ₹4.36 Lakh for the 1 km Pilot\nBefore Committing ₹99.36 Lakh Municipal CapEx", font_size=30, bold=True, color=WHITE, font_name=FONT_HEAD)

    asks = [
        ("01  Verify Network", "Audit Butibori’s 55 km distribution pipes (75–160 mm) and existing meters prior to procurement."),
        ("02  Execute 1 km Pilot", "Deploy 5 solar-4G flow & pressure stations at 250 m intervals integrated with JalFlow AI."),
        ("03  Scale on Evidence", "Release ₹95.00 L incremental CapEx for 130 priority sites only after verified leak & OPEX payback proof."),
    ]
    for i, (at, ad) in enumerate(asks):
        ax = 1.35 + i * 3.72
        add_rect(s10, ax, 3.25, 3.45, 2.25, RGBColor(15, 48, 122), border_color=SKY, border_pt=1.0, rounded=True)
        add_textbox(s10, ax + 0.22, 3.48, 3.00, 0.38, at, font_size=14, bold=True, color=SKY)
        add_textbox(s10, ax + 0.22, 3.95, 3.00, 1.35, ad, font_size=11.5, color=WHITE)

    add_rect(s10, 1.35, 6.05, 10.85, 0.015, RGBColor(59, 130, 246))
    add_textbox(
        s10,
        1.35,
        6.22,
        10.85,
        0.55,
        "Sources: Butibori City Sanitation Plan (Ch. 6, Sec 6.13.4, amrut.mohua.gov.in) · JALSETU Cost Plan (19 Dec 2026) · JalFlow AI Platform (github.com/BrextherFx/jaldrishti-ai)",
        font_size=10,
        color=BLUE_LIGHT,
    )

    output_path.parent.mkdir(parents=True, exist_ok=True)
    prs.save(str(output_path))
    print(f"Saved presentation to {output_path} ({len(prs.slides)} slides)")


if __name__ == "__main__":
    out = Path(__file__).resolve().parent / "JALSETU_Butibori_Project_Cost_Deck.pptx"
    build_deck(out)
