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
    assert loc('.density svg').count() == 2
    assert loc('#metrics tbody tr').count() == 1
    assert [loc('#det-'+str(i)).input_value() for i in range(3)] == ['0.95']*3
    for chart in ['#energies', '#gaps']:
        slider = loc(chart+' input[type=range]')
        assert loc(chart+' label').get_attribute('for') == slider.get_attribute('id')
        slider.focus()
        slider.press('End')
        assert slider.input_value() == '79'
        assert 'MHz' in loc(chart+' output').inner_text()
        assert slider.get_attribute('aria-valuetext') == loc(chart+' output').inner_text()
        assert loc(chart+' svg rect[stroke]').get_attribute('x') is not None
        slider.press('Home')
        assert slider.input_value() == '0'
    assert 'BR' in loc('#chain').inner_text() and 'RR' in loc('#chain').inner_text()
    assert loc('.version time').get_attribute('datetime').endswith('Z')
    loc('a[href="#feedback"]').click()
    assert loc('#feedback h2').is_visible()
    assert loc('#feedback a').get_attribute('href') == 'https://github.com/uwarring82/clos-2016-lab/issues/2'
    loc('.brand').click()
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
    assert 'periods' in loc('#readout').inner_text()
    loc('#bins').select_option('160')
    loc('#extent').select_option('all')
    loc('#peak-list summary').click()
    assert loc('#peak-table table').count() == 1
    with page.expect_download() as downloaded:
        loc('#download').click()
    record = json.loads(downloaded.value.path().read_text())
    validate(record, json.loads((ROOT / 'schema/run-record.json').read_text()))
    assert [s['det'] for s in record['config']['stages']] == [record['config']['drive']]*3
    assert all(k in record['result']['spectra'][0] for k in ['microcanonical', 'meanInfinity', 'meanWindow'])
    assert len(record['result']['spectra']) == 3
    loc('a[href="#more"]').click()
    loc('#spin-plot svg').wait_for(state='visible')
    assert loc('.plot svg').count() == 6
    loc('#ions').select_option('3')
    assert [loc('#det-'+str(i)).input_value() for i in range(3)] == ['1.28']*3
    assert loc('#pending').is_visible()
    loc('#run').click()
    loc('#stop').wait_for(state='visible')
    start = time.monotonic()
    loc('#stop').click()
    loc('#status').filter(has_text='Stopped').wait_for()
    assert time.monotonic() - start < 2
    assert loc('#download').is_disabled()
    loc('#ions').select_option('1')
    assert [loc('#det-'+str(i)).input_value() for i in range(3)] == ['0.73']*3
    loc('#three-stages').click()
    assert [float(loc('#det-'+str(i)).input_value()) for i in range(3)] == [0, .7, -.7]
    loc('#run').click()
    loc('#status').filter(has_text='Run complete').wait_for()
    assert loc('.density svg').count() == 6
    assert loc('#metrics tbody tr').count() == 3
    loc('#ions').select_option('2')
    assert [float(loc('#det-'+str(i)).input_value()) for i in range(3)] == [0, .7, -.7]
    loc('#reset').click()
    assert [loc('#det-'+str(i)).input_value() for i in range(3)] == ['0.95']*3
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
    # Load a thermal case and retain a reproducible prefix of the requested run.
    loc('#case').select_option('4')
    loc('#apply-case').click()
    assert loc('#mps-nc').input_value() == '6'
    loc('#solver').select_option('phase')
    loc('#draws').fill('64')
    loc('#mps-run').click()
    loc('#mps-status').filter(has_text='Averaged').wait_for(timeout=40000)
    loc('#mps-stop').click()
    assert 'Partial result retained' in loc('#mps-status').inner_text()
    assert loc('#extra-key').is_visible()
    with page.expect_download() as downloaded:
        loc('#mps-save').click()
    partial = json.loads(downloaded.value.path().read_text())
    assert partial['partial'] and 2 <= partial['result']['draws'] < 64
    assert partial['config']['draws'] == 64
    loc('#draws').fill('3')
    loc('#mps-run').click()
    loc('#mps-status').filter(has_text='Random-phase run complete').wait_for(timeout=40000)
    assert 'Corrected variance' in loc('#mps-window').inner_text()
    assert 'Peak difference' in loc('#match-info').inner_text()
    loc('#comparison .bench summary').click()
    assert loc('#export-which').input_value() == 'extra'
    with page.expect_download() as downloaded:
        loc('#export-run').click()
    run = json.loads(downloaded.value.path().read_text())
    assert run['referenceHash'] == partial['referenceHash']
    assert run['settings']['draws'] == 3 and not run['settings']['partial']
    assert len(run['uncertainty']['values']) == 625
    loc('#case').select_option('1')
    assert loc('#extra-key').is_hidden()

    def upload(data):
        loc('#import-run').set_input_files(dict(name='example.json', mimeType='application/json',
                                               buffer=json.dumps(data).encode()))
    upload(dict(run, referenceHash='0'*64))
    loc('#import-status').filter(has_text='Unknown reference').wait_for()
    assert loc('#extra-key').is_hidden()
    upload(run)
    loc('#import-status').filter(has_text='Matched to').wait_for()
    assert loc('#case').input_value() == '4'
    loc('#bench-time').press('End')
    assert '13.000 periods' in loc('#bench-value').inner_text()
    assert loc('#overlay polyline').count() == 8
    loc('#mps-n').select_option('5')
    loc('#mps-site').select_option('2')
    loc('#mps-axial').select_option('1')
    assert loc('#mps-site-note').inner_text().count('0.000') == 2
    assert 'position 3' in loc('#mps-chain svg').get_attribute('aria-label')
    loc('#mps-n').select_option('1')
    assert loc('#mps-site').is_disabled()
    loc('#ions').select_option('3')
    loc('#site').select_option('1')
    assert '0.000' in loc('#site-note').inner_text()
    loc('#ions').select_option('1')
    assert loc('#site').is_disabled()
    for summary in loc('#methods summary').all():
        summary.click()
    loc('#comparison > details > summary').click()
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
    # Match the spin caption to the addressed ion at each inequivalent site.
    for width in [320, 920]:
        page.set_viewport_size(dict(width=width, height=920))
        for n in range(1,6):
            loc('#mps-n').select_option(str(n))
            for site in range((n+1)//2):
                if n>2:
                    loc('#mps-site').select_option(str(site))
                assert loc('#mps-chain svg').evaluate('''svg => {
                  const spin=svg.querySelector('circle[stroke]');
                  const labels=[...svg.querySelectorAll('text')];
                  const name=labels.find(t=>t.textContent.includes('spin'));
                  const ionLabels=labels.filter(t=>t.textContent.includes('Mg')).map(t=>t.getBBox()).sort((a,b)=>a.x-b.x);
                  return Math.abs(name.x.baseVal[0].value-spin.cx.baseVal.value)<.001 &&
                    labels.every(t=>t.getBBox().x>=0 && t.getBBox().x+t.getBBox().width<=svg.viewBox.baseVal.width) &&
                    ionLabels.every((t,i)=>!i || t.x>=ionLabels[i-1].x+ionLabels[i-1].width);
                }'''), (width,n,site)
    assert not errors, errors
    assert not any(url.startswith(('https:', 'http:')) for url in requests), requests
    print('Offline browser checks passed. Dense, MPS and phase workers, overlays, import/export, stopping, five widths, zero web requests.')


if __name__ == '__main__':
    with sync_playwright() as runtime:
        browser = runtime.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        try:
            check(browser.new_page())
        finally:
            browser.close()
