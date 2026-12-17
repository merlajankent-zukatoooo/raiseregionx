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
- **Data** has three tabs. **Data Request** lists requests. Signed-in users can submit a Google link against an open request using **Submit**. The requesting focal person or Superadmin can review it in **Submission Bin** and choose **Approve** to move it to **Data Bank**. The link retains its original Google permissions.
- Each new request requires a deadline. After the deadline passes at midnight in the Philippines, the requesting project's focal account alone can see that request and its submissions in the app, even if approved. Superadmin review of an overdue request requires the owner to extend the deadline. Older records without deadlines remain visible until a deadline is set. Browser demo restrictions are for illustration only. Shared mode checks access on the server.
- **Data Request** supports search suggestions and filters by project, status, date, week, month or custom range. Each regional focal team represents a project. Demo links open Google Drive searches. [Connect a shared Google Sheet](drive/README.md) to save requests in the team's Drive folder.
- **Communications** separates incoming and outgoing correspondence. Select a total to filter by monthly receipts, monthly dispatches, pending actions or completed work. Filter by mode and document type alongside date and project. Both registers show six results per page. Open the subject or the eye icon for all fields, including remarks. Older correspondence from RAISE is categorized as outgoing. Review and edit directions if needed.
- **Activities** supports inclusive From and To dates, day, week and month presets, and project selection. Hover or focus a date to preview activities. Tap a date to see the list on a phone. The agenda and travel summaries follow your filters.
- **Chat** has five text-only rooms. Choose the back arrow on phones to see conversations. Enter sends a message and Shift+Enter inserts a line break.

Focal persons manage records owned by their team. To try approval, sign in as `iptbm`, request deletion of the IP portfolio inventory, enter a reason, then switch to `admin`. Open notifications or filter by **Pending deletion** and use **Review deletion**. Only the Superadmin can approve or decline. The same process applies to communications.

## Prototype data

Use synthetic data in the local demo. The demo credentials and permission checks run on the client. Anyone with access to the site can read the demo data. The active account uses session storage. Records, chat and read status use local storage. Uploaded scans use IndexedDB. Local changes stay in one browser profile and origin. The optional shared Data Requests register uses separate role keys and server-side permission checks. Use a single tab to avoid competing changes. To reset, clear the site's stored data and reload. A real multi-user deployment would require server authentication, authorization and shared persistence.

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
python tests/submissions.py
python tests/drive_ui.py
node --test tests/drive-server.cjs
```

Drive tests simulate Apps Script and Google APIs. The server tests require Node.js 18 or newer. Each browser test starts an isolated static server and uses fresh desktop and mobile Chromium contexts. It checks menus, reduced motion, calendar navigation, permissions, file persistence, deletion approval and chat.

## Source and credits

`index.html` loads the shared session and dialog helpers from `core.js`, feature modules from `tables.js`, `activities.js` and `chat.js`, and the dashboard and navigation from `app.js`. `style.css` contains common styles and each feature has its own CSS file. The landscape is an original AI-generated illustration. The local DM Sans font and Lucide icons have their license notices in `assets/`.

## Cloudflare Pages

See [Cloudflare deployment and bot protection](deploy/CLOUDFLARE.md). The optional static build preserves the GitHub Pages workflow. Cloudflare authorization and migration of local records are separate steps.
