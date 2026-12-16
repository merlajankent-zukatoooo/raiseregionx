"""Run with python tests/smoke.py after installing Python Playwright and Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
TABLES = [("requests", "title"), ("communications", "subject")]


def check(browser, mobile, url):
    context = browser.new_context(
        viewport={"width": 390, "height": 844} if mobile else {"width": 1366, "height": 900},
        is_mobile=mobile,
        has_touch=mobile,
    )
    page = context.new_page()
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    find = page.locator

    def press(selector):
        node = find(selector)
        node.tap() if mobile else node.click()

    def go(section):
        press(f'nav a[href="#{section}"]')
        expect(find('nav [aria-current]')).to_have_attribute("href", "#" + section)
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), section

    def sign_in(name):
        press("#sign-in")
        press(f'.demo-users [data-id="{name}"]')
        expect(find("input[name=username]")).to_have_value(name)
        find("#password").fill("12345")
        press(".login-form [type=submit]")
        expect(find(".profile")).to_be_visible()

    def sign_out():
        press(".profile")
        press('[data-choice="out"]')
        expect(find("#sign-in")).to_be_visible()

    page.goto(url)
    expect(find("nav a")).to_have_count(5)
    expect(find(".notice").first).to_be_visible()
    press('[aria-label="Notifications"]')
    expect(find(".submenu")).to_be_visible()
    page.keyboard.press("Escape")
    expect(find(".submenu")).to_have_count(0)
    press(".month-btn")
    expect(find(".filters .submenu")).to_have_css("animation-name", "pop")
    page.keyboard.press("ArrowDown")
    expect(find(".filters .submenu button").first).to_be_focused()
    page.keyboard.press("Escape")
    expect(find(".month-btn")).to_be_focused()
    page.emulate_media(reduced_motion="reduce")
    press(".month-btn")
    expect(find(".filters .submenu")).to_have_css("animation-name", "none")
    page.emulate_media(reduced_motion="no-preference")
    press('.filters [data-choice="km"]')
    expect(find(".notice")).to_have_count(1)
    expect(find(".notice")).to_contain_text("Regional KM")
    for section, _ in TABLES:
        go(section)
        expect(find("tbody tr").first).to_be_visible()
        assert find("tbody tr").count() >= 6
        expect(find("#reg-add, [data-op=edit], [data-op=delete], input[type=file]")).to_have_count(0)
    go("activities")
    expect(page.get_by_text("Add activity")).to_have_count(0)
    expect(find(".act-person").first).to_be_visible()
    press('[aria-label="Next week"]')
    expect(find(".act-summary")).to_contain_text("this week")
    press("[data-today]")
    press(".act-side .act-event:first-of-type")
    expect(find(".act-detail")).to_be_visible()
    expect(find(".act-detail button")).to_have_count(0)
    press('[aria-label="Close dialog"]')
    go("chat")
    expect(find(".chat-message").last).to_be_visible()
    expect(find(".chat-compose")).to_have_count(0)

    go("requests")
    press("#sign-in")
    find("input[name=username]").fill("admin")
    find("#password").fill("wrong")
    press(".login-form [type=submit]")
    expect(find(".login-form [role=alert]")).to_contain_text("Incorrect")
    press('[aria-label="Close dialog"]')
    for name in ["abh", "km", "atbi", "iptbm"]:
        sign_in(name)
        editable = find("tbody tr:has([data-op=edit])")
        assert editable.count() > 0
        assert set(editable.locator(".col-owner").all_text_contents()) == {"Regional " + name.upper()}
        assert editable.count() < find("tbody tr").count()
        if name != "iptbm":
            sign_out()

    go("home")
    press(".notice")
    expect(find(".edit-notice")).to_have_count(0)
    press('[aria-label="Close dialog"]')
    press(".new-notice")
    find(".notice-form [name=title]").fill("Workshop notice")
    find(".notice-form textarea").fill("First draft")
    press(".notice-form .primary")
    press(".notice:first-child")
    press(".edit-notice")
    find(".notice-form textarea").fill("Updated <notice>")
    press(".notice-form .primary")
    page.reload()
    expect(find(".notice").first).to_contain_text("Updated <notice>")

    row = 'tbody tr[data-id="1"]'
    for section, field in TABLES:
        go(section)
        press(row + " [data-op=edit]")
        expect(find(".reg-form [name=owner]")).to_be_disabled()
        find(f'.reg-form [name={field}]').fill("Revised <record>")
        press(".reg-form .primary")
        expect(find(row + " .reg-title")).to_have_text("Revised <record>")
        if section == "communications":
            sample = b"Sample scanned document"
            find(row + " input[type=file]").set_input_files(
                {"name": "sample.txt", "mimeType": "text/plain", "buffer": sample}
            )
            expect(find(row + " [data-op=download]")).to_have_text("sample.txt")
            page.reload()
            with page.expect_download() as result:
                press(row + " [data-op=download]")
            assert result.value.path().read_bytes() == sample

        press(row + " [data-op=delete]")
        find("[name=reason]").fill("Duplicate record")
        press(".reg-delete .danger")
        expect(find(row + " .pending")).to_be_visible()
        expect(find("[data-op=review]")).to_have_count(0)

    go("chat")
    find(".chat-compose textarea").fill("Sent from the team")
    press(".chat-compose button")
    expect(find(".chat-own p").last).to_have_text("Sent from the team")
    sign_out()
    page.reload()
    expect(find(".chat-message p").last).to_have_text("Sent from the team")
    expect(find(".chat-compose")).to_have_count(0)

    sign_in("admin")
    for section, _ in TABLES:
        go(section)
        expect(find("tbody [data-op=edit]")).to_have_count(find("tbody tr").count())
        press(row + " [data-op=review]")
        expect(find(".reg-purpose")).to_have_text("Duplicate record")
        press(".reg-delete .danger")
        expect(find(row)).to_have_count(0)
        press('[aria-label="Notifications"]')
        expect(find(f'.submenu [data-choice="{section}"]')).to_have_count(0)
        page.keyboard.press("Escape")
    assert not errors, errors
    context.close()
    print("PASS", "mobile" if mobile else "desktop")


class SiteHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


if __name__ == "__main__":
    handler = partial(SiteHandler, directory=str(ROOT))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as playwright:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = playwright.chromium.launch(executable_path=which("chromium"))
        try:
            for mobile in [False, True]:
                check(browser, mobile, f"http://127.0.0.1:{server.server_port}/")
        finally:
            browser.close()
            server.shutdown()
