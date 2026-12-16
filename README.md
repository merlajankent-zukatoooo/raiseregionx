# RAISE Region X

An HTML, CSS and JavaScript prototype for regional project coordination. All scripts, fonts, icons and illustrations are local. No build step or application server is required.

## Run locally

From the repository root, start a static server with Python 3.

```sh
python3 -m http.server 3000 --bind 127.0.0.1
```

Open `http://127.0.0.1:3000/` in a modern browser. Using HTTP keeps browser storage and file handling consistent. Use the same browser, address and port to return to saved changes.

## Demo accounts

Start as a read-only guest. Choose **Sign in**, select a demo username and enter **12345**. Use the avatar menu to switch accounts or sign out.

| Username | Role |
| --- | --- |
| admin | Superadmin |
| iptbm | Regional IPTBM focal person |
| abh | Regional ABH focal person |
| atbi | Regional ATBI focal person |
| km | Regional KM focal person |

- **Home** shows this month's announcements and a Monday–Sunday agenda. Select a count to open its section. The month menu filters announcements by focal person. Sign in to post announcements or select one to edit it if you own it.
- **Data Requests** and **Communications** support search, filters, status changes and record details. Use horizontal scroll for the full communication log on desktop or open a record on mobile. Demo Google links search Drive by title. Replace them with real Google links when testing.
- **Activities** shows a calendar, the selected day, a weekly summary and travel assignments. Select a day or use the arrow keys while a day is focused.
- **Chat** has five text-only rooms. Choose the back arrow on phones to see conversations. Enter sends a message and Shift+Enter inserts a line break.

Focal persons manage records owned by their team. To try approval, sign in as `iptbm`, request deletion of the IP portfolio inventory, enter a reason, then switch to `admin`. Open notifications or filter by **Pending deletion** and use **Review deletion**. Only the Superadmin can approve or decline. The same process applies to communications.

## Prototype data

Use synthetic data only. The demo credentials and permission checks run on the client. Anyone with access to the site can read the demo data. The active account uses session storage. Records, chat and read status use local storage. Uploaded scans use IndexedDB. Changes stay in one browser profile and origin. Use a single tab to avoid competing changes. To reset, clear the site's stored data and reload. A real multi-user deployment would require server authentication, authorization and shared persistence.

## Publish on GitHub Pages

1. In the repository, enable GitHub Actions and choose **Settings → Pages → Build and deployment → Source → GitHub Actions**. Ensure the `github-pages` environment permits deployment from `main` without required reviewers.
2. Push these files to `main`. The workflow in `.github/workflows/pages.yml` checks JavaScript syntax, stages only the static site and publishes it. Each subsequent push to `main` automatically updates Pages.
3. Find the live URL on the deployment in **Actions**. A manual run is also available from the workflow page.

## Browser tests

With Python 3 and Playwright, run the following in a virtual environment.

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/smoke.py
```

The test starts an isolated static server and uses fresh desktop and mobile Chromium contexts. It checks menus, reduced motion, calendar navigation, permissions, file persistence, deletion approval and chat.

## Source and credits

`index.html` loads the shared session and dialog helpers from `core.js`, feature modules from `tables.js`, `activities.js` and `chat.js`, and the dashboard and navigation from `app.js`. `style.css` contains common styles and each feature has its own CSS file. The landscape is an original AI-generated illustration. The local DM Sans font and Lucide icons have their license notices in `assets/`.
