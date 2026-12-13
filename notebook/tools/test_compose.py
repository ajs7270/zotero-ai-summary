"""Exercise publication in a fresh temporary lab, with the actual JS validator."""
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "tools"), str(ROOT / "tests")]
from compose import compose
from synthetic import write_sources


def blocks(data, kind):
    return [b for b in data["seed"]["pages"][0]["blocks"] if b["type"] == kind]


class ComposeTest(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.lab = Path(tmp.name).resolve()
        self.src = self.lab / "inputs"
        write_sources(self.src)
        self.summary = self.src / "summary.md"
        self.lesson = self.src / "pinpoint-lesson.md"
        self.anchors = self.src / "anchors.json"
        self.edition = sha256((self.src / "paper.pdf").read_bytes()).hexdigest()
        self.marker = self.lab / ".paper-notebook-lab"
        self.marker.write_text(f"{self.lab}\nchecks\n")
        self.target = self.lab / "notebooks" / (self.edition + ".json")

    def publish(self, ok=True):
        run = subprocess.run(
            [sys.executable, "-B", str(ROOT / "tools/compose.py"), "publish",
             str(self.src), "--lab", str(self.lab)], capture_output=True, text=True)
        self.assertEqual(run.returncode == 0, ok, run.stdout + run.stderr)
        self.assertNotIn("Traceback", run.stderr)
        return run

    def test_projection_keeps_sources_separate_and_matches_pdf(self):
        data = compose(self.src)
        self.assertEqual(data["seed"]["edition"], self.edition)
        for path in (self.summary, self.lesson, self.anchors):
            self.assertEqual(data["sources"][path.stem], sha256(path.read_bytes()).hexdigest())
        self.assertEqual(len(blocks(data, "brief")), 2)
        self.assertEqual(len(blocks(data, "paragraph")), 3)
        self.assertEqual(len(blocks(data, "jot")), 1)
        self.assertIn("138mm", blocks(data, "review")[0]["value"]["title"])
        self.assertNotIn("Q2.", json.dumps(data, ensure_ascii=False))
        for pin, brief in zip(data["overlays"][0]["pins"], blocks(data, "brief"), strict=True):
            self.assertEqual(pin["group"], brief["group"])
            self.assertTrue(brief["evidence"]["rects"])
            self.assertTrue(brief["evidence"]["quote"])

    def test_republish_projects_only_current_linked_text(self):
        self.publish()
        first = json.loads(self.target.read_bytes())
        before = self.target.stat().st_ino
        self.publish()
        self.assertEqual(self.target.stat().st_ino, before)
        old = blocks(first, "brief")[0]["value"]["text"]
        self.summary.write_text(self.summary.read_text().replace(old, "표식 다섯 장을 자른다."))
        self.publish()
        second = json.loads(self.target.read_bytes())
        self.assertEqual(blocks(second, "brief")[0]["value"]["text"], "표식 다섯 장을 자른다.")
        self.assertEqual(blocks(first, "paragraph"), blocks(second, "paragraph"))
        self.assertNotEqual(first["sources"]["summary"], second["sources"]["summary"])
        old_paras = blocks(second, "paragraph")
        text = self.lesson.read_text().replace(old_paras[0]["value"]["text"], "한 장에는 23mm가 필요하다.")
        self.lesson.write_text(text.replace(old_paras[1]["value"]["text"], ""))
        self.publish()
        third = json.loads(self.target.read_bytes())
        self.assertEqual([b["value"]["text"] for b in blocks(third, "paragraph")],
                         ["한 장에는 23mm가 필요하다.", old_paras[2]["value"]["text"]])
        self.assertEqual(blocks(second, "brief")[0], blocks(third, "brief")[0])
        self.assertEqual(first["overlays"], third["overlays"])
        self.assertEqual(list(self.target.parent.iterdir()), [self.target])

    def test_failed_checks_preserve_last_good_file(self):
        self.publish()
        original = self.target.read_bytes()
        inode = self.target.stat().st_ino
        summary, lesson = self.summary.read_text(), self.lesson.read_text()
        cases = {
            "other summary edition": (self.summary, summary.replace(self.edition, "0"*64)),
            "other lesson edition": (self.lesson, lesson.replace(self.edition, "a"*64)),
            "no hash": (self.summary, summary.replace(self.edition, "")),
            "wrong title": (self.summary, summary.replace("# Summary", "# Memo")),
            "missing unit": (self.lesson, re.sub(r"<!-- pn:1-1 -->.*?<!-- /pn -->", "", lesson, flags=re.S)),
            "duplicate": (self.summary, summary.replace("pn:1-2", "pn:1-1")),
            "orphan": (self.lesson, lesson + "\n<!-- pn:2-1 -->\n설명\n<!-- /pn -->"),
            "unclosed": (self.lesson, lesson.replace("<!-- /pn -->", "", 1)),
            "wrong answer": (self.lesson, lesson.replace("A1.", "A3.")),
            "long brief": (self.summary, summary.replace("<!-- /pn -->", "\n다른 문단\n<!-- /pn -->", 1)),
            "missing figure": (self.lesson, lesson.replace("<!-- /pn -->", "\n<!-- figure:missing -->\n<!-- /pn -->", 1)),
        }
        for name, (path, invalid) in cases.items():
            with self.subTest(name=name):
                path.write_text(invalid)
                try:
                    self.publish(ok=False)
                    self.assertEqual(self.target.read_bytes(), original)
                    self.assertEqual(self.target.stat().st_ino, inode)
                finally:
                    path.write_text(summary if path == self.summary else lesson)
        self.assertEqual(list(self.target.parent.iterdir()), [self.target])

    def test_anchor_and_explicit_pdf_identity(self):
        spec = json.loads(self.anchors.read_text())
        spec["edition"] = self.edition
        self.anchors.write_text(json.dumps(spec))
        other = self.lab / "copy.pdf"
        other.write_bytes((self.src / "paper.pdf").read_bytes())
        self.assertEqual(compose(self.src, other), compose(self.src))
        other.write_bytes(other.read_bytes() + b"\n")
        with self.assertRaises(ValueError):
            compose(self.src, other)
        spec["pages"][0]["notes"][1]["anchor"]["quote"] = "Nonexistent sentence"
        self.anchors.write_text(json.dumps(spec))
        with self.assertRaises(ValueError):
            compose(self.src)

    def test_unprepared_lab_wrong_path_and_redirect_are_rejected(self):
        for marker in ("", f"{self.src}\nchecks\n", f"{self.lab}\nproduction\n"):
            self.marker.write_text(marker)
            self.publish(ok=False)
            self.assertFalse(self.target.exists())
        self.marker.write_text(f"{self.lab}\npreview\n")
        other = self.lab / "outside"
        other.mkdir()
        self.target.parent.symlink_to(other, target_is_directory=True)
        self.publish(ok=False)
        self.assertEqual(list(other.iterdir()), [])

    def test_new_figure_is_labeled_and_validator_rejects_invalid_data(self):
        spec = json.loads(self.anchors.read_text())
        figure = {"type": "equation", "title": "남은 길이", "expression": "r = 137 − 23 × 5",
                  "terms": [{"symbol": "r", "meaning": "남은 길이(mm)"}], "source": "가상 실험 1쪽"}
        spec["figures"]["cut"] = figure
        self.anchors.write_text(json.dumps(spec, ensure_ascii=False))
        with self.assertRaises(ValueError):
            compose(self.src)  # Unlinked figure
        self.lesson.write_text(self.lesson.read_text().replace(
            "<!-- /pn -->", "\n<!-- figure:cut -->\n<!-- /pn -->", 1))
        self.publish()
        first = self.target.read_bytes()
        block, = blocks(json.loads(first), "equation")
        self.assertEqual(block["value"], figure)
        self.assertEqual(block["group"], "1-1")
        markup = subprocess.check_output(
            ["node", "--input-type=module", "-e",
             "import {renderVisual} from './packages/visuals/index.js';"
             "console.log(renderVisual(JSON.parse(process.argv[1]),'cut'));", json.dumps(figure)],
            cwd=ROOT, text=True)
        for phrase in ('aria-labelledby="cut-name"', 'role="math"', 'aria-label="r = 137 − 23 × 5"',
                       'aria-controls="cut-answer"', 'aria-live="polite"', figure["source"]):
            self.assertIn(phrase, markup)
        for invalid in [dict(figure, terms=[]), dict(figure, script="x"), {"type": "widget", "key": "unknown"}]:
            spec["figures"]["cut"] = invalid
            self.anchors.write_text(json.dumps(spec))
            self.publish(ok=False)
            self.assertEqual(self.target.read_bytes(), first)


if __name__ == "__main__":
    unittest.main()
