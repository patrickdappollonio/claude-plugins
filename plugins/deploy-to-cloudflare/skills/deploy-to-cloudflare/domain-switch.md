# Moving a live domain

Read this file on first use in a session, and again before step 10.

The switch is the one moment visitors can notice. The order below keeps it to seconds: everything is ready and agreed before the first row is deleted.

DNS rows are the entries that say which server answers for a name. `A`, `AAAA`, and `CNAME` rows point at a website. `MX` and `TXT` rows run email and prove who owns the domain: they stay.

## Bring the domain to Cloudflare

Skip this when `dig +short NS <domain>` already answers with names ending in `ns.cloudflare.com`.

A Worker can only use a domain whose nameservers are Cloudflare's. Moving the nameservers does not move the site: as long as the rows are the same, the old host keeps answering.

1. The user opens `https://dash.cloudflare.com/?to=/:account/domains/overview`, selects **Onboard a domain**, enters the domain, and takes the free plan.
2. Cloudflare copies the rows it can find. Compare them with the ones at the present DNS provider, row by row. It can miss some, and a missing `MX` row stops the user's email.
3. If DNSSEC is on at the company where the domain was bought, the user turns it off there and waits for the old setting to expire. Changing nameservers with DNSSEC on can make the whole domain unreachable.
4. The user replaces the nameservers there with the two Cloudflare shows.
5. Wait until the domain's page in the dashboard says **Active**. It can take up to 24 hours. Then DNSSEC can be turned on again, from Cloudflare.

Guide, with the steps for each registrar: `developers.cloudflare.com/dns/zone-setups/full-setup/setup/`.

## Before the switch

1. **Find who owns the hostname.** A deploy from GitHub Actions takes it from another Worker without asking.

   | Look at | How |
   | --- | --- |
   | Other Workers | `npx cf workers list`, under `references.domains` |
   | Pages projects | `npx cf pages list`, then `npx cf pages domains list --project-name <project>` |
   | Worker Routes | Dashboard: the domain > **Workers Routes** |
   | Redirect Rules and Page Rules | Dashboard: the domain > **Rules** |

   A Route or a redirect on that hostname wins over the new domain. If another site of the user's owns the hostname, stop and ask which one should have it.
2. **Save the rows.** Run `npx cf dns records list --zone <domain> --name <hostname>`, or have the user open the domain > **DNS** > **Records**. Keep name, type, content, proxied (the orange cloud), and TTL of each row, for the domain and for `previews.<domain>`. Show them to the user and keep them out of the repository: they can hold the address of a server that Cloudflare hides.
3. **See the new site work** before anybody depends on it: the local build, and a locked preview when previews are already on.
4. **Say what will happen**, in this order: the merge deploys; it will most likely fail on the domain; the site stays up on the old host; then the switch takes seconds. Say also that the deploy may replace the old row by itself, so the domain can move at the merge.
5. **Get the yes to the re-run now**, before any row is deleted. Afterward every minute of waiting for an answer is a minute without a site.

## The switch

1. With a yes, merge. The deploy job ends in one of two ways:
   - It succeeds. The domain has moved. Go to *After the switch*.
   - It fails with this error, which is the expected one:

     ```text
     Hostname '<domain>' already has externally managed DNS records (A, CNAME, etc). Delete them first or try a different hostname. [code: 100117]
     ```

     The files are uploaded and the Worker exists. "Only partially updated" and "not rolled back" in the same message mean just that. Nothing is broken, and the old site still answers.
2. Ask for a yes to the exact re-run, and wait for it:

   ```bash
   gh run rerun <run-id> --failed
   ```

3. The user deletes the old rows: the domain > **DNS** > **Records**, then **Edit** > **Delete** on each `A`, `AAAA`, and `CNAME` row whose name is **exactly** that hostname. Every other row stays, and so do all `MX` and `TXT` rows. For a Cloudflare Pages project, the user also removes the domain from the project: **Workers & Pages** > the project > **Custom domains** > the three dots > **Remove domain**.
4. The user tells you it is done. Run the re-run at once. Cloudflare adds the new row and a certificate by itself.

Visitors usually notice nothing, or a gap of seconds. A network that asked for the name during the gap can remember "not found" for up to 30 minutes, so the user may see an error that others do not. `curl -sSI https://<domain>` from another network settles it.

## After the switch

- `dig +short <domain>` answers with Cloudflare addresses, and `curl -sSI https://<domain>` returns the new site's headers.
- Open the main pages, one image, one page that does not exist, and an old address that should redirect.
- If previews are on, re-run the preview job of an open pull request. One that ran before this deploy failed with `cf previews deploy succeeded but returned no previews.<domain> address`, because production is what binds `previews.<domain>`.
- Then the second pull request of step 6, and the old host's domain setting. Keep the old host's project for a week or so: it is the way back.

## The way back

If the new site is wrong and the fix is not quick:

- **The domain is right and the content is wrong.** Put back the version before it: the Worker > **Deployments** > the three dots on the older version > **Rollback**. The DNS stays as it is.
- **The site must go back to the old host.** The user removes the domain from the Worker (the Worker > **Settings** > **Domains & Routes**; some accounts show a **Domains** tab), then adds the saved rows again exactly as they were. For Pages, they also add the domain to the project again. Take the hostname out of `cloudflare.config.ts` as well, or the next deploy claims it again.

Both are writes. Each one gets its own yes, also in a hurry.
