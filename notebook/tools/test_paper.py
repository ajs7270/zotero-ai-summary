"""Independent tests for native reader guide geometry and evidence."""
import math
import unittest
from xml.etree import ElementTree

import fitz

if __package__:
    from .paper import render_guides
else:
    from paper import render_guides


class PaperGuidesTest(unittest.TestCase):
    def setUp(self):
        self.pdf = fitz.open()
        self.addCleanup(self.pdf.close)
        self.page = self.pdf.new_page(width=400, height=540)
        self.page.insert_text((100, 100), 'Model turns left. Model brakes.')
        self.page.insert_text((100, 140), 'Expert reaction')

    def render(self, anchor):
        return render_guides(self.page, 1, {'notes': [{'title': '설명', 'anchor': anchor}]})

    def test_optional_anchor_keeps_group_and_evidence_order(self):
        notes = [
            {'title': '도입'},
            {'title': '조향', 'anchor': {'quote': 'turns left.', 'side': 'R'}},
            {'title': '제동', 'anchor': {'quote': 'brakes.', 'side': 'L'}},
        ]
        overlay, areas, quotes = render_guides(self.page, 4, {'notes': notes})
        self.assertEqual(areas[0], [])
        self.assertEqual(quotes, ['', 'turns left.', 'brakes.'])
        self.assertEqual([pin['group'] for pin in overlay['pins']], ['4-2', '4-3'])
        for pin in overlay['pins']:
            self.assertEqual(set(pin), {'group', 'x', 'w', 'y', 'h'})
            for offset, size in [('x', 'w'), ('y', 'h')]:
                self.assertGreaterEqual(pin[offset], 0)
                self.assertGreater(pin[size], 0)
                self.assertLessEqual(pin[offset] + pin[size], 100)
        self.assertGreater(overlay['pins'][0]['x'], 50)
        self.assertLess(overlay['pins'][1]['x'], 50)

    def test_displayed_points_include_rotation(self):
        for angle in [0, 90, 180, 270]:
            self.page.set_rotation(angle)
            expected = self.page.search_for('Expert reaction')[0] * self.page.rotation_matrix
            result, areas, quotes = self.render({'quote': 'Expert reaction'})
            self.assertEqual(areas, [[list(expected)]])
            self.assertEqual(quotes, ['Expert reaction'])
            self.assertEqual(self.render({'zones': [list(expected)]})[2], quotes)
            svg = ElementTree.fromstring(result['svg'])
            self.assertEqual(svg.attrib['viewBox'], f'0 0 {self.page.rect.width} {self.page.rect.height}')

    def test_multi_line_and_ambiguous_text(self):
        _, areas, _ = self.render({'quote': 'brakes. Expert'})
        self.assertEqual(len(areas[0]), 2)
        for quote in ('Model', 'missing', '', None):
            with self.subTest(quote=quote), self.assertRaisesRegex(ValueError, '1쪽 필기 1번'):
                self.render({'quote': quote})

    def test_overlapping_areas_do_not_repeat_words(self):
        _, areas, quotes = self.render({
            'rows': [[100, 129, 180]], 'lines': [[101, 138, 180]],
            'oval': [125, 135, 22, 10], 'zones': [[90, 125, 200, 145]],
        })
        self.assertEqual(len(areas[0]), 4)
        self.assertEqual(quotes, ['Expert reaction'])

    def test_markup_is_text_and_only_inert_svg_is_generated(self):
        text = '<script>evil()</script>&"'
        note = {'title': 'PRIVATE', 'anchor': {'quote': 'brakes.', 'label': text}}
        overlay, _, _ = render_guides(self.page, 1, {'scribble': text, 'notes': [note]})
        svg = ElementTree.fromstring(overlay['svg'])
        self.assertEqual(svg.tag, '{http://www.w3.org/2000/svg}svg')
        self.assertEqual(list(svg.itertext()).count(text), 2)
        self.assertNotIn('PRIVATE', overlay['svg'])
        self.assertEqual({node.tag.split('}')[-1] for node in svg.iter()}, {'svg', 'path', 'text', 'g'})

    def test_invalid_anchors_and_numbers(self):
        for anchor in ([], {}, {'quote': 'brakes.', 'side': 'X'}, {'rows': 'invalid'},
                       {'quote': 'brakes.', 'rows': [[1, 2, 3]]}, {'zones': [[5, 4, 3, 2]]},
                       {'lines': [[50, 25, 500]]}, {'rows': [[0, math.nan, 2]]},
                       {'rows': [[True, 0, 20]]}, {'zones': [[1, 2, 3, math.inf]]},
                       {'oval': [20, 20, -2, 4]}, {'quote': 'brakes.', 'label': 'bad\x00'}):
            with self.subTest(anchor=anchor), self.assertRaises(ValueError):
                self.render(anchor)
        for number in (0, -1, True, 1.5):
            with self.assertRaises(ValueError):
                render_guides(self.page, number, {'notes': []})


if __name__ == '__main__':
    unittest.main()
