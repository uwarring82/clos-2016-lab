"""Optional offline UI checks. Use a local Chromium and Python Playwright."""
import json
import os
from pathlib import Path
import sys
import time

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools'))
from validate_record import validate


def check(page):
    errors, requests = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: requests.append(r.url))
    page.goto((ROOT / 'docs/index.html').as_uri())
    loc = page.locator
    loc('#status').filter(has_text='Run complete').wait_for(timeout=60000)
    assert loc('#chain svg').count() == 1
    assert loc('.density svg').count() == 6
    assert loc('#metrics tbody tr').count() == 3
    assert 'BR' in loc('#chain').inner_text() and 'RR' in loc('#chain').inner_text()
    assert loc('.version time').get_attribute('datetime').endswith('Z')
    # The rays cross on the highlighted spin site. The transverse components cancel.
    for diagram in ['#chain', '#mps-chain']:
        geometry = loc(diagram+' svg').evaluate("""svg => {
          const rays=Array.from(svg.querySelectorAll('line[opacity="0.88"]'),line=>{
            const x=line.x1.baseVal.value, y=line.y1.baseVal.value;
            return [x,y,line.x2.baseVal.value-x,line.y2.baseVal.value-y];
          });
          const spin=svg.querySelector('circle[stroke]');
          return {rays, x:spin.cx.baseVal.value,y:spin.cy.baseVal.value};
        }""")
        a,b = geometry['rays']
        assert abs(a[2]*b[2]+a[3]*b[3]) < .02
        assert a[2] > 0 > b[2] and abs(a[3]-b[3]) < .0001
        for x,y,dx,dy in (a,b):
            assert abs((geometry['x']-x)*dy-(geometry['y']-y)*dx)<.02
    loc('#axial').select_option('1')
    assert 'opposite' in loc('#motion').inner_text()
    loc('#sample').focus()
    loc('#sample').press('End')
    assert 'Stage 3' in loc('#readout').inner_text()
    loc('#bins').select_option('160')
    loc('#extent').select_option('all')
    loc('#peak-list summary').click()
    assert loc('#peak-table table').count() == 3
    with page.expect_download() as downloaded:
        loc('#download').click()
    record = json.loads(downloaded.value.path().read_text())
    validate(record, json.loads((ROOT / 'schema/run-record.json').read_text()))
    assert [s['det'] for s in record['config']['stages']] == [0, .7, -.7]
    assert len(record['result']['spectra']) == 3
    loc('a[href="#more"]').click()
    loc('#spin-plot svg').wait_for(state='visible')
    assert loc('.plot svg').count() == 6
    loc('#ions').select_option('3')
    assert loc('#pending').is_visible()
    loc('#run').click()
    loc('#stop').wait_for(state='visible')
    start = time.monotonic()
    loc('#stop').click()
    loc('#status').filter(has_text='Stopped').wait_for()
    assert time.monotonic() - start < 2
    assert loc('#download').is_disabled()
    loc('#ions').select_option('1')
    loc('#settings summary').click()
    loc('#mass').select_option('legacy')
    assert '0.540' in loc('#motion').inner_text()
    loc('#mass').select_option('mixed')
    assert '0.531' in loc('#motion').inner_text()
    loc('#mode-0').select_option('fock')
    loc('#fock-0').fill('1')
    loc('#resonant').click()
    loc('#run').click()
    loc('#status').filter(has_text='Run complete').wait_for()
    assert 'Equal detunings' in loc('#spectral-status').inner_text()
    assert 'entanglement' in loc('#entropy-title').inner_text()
    loc('#negativity').click()
    loc('#neg-value').filter(has_text='Logarithmic negativity').wait_for()
    loc('#mps-n').select_option('5')
    assert loc('#periods').input_value() == '13'
    loc('#protocol').select_option('b')
    assert '1.58' in loc('#mps-setup').inner_text()
    loc('#periods').fill('0.2')
    loc('#mps-run').click()
    loc('#mps-status').filter(has_text='complete').wait_for()
    assert '97.981%' in loc('#mps-diagnostics').inner_text()
    loc('#vacuum').click()
    loc('#copy').click()
    loc('#mps-axial').select_option('4')
    loc('#mps-run').click()
    loc('#mps-status').filter(has_text='complete').wait_for()
    with page.expect_download() as downloaded:
        loc('#mps-save').click()
    mps = json.loads(downloaded.value.path().read_text())
    assert mps['config']['N'] == 5 and all(s['det'] == 0 for s in mps['config']['stages'])
    assert mps['result']['steps'] == 288
    assert len(mps['result']['refinement']['sz']) == 145
    assert mps['release'] == record['release']
    assert record['config']['massModel']=='mixed' and mps['config']['massModel']=='legacy'
    loc('#mps-form summary').click()
    loc('#vector').check()
    loc('#steps').fill('48')
    loc('#mps-run').click()
    loc('#mps-diff').filter(has_text='145 shared times').wait_for()
    assert 'uncompressed' in loc('#mps-refinement').inner_text()
    loc('#model details summary').click()
    for width in [320, 390, 768, 920, 1440]:
        page.set_viewport_size(dict(width=width, height=920))
        loc('#trace svg').wait_for()
        # Force two animation frames so ResizeObserver can redraw all traces.
        page.evaluate('() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))')
        assert page.evaluate('document.body.scrollWidth <= innerWidth'), width
        assert loc('#sample').input_value() == '0'
        if width<=780:
            assert loc('#trace').bounding_box()['y'] < loc('#parameters').bounding_box()['y']
        assert loc('.plot svg').count() == 6
    assert not errors, errors
    assert not any(url.startswith(('https:', 'http:')) for url in requests), requests
    print('Offline browser checks passed. Both worker paths, plots, exports, stop/restart, five widths, zero web requests.')


if __name__ == '__main__':
    with sync_playwright() as runtime:
        browser = runtime.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        try:
            check(browser.new_page())
        finally:
            browser.close()
