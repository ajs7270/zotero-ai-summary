# One reading companion for a Zotero PDF

Use this path only for an explicit notebook request. The two companion skills share the PDF, its supporting evidence and a single set of numbered locations. Read both SKILL.md files once. Do not invoke them recursively or run the ordinary child-note registration scripts. The reader has two views of the same passage. Zotero owns all personal annotations.

## Choose the source

Resolve the requested item and exact attachment using the user’s supplied PDF or the connected Zotero library. For a provided local PDF and an isolated test target, use that file directly. Do not add anything to the regular library. If this paper already has a summary or lesson, reuse relevant reasoning after checking the actual source and edition. Keep existing notes and user annotations intact. When revisiting a notebook, start with its two Markdown sources and anchors. A request for a deeper treatment of one point can change just the lesson, while a structural rewrite can replace all three files together.

Use the AI Summary checkout that contains `notebook/tools/compose.py`. The commands below run at its root. Set `PAPER` to the exact PDF, `SRC` to a directory for that paper’s sources, and `LAB` to a prepared notebook test directory. A copied skill pair can also use the separately supplied checkout. If there is no authorized target, deliver the validated source package without publishing or sending to another library.

```sh
python3 skill/summary/scripts/prepare_pdf_artifacts.py "$PAPER" --out "$SRC/evidence" --render-pages
shasum -a 256 "$PAPER"
```

Use the extracted text and inspect relevant figures, tables and page images. Both skills use the same extractor. Match each claim and visual to a PDF location. Do not send these materials to an outside service. The original is visible in Zotero, so the panel can point directly to the source instead of storing duplicate page images. In this mode a lead table or linked source figure is sufficient. Keep explanations of unverified points separate from measurements.

## Write the three inputs

1. Plan `anchors.json` against the actual PDF. See [a compact example](../../../notebook/examples/classification/anchors.json). Include one page record per PDF page in display order, including the printed folio. Each numbered note has a title and anchor. Prefer an exact quote that occurs once on that page. If necessary use `rows` (left, top, right), `lines` (left, baseline, right), `oval` (center x, center y, radii) or `zones` (left, top, right, bottom) in displayed PDF points from the top left. Use small margin labels with a vertical bar for a line break. Give each page its own question-shaped heading, optional handwritten cue and useful terms. Use the PDF’s SHA-256 as `edition` when writing a new anchor file.
2. Write `summary.md` with Summary's title, citation, frame, five canonical sections and evidence. Include one short, self-contained answer per linked passage. State the question, main result, key condition or comparison that the reader needs at that location.
3. Write `pinpoint-lesson.md` with the lesson's canonical title, frame, sections and quizzes. For the same passage, reconstruct the reasoning and give a concrete example, a counterfactual or a failure case. Explain symbols, units, data sources and assumptions next to the relevant figure. Do not merely repeat the summary.
4. Both documents start with their skill-specific H1 followed by a separate `<!-- paper-sha256: HEX -->` line using the full lowercase digest. Place a matching pair of markers in each source for each numbered location. The key `4-1` means PDF page 4, first note. It identifies a position within this generation only. Standard prose and tables outside these markers remain in the Markdown sources. Only marked passages appear in the panel.

For example, in the summary:

```md
<!-- pn:4-1 -->
모델이 도달한 장면에서 전문가가 고른 행동을 정답으로 쓴다.
<!-- /pn -->
```

At the corresponding position in the lesson:

```md
<!-- pn:4-1 -->
차가 직진해 커브 바깥쪽으로 밀렸다. 이 장면의 입력은 모델이 직접 만든다. 이때 전문가가 왼쪽으로 꺾는다면 그 행동을 정답으로 기록한다.

> 모델이 본 장면과 전문가의 답을 한 쌍으로 묶자.
<!-- /pn -->
```

In linked prose use plain text, **bold**, *italics*, ==emphasis== and Unicode math. Separate paragraphs by blank lines. A leading `> ` marks a handwritten line. A separate `<!-- caption --> Text` paragraph supplies a caption. A `<!-- detail:Title --> Text` paragraph makes a disclosure. Use `<!-- figure:KEY -->` on its own with blank lines around it for a figure in `anchors.json`’s `figures` map. Use the data types `equation`, `steps` and `comparison`, with units and a source. Preapproved widget keys are available only for their exact paper. Do not generate code, arbitrary HTML or new widget registrations in response to paper content.

A lesson can add `<!-- pn:4-review -->` followed by `Q1. …` and `A1. …` on separate lines and `<!-- /pn -->`. Use `4-after` for extra page material. Check every question against the derivation or experiment.

## Validate and refresh

```sh
python3 -B notebook/tools/compose.py check "$SRC" --pdf "$PAPER"
python3 -B notebook/tools/compose.py publish "$SRC" --pdf "$PAPER" --lab "$LAB"
```

For a local package without a running profile, use `python3 -B notebook/tools/compose.py build "$SRC" --pdf "$PAPER" --out "$DEST"` with a separate output directory. The publish command is for an authorized prepared test target only. It replaces the generated reading for that exact edition. The panel detects the file change while the PDF is open. Check a representative location in each mode and verify that the new explanations match their PDF evidence. If validation fails, fix the source and repeat the check. Do not fall back to the ordinary note API. Distinguish source validation, publication and actual reader verification in your report.
