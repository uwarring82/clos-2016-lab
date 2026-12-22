import json
import os
from pathlib import Path
import re
import sys
import tempfile
import unittest
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tools'))
from verify_files import verify

class StaticAcceptance(unittest.TestCase):
    def test_A1_hashes_and_negative_control(self):
        verify()
        with tempfile.TemporaryDirectory(dir=ROOT) as folder:
            root=Path(folder);(root/'FILES.md').write_text('| a.js | '+'0'*64+' | verbatim |\n');(root/'a.js').write_text('changed')
            with self.assertRaises(AssertionError):verify(root)
    def test_A4_exclusions_and_release(self):
        for p in ROOT.rglob('*'):
            self.assertFalse(p.name=='figure.json' or p.suffix=='.dat' or (p.is_dir() and p.name=='params'),str(p))
        if os.getenv('RELEASE_CHECK')=='1':
            for name in ['LICENSE','LICENSE-text','CITATION.cff']:self.assertTrue((ROOT/name).is_file(),name)
        else: print('A4: licence check skipped (RELEASE_CHECK is not 1)')
    def test_A5_no_network_in_shipped_code(self):
        pattern=re.compile(r'\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|importScripts)\s*\(|https?://|\b(?:from|import)\s+(?:requests|urllib|http\.client|socket)\b|require\([\x22\x27](?:node:)?(?:https?|net|tls)[\x22\x27]')
        for folder in ['lab','explorer','numerics','tools']:
            for p in (ROOT/folder).rglob('*'):
                if p.suffix in ['.js','.py','.html','.css'] and not ('test' in p.name):self.assertIsNone(pattern.search(p.read_text()),str(p))
        self.assertIsNotNone(pattern.search('fetch("remote")'))
    def test_A6_documentation(self):
        meta=json.loads((ROOT/'metadata.json').read_text())
        self.assertFalse(meta['paper_reproduction']);self.assertEqual(meta['source_commit'],'099835436740b133afcdbc36ff093828436f3f5c');self.assertIn('AI',meta['authorship'])
        text=(ROOT/'README.md').read_text();self.assertIn(meta['source_commit'],text);self.assertIn('AI',text);self.assertIn('not a reproduction',text)
        for name in ['README.md', 'PROVENANCE.md']:
            document = (ROOT/name).read_text()
            self.assertIn(meta['source_commit'], document)
            self.assertIn('not reviewed by a person', document)
            self.assertIn('AI', document)
        self.assertEqual(meta['review_status'], 'exploratory, not reviewed by a person')
        for name in ['ACCEPTANCE.md', 'PAGE-TESTS.md', 'INTERFACE.md', 'page/README.md', 'TEST_REVIEW.md', 'check_page.sh']:
            self.assertFalse((ROOT/name).exists())
