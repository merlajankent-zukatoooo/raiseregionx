# Google sign-in and Superadmin user access

The feature is staged and disabled by default so the existing website and records remain available until the authorized office completes configuration. No account is pre-assigned. No email address or Google secret is committed to the repository.

## 1. Private account database

In the Cloudflare dashboard, create a D1 database such as raise-regionx-auth (use available free-tier resources only). In its console, execute [schema.sql](./schema.sql). The schema uses CREATE IF NOT EXISTS and does not alter any project records. In Workers & Pages > raiseregionx > Settings > Bindings, bind this D1 database to production as AUTH_DB. Keep preview environments unbound. Do not reuse a database that contains unrelated institutional data.

## 2. Google OAuth web application

In the university-approved Google Cloud project, use Google Auth Platform to configure Branding, Audience and Clients. For Gmail and other Google Workspace users, configure the appropriate external audience and authorized test users if testing; publish only after the institutional administrator approves Google's requirements. Create a Web application OAuth client with the authorized redirect URI exactly:

https://raiseregionx.pages.dev/api/auth/callback

Use a verified institutional custom domain instead if Google requires domain verification for production publishing. In that case change AUTH_ORIGIN and the exact redirect URI to the approved hostname. The service requests only openid and email; no Gmail, Drive, or other API scopes. Verified Gmail and authoritative Google Workspace identities are accepted. Other third-party Google-account email identities are refused.

## 3. Configure production only

In Cloudflare Pages > Settings > Variables and Secrets, add these runtime settings for production. Also make RAISE_GOOGLE_AUTH available to the build.

| Name | Value |
| --- | --- |
| AUTH_ORIGIN | https://raiseregionx.pages.dev |
| GOOGLE_CLIENT_ID | Google OAuth web client ID |
| GOOGLE_CLIENT_SECRET | Google OAuth web client secret (encrypted Secret) |
| SUPERADMIN_EMAIL | Exact authorized coordinator Gmail or Google Workspace address, set privately |
| RAISE_GOOGLE_AUTH | 1 (set last, only after other setup steps are complete) |

Keep the existing build command and dist-cloudflare output. Redeploy production after setting the flag. Do not commit secrets, real email addresses, or database exports to GitHub. Never paste the secret into a chat. GitHub Pages is the unchanged demo fallback and is not an authenticated institutional portal.

## 4. First login and permission assignments

Open the production site, choose Sign in, then Continue with Google. The configured Superadmin email is the only bootstrap administrator. After successful first sign-in its stable Google subject is pinned. Other accounts must be assigned first. Go to User Access > Assign email. Choose a project, role, permitted menus and active status. The server checks the actor's current session and role before reading or writing the directory. Users sign in with the exact assigned email; the stable Google subject is pinned on their first successful login.

Overview is always available. A viewer is limited to overview and optional read-only scoreboard. A contributor may access selected Data, Scoreboard, Activities, Communications, and Chat modules; existing project editing checks apply in the browser. Institutional IPTBM/ATBI currently support scoreboard access only. Individual CMI target sheets are not in the source workbook. Only Superadmin sees User Access and Announcement Distributor. Project contributors retain their existing own-project bulletin workflow. Permission edits or revocation invalidate existing account sessions; the UI checks the session on focus and every minute while visible. The private directory and its assignment audit are in D1. The bootstrap administrator is not editable through the directory.

## 5. Acceptance checks before official use

- Confirm the activation build succeeded and auth-mode.js contains the enabled flag.
- Sign in as the bootstrap Superadmin; add a controlled test email with a project and only Scoreboard access. Check the first login, menu restrictions, and editing according to the role.
- Verify an unassigned verified Google account is denied. Verify a normal project account gets HTTP 403 from /api/auth/accounts.
- Change or revoke the test account and check that its previous session no longer authorizes requests. Sign out and verify the session is gone. Test invalid OAuth state and cancellation. Test desktop and mobile.
- Do not import real records until account security and project-record authorization are independently reviewed and the application has a protected shared data backend. Existing records are browser-local, and menu restrictions are not record-level server permissions. Existing Apps Script services still require their own keys. This change does not migrate or isolate local browser data. Keep the old site and all backups during activation.
- If activation fails, remove or set RAISE_GOOGLE_AUTH to 0 and redeploy to restore the old **demo-only** login. Do not treat fallback as secure. Preserve D1 records and investigate before enabling again.
- Establish a privacy notice, lawful processing basis, access controls, retention and deletion procedures with the CMU data protection officer before handling real personnel emails. Account and audit records contain personal information. No Google access or refresh tokens are retained.

## References

- Google OpenID Connect: https://developers.google.com/identity/openid-connect/openid-connect
- Google ID token validation: https://developers.google.com/identity/gsi/web/guides/verify-google-id-token
- Google OAuth client setup: https://developers.google.com/workspace/guides/create-credentials
- Cloudflare Pages Functions bindings: https://developers.cloudflare.com/pages/functions/bindings/
- Philippine Data Privacy Act: https://privacy.gov.ph/data-privacy-act/

## Activation deployment check

After saving the production variables and D1 binding, use a fresh main-branch deployment. Verify the live `/auth-mode.js` flag is true and `/api/auth/session` returns a successful guest response before testing the Google sign-in flow. Confirm any previously exposed client secret has been disabled. Keep real records out of the application until record-level authorization is implemented and tested.

### D1 binding troubleshooting

If the session endpoint reports `configuration_issues: ["AUTH_DB"]`, verify that production has a D1 resource binding named `AUTH_DB` pointing to the existing `raise-regionx-auth` database. Remove any duplicate text variable of that name. The runtime checks the binding interface, not just its presence. Save and redeploy, then check the session endpoint on the production hostname. A successful guest response confirms the configuration gate, not a successful OAuth login or database query.

### Production configuration recheck

Keep AUTH_ORIGIN as the exact production origin, retain the five authentication variables, and bind AUTH_DB as a D1 resource only. After saving all settings, deploy a fresh revision and test `/api/auth/session` on the production hostname before attempting Google sign-in.
