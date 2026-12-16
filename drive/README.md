# Connect the Data Requests register to Google Drive

The register uses a Google Sheet in [the designated Drive folder](https://drive.google.com/drive/folders/1AqcqVqkVDENY8TAihe4WNWZPX1x1p9b6). The website works with local demo records until a Google account with permission to create files there completes setup. The other sections continue to use browser storage.

## Upgrade an existing register for deadlines and submissions

Replace the existing script with the current [Code.gs](./Code.gs). In **Deploy → Manage deployments**, edit the existing web app, select **New version** and click **Deploy**. Archive any older deployments that still serve the old code. The existing web app URL and keys can stay the same. The first authenticated connection adds deadline and submission columns without assigning dates to existing rows. Edit each legacy request to set its deadline.

Keep direct spreadsheet and folder access restricted to trusted administrators. The application cannot revoke access to information already copied, to the spreadsheet itself, or to documents shared directly through Google Drive.

## One-time setup for the folder owner

1. Check who can access the folder. Keep **General access** set to **Restricted** and limit editors to trusted administrators. People with folder access can inherit access to the sheet. A sheet editor can bypass the website's controls.
2. Open [Code.gs](./Code.gs), click **Copy raw file**, then open [a new Apps Script project](https://script.google.com/home/projects/create). Replace the starter code in **Code.gs** with the copied script, name the project **RAISE Data Requests** and save it. Keep the script project private.
3. Choose **setup** in the function selector and click **Run**. Review and authorize the Google Sheets and Drive permissions. When execution completes, confirm **RAISE Region X – Data Requests** appears in the folder. The register starts empty. Rerunning setup in the same project preserves the existing sheet and keys.
4. Choose **Deploy → New deployment → Web app**. Set **Execute as** to **Me**, and **Who has access** to **Anyone**. Click **Deploy** and copy the web app URL ending in `/exec`. The endpoint must accept requests from the GitHub Pages site. It requires a valid access key before reading or writing any records. The spreadsheet itself stays restricted. If your organization prohibits this deployment mode, contact its Google Workspace administrator before proceeding.
5. Open **Project Settings → Script Properties** in Apps Script. Refresh the page if necessary. Share the trusted web app URL and the matching key with each user privately. Never paste keys into chat, source code, GitHub issues, or a URL. Anyone with a key can act as that account.

| Site username | Script property | Write access |
| --- | --- | --- |
| admin | KEY_admin | All projects and deletion approvals |
| iptbm | KEY_iptbm | Regional IPTBM |
| abh | KEY_abh | Regional ABH |
| atbi | KEY_atbi | Regional ATBI |
| km | KEY_km | Regional KM |

## Connect and verify

1. Sign in on the [Data page](https://merlajankent-zukatoooo.github.io/raiseregionx/#requests). Select **Connect Google Drive** and enter the deployment URL and your 64-character key. Use only the URL supplied by the folder owner. The public demo password alone cannot open this register.
2. Check that **Shared register** appears. Through the end of the due date in Philippine time, all connected accounts can read a request. Afterwards only the requesting focal account can access it and its associated submissions through the app. Create one non-sensitive test request and verify it appears in the Google Sheet. Select **Refresh** from another connected browser to check the shared result.
3. While connected, edits save to the sheet automatically. **Refresh** fetches other users' edits. If the sheet changed before your save, the website blocks the overwrite. Copy any changes you need to keep before choosing **Reload**, then reapply them. If a save was interrupted, check the sheet before trying again.
4. **Disconnect**, sign out, switch accounts or reload the browser to return to the local demo. Shared rows and keys are held in page memory only. Demo records are never bulk uploaded.

Manage rows from the website. Leave the tab name, columns and header row intact. To replace a key, remove just that user's KEY property, save and run **setup** again. Keep the SHEET_ID property. When updating Code.gs, use **Deploy → Manage deployments → Edit → New version** to keep the existing URL. GitHub Pages updates do not redeploy Apps Script.

## Consortium project grouping and reporting checklist

The Data workspace groups the original four CMU project IDs and four additional CMI project IDs. Existing account IDs and access keys are unchanged. CMI requests are assigned and maintained by the administrator; no new CMI sign-in accounts are created. The administrator retains access to CMI requests after their deadlines. Deploy the updated Code.gs as a new version of the existing web app to accept CMI request ownership and optional submitting-project metadata. Until that upgrade, the website continues to support the earlier shared register and disables CMI request assignment while connected.

The ten-report checklist is intentionally separate from the shared request sheet. Its links, notes and approval states are stored locally per browser. Approved checklist reports appear in the local Data Bank; report records are not synchronized to Google Drive or other browsers. Do not use demo sign-ins as secure access control.
