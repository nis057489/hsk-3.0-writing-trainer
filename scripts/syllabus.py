"""Rebuild the study syllabus from the supplied PDF using Poppler (pdftotext).
No network or third-party Python packages required. Run: python scripts/syllabus.py
"""
import hashlib
import json
from pathlib import Path
import re
import subprocess
import tempfile
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parent.parent
PDF = ROOT / 'H_DG_1110.pdf'
NS = {'x': 'http://www.w3.org/1999/xhtml'}
with tempfile.TemporaryDirectory() as tmp:
    bbox = Path(tmp) / 'bbox.html'
    subprocess.run(['pdftotext', '-bbox', str(PDF), str(bbox)], check=True)
    pages = ET.parse(bbox).findall('.//x:page', NS)

def words(page):
    return [(w.text or '', float(w.get('xMin')), float(w.get('yMin')), float(w.get('xMax')))
            for w in page.findall('x:word', NS)
            if float(w.get('yMax')) - float(w.get('yMin')) < 22]

vocab = []
for index in range(79, 354):
    ws = words(pages[index])
    for text, x, y, _ in ws:
        if not (x < 110 and 90 < y < 780 and text.isdigit()):
            continue
        row = sorted([w for w in ws if abs(w[2] - y) < 5], key=lambda w: w[1])
        columns = [''.join(w[0] for w in row if lo <= w[1] < hi) for lo, hi in [(120, 200), (200, 310), (310, 430), (430, 600)]]
        level, hanzi, pinyin, pos = columns
        pinyin = ' '.join(w[0] for w in row if 310 <= w[1] < 430)
        assert re.match(r'^[1-6]|^7-9', level), (text, columns)
        assert hanzi and pinyin, (text, columns)
        vocab.append({'id': f'syllabus-{text}', 'number': int(text), 'level': int(level[0]), 'levelNote': level, 'hanzi': hanzi, 'pinyin': pinyin, 'pos': pos, 'page': index - 2})
assert [v['number'] for v in vocab] == list(range(1, 11001))
assert [sum(v['level'] == l for v in vocab) for l in range(1, 8)] == [300, 200, 500, 1000, 1600, 1800, 5600]

# Extract numbered characters by their printed number, including merged tokens.
characters = []
level = 1
for index in range(355, 384):
    ws = words(pages[index])
    heading = ''.join(w[0] for w in ws if w[2] < 95)
    for n, label in enumerate(['一级', '二级', '三级', '四级', '五级', '六级', '七—九级'], 1):
        if label in heading:
            level = n
            break
    kind = 'recognize' if index < 376 else 'write'
    for text, x, y, right in ws:
        match = re.match(r'^(\d+)\.(.*)$', text)
        if not match:
            continue
        char = match[2]
        if not char:
            adjacent = sorted([w for w in ws if abs(w[2] - y) < 4 and right <= w[1] < right + 22], key=lambda w: w[1])
            char = ''.join(w[0] for w in adjacent)
        assert len(char) == 1, (index, text, char)
        characters.append({'id': f'char-{kind}-{level}-{match[1]}', 'level': level, 'hanzi': char, 'kind': kind, 'page': index - 2, 'number': int(match[1])})
for kind in ['recognize', 'write']:
    for level in range(1, 8):
        nums = sorted(c['number'] for c in characters if c['kind'] == kind and c['level'] == level)
        assert nums == list(range(1, len(nums) + 1)), (kind, level)

# Remove diagonal watermarks using font height; retain full source text by page.
sections = {}
ranges = {'tasks': [2, 6, 11, 18, 29, 37, 45, 55], 'topics': [56, 58, 60, 63, 66, 69, 72, 76], 'grammar': [383, 386, 389, 392, 395, 398, 400, 404]}
for kind, bounds in ranges.items():
    sections[kind] = []
    for level in range(1, 8):
        for printed in range(bounds[level - 1], bounds[level]):
            ws = words(pages[printed + 2])
            rows = {}
            for text, x, y, _ in ws:
                if y < 800:
                    rows.setdefault(round(y / 5), []).append((x, text))
            body = '\n'.join('  '.join(t for _, t in sorted(rows[key])) for key in sorted(rows))
            sections[kind].append({'level': level, 'page': printed, 'text': body})

result = {'source': {'file': PDF.name, 'title': 'HSK 考试大纲', 'published': '2025-11', 'effective': '2026-07', 'sha256': hashlib.sha256(PDF.read_bytes()).hexdigest(), 'pageOffset': 3}, 'vocabulary': vocab, 'characters': characters, 'sections': sections}
(ROOT / 'src/data/syllabus.json').write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')) + '\n')
print('Extracted', len(vocab), 'vocabulary entries;', len(characters), 'character entries')
for kind in ['recognize', 'write']:
    print(kind, [sum(c['kind'] == kind and c['level'] == l for c in characters) for l in range(1, 8)])
