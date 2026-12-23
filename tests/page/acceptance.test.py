"""Static acceptance checks; browser-only checks are explicitly reported separately."""
import importlib.util
import re
import subprocess
import unittest
import json
import sys
import tempfile
from unittest.mock import patch
from pathlib import Path
from html.parser import HTMLParser

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools'))
from validate_record import validate
spec = importlib.util.spec_from_file_location('build_page', ROOT / 'tools/build_page.py')
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)

# These are reader-initiated navigation destinations, never page dependencies.
LAB = 'https://github.com/uwarring82/clos-2016-lab'
SOURCE = ('https://github.com/uwarring82/clos-prl-2016-sandbox/blob/'
          '099835436740b133afcdbc36ff093828436f3f5c')
MAIN = LAB + '/blob/main'
REFERENCES = {
    LAB + '/issues/2',
    MAIN + '/lab/METHODS.md', MAIN + '/lab/PHASES.md', MAIN + '/bench/thermal/README.md',
    LAB + '/issues/1#issuecomment-7995377579', LAB + '/issues/1#issuecomment-7995377962',
    'https://arxiv.org/pdf/1509.07712#page=10',
    'https://arxiv.org/pdf/1509.07712#page=3',
    'https://arxiv.org/pdf/1509.07712#page=11',
    MAIN + '/lab/AXIAL.md', MAIN + '/lab/REVIEW-1.md',
    'https://www.feynmanlectures.caltech.edu/III_06.html',
    'https://academic.oup.com/book/27757',
    'https://doi.org/10.1103/RevModPhys.75.281',
    'https://arxiv.org/abs/1503.07538', 'https://arxiv.org/abs/1008.3477',
    'https://doi.org/10.1103/PhysRevA.43.2046',
    'https://doi.org/10.1103/PhysRevE.50.888',
    'https://doi.org/10.1103/PhysRevLett.76.1796',
    'https://doi.org/10.1103/PhysRevLett.117.170401',
    'https://doi.org/10.1103/PhysRevLett.112.113003',
    'https://uwarring82.github.io/from-hahn-to-twirling-in-60-seconds/simulator.html',
    'https://arxiv.org/pdf/1509.07712#page=12',
    SOURCE + '/notes/2026-12-19-spin-benchmark-plan.md',
    SOURCE + '/bench/methods/CAP96.md',
    LAB, MAIN + '/lab/MPS.md', MAIN + '/PROVENANCE.md',
}
ANCHORS = {'#feedback', '#methods', '#method-sources', '#n7', '#comparison', '#trace', '#reading', '#isotopes', '#mps-output', '#experiment', '#parameters', '#model', '#more', '#mps', '#spectra',
           '#spectral-model', '#notes', '#n1', '#n2', '#n3', '#n4', '#n5', '#n6'}


class Document(HTMLParser):
    def __init__(self, html):
        super().__init__(); self.tags = []; self.visible = []; self.hidden = 0
        self.in_footer = False
        self.notes = []
        self.references = set()
        self.feed(html)
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        self.tags.append((tag, attrs))
        if tag == 'footer': self.in_footer = True
        if self.in_footer and tag == 'a': self.references.add(attrs.get('href'))
        if tag in ('script', 'style'): self.hidden += 1
    def handle_endtag(self, tag):
        if tag == 'footer': self.in_footer = False
        if tag in ('script', 'style'): self.hidden -= 1
    def handle_data(self, data):
        if not self.hidden:
            self.visible.append(data)
            if self.in_footer: self.notes.append(data)

class PageTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = (ROOT / 'docs/index.html').read_text()
        cls.doc = Document(cls.html)
        # Preserve text split by inline subscript and superscript markup.
        cls.text = ' '.join(''.join(cls.doc.visible).split())
        cls.notes = ' '.join(''.join(cls.doc.notes).split())
        cls.ids = {a['id']: tag for tag, a in cls.doc.tags if 'id' in a}

    def test_C1_single_file_assembly(self):
        self.assertTrue((ROOT / 'docs/.nojekyll').is_file())
        self.assertNotIn('/* PAGE_', self.html)
        self.assertEqual(len([1 for tag, _ in self.doc.tags if tag == 'html']), 1)
        self.assertEqual(len(self.ids), sum('id' in a for _, a in self.doc.tags), 'duplicate ID')

    def test_C2_no_network_static(self):
        self.assertNotRegex(self.html, r'\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts)\s*\(')
        self.assertNotRegex(self.html, r'@import\b|url\s*\(')
        destinations = set()
        for tag, attrs in self.doc.tags:
            for name in ('src', 'srcset', 'ping', 'poster', 'action', 'formaction', 'xlink:href'):
                self.assertNotIn(name, attrs)
            self.assertNotEqual(attrs.get('http-equiv', '').lower(), 'refresh')
            if 'href' in attrs:
                self.assertEqual(tag, 'a')
                href = attrs['href']
                destinations.add(href)
                if href in ANCHORS:
                    self.assertIn(href[1:], self.ids)
                else:
                    self.assertIn(href, REFERENCES)
                    self.assertIn('noreferrer', attrs.get('rel', '').split())
        self.assertEqual(destinations, ANCHORS | REFERENCES)
        self.assertTrue(REFERENCES <= self.doc.references)
        csp = next(a['content'] for t, a in self.doc.tags if a.get('http-equiv') == 'Content-Security-Policy')
        self.assertEqual({d.strip() for d in csp.split(';') if d.strip()}, {
            "default-src 'none'", "script-src 'unsafe-inline'", "style-src 'unsafe-inline'",
            'worker-src blob:', 'child-src blob:', "connect-src 'none'", "img-src 'none'",
            "base-uri 'none'", "form-action 'none'"})
        self.assertNotRegex(self.html, r'\b(?:localStorage|sessionStorage|indexedDB)\b|document\.cookie')

    def test_C3_equal_plot_structure(self):
        self.assertEqual(len([1 for _, a in self.doc.tags if a.get('class') == 'plot-card']), 6)
        css = (ROOT / 'page/style.css').read_text()
        self.assertIn('repeat(2,minmax(0,1fr))', css)
        self.assertIn('@media(max-width:700px)', css)

    def test_C6_required_notices(self):
        self.assertEqual(self.ids['notes'], 'footer')
        for i in range(1, 7):
            self.assertEqual(self.ids[f'n{i}'], 'li')
        for text in ['θ = 0 is UP (+z)', 'θ = π is DOWN (−z)']:
            self.assertIn(text, self.text)
        for text in ['exploratory, not reviewed by a person', 'logs visitor IP addresses',
                     'runs locally and saves a file only on request', 'Clos et al.',
                     'Phys. Rev. Lett. 117, 170401 (2016)', 'MIT', 'CC BY 4.0',
                     'neither the paper’s time series nor its code', '²⁵Mg⁺', '²⁶Mg⁺',
                     'equal masses', 'Negative detuning is a sign check',
                     'preliminary thermal benchmarks', 'zero frequency excluded',
                     'Finite sampling can miss increases']:
            self.assertIn(text, self.notes)

    def test_experiment_controls_and_navigation(self):
        for _, attrs in self.doc.tags:
            for key in ('for', 'aria-labelledby', 'aria-describedby'):
                for target in attrs.get(key, '').split():
                    self.assertIn(target, self.ids)
        for prefix in ('', 'mps-'):
            for name, tag in [('axial', 'select'), ('chain', 'div'), ('trace', 'div'),
                              ('sample', 'input'), ('readout', 'output'),
                              ('run', 'button'), ('stop', 'button')]:
                self.assertEqual(self.ids[prefix + name], tag)
        for name in ['mode-table', 'energies', 'gaps', 'extent', 'bins', 'peak-table',
                     'mps-n', 'mps-nc', 'bond', 'steps', 'mps-save', 'three-stages']:
            self.assertIn(name, self.ids)
        for text in ['Each spectrum starts with the same initial state',
                     'carries the state from one stage to the next', 'four or five axial modes',
                     'all modes in their ground states']:
            self.assertIn(text, self.text)

    def test_tag_mass_and_reading(self):
        release = json.loads((ROOT / 'metadata.json').read_text())['release']
        self.assertIn('v'+release['version'], self.text)
        self.assertIn(release['builtUtc'], [a['datetime'] for tag,a in self.doc.tags if tag=='time'])
        for name in ['mass','mps-mass','protocol','mps-start']:
            self.assertEqual(self.ids[name], 'select')
        for label in ['Textbooks','Review articles','Milestone papers','perpendicular Raman beams','ordering is an assumption']:
            self.assertIn(label, self.notes)

    def test_published_version_and_feedback(self):
        release = json.loads((ROOT / 'metadata.json').read_text())['release']
        self.assertIn('v'+release['version'], self.text)
        self.assertIn('version: "' + release['version'] + '"', (ROOT / 'CITATION.cff').read_text())
        self.assertIn('v'+release['version'], (ROOT / 'README.md').read_text())
        self.assertNotIn('/blob/review/', self.html)
        self.assertEqual(self.ids['feedback'], 'section')
        self.assertIn('Student feedback', self.text)
        self.assertIn('has not been reviewed by a person', self.text)
        self.assertNotIn('[[', self.text)
        self.assertIn('Replies to issue #2 are public', self.notes)

    def test_C7_editorial_constraints(self):
        self.assertNotRegex(self.text.lower(), r'reproduc|digitis|measured series|\bfunding\b|\bprojects?\b|\bplans?\b')
        # Personal names and the absence of data claims also require editorial review.

    def test_C8_external_schema(self):
        schema = json.loads((ROOT / 'schema/run-record.json').read_text())
        self.assertEqual(schema['$schema'], 'https://json-schema.org/draft/2020-12/schema')
        with self.assertRaises(ValueError):
            validate({}, schema)

    def test_computation_and_trust_text(self):
        for text in ['What is computed', 'H/h =', '∑ⱼ νⱼ n̂ⱼ', 'Motion', '(Δ/2) σz', 'Spin bias',
                     '(Ω/2)(σ+D + σ−D†)', 'Driven spin flips', 'D = ∏ⱼ exp[i ηⱼ (aⱼ + aⱼ†)]',
                     'Lamb–Dicke parameter', 'U(t) = exp[−2πi (H/h) t]',
                     'P(ε) = ∑ᵢ ρᵢᵢ δ(ε − εᵢ)', 'Sz(f) = ∑g > 0 2 |Ag|² δ(f − g)']:
            self.assertIn(text, self.text)
        for text in ['states 0 through nc inclusive', 'nc − 2 (three ions use nc − 1)',
                     'These checks do not establish convergence', 'Spectra use the larger basis only']:
            self.assertIn(text, self.notes)

    def test_C9_builder_refuses_stub(self):
        if builder.MARKER in (ROOT / 'lab/engine.js').read_text():
            proc = subprocess.run(['python3', 'tools/build_page.py'], cwd=ROOT, capture_output=True)
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn(builder.MARKER.encode(), proc.stderr)
        else:
            self.assertEqual(builder.build(), builder.build(allow_stub=True))

    def test_C9_artifact_must_not_ship_stub(self):
        self.assertFalse(builder.MARKER in self.html, 'C9 FAIL: docs/index.html contains STUB-ENGINE-MUST-NOT-SHIP')

    def test_C10_byte_identical(self):
        self.assertEqual((ROOT / 'docs/index.html').read_bytes(), builder.build(allow_stub=True))

    def test_build_check_requires_both_artifacts(self):
        with tempfile.TemporaryDirectory(dir=ROOT) as folder:
            root = Path(folder)
            docs = root / 'docs'
            docs.mkdir()
            with patch.object(builder, 'ROOT', root), patch.object(builder, 'build', return_value=b'fresh'), patch.object(sys, 'argv', ['build_page.py', '--check']):
                for missing in ['index.html', '.nojekyll']:
                    (docs / 'index.html').write_bytes(b'fresh')
                    (docs / '.nojekyll').write_bytes(b'')
                    (docs / missing).unlink()
                    with self.subTest(missing=missing), self.assertRaises(SystemExit) as error:
                        builder.main()
                    self.assertEqual(error.exception.code, 1)
                (docs / '.nojekyll').write_bytes(b'')
                (docs / 'index.html').write_bytes(b'stale')
                with self.assertRaises(SystemExit) as error:
                    builder.main()
                self.assertEqual(error.exception.code, 1)
                (docs / 'index.html').write_bytes(b'fresh')
                builder.main()

if __name__ == '__main__':
    unittest.main(verbosity=2)
