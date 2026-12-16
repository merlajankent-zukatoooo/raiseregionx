"""Exercise the browser's shared-register workflow against a local simulated Apps Script response."""
from functools import partial
from http.server import ThreadingHTTPServer
from shutil import which
from threading import Thread

from playwright.sync_api import expect, sync_playwright
from smoke import ROOT, SiteHandler


def check(browser, url, width):
    page = browser.new_page(viewport={"width": width, "height": 820})
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    endpoint = "https://script.google.com/macros/s/simulated/exec"
    key = "a" * 64
    shared = {"ok": True, "schema": 2, "nextId": 1, "version": "one", "rows": []}

    def handle(route):
        data = route.request.post_data_json
        assert data["user"] == "iptbm"
        assert "text/plain" in route.request.headers["content-type"]
        if data["key"] != key:
            result = {"ok": False, "error": "unauthorized"}
        elif data["action"] == "read":
            result = shared
        elif data["version"] != shared["version"]:
            result = {"ok": False, "error": "conflict"}
        else:
            assert data["action"] == "write"
            shared.update(rows=data["rows"], version="two")
            result = shared
        route.fulfill(json=result, headers={"Access-Control-Allow-Origin": "*"})

    page.route(endpoint, handle)
    page.goto(url + "#requests")
    find = page.locator
    expect(find(".drive-bar button")).to_have_count(0)
    page.click("#sign-in")
    page.click('.demo-users [data-id="iptbm"]')
    page.fill("#password", "12345")
    page.click(".login-form [type=submit]")
    page.click(".drive-bar button")
    page.fill("[name=endpoint]", endpoint)
    page.fill("[name=access]", "b" * 64)
    page.click(".drive-form .primary")
    expect(find(".drive-form [role=alert]")).to_contain_text("access key")
    page.fill("[name=access]", key)
    page.click(".drive-form .primary")
    expect(find(".drive-bar")).to_contain_text("Shared register")
    expect(find("tbody tr")).to_have_count(0)
    page.click("#reg-add")
    page.fill('.reg-form [name=title]', "Private test request")
    page.fill('.reg-form [name=due]', "2099-12-31")
    page.fill('.reg-form [name=link]', "https://drive.google.com/")
    page.click(".reg-form .primary")
    expect(find(".drive-bar")).to_contain_text("Shared register")
    assert len(shared["rows"]) == 1
    assert shared["rows"][0]["title"] == "Private test request"
    assert shared["rows"][0]["owner"] == "iptbm"
    page.click('nav a[href="#home"]')
    expect(find(".metric b").first).to_have_text("1")
    page.click('[aria-label="Notifications"]')
    page.keyboard.press("Escape")
    storage = page.evaluate("JSON.stringify([localStorage,sessionStorage])")
    assert key not in storage and "Private test request" not in storage
    page.click('nav a[href="#requests"]')
    shared["version"] = "changed elsewhere"
    page.click('[data-op="edit"]')
    page.fill('.reg-form [name=title]', "Concurrent change")
    page.click(".reg-form .primary")
    expect(find(".drive-bar [role=alert]")).to_contain_text("Another user")
    expect(find("#reg-add")).to_be_disabled()
    page.once("dialog", lambda dialog: dialog.accept())
    page.click("[data-read]")
    expect(find(".reg-title")).to_have_text("Private test request")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.click(".profile")
    page.click('[data-choice="out"]')
    expect(find("#sign-in")).to_be_visible()
    expect(find("tbody")).not_to_contain_text("Private test request")
    assert find("tbody tr").count() >= 6
    assert not errors, errors
    page.close()
    print("PASS simulated Drive connection", width)


if __name__ == "__main__":
    handler = partial(SiteHandler, directory=str(ROOT))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which("chromium"))
        try:
            for width in [1366, 390]:
                check(browser, f"http://127.0.0.1:{server.server_port}/", width)
        finally:
            browser.close()
            server.shutdown()
