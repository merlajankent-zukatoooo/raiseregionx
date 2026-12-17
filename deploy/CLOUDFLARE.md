# Cloudflare Pages deployment

Import this GitHub repository into Cloudflare Pages using Git integration. Choose main, framework preset None, build command `bash deploy/cloudflare-build.sh`, output directory `dist-cloudflare`, root directory blank. The build publishes only the existing site's HTML, CSS, JS and assets, plus the crawler and response header files. No server secrets or Apps Script source are included in the deployment artifact.

Add an approved custom domain to the Pages project before enabling zone bot protection. Enable Bot Fight Mode and Block AI Bots for the site zone, and use a managed challenge or other suitable rules where supported. Redirect the pages.dev hostname to the protected custom domain and protect preview deployments. Robots directives discourage compliant crawlers; they do not enforce blocking. No configuration guarantees zero bots. Do not disable the old GitHub Pages site until the new domain is verified and browser-local records are backed up. The GitHub Pages hostname and public repository are outside the control of the new Cloudflare zone.

Existing demo login and browser-local storage are not secure multi-user authentication or shared storage. Browser storage is tied to the origin: records at the old hostname are not automatically available at the new hostname. The announcement mail service and Data Request service require separate institutional setup. Do not place credentials in the site or GitHub.

Official instructions:
- https://developers.cloudflare.com/pages/get-started/git-integration/
- https://developers.cloudflare.com/pages/configuration/custom-domains/
- https://developers.cloudflare.com/bots/get-started/bot-fight-mode/
- https://developers.cloudflare.com/pages/how-to/redirect-to-custom-domain/

## Hardened build and verification

The existing output setting remains `dist-cloudflare`. The build stages an explicit allowlist of public application assets and checks JavaScript syntax before copying them. Root robots.txt and _headers are included; the deploy templates are retained. These crawler instructions and response headers are not a bot firewall. No application modules, permissions or records were changed.

Before enabling zone-wide Bot Fight Mode or Block AI Bots on an institutional domain, obtain approval for the impact on other services. Protect preview deployments with Cloudflare Access and redirect the production pages.dev hostname to the protected custom hostname once tested. Verify the headers, guest and signed-in workflows, mobile layouts, Google Apps Script connections, exports and bot security events.

Back up local records and IndexedDB scanned documents separately before moving to a new origin. The scoreboard JSON and CSV exports do not cover every module. Keep the old GitHub Pages site until migration and reconciliation are verified; seek separate approval before retiring it. Public GitHub source remains accessible. Do not store credentials or private backups in the repository. Real authentication, shared storage and server-enforced roles remain separate production requirements.

Official header configuration: https://developers.cloudflare.com/pages/configuration/headers/
