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
   | Pages projects | `npx cf pages list`, then `npx cf pages domains list --project-name <project>` for each project it names |
   | Worker Routes | Dashboard: the domain > **Workers Routes** |
   | Redirect Rules and Page Rules | Dashboard: the domain > **Rules** |

   Both list commands return one page: 10 Workers, or 10 Pages projects. Run each again with `--page 2`, `--page 3`, and so on, until a page comes back empty, and do the same with the domains of a Pages project, which come 20 to a page. Workers come with the newest deploy first, so an old site that owns the hostname is on a later page. Without a login, the user reads you every entry under **Compute** > **Workers & Pages**.

   A Route or a redirect on that hostname wins over the new domain. If another site of the user's owns the hostname, stop and ask which one should have it.
2. **Save the rows.** Run `npx cf dns records list --zone <domain> --name <hostname>`, or have the user open the domain > **DNS** > **Records**. Keep name, type, content, proxied (the orange cloud), and TTL of each row, for the domain and for `previews.<domain>`. Show them to the user and keep them out of the repository: they can hold the address of a server that Cloudflare hides.
3. **See the new site work** before anybody depends on it: the local build, and a locked preview when previews are already on.
4. **Say what will happen**, in this order: the merge deploys; it will most likely fail on the domain; the site stays up on the old host; then the switch takes seconds. Say also that the deploy may replace the old row by itself, so the domain can move at the merge.

Do not ask for a yes to the re-run here. Its command holds the number of a run that the merge has yet to create, and a yes counts only for a command the user has seen. *The switch* asks for it once, in step 3.

## The switch

1. With a yes, merge. The deploy job ends in one of two ways:
   - It succeeds. The domain has moved. Go to *After the switch*.
   - It fails with this error, which is the expected one:

     ```text
     Hostname '<domain>' already has externally managed DNS records (A, CNAME, etc). Delete them first or try a different hostname. [code: 100117]
     ```

     The files are uploaded and the Worker exists. "Only partially updated" and "not rolled back" in the same message mean just that. Nothing is broken, and the old site still answers. Nothing is urgent from here to step 3: the rows can stay for an hour or for a month.
2. **Check the run, right before the rows go.** A re-run of the failed job does not build again. It publishes the build its own run made, which GitHub keeps for one day (`retention-days: 1`), and it stays on that run's commit whatever was merged since (`docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs`). Take the newest run of `publish.yaml`:

   ```bash
   gh run list --workflow publish.yaml --branch <default-branch> --limit 1 --json databaseId,headSha,conclusion,createdAt
   ```

   Its `databaseId` is the `<run-id>` of the commands below. Four things must hold before the question of step 3:

   - **It is of the newest commit.** Its `headSha` equals the answer of `gh api repos/<owner>/<repo>/commits/<default-branch> --jq .sha`.
   - **Its build is still there.** This command prints `false` and a time more than an hour away for each line. A workflow that builds inside its deploy job prints nothing, and that passes.

     ```bash
     gh api repos/<owner>/<repo>/actions/runs/<run-id>/artifacts --jq '.artifacts[] | "\(.name) \(.expired) \(.expires_at)"'
     ```

   - **Only the domain failed.** `gh run view <run-id> --log-failed` shows error 100117 and no other. Another error is a fault to fix first, with the rows still in place.

   - **Every hostname is covered.** List each hostname under `domains` in `cloudflare.config.ts`, `www` and `previews.<domain>` included, and find its `A`, `AAAA`, and `CNAME` rows. The deploy sends all of them together, and the error can name only one, so a row left on another one can stop the re-run too.

   If the run is of an older commit, its build is gone or about to go, or it deployed nothing (a `[deploy-skip]` commit), make a new run first. Ask for a yes to `gh workflow run publish.yaml --ref <default-branch>`: it builds the newest commit and tries to deploy it. With the old rows in place it stops at the same error and the old site keeps answering. Then check that run in the same way, and do not go on until all four hold. If it succeeds instead, the domain has moved: go to *After the switch*.
3. **Ask one question**, in the shape of the hard rule, with the real run number, the commit, the saved rows, and a deadline in it. The deadline is an hour before the build expires, in the user's time. The user's "yes" says both that the rows are gone and that you may run it, so nobody waits for anybody while the domain answers nothing:

   ````text
   I need your yes for one command:

   ```bash
   gh run rerun 1234567890 --failed
   ```

   What it does: runs the failed deploy job of that run again. GitHub Actions publishes the build of commit 3f9c2ab, the newest on main, as the Worker "bakery-site", and connects bakery.example to it.
   Undo: yes. You remove the domain from the Worker and put the saved rows back, and the old site answers again.

   Before you answer, delete this row in Cloudflare, under the domain > DNS > Records: the A row "bakery.example" (192.0.2.10). Every other row stays, and so do all MX and TXT rows. From that moment your site is unreachable until the job has finished, so answer as soon as the row is gone.

   This works until 15:00 tomorrow, and only while nothing else is merged. Later than that, or after a merge, delete nothing and tell me: I have to prepare a new run first.

   Reply "yes" once the row is deleted, and I will run it.
   ````

   The rows to name are each `A`, `AAAA`, and `CNAME` row whose name is **exactly** one of those hostnames; the user deletes one with **Edit** > **Delete**. For a Cloudflare Pages project, the question also asks the user to remove the domain from the project: **Workers & Pages** > the project > **Custom domains** > the three dots > **Remove domain**.
4. The user answers. "Done" or "deleted" in reply to this question is a yes, because the question said what happens next. Run the command at once and follow it with `gh run watch <run-id>`. Cloudflare adds the new row and a certificate by itself.
5. If the job fails again, the domain answers nothing. Have the user put the saved rows back at once, exactly as they were, so that the old site answers again; *The way back* has the clicks. Then read the error with `gh run view <run-id> --log-failed`, and start again at step 2.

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
