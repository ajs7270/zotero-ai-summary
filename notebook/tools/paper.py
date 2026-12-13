"""PDF evidence and inert SVG guides for the reader's native PDF layer.

Coordinates are displayed points, measured from the top left after rotation.
Every note has a corresponding rectangle list and quote, even without an anchor.
No PDF images, selectable layers, or HTML are generated here.
"""
from html import escape
import math
import re
import unicodedata

import fitz

inks = ['#254ba9', '#c54434', '#05735e', '#634898']
washes = ['#ffe550', '#ffb69e', '#91ebc8', '#dac5ff']


def _xml_text(value):
    if not isinstance(value, str) or re.search(r'[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff\ufffe\uffff]', value):
        raise ValueError('필기에는 유효한 XML 문자가 필요합니다.')
    return escape(value)


def _line_boxes(page):
    matrix = page.rotation_matrix
    return [
        fitz.Rect(line['bbox']) * matrix
        for block in page.get_text('dict', flags=0)['blocks']
        for line in block.get('lines', [])
        if any(s['text'].strip() for s in line['spans'])
    ]


def _words(page):
    """The PDF text API reports unrotated coordinates, unlike the displayed page."""
    matrix = page.rotation_matrix
    for x0, y0, x1, y1, word, *_ in page.get_text('words'):
        point = fitz.Point((x0+x1)/2, (y0+y1)/2) * matrix
        yield point.x, point.y, unicodedata.normalize('NFKC', word)


def _excerpt(words, rects):
    # Include a word only once when a highlight overlaps an underline.
    return ' '.join(word for x, y, word in words
                    if any(l <= x <= r and t <= y <= b for l, t, r, b in rects))


def _oval(x, y, w, h):
    return (f'<path d="M{x-w*.55} {y-h*.83} C{x+w*1.5} {y-h*1.47} {x+w*1.5} {y+h*1.15} {x} {y+h} '
            f'C{x-w*1.38} {y+h} {x-w*1.25} {y-h*.98} {x-w*.09} {y-h*1.04}" '
            'stroke="currentColor" stroke-width="1.4" stroke-linecap="round" fill="none"/>')


def _coords(values, count, key):
    if (not isinstance(values, (tuple, list)) or len(values) != count or
            any(type(n) not in (int, float) or not math.isfinite(n) for n in values)):
        raise ValueError(f'{key}에는 유한한 좌표 {count}개가 필요합니다.')
    return values


def _quote(page, quote):
    if not isinstance(quote, str) or not quote.strip():
        raise ValueError('quote에는 검색할 문자열이 필요합니다.')
    quote = quote.strip()
    hits = page.search_for(quote)
    if not hits:
        raise ValueError(f'quote를 찾지 못했습니다. {quote!r}')
    # PyMuPDF can merge adjacent repeats, or split one phrase across lines.
    def normalize(s):
        return ' '.join(unicodedata.normalize('NFKC', s).casefold().split())
    phrase = normalize(quote)
    count = normalize(page.get_text('text')).count(phrase)
    if count > 1 or (len(hits) > 1 and (count != 1 or
            any(phrase in normalize(page.get_textbox(hit)) for hit in hits))):
        raise ValueError(f'quote가 중복되거나 모호합니다. {quote!r} (검색 영역 {len(hits)}개)')
    return [hit * page.rotation_matrix for hit in hits]


def _anchor(page, a, color):
    """Return ink and clickable rectangles in the same displayed coordinates."""
    w, h = page.rect.width, page.rect.height
    ink, regions = [], []

    def add(l, t, r, b, *, pad=False):
        if not pad and (l < 0 or t < 0 or r > w or b > h):
            raise ValueError(f'좌표가 용지({w:g} × {h:g})를 벗어났습니다.')
        region = [max(0, l), max(0, t), min(w, r), min(h, b)]
        if region[0] >= region[2] or region[1] >= region[3]:
            raise ValueError('너비와 높이가 양수인 영역이 필요합니다.')
        regions.append(region)

    def stroke(x, y, right, thickness, vertical=False, cap='round'):
        bend = (x+right)/2
        d = (f'M{y} {x} Q{y-.55} {bend} {y} {right}' if vertical else
             f'M{x} {y+.70} Q{bend} {y-1.1} {right} {y+.18}')
        ink.append(f'<path d="{d}" stroke="{color}" stroke-width="{thickness:.3f}" '
                   f'fill="none" opacity=".71" stroke-linecap="{cap}"/>')

    for key in ('rows', 'lines', 'zones'):
        if key in a and not isinstance(a[key], list):
            raise ValueError(f'{key}는 좌표의 배열이어야 합니다.')
    if 'quote' in a:
        if a.get('rows'):
            raise ValueError('quote와 rows 중 하나만 지정하세요.')
        for rect in _quote(page, a['quote']):
            l, t, r, b = rect
            add(l, t, r, b, pad=True)
            if rect.width < rect.height and (page.rotation % 180 or rect.height > rect.width*2.5):
                stroke(t, (l+r)/2, b, rect.width*.78, True, 'butt')
            else:
                stroke(l, (t+b)/2, r, rect.height*.78, cap='butt')

    for key in ('rows', 'lines'):
        for row in a.get(key, []):
            x, y, right = _coords(row, 3, key)
            if not (0 <= x < right <= w and 0 <= y < h):
                raise ValueError(f'{key} 좌표가 잘못되었거나 용지를 벗어났습니다.')
            if key == 'rows':
                add(x-4, y-2, right+4, y+13, pad=True)
                stroke(x-2, y+6.9, right+1, 9.6)
            else:
                add(x-3, y-5, right+3, y+4, pad=True)
                ink.append(f'<path d="M{x} {y} Q{(right+x)*.5} {y+1.8} {right} {y-.8}" '
                           'stroke="currentColor" stroke-width="1.35" fill="none" stroke-linecap="round"/>')
    if a.get('oval') is not None:
        x, y, rx, ry = _coords(a['oval'], 4, 'oval')
        add(x-rx, y-ry, x+rx, y+ry)
        ink.append(_oval(x, y, rx, ry))
    for zone in a.get('zones', []):
        add(*_coords(zone, 4, 'zones'))
    if not regions:
        raise ValueError('anchor에는 quote, rows, lines, oval, zones 중 하나가 필요합니다.')
    return ''.join(ink), regions


def _header(text, width, top):
    if not isinstance(text, str):
        raise ValueError('scribble은 문자열이어야 합니다.')
    if not text or top < 13:
        return '', 0
    x = width / 2
    size = min(21 if top > 74 else 18, top*.46, (width-12)/max(1, len(text)*.8))
    y = min(48, top*.55 if top > 74 else top*.64)
    tilt = min(1, 70*top/(width*10))
    return (f'<text x="{x}" y="{y}" text-anchor="middle" color="{inks[0]}" font-size="{size}" '
            f'transform="rotate({-tilt} {x} {y})">{_xml_text(text)}</text>', y+size*.45)


def _pin(width, height, boxes, occupied, first, a, index, ident, top):
    l, t, r, b = first
    y = (t+b)/2
    side = a.get('side', 'L' if l+r < width else 'R')
    if side not in ('L', 'R'):
        raise ValueError('side 값은 L 또는 R이어야 합니다.')
    left = side == 'L'
    label = a.get('label', '')
    if not isinstance(label, str):
        raise ValueError('label은 문자열이어야 합니다.')
    words = [s.strip() for s in label.split('|') if s.strip()]
    # Locate a clear strip near this anchor, without covering earlier buttons.
    cap = min(width*.20, 70 if left else 49)
    free = min([cap]+[rect.x0 if left else width-rect.x1 for rect in boxes
                      if rect.y1 > y-40 and rect.y0 < y+60])
    band = max(min(cap, 14), free-2)
    scale = min(1., band/22, height/100)
    if band < 30:
        words = []
    line_step = 13.3*scale
    blocked = [(b.y0, b.y1) for b in boxes if (b.x0 if left else width-b.x1) < band+1.5]
    for full, mask in ((True, blocked), (False, blocked), (False, [])):
        if not full:
            words = []
        block = (37+len(words)*13.3 if words else 25)*scale
        ideal = y-(36 if words else 12.5)*scale
        choices = [top, max(top, min(ideal, height-block-1)), height-block-1]
        exclusions = occupied[side] + mask
        for prev, end in exclusions:
            choices.extend([prev-block-2, end+2])
        valid = [v for v in choices if top <= v <= height-block-1 and
                 all(v >= end+2 or v+block+2 <= prev for prev, end in exclusions)]
        if valid:
            break
    if not valid:
        raise ValueError('여백에 필기 번호를 더 배치할 수 없습니다. side를 나누거나 항목을 줄이세요.')
    start = min(valid, key=lambda v: abs(v-ideal))
    occupied[side].append((start, start+block))
    x0 = 1 if left else width-band-1
    cx, cy = x0+band/2, start+12*scale
    group = [_oval(cx, cy, 9.3*scale, 9.1*scale)]
    group.append(f'<text x="{cx}" y="{cy+5.4*scale}" font-size="{min(17,25/len(str(index)))*scale}" '
                 f'text-anchor="middle">{index}</text>')
    if words:
        if left:
            end = min(band+35, max(band, l-1))
            if l > band+40:
                end = band
            begin, tip = cx+band*.21, 'm-5 -6 5 6 -8 1'
        else:
            end = width-band if r < width-band-40 else min(width-band, r+1)
            begin, tip = cx-band*.22, 'm1 -7 -1 7 6 -2'
        if 8 < y < height-4 and abs(cy-y) < 55:
            group.append(f'<path d="M{begin} {cy+13} Q{(end+begin)/2} {cy+14} {end} {y} {tip}" '
                         'fill="none" stroke="currentColor" stroke-width="1.18" stroke-linecap="round"/>')
    for j, word in enumerate(words):
        size = min(14*scale, (band-4)/max(1, len(word)*.74))
        ty = cy+29*scale+j*line_step
        group.append(f'<text x="{cx}" y="{ty}" font-size="{size}" text-anchor="middle" '
                     f'transform="rotate({-6 if index%2 else 4} {cx} {ty})">{_xml_text(word)}</text>')
    return ''.join(group), {
        'group': ident,
        'x': round(100*x0/width, 5),
        'w': round(100*band/width, 5),
        'y': round(100*start/height, 5),
        'h': round(100*block/height, 5),
    }


def render_guides(page: fitz.Page, number: int, spec: dict) -> tuple[dict, list, list]:
    """Return the SVG and percentage pins, then areas and quotes in note order."""
    if type(number) is not int or number < 1:
        raise ValueError('PDF 쪽 번호는 1 이상의 정수여야 합니다.')
    if not isinstance(spec, dict) or not isinstance(spec.get('notes', []), list):
        raise ValueError('쪽 정보에는 notes 배열이 필요합니다.')
    width, height = page.rect.width, page.rect.height
    boxes = _line_boxes(page)
    words = list(_words(page))
    head, top = _header(spec.get('scribble', ''), width, min((r.y0 for r in boxes), default=height*.12))
    occupied = {'L': [], 'R': []}
    marks, pins, areas, quotes = [], [], [], []
    for i, note in enumerate(spec.get('notes', [])):
        if not isinstance(note, dict):
            raise ValueError(f'{number}쪽 필기 {i+1}번은 객체여야 합니다.')
        a = note.get('anchor')
        if a is None:
            areas.append([])
            quotes.append('')
            continue
        ident = f'{number}-{i+1}'
        try:
            if not isinstance(a, dict):
                raise ValueError('anchor는 객체여야 합니다.')
            strokes, rects = _anchor(page, a, washes[i % len(washes)])
            pin, geometry = _pin(width, height, boxes, occupied, rects[0], a, i+1, ident, top+1)
        except (ValueError, TypeError, OverflowError) as exc:
            raise ValueError(f'{number}쪽 필기 {i+1}번 anchor 오류. {exc}') from exc
        marks.append(f'<g class="mark" data-id="{ident}" color="{inks[i % len(inks)]}">{strokes}{pin}</g>')
        pins.append(geometry)
        areas.append(rects)
        quotes.append(a.get('quote') or _excerpt(words, rects))
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" '
           f'aria-hidden="true" overflow="hidden">{head}{"".join(marks)}</svg>')
    return {'svg': svg, 'pins': pins}, areas, quotes
