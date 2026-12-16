"""Test the double-click demo with Chromium offline and no server."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os

root = Path(__file__).resolve().parents[1]
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None)
    page = browser.new_page(offline=True, reduced_motion='reduce')
    page.set_default_timeout(4000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('requestfailed', lambda r: errors.append(r.url))
    # Managed Chromium may block file URLs. Supply only the extracted assets
    # through Playwright's offline router in that environment.
    if os.environ.get('QA_STATIC_ROUTER'):
        def asset(route):
            key = route.request.url.split('https://preview.invalid/')[-1]
            path = (root/key).resolve()
            if root in path.parents and path.is_file() and path.suffix in ['.html','.css','.webp','.js']:
                route.fulfill(path=path)
            else:
                route.abort()
        page.route('**/*',asset)
        page.goto('https://preview.invalid/index.html')
    else:
        page.goto((root/'index.html').as_uri())
    for w, h in [(1440, 900), (390, 844), (320, 680)]:
        page.set_viewport_size({'width': w, 'height': h})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert page.locator('#cover').evaluate('x=>x.naturalWidth') > 500
        assert 'finding home.' in page.locator('h1').inner_text()
        if os.environ.get('QA_IMAGES'):
            page.screenshot(path=os.environ['QA_IMAGES']+'/offline'+str(w)+'.jpg')
    page.locator('[aria-label="Next photo"]').click()
    assert page.locator('#number').inner_text() == '02'
    page.locator('.finder input').fill('Toronto')
    page.locator('.finder .btn').click()
    assert page.locator('.property').count() == 2
    page.locator('.property .round').first.click()
    page.locator('button[data-sort="Saved"]').click()
    assert page.locator('.property').count() == 1
    page.locator('.more').click()
    page.locator('#estimate').click()
    assert page.locator('#price').input_value() == '890000'
    page.locator('#rate').fill('0')
    assert '2,373' in page.locator('#monthly').inner_text()
    page.locator('button[data-sort="Rent"]').click()
    assert page.locator('.property').count() == 2
    page.locator('.tabs button').nth(1).click()
    page.locator('.finder .btn').click()
    assert page.locator('#help').is_visible()
    assert not errors, errors
    print('Offline desktop and mobile, photos, search, save, details, mortgage and setup help passed')
    browser.close()
