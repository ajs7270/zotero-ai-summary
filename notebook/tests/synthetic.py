"""Generate an independent, deterministic one-page paper and its two notes."""
import hashlib
import json
from pathlib import Path

import fitz


def write_sources(dest: Path) -> None:
    dest.mkdir(parents=True, exist_ok=True)
    q1 = 'A strip is 137 mm long.'
    q2 = 'Five tags leave 22 mm unused.'
    with fitz.open() as pdf:
        page = pdf.new_page(width=448, height=540)
        for y, size, line in [
            (80, 17, 'Cutting Tags from a Paper Strip'),
            (108, 10, 'Fictional study  |  All values are illustrative.'),
            (162, 14, 'Method'),
            (191, 12, q1),
            (213, 12, 'Each tag needs 23 mm. Assume no cutting loss.'),
            (287, 14, 'Result'),
            (316, 12, q2),
            (338, 12, 'A sixth tag would require 138 mm in total.'),
            (400, 10, 'One strip only. Leftovers cannot be joined.'),
        ]:
            page.insert_text((66, y), line, fontsize=size)
        data = pdf.tobytes(no_new_id=True)
    (dest / 'paper.pdf').write_bytes(data)
    anchors = {
        'title': '종이띠를 나누면 표식이 몇 장 나올까?', 'label': '표식 재단',
        'credit': '가상 연구 · 설명용 수치', 'url': '', 'figures': {},
        'pages': [{
            'name': '재단 실험', 'folio': '1', 'section': '가상 실험',
            'heading': '한 장 더 자를 수 있을까?', 'scribble': '남은 길이를 한 장의 길이와 비교하자.',
            'terms': [{'term': '몫', 'meaning': '온전히 잘라 낸 표식의 수다.'},
                      {'term': '나머지', 'meaning': '자르고 남은 종이띠의 길이다.'}],
            'notes': [
                {'title': '표식을 온전하게 자른다', 'anchor': {'quote': q1, 'side': 'L', 'label': '전체 길이'}},
                {'title': '한 장에 얼마나 모자랄까?', 'anchor': {'quote': q2, 'side': 'R', 'label': '남은 길이'}},
            ],
        }],
    }
    (dest / 'anchors.json').write_text(json.dumps(anchors, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    citation = f"""<!-- paper-sha256: {hashlib.sha256(data).hexdigest()} -->

**📄 Citation.** Cutting Tags from a Paper Strip. 가상 연구, 1쪽. 모든 수치는 설명용이다.
"""
    summary = """**📌 Frame.** 재료 한 줄로 완성할 수 있는 표식의 수를 계산한다.

---

## 🧭 Research Questions

몇 장을 자를 수 있고, 다음 한 장에는 얼마나 모자랄까?

---

## 🛠️ Method

절단 손실을 무시하고 종이띠의 전체 길이를 표식 한 장의 길이로 나눈다.

<!-- pn:1-1 -->
가상 실험에서 길이 137mm인 종이띠를 23mm씩 자르면 온전한 표식이 다섯 장 나온다.
<!-- /pn -->

---

## 🧪 Results

다섯 장에 115mm를 쓴다.

<!-- pn:1-2 -->
남은 22mm로 여섯 번째 표식을 만들려면 1mm가 더 필요하다.
<!-- /pn -->

---

## 🔍 Limitations

칼날이 차지하는 너비는 고려하지 않았다.

---

## ✅ Takeaways

온전한 표식 수는 몫으로 구하고, 다음 한 장의 부족분은 나머지로 구한다.
"""
    lesson = """**📌 Frame.** 같은 나눗셈에서 몫과 나머지가 각각 어떤 결정을 돕는지 살핀다.

---

## 🧭 Core Research Questions

표식 수와 다음 한 장에 필요한 추가 길이를 어떻게 함께 구할까?

---

## 🤔 Why This Paper Exists

종이띠의 길이는 연속적이지만 표식은 온전한 장수로 센다.

---

## 📊 Visuals and Tables First

원문 1쪽의 결과는 표식 다섯 장과 자투리 22mm다.

---

## 🧠 Key Concepts and Terms

몫은 완성한 장수이고 나머지는 아직 쓰지 않은 길이다.

---

## 🧮 Mathematical Preliminaries

전체 길이 L, 한 장의 길이 w, 완성 장수 n, 남은 길이 r에 대해 L = nw + r이고 0 ≤ r < w다.

---

## 🌱 Idea Provenance

정수 나눗셈의 나머지 조건을 재단에 적용한다.

---

## 🛠️ Method

가장 많이 자를 수 있는 장수를 찾는다.

<!-- pn:1-1 -->
종이띠의 길이는 137mm이고 표식 한 장의 길이는 23mm다. 다섯 장에 필요한 길이는 23 × 5 = 115mm다.

여섯 장을 만들려면 23 × 6 = 138mm가 필요하다. 종이띠보다 길어서 다섯 장까지만 자를 수 있다.
<!-- /pn -->

---

## ⚙️ Experimental Procedure

종이띠 하나에서 손실 없이 자르고, 자투리는 이어 붙이지 않는다.

---

## 🧪 Results and Ablation Study

원문은 한 가지 규격만 다룬다.

<!-- pn:1-2 -->
자투리의 길이는 137 − 115 = 22mm다. 한 장에 필요한 길이에서 빼면 23 − 22 = 1mm가 모자란다.

> 종이띠를 1mm 늘리는 순간 표식 한 장이 더 생긴다.
<!-- /pn -->

---

## 💡 Fundamental Why

남은 길이가 한 장의 길이에 도달해야 완성 장수가 늘어난다.

---

## 🔍 Limitations and Failure Modes

칼날에 의한 손실이 있으면 필요한 재료가 늘어난다.

---

## ✅ Pin Point Lessons

장수를 구할 때는 내림하고 추가 발주량은 부족분으로 계산한다.

---

## 🧩 Insight Quizzes

같은 조건에서 길이만 바꾸어 본다.

<!-- pn:1-review -->
Q1. 종이띠가 138mm라면 몇 장을 만들 수 있을까?

A1. 138 = 23 × 6이므로 여섯 장이고 남는 길이는 없다.
<!-- /pn -->

Q2. 136mm라면 몇 장일까?

A2. 다섯 장이다.

Q3. 이때 남는 길이는 얼마일까?

A3. 136 − 115 = 21mm다.

Q4. 137mm에서 나눈 결과를 반올림해도 될까?

A4. 여섯 장으로 계산하면 1mm가 모자란다.

Q5. 자투리 22mm 두 개를 합치면 한 장을 만들 수 있을까?

A5. 이어 붙일 수 없다는 가정 때문에 만들 수 없다.

---

## 🚀 What to Learn Next

칼날 손실을 포함하면 여섯 장의 최소 길이가 어떻게 변할지 계산해 본다.
"""
    for filename, title, body in [
        ('summary.md', 'Summary', summary),
        ('pinpoint-lesson.md', 'Pin Point Lesson', lesson),
    ]:
        (dest / filename).write_text(f'# {title} (GPT-6)\n\n{citation}\n{body}', encoding='utf-8')
