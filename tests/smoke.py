"""Run with python tests/smoke.py after installing Python Playwright and Chromium."""
from datetime import datetime, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
TABLES = [("requests", "title"), ("communications", "subject")]


def check_register(page, press, section):
    find = page.locator
    rows = find("tbody tr")
    period = find(".reg-filters [name=period]")
    start = find(".reg-filters [name=start]")

    def row_ids():
        return set(rows.evaluate_all("rows => rows.map(row => Number(row.dataset.id))"))

    original = row_ids()
    assert len(original) >= 6
    assert find(".reg-scroll").evaluate("el => el.scrollWidth <= el.clientWidth")

    # Demo rows are dated one day apart. March 1 falls on a Sunday.
    period.select_option("date")
    start.fill("2026-03-03")
    assert row_ids() == {2}
    period.select_option("week")
    start.fill("2026-03-04")
    assert row_ids() == {1, 2, 3}
    period.select_option("month")
    start.fill("2026-02")
    assert row_ids() == original - {1, 2, 3, 4}
    start.fill("2026-03")
    assert row_ids() == {1, 2, 3, 4}
    find(".reg-filters [name=project]").select_option("iptbm")
    assert row_ids() == {1}
    press(".reg-reset")
    assert row_ids() == original
    period.select_option("range")
    start.fill("2026-03-02")
    find(".reg-filters [name=end]").fill("2026-03-03")
    assert row_ids() == {2, 3}
    press(".reg-reset")

    first_title = find(".reg-title").first.inner_text()
    query = find(".reg-filters [name=query]")
    query.fill(first_title[:-1])
    press(".reg-suggestions [role=option]:first-child")
    expect(query).to_have_value(first_title)
    expect(rows).to_have_count(1)
    press(".reg-reset")
    if section == "communications":
        press('[data-direction="Outgoing"]')
        assert row_ids() == {2, 4, 7}
        press('[data-direction="Incoming"]')
        assert row_ids() == original - {2, 4, 7}
        press('[data-kpi="sent"]')
        assert row_ids() == {2, 4}
        press('[data-kpi="received"]')
        assert row_ids() == {1, 3}
        find(".reg-filters [name=mode]").select_option("Courier")
        find(".reg-filters [name=type]").select_option("Invitation")
        assert row_ids() == {1}
        press('[data-kpi="completed"]')
        assert row_ids() == {6, 7, 8}
        press(".reg-reset")
        assert row_ids() == original


def check_calendar(page, press, mobile):
    find = page.locator
    project = find(".act-filters [name=project]")
    date = find(".act-filters [name=date]")
    events = find(".act-side .act-event")
    day = '[data-day="2026-03-03"]'
    title = "Patent mapping workshop"

    expect(events).to_have_count(6)
    if not mobile:
        find(day).hover()
        preview = find(".act-preview")
        expect(preview).to_be_visible()
        expect(preview).to_contain_text(title)
        page.keyboard.press("Escape")
        expect(preview).to_be_hidden()
    press(day)
    expect(find(day)).to_have_attribute("aria-pressed", "true")
    expect(find(".act-month .act-event")).to_contain_text(title)
    expect(date).to_have_value("2026-03-03")
    press('[data-period="day"]')
    expect(events).to_contain_text(title)
    date.fill("2026-03-04")
    expect(events).to_contain_text("Incubator site visit")
    project.select_option("iptbm")
    expect(events).to_have_count(0)
    press('[data-period="week"]')
    expect(events).to_contain_text(title)
    press('[data-period="month"]')
    expect(events).to_have_count(2)
    expect(events.last).to_contain_text("IP portfolio review")
    project.select_option("")
    press('[data-period="week"]')
    expect(events).to_have_count(6)


def check(browser, mobile, url):
    context = browser.new_context(
        viewport={"width": 390, "height": 844} if mobile else {"width": 1366, "height": 900},
        is_mobile=mobile,
        has_touch=mobile,
        timezone_id="Asia/Manila",
    )
    page = context.new_page()
    # Wednesday during a week and month that began on different dates.
    page.clock.set_fixed_time(datetime(2026, 3, 4, 4, tzinfo=timezone.utc))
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
        check_register(page, press, section)
        expect(find("#reg-add, [data-op=edit], [data-op=delete], input[type=file]")).to_have_count(0)
    go("activities")
    expect(page.get_by_text("Add activity")).to_have_count(0)
    expect(find(".act-person").first).to_be_visible()
    check_calendar(page, press, mobile)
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
        if section == "communications":
            find(".reg-form [name=direction]").select_option("Outgoing")
            find(".reg-form [name=remarks]").fill("Confirmed <delivery>")
        press(".reg-form .primary")
        expect(find(row + " .reg-title")).to_have_text("Revised <record>")
        if section == "communications":
            sample = b"Sample scanned document"
            find(row + " input[type=file]").set_input_files(
                {"name": "sample.txt", "mimeType": "text/plain", "buffer": sample}
            )
            expect(find(row + " [data-op=download]")).to_have_text("sample.txt")
            page.reload()
            press('[data-direction="Outgoing"]')
            press(row + " [data-op=edit]")
            expect(find(".reg-form [name=direction]")).to_have_value("Outgoing")
            expect(find(".reg-form [name=remarks]")).to_have_value("Confirmed <delivery>")
            press('[aria-label="Close dialog"]')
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
