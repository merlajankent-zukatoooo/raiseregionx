# CMU-IPTBM announcement distributor

The GitHub Pages site is a public demo with client-side account restrictions. Do not treat the public demo password as authorization to send institutional messages. This separate email service requires an independent 64-character secret, a verified executing account, explicit confirmation, per-recipient validation, a 50-recipient batch limit, 100-recipient daily limit and idempotency by distribution ID. The recipient list is not stored in the website or in the script's distribution audit. Email service acceptance is not delivery confirmation.

## Enable email

1. Obtain authorization from the CMU-IPTBM office and its Google Workspace administrator. Sign into the actual **iptbm@cmu.edu.ph** account. If it is an alias or group rather than an authorized executing mailbox, this script deliberately refuses to send. Ask the office administrator for an approved alternative; do not spoof the address.
2. Create a separate private Apps Script project (do not replace the Data Requests script). Copy [Code.gs](./Code.gs). Run `setupAnnouncementSender` and grant only the requested permissions. Confirm the script is running under the institutional email account.
3. Deploy as a web app, execute as the deploying account, and allow access only in a manner approved by the university. For direct GitHub Pages POST requests the endpoint must be reachable without a Google login redirect. If university policy disallows that deployment, stop and use an approved backend instead.
4. In Project Settings > Script Properties, retrieve DISTRIBUTION_KEY privately. Never commit or share this key in chat, issues, a URL or public source. Keep the web app URL and key with authorized administrators. To rotate the key, remove the property and run setup again. The audit entries remain.
5. In the website, sign in as Superadmin, open Announcements, click Connect official email, and enter the deployment URL and key. Connection state is kept only in page memory. Send a non-sensitive test to an authorized office test inbox and verify the actual From and Reply-To headers before distributing real announcements.
6. Check the official mailbox and Apps Script executions when an attempt is unconfirmed. Do not repeat an uncertain distribution automatically. Review and archive old audit properties when required to avoid Apps Script storage limits.

## SMS

No SMS gateway or verified sending SIM has been provided. The WIPO directory lists +63 917 618 1542 and +63 975 361 8049 as CMU TISC contact numbers. Confirm which is the official IPTBM SMS hotline. Select Text message, supply authorized mobile recipients, review and open each SMS draft on the approved office handset. The operator must select the official SIM and send each message. The browser does not send or verify delivery. Automated SMS requires an approved gateway with a verified sender identity and a separate server-side integration.

## Website posting and guest access

The website checkbox posts to the existing browser-local Home bulletin. It does not publish to all browsers or the GitHub repository. No contact details from the distribution form are included in the post. Do not post confidential content. Guest and project accounts do not see the distributor, and unauthorized hash navigation returns to Home. These UI restrictions do not secure client-side records or the public source. A shared public bulletin and secure role enforcement require a hosted data service.

Contact sources: [CMU-IPTBM official site](https://iptbm.cmu.edu.ph/), [WIPO TISC directory](https://www.wipo.int/tisc/en/search/details.jsp?id=11641). Technical references: [MailApp](https://developers.google.com/apps-script/reference/mail/mail-app), [Session](https://developers.google.com/apps-script/reference/base/session), [Web apps](https://developers.google.com/apps-script/guides/web).

## Structured announcement and private directory

The composer now uses Who, What, Where, When and Why. Mark fields Not applicable when appropriate. The directory starts with ten empty component cards; no sample people, email addresses or mobile numbers were imported. Superadmin may enter verified component addresses and personnel contacts and search or filter CMU/CMI. A draft directory stays in page memory. To retain it, deploy this updated Code.gs as a new version, connect the official mailbox, then use Save directory to office. The authenticated directory uses a single versioned private Script Property with a 7.8 KB UTF-8 payload limit. A stale version is rejected. Disconnecting or signing out clears page memory. Export or copy authorized contacts privately before discarding unsaved edits. Do not use the public demo password as data security. Recipients are deduplicated from the selected audience and sending is blocked if a selected project lacks a contact for the chosen channel. The website post never includes personnel directory data.
