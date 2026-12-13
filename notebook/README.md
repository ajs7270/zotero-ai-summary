# Paper Notebook for Zotero

This experimental panel pairs two readings of the same PDF. **Summary** (핵심) gives the concise answer at each numbered passage. **Pin Point Lesson** (심화) explains the reasoning, examples, equations and review questions. Zotero's native reader owns personal annotations. The panel is read-only. The example interface and learning material are in Korean.

## Run the isolated preview

Run commands from the repository root on macOS with Zotero 10, Python 3.11, Node.js 22 or newer, and curl. The DAgger paper is [available from its publisher](https://proceedings.mlr.press/v15/ross11a.html). The repository excludes that PDF. The fetch command checks the SHA-256 in the example's anchor file and leaves any existing file intact. If you have the matching PDF, place it at `notebook/examples/dagger/paper.pdf` before verification.

```sh
python3 -m venv work/notebook-env
source work/notebook-env/bin/activate
python3 -m pip install -r notebook/requirements.txt
python3 -B notebook/tools/fetch_dagger.py
npm --prefix notebook ci
npm --prefix notebook run build
python3 -B dev/paper-notebook/stage.py preview notebook/dist
/Applications/Zotero.app/Contents/MacOS/zotero -no-remote -new-instance -profile "$PWD/preview/profile" -datadir "$PWD/preview/data"
```

For a local package that already contains `notebook/dist` and both example PDFs, start at the staging command. To reopen a staged profile, run just the last command. The lab uses its own extension ID, profile, data directory and example attachments. HTTP and auto-sync are disabled. Keep the generated extension in its assigned profile.

Click a margin number to reveal the linked explanation, or a heading to return to its PDF passage. The extra highlight clears after navigation. Use 표시 to toggle the guide layer and 연동 to toggle scroll linking. When two columns have text at the same height, picking a number is more precise than following scroll position.

## Author and regenerate a reading

Use the [paired workflow](../skill/summary/references/notebook.md) in the [summary](../skill/summary/SKILL.md) and [pinpoint-lesson](../skill/pinpoint-lesson/SKILL.md) skills. Ordinary child-note requests continue to use their existing paths. The panel does not call an AI service, import existing child notes automatically or register duplicate notes.

| Input | Purpose |
| --- | --- |
| [summary.md](examples/dagger/summary.md) | Concise claims, evidence, results and limitations |
| [pinpoint-lesson.md](examples/dagger/pinpoint-lesson.md) | Derivations, examples, counterfactuals and quizzes |
| [anchors.json](examples/dagger/anchors.json) | Page metadata, quoted passages or coordinates, terminology and figures |
| Local PDF | Edition identity and verification of the source positions |

Paired units such as `<!-- pn:4-1 -->` through `<!-- /pn -->` connect the first explanation on PDF page 4 across both sources. Text outside the markers stays in the source files. To reuse earlier notes, first check their claims against the PDF and prepare paired sources. For example, expand the scene-classifier lesson with a counterexample while keeping the summary unchanged.

```sh
python3 -B notebook/tools/compose.py check notebook/examples/classification
python3 -B notebook/tools/compose.py publish notebook/examples/classification --lab preview
```

Publication replaces one validated JSON file per PDF digest. Validation failures leave the previous data intact. The active panel checks for changes about every 1.3 seconds. Retain copies of previous source drafts if needed. New papers can use the same data-driven figures without rebuilding the extension. A new executable widget needs a reviewed bundle. The DAgger-specific widgets are restricted to that exact PDF. Poppler is required for the skills' PDF extraction step.

## Implementation and verification

- `tools/compose.py` joins the sources. `tools/paper.py` resolves evidence and generates temporary PDF guides.
- `packages/document` validates the data. `packages/host` handles navigation and selection. `packages/visuals` and `packages/reader-ui` render interactive figures and reading material.
- `apps/zotero` runs in an isolated frame. The [native test adapter](../dev/paper-notebook) binds it to the PDF and manages the test profile. This is a development build and does not change the release XPI.
- The bundled Nanum Pen font is covered by the [SIL Open Font License](assets/pen-license.txt).

```sh
npm --prefix notebook test
python3 -B dev/paper-notebook/check.py checks
```

Use a fresh directory for each native test run. The checks cover switching views, navigation, zoom, temporary highlights and interactive figures in two examples. They publish a third synthetic reading, then regenerate each track independently while the XPI hash stays unchanged. Selection uses a synthetic event. Coverage is limited to unrotated PDFs in the primary reader view of a personal test library. The internal PDF.js hooks need retesting across Zotero releases. Cross-device sync and ordinary Zotero note synchronization remain outside this experiment.
