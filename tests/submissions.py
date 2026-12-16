"""Check submission, approval, expiry, and cross-role access in both layouts."""
from functools import partial
from http.server import ThreadingHTTPServer
from shutil import which
from threading import Thread
from playwright.sync_api import expect, sync_playwright
from smoke import ROOT, SiteHandler

def check(browser, url, width):
    page = browser.new_page(viewport={"width": width, "height": 820}, reduced_motion="reduce")
    page.set_default_timeout(4000)
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    find = page.locator
    page.goto(url + "#requests")

    def login(name):
        if find(".profile").count():
            page.click(".profile")
            page.click('[data-choice="out"]')
        page.click("#sign-in")
        page.click(f'.demo-users [data-id="{name}"]')
        page.fill("#password", "12345")
        page.click(".login-form [type=submit]")

    login("abh")
    page.click('tr[data-id="1"] [data-op="submit"]')
    page.fill('.submission-form [name=title]', 'IP portfolio submission')
    page.fill('.submission-form [name=link]', 'https://drive.google.com/')
    page.click('.submission-form button')
    expect(find('.resource h3')).to_have_text('IP portfolio submission')
    expect(find('[data-approve]')).to_have_count(0)
    login('iptbm')
    page.click('[data-approve]')
    expect(find('.library-head h2')).to_have_text('Data Bank')
    assert page.evaluate('document.body.scrollWidth<=innerWidth')
    page.reload()
    expect(find('.resource h3')).to_have_text('IP portfolio submission')
    page.click('.data-tabs [href="#requests"]')
    page.click('tr[data-id="1"] [data-op="edit"]')
    page.fill('.reg-form [name=date]', '2020-01-01')
    page.fill('.reg-form [name=due]', '2020-01-02')
    page.click('.reg-form .primary')
    expect(find('tr[data-id="1"] .col-due')).to_contain_text('2020')
    page.click('.data-tabs [href="#bank"]')
    expect(find('.resource')).to_have_count(1)
    login('admin')
    expect(find('.resource')).to_have_count(0)
    page.click('.data-tabs [href="#requests"]')
    expect(find('tr[data-id="1"]')).to_have_count(0)
    assert not errors, errors
    page.close()
    print("PASS submissions",width)

if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(SiteHandler,directory=str(ROOT))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(executable_path=which('chromium'))
        for width in [1366,360]:
            check(browser,f'http://127.0.0.1:{server.server_port}/',width)
        browser.close()
        server.shutdown()
