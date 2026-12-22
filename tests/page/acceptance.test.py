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

class Document(HTMLParser):
    def __init__(self, html):
        super().__init__(); self.tags = []; self.visible = []; self.hidden = 0
        self.feed(html)
    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))
        if tag in ('script', 'style'): self.hidden += 1
    def handle_endtag(self, tag):
        if tag in ('script', 'style'): self.hidden -= 1
    def handle_data(self, data):
        if not self.hidden: self.visible.append(data)

class PageTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = (ROOT / 'docs/index.html').read_text()
        cls.doc = Document(cls.html)
        cls.text = ' '.join(cls.doc.visible)

    def test_C1_single_file_assembly(self):
        self.assertTrue((ROOT / 'docs/.nojekyll').is_file())
        self.assertNotIn('/* PAGE_', self.html)
        self.assertEqual(len([1 for tag, _ in self.doc.tags if tag == 'html']), 1)

    def test_C2_no_network_static(self):
        self.assertNotRegex(self.html, r'\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts)\s*\(')
        self.assertNotRegex(self.html, r'@import\b|url\s*\(')
        for tag, attrs in self.doc.tags:
            self.assertNotIn('src', attrs)
            self.assertNotIn('srcset', attrs)
            self.assertNotIn('ping', attrs)
            if 'href' in attrs:
                self.assertEqual(tag, 'a')
                self.assertEqual(attrs['href'], 'https://doi.org/10.1103/PhysRevLett.117.170401')
        csp = next(a['content'] for t, a in self.doc.tags if a.get('http-equiv') == 'Content-Security-Policy')
        for directive in ["default-src 'none'", "script-src 'unsafe-inline'", "style-src 'unsafe-inline'", 'worker-src blob:', "connect-src 'none'"]:
            self.assertIn(directive, csp)
        self.assertNotRegex(self.html, r'\b(?:localStorage|sessionStorage|indexedDB)\b|document\.cookie')

    def test_C3_equal_plot_structure(self):
        self.assertEqual(len([1 for _, a in self.doc.tags if a.get('class') == 'plot-card']), 6)
        css = (ROOT / 'page/style.css').read_text()
        self.assertIn('repeat(2,minmax(0,1fr))', css)
        self.assertIn('@media(max-width:700px)', css)

    def test_C6_required_notices(self):
        for text in ['θ = 0 is UP (+z)', 'θ = π is DOWN (−z)', 'exploratory, not reviewed by a person',
                     'GitHub, which hosts this page, logs visitor IP addresses; the page itself sends and stores nothing',
                     'Clos et al.', 'Phys. Rev. Lett. 117, 170401 (2016)', 'MIT', 'CC BY 4.0']:
            self.assertIn(text, self.text)

    def test_C7_editorial_constraints(self):
        self.assertNotRegex(self.text.lower(), r'reproduc|digitis|measured series|\bfunding\b|\bprojects?\b|\bplans?\b')
        # Personal names and the absence of data claims also require editorial review.

    def test_C8_external_schema(self):
        schema = json.loads((ROOT / 'schema/run-record.json').read_text())
        self.assertEqual(schema['$schema'], 'https://json-schema.org/draft/2020-12/schema')
        with self.assertRaises(ValueError):
            validate({}, schema)

    def test_computation_and_trust_text(self):
        for text in ['What is computed', 'H = sum_j w_j n_j', 'states 0 through nc inclusive',
                     'Three ions take about a minute', 'nc-2 (three ions: nc-1) to nc',
                     "This is a new calculation; it uses neither the paper's data nor the paper's code."]:
            self.assertIn(text, self.text)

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
