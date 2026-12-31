# Attach a custom domain

Read this file on first use in a session and again before step 10. For a launch or move, first deploy production to `workers.dev` and verify the actual URL. The user can then attach a custom domain to that deployed Worker in the dashboard without changing the workflow or deploying again for the attachment. On a move, schedule the switch with the user. DNS caches and certificate issuance can cause an interruption.

## Bring the domain to Cloudflare

The target hostname must be in an active Cloudflare zone the user owns. If the zone is already active, skip onboarding.

1. The user opens `https://dash.cloudflare.com/?to=/:account/domains/overview`, selects **Onboard a domain**, enters the domain, and chooses a plan.
2. Compare the DNS records Cloudflare found with the records at the present DNS provider. Copy missing records and preserve the entries for the old website, email, and verification.
3. If DNSSEC is on at the registrar, the user turns it off and waits for the old setting to expire. Changing nameservers while the old DNSSEC setting is active can make the domain unreachable.
4. The user replaces the nameservers with the two Cloudflare shows. Wait for the dashboard to show **Active**, confirm the old site and records still work, then re-enable DNSSEC in Cloudflare if desired.

See [Cloudflare's full DNS setup guide](https://developers.cloudflare.com/dns/zone-setups/full-setup/setup/).

## Before attaching the domain

1. **Check ownership and traffic for each hostname.** Look for the exact hostname on other Workers and Pages projects, and check the zone's Worker Routes and redirect rules. A matching Worker Route can take precedence over the Custom Domain. If a hostname is in use, confirm the user wants that traffic moved and how they will restore it if needed. See [Cloudflare's Custom Domain guidance](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/).
2. **Save the current DNS records.** Use `npx cf dns records list --zone <zone> --name <hostname>`, or the zone's **DNS** > **Records** page, for each hostname the user will attach. Before enabling **Preview**, check traffic and save any existing DNS records for the wildcard record Cloudflare creates under that hostname (for example, `--name "*.previews.example.com"`). Save the name, type, content, proxy status, and TTL outside the repository. Show the saved records to the user and confirm the rollback steps before any record changes.
3. **Confirm the new site is ready.** Use the successful production deployment and verified `workers.dev` URL from step 10. Keep the old host available during the switch and rollback window.

## Attach and verify

1. Have the user open **Workers & Pages** > the Worker > **Domains** > **Add Domain** under **Custom Domains and Routes**. Some dashboard layouts use **Settings** > **Domains & Routes** > **Add** > **Custom Domain**.
2. Enter the hostname, enable **Production** for the live site, and select **Add domain**. Cloudflare creates a DNS record and issues a certificate. The dialog can also enable **Preview** independently. Use it only if the user wants preview traffic under that hostname. A dedicated hostname such as `previews.example.com` can have **Preview** on and **Production** off. [Cloudflare's Preview domain guide](https://developers.cloudflare.com/workers/previews/custom-domains/).
3. If Cloudflare reports a conflicting record (including error `100117` from `cf`), review the affected hostname or preview wildcard and conflicting `A`, `AAAA`, or `CNAME` records with the user. The user removes only those confirmed rows and retries the dashboard attachment. Leave `MX`, `TXT`, and other hostnames alone. For a hostname still associated with an old Pages project, the user also removes that association under **Custom domains** on the Pages project. If the attachment fails after removing records, have the user restore the saved rows and any old association promptly.
4. Once HTTPS responds, open the actual custom URL and check the main pages, assets, missing pages, and redirects. Share the verified URL. If an expected custom URL is absent, tell the user what is live and check the dashboard binding, DNS, and certificate status. A working `workers.dev` URL can coexist with a working custom domain. When checking subsequent previews, share the first usable named URL in Cloudflare's order. If another named URL works but an expected custom address is missing from `preview_urls`, mention that to the user as information only. Keep the preview successful and the URL selection unchanged. Verify Access on any new preview addresses before calling them private.

## Keep the next deploy consistent

Under **Domains** > **Worker URL**, the user may keep or disable `workers.dev` for **Production** and **Preview** independently after verifying the corresponding custom addresses. Keep a working address for every kind of traffic the user wants to serve. If the user changes either switch, match it in `cloudflare.config.ts` before the next deploy with `workersDev` for Production and `previewUrls` for Preview (`workers_dev` and `preview_urls` for Wrangler). Otherwise the deploy can reapply the earlier values.

Keep dashboard-managed custom domains out of `domains` unless the user chooses to manage them from the repository. If the repository already manages domains or takes them over, record the same hostnames and explicit `production` and `previews` values before the next deploy. For Wrangler, use the matching `enabled` and `previews_enabled` values on its Custom Domain routes. Scope the CI token to the zone when CI needs to manage it. If the build uses `SITE_ORIGIN` and its canonical hostname has changed, update the repository variable for the next build. The preview workflow picks the URL Cloudflare returns without any hostname edits.

Verify the live production URL and preview URLs after the next deploy. Keep the old host available until the new site has served the domain for the agreed rollback window.

## The way back

- If the site content is wrong and the domain is working, use the Worker's **Deployments** tab to roll back to a known-good version. A rollback keeps the domain attached.
- To return traffic to the old host, the user removes the Custom Domain from the Worker, restores the saved DNS records (including any displaced preview wildcard) exactly as they were, and adds the domain back to the old Pages project if applicable. Remove the hostname from any repository-managed domain settings before the next deploy so it cannot claim the hostname again.

Each agent-run write still needs a separate yes. DNS deletion remains the user's action.
