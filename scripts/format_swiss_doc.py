#!/usr/bin/env python3
"""Format Swiss Directory Report: bold, table borders, header shading, heading styles."""
from docx import Document
from docx.shared import Pt, RGBColor, Inches, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
from docx.enum.table import WD_TABLE_ALIGNMENT
import re

INPUT  = "/home/thomas/Dropbox/Swiss_Directory_Report_FILLED_v2.docx"
OUTPUT = "/home/thomas/Dropbox/Swiss_Directory_Report_FORMATTED.docx"

# ── XML helpers ───────────────────────────────────────────────────────────────

def shade_cell(cell, fill_hex):
    """Fill a cell background colour (e.g. '4472C4' = blue header)."""
    tc = cell._tc
    tcPr = tc.get_or_add_tcPr()
    shd = OxmlElement('w:shd')
    shd.set(qn('w:val'), 'clear')
    shd.set(qn('w:color'), 'auto')
    shd.set(qn('w:fill'), fill_hex)
    tcPr.append(shd)

def set_cell_margins(cell, top=40, bottom=40, left=80, right=80):
    tc = cell._tc
    tcPr = tc.get_or_add_tcPr()
    tcMar = OxmlElement('w:tcMar')
    for side, val in [('top', top), ('bottom', bottom), ('left', left), ('right', right)]:
        m = OxmlElement(f'w:{side}')
        m.set(qn('w:w'), str(val))
        m.set(qn('w:type'), 'dxa')
        tcMar.append(m)
    tcPr.append(tcMar)

def set_cell_border(cell, **kwargs):
    """Set borders on a cell. kwargs: top/bottom/left/right = (size, color, val)"""
    tc = cell._tc
    tcPr = tc.get_or_add_tcPr()
    tcBorders = OxmlElement('w:tcBorders')
    for side in ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']:
        existing = tcBorders.find(qn(f'w:{side}'))
        if existing is not None:
            tcBorders.remove(existing)
        b = OxmlElement(f'w:{side}')
        b.set(qn('w:val'), kwargs.get(side, {}).get('val', 'single'))
        b.set(qn('w:sz'), kwargs.get(side, {}).get('sz', '4'))
        b.set(qn('w:space'), '0')
        b.set(qn('w:color'), kwargs.get(side, {}).get('color', '4472C4'))
        tcBorders.append(b)
    tcPr.append(tcBorders)

def add_table_borders(table, color='4472C4', sz='4'):
    """Add borders to all cells of a table."""
    tbl = table._tbl
    tblPr = tbl.find(qn('w:tblPr'))
    if tblPr is None:
        tblPr = OxmlElement('w:tblPr')
        tbl.insert(0, tblPr)
    tblBorders = OxmlElement('w:tblBorders')
    for side in ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']:
        b = OxmlElement(f'w:{side}')
        b.set(qn('w:val'), 'single')
        b.set(qn('w:sz'), sz)
        b.set(qn('w:space'), '0')
        b.set(qn('w:color'), color)
        tblBorders.append(b)
    # Remove existing
    existing = tblPr.find(qn('w:tblBorders'))
    if existing is not None:
        tblPr.remove(existing)
    tblPr.append(tblBorders)

def set_table_width(table, width_inches=6.0):
    tbl = table._tbl
    tblPr = tbl.find(qn('w:tblPr'))
    if tblPr is None:
        tblPr = OxmlElement('w:tblPr')
        tbl.insert(0, tblPr)
    tblW = OxmlElement('w:tblW')
    tblW.set(qn('w:w'), str(int(width_inches * 1440)))
    tblW.set(qn('w:type'), 'dxa')
    existing = tblPr.find(qn('w:tblW'))
    if existing is not None:
        tblPr.remove(existing)
    tblPr.append(tblW)

# ── Bold text conversion ──────────────────────────────────────────────────────

def apply_bold_to_paragraph(para):
    """Convert **bold** markers in runs to actual bold formatting."""
    full_text = ''.join(r.text for r in para.runs)
    if '**' not in full_text:
        return

    # Collect runs
    runs_data = [(r.text, r.bold, r.font.name, r.font.size, r.font.color) for r in para.runs]

    # Parse bold segments
    segments = []
    remaining = full_text
    while '**' in remaining:
        idx = remaining.index('**')
        if idx > 0:
            segments.append((remaining[:idx], False))
        # Find closing **
        rest = remaining[idx+2:]
        end = rest.index('**') if '**' in rest else -1
        if end >= 0:
            segments.append((rest[:end], True))
            remaining = rest[end+2:]
        else:
            segments.append((remaining[idx:], False))
            break
    if remaining:
        segments.append((remaining, False))

    # Clear existing runs
    for r in para.runs:
        r.text = ''

    # Rebuild — first run keeps the paragraph formatting
    first_run = para.runs[0] if para.runs else para.add_run()
    first_run.text = segments[0][0]
    first_run.bold = segments[0][1]

    for text, bold in segments[1:]:
        new_run = para.add_run(text)
        new_run.bold = bold

# ── Heading style fix ────────────────────────────────────────────────────────

HEADING_STYLES = {
    'Title':        ('Heading 1', 24, True),
    'Heading 1':    ('Heading 1', 16, True),
    'Heading 2':    ('Heading 2', 14, True),
    'Heading 3':    ('Heading 3', 12, True),
}

# Words that look like #### headings (all-caps, short)
SHORT_UPPER_RE = re.compile(r'^[A-Z][A-Z0-9\s&/\-]{3,40}$')

def guess_heading_style(para):
    """Guess heading level from text content."""
    text = para.text.strip()
    if not text:
        return None
    # List markers
    if text.startswith('•') or text.startswith('-') or text.startswith('* '):
        return None
    # Horizontal rule
    if text == '---' or text.startswith('--- '):
        return 'Horizontal Rule'
    # All caps short → likely Heading 4 or 3
    if SHORT_UPPER_RE.match(text) and len(text) < 50:
        return 'Heading 4'
    return None

# ── Main ─────────────────────────────────────────────────────────────────────

def main():
    doc = Document(INPUT)

    # ── Paragraph formatting ────────────────────────────────────────────────
    for para in doc.paragraphs:
        # Convert **bold**
        apply_bold_to_paragraph(para)

        # Fix heading 4 (#### in MD → not auto-converted)
        if para.style and para.style.name == 'Normal':
            guessed = guess_heading_style(para)
            if guessed:
                try:
                    para.style = doc.styles[guessed]
                except KeyError:
                    pass

    # ── Table formatting ───────────────────────────────────────────────────
    HEADER_COLOR  = '4472C4'   # blue
    HEADER_FG     = 'FFFFFF'   # white text
    ALT_COLOR     = 'D9E2F3'   # light blue alternate
    BORDER_COLOR  = '4472C4'
    BORDER_SZ     = '4'

    for tbl in doc.tables:
        n_rows = len(tbl.rows)
        n_cols = len(tbl.rows[0].cells) if tbl.rows else 0
        if n_cols == 0 or n_rows == 0:
            continue

        # Add table-level borders
        add_table_borders(tbl, color=BORDER_COLOR, sz=BORDER_SZ)
        set_table_width(tbl, 6.2)

        # Style header row (row 0)
        if n_rows >= 1:
            for ci, cell in enumerate(tbl.rows[0].cells):
                shade_cell(cell, HEADER_COLOR)
                set_cell_margins(cell)
                set_cell_border(cell,
                    top={'val':'single','sz':'8','color':'2F5496'},
                    bottom={'val':'single','sz':'8','color':'2F5496'},
                    left={'val':'single','sz':'4','color':BORDER_COLOR},
                    right={'val':'single','sz':'4','color':BORDER_COLOR})
                # Make header text bold white
                for para in cell.paragraphs:
                    for run in para.runs:
                        run.bold = True
                        run.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
                        run.font.size = Pt(9)

        # Style data rows
        for ri in range(1, n_rows):
            row_fill = ALT_COLOR if ri % 2 == 0 else 'FFFFFF'
            for ci, cell in enumerate(tbl.rows[ri].cells):
                shade_cell(cell, row_fill)
                set_cell_margins(cell)
                set_cell_border(cell,
                    top={'val':'single','sz':'4','color':BORDER_COLOR},
                    bottom={'val':'single','sz':'4','color':BORDER_COLOR},
                    left={'val':'single','sz':'4','color':BORDER_COLOR},
                    right={'val':'single','sz':'4','color':BORDER_COLOR})
                for para in cell.paragraphs:
                    for run in para.runs:
                        run.font.size = Pt(9)
                        if run.font.color.type is None:  # don't override header
                            run.font.color.rgb = RGBColor(0x26, 0x26, 0x26)

        # Fix column widths — make all cols equally wide
        total_w = 6.2 * 1440  # twips
        col_w = int(total_w / n_cols)
        for row in tbl.rows:
            for i, cell in enumerate(row.cells):
                tc = cell._tc
                tcPr = tc.get_or_add_tcPr()
                tcW = OxmlElement('w:tcW')
                tcW.set(qn('w:w'), str(col_w))
                tcW.set(qn('w:type'), 'dxa')
                existing = tcPr.find(qn('w:tcW'))
                if existing is not None:
                    tcPr.remove(existing)
                tcPr.append(tcW)

    doc.save(OUTPUT)
    print(f"Saved: {OUTPUT}")

    # ── Quick verification ─────────────────────────────────────────────────
    doc2 = Document(OUTPUT)
    # Sample bold check
    bold_count = 0
    for p in doc2.paragraphs:
        for r in p.runs:
            if r.bold and r.text.strip():
                bold_count += 1
    print(f"Bold runs found: {bold_count}")
    # Table check
    tables_with_borders = 0
    for t in doc2.tables:
        tbl = t._tbl
        tblPr = tbl.find(qn('w:tblPr'))
        if tblPr is not None and tblPr.find(qn('w:tblBorders')) is not None:
            tables_with_borders += 1
    print(f"Tables with borders: {tables_with_borders}/{len(doc2.tables)}")

if __name__ == '__main__':
    main()
