"""Build report/OfficeHours-Hub-Report.docx from report/report.md using the course template.

Usage: python report/build_docx.py <template.docx> report/report.md report/OfficeHours-Hub-Report.docx
Supports: # / ## / ### headings, paragraphs, - bullets, 1. lists, | tables |, ``` code blocks,
**bold**, `code`, and ![caption](path) images (paths relative to the repo root).
"""
import re, sys, os
import docx
from docx.shared import Pt, Inches, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH

tpl, src, out = sys.argv[1:4]
root = os.path.dirname(os.path.dirname(os.path.abspath(src)))
d = docx.Document(tpl)
body = d.element.body
# keep the cover lines (0-6) and drop the template's sample sections
paras = d.paragraphs
for p in paras[7:]:
    p._element.getparent().remove(p._element)

lines = open(src, encoding='utf-8').read().split('\n')
cover = {'title': None, 'authors': []}
i = 0
# cover: first H1 is the title; lines up to the first '---' are cover lines
cover_lines = []
while i < len(lines) and lines[i].strip() != '---':
    cover_lines.append(lines[i]); i += 1
i += 1
for l in cover_lines:
    if l.startswith('# '): cover['title'] = l[2:].strip()
title_p, proj_p = paras[0], paras[1]
def set_text(p, text, bold=None):
    runs = p.runs
    if runs:
        runs[0].text = text
        for r in runs[1:]: r.text = ''
    else:
        r = p.add_run(text)
    if bold is not None: p.runs[0].bold = bold
set_text(title_p, 'Project Report')
set_text(proj_p, cover['title'])
info = [l.strip()[2:] for l in cover_lines if l.strip().startswith('- ')]
import copy
for k, line in enumerate(info[:2]):
    set_text(paras[2 + k], line)
last = paras[3]
for line in info[2:]:
    el = copy.deepcopy(last._element)
    last._element.addnext(el)
    newp = docx.text.paragraph.Paragraph(el, last._parent)
    set_text(newp, line)
    last = newp
extra = [l.strip() for l in cover_lines if l.strip() and not l.startswith('#') and not l.strip().startswith('- ')
         and not l.startswith('**') and not l.startswith('CSE5531') and not l.startswith('Department') and not l.startswith('Fall')]
anchor = paras[6]
for line in reversed(extra):
    np_ = anchor.insert_paragraph_before('')  # placeholder then move after
    np_._element.getparent().remove(np_._element)
    newp = d.add_paragraph()
    anchor._element.addnext(newp._element)
    add = line.replace('**', '')
    newp.add_run(add).font.size = Pt(10)
    newp.alignment = anchor.alignment

INLINE = re.compile(r'(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))')
def add_inline(p, text, size=None):
    for part in INLINE.split(text):
        if not part: continue
        if part.startswith('**') and part.endswith('**'):
            r = p.add_run(part[2:-2]); r.bold = True
        elif part.startswith('`') and part.endswith('`'):
            r = p.add_run(part[1:-1]); r.font.name = 'Consolas'; r.font.size = Pt(9)
        elif part.startswith('[') and re.match(r'\[([^\]]+)\]\(([^)]+)\)', part):
            m = re.match(r'\[([^\]]+)\]\(([^)]+)\)', part)
            r = p.add_run(m.group(1)); r.font.color.rgb = RGBColor(0x1e, 0x40, 0xaf)
            if not m.group(2).startswith('#'):
                p.add_run(f' ({m.group(2)})').font.size = Pt(8)
        else:
            r = p.add_run(part)
        if size and not (part.startswith('`')): r.font.size = size

def heading(text, level):
    h = d.add_heading(text, level=min(level, 3))

def table(rows):
    cells = [[c.strip() for c in r.strip().strip('|').split('|')] for r in rows]
    cells = [r for r in cells if not all(re.fullmatch(r':?-{2,}:?', c) for c in r)]
    n = max(len(r) for r in cells)
    t = d.add_table(rows=len(cells), cols=n)
    t.style = 'Table Grid' if 'Table Grid' in [s.name for s in d.styles] else t.style
    for ri, r in enumerate(cells):
        for ci in range(n):
            c = t.cell(ri, ci); c.text = ''
            add_inline(c.paragraphs[0], r[ci] if ci < len(r) else '', size=Pt(9))
            if ri == 0:
                for run in c.paragraphs[0].runs: run.bold = True
    d.add_paragraph()

while i < len(lines):
    l = lines[i]
    s = l.strip()
    if s.startswith('```'):
        code = []; i += 1
        while i < len(lines) and not lines[i].strip().startswith('```'):
            code.append(lines[i]); i += 1
        p = d.add_paragraph()
        r = p.add_run('\n'.join(code)); r.font.name = 'Consolas'; r.font.size = Pt(8.5)
        i += 1; continue
    if s.startswith('|'):
        rows = []
        while i < len(lines) and lines[i].strip().startswith('|'):
            rows.append(lines[i]); i += 1
        table(rows); continue
    m = re.match(r'^(#{1,4}) (.*)', s)
    if m:
        heading(m.group(2), len(m.group(1)) - 1 if len(m.group(1)) > 1 else 1); i += 1; continue
    m = re.match(r'^!\[([^\]]*)\]\(([^)]+)\)', s)
    if m:
        path = os.path.join(root, m.group(2))
        if os.path.exists(path):
            d.add_picture(path, width=Inches(6.0) if 'mobile' not in path and '375' not in path else Inches(2.6))
            cap = d.add_paragraph(); cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
            r = cap.add_run(m.group(1)); r.italic = True; r.font.size = Pt(9)
        else:
            print('MISSING IMAGE', path, file=sys.stderr)
        i += 1; continue
    if s in ('---', ''):
        i += 1; continue
    if s.startswith('> '):
        p = d.add_paragraph(); add_inline(p, s[2:]); p.runs and setattr(p.runs[0], 'italic', True); i += 1; continue
    m = re.match(r'^(\s*)[-*] (.*)', l)
    if m:
        p = d.add_paragraph(style='List Bullet' if 'List Bullet' in [x.name for x in d.styles] else None)
        if p.style.name != 'List Bullet': add_inline(p, '• ' + m.group(2))
        else: add_inline(p, m.group(2))
        i += 1; continue
    m = re.match(r'^\s*(\d+)\. (.*)', l)
    if m:
        p = d.add_paragraph(); add_inline(p, f'{m.group(1)}. {m.group(2)}'); i += 1; continue
    # paragraph: join following non-empty plain lines
    buf = [s]; i += 1
    while i < len(lines) and lines[i].strip() and not re.match(r'^(#|\||```|[-*] |\d+\. |!\[|> )', lines[i].strip()):
        buf.append(lines[i].strip()); i += 1
    p = d.add_paragraph(); add_inline(p, ' '.join(buf))

d.save(out)
print('wrote', out)
