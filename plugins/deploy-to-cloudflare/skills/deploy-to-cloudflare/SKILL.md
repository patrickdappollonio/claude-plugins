---
name: deploy-to-cloudflare
description: >-
  Use when putting a website on Cloudflare: launching a new site, moving one from GitHub Pages, Cloudflare Pages, Netlify, Vercel, or a server, or converting a Wrangler project to the `cf` CLI. Also use for "move this site to Cloudflare", `cloudflare.config.ts`, a Cloudflare API token for GitHub Actions, pull request previews or a site's D1, KV, or R2 storage, error 100117 on a domain, or a question about Wrangler, Workers versus Pages, or what hosting on Cloudflare costs.
---

# Deploy a site to Cloudflare Workers

Put a website on Cloudflare Workers with the `cf` CLI, with GitHub Actions for production deploys, pull request previews, and preview cleanup. Work out from the repository what the site is and how it deploys, and guide the user through the parts only they can do. Keep every secret out of the repository, chat, command arguments, and files.

The user may not be a developer. Say where to click and what they should see there, and explain a term the first time you use it.

## The hard rule: no write without a yes to that exact command

**Never run a `cf` command that writes or modifies anything without the user's explicit yes to that exact command.** Breaking the letter of this rule is breaking its spirit.

**Check this before every command in the left column below:** did your last message end by asking for this exact command, and is the user's newest message a plain yes to it? If either answer is no, do not run it: write the question and end your turn. So the turn that starts with the user's request never holds a write. It ends with your first question, however urgent the request is and however clearly it says to go live.

The rule follows the change, not the tool. The same change made with `wrangler`, `@vinext/cloudflare`, an `npm run deploy` script, `curl` to the Cloudflare API, an MCP tool, or a browser needs the same yes.

| Needs a yes, every time | Free to run |
| --- | --- |
| Anything that changes the Cloudflare account: `cf deploy`, `cf previews deploy`, `cf previews delete`, and every command that creates, changes, or deletes a domain, DNS record, secret, database, bucket, or Access policy | `--help`, `--version`, `cf cli search`, and `list` and `get` commands |
| Commands that rewrite the project: `cf migrate`, `cf init`, `vinext init` | `cf migrate --dry-run` |
| `cf build`, `cf dev`, and `cf deploy --dry-run` in a project with **no** `cloudflare.config.ts`: they install packages and edit files without asking | The same three once the project has its `cloudflare.config.ts` |
| A push, opening or merging a pull request, or running or re-running a workflow, whenever it makes something deploy: through the workflows of step 7, a workflow the repository already had, or a builder connected to the repository (Cloudflare's own, a Pages project, Netlify, Vercel). That system then runs the write for you | Editing the project's files, and running its own checks and build |

Not sure whether a command writes? It writes. Ask.

**What a push starts.** Before the first push, merge, or workflow run in a repository, find out what it starts: read the triggers of every file under `.github/workflows/`, and look at the checks on the last commits for a connected builder (step 1). A connected builder can deploy from any branch, not only `<default-branch>`. Cannot tell whether it deploys? It deploys. Ask.

**How to ask.** One command per question, in this shape, and then end your turn and wait:

````text
I need your yes for one command:

```bash
npx cf deploy dist
```

What it does: publishes the files in dist/ as the Worker "bakery-site" on your Cloudflare account, and connects bakery.example to it.
Undo: yes. The previous version can be put back from the dashboard, under Deployments.

May I run it?
````

For a push, a merge, or a workflow run, the "What it does" line says what GitHub Actions, or the builder connected to the repository, will then deploy, and where.

**What counts as a yes.** The user's own answer, given after they saw that exact command, in words that plainly approve it: "yes", "go ahead", "do it", "run it". "Ok whatever", "sounds good", "fine I guess", and a reply about something else are not a yes: run nothing, and ask again in one line, "I need a plain yes or no: may I run `<command>`?" The request that started the work is never the yes, even when it names the change ("get those old rows out of the way", "set up that database"): it came before the command. A yes covers one run of that command. A changed command, a second run, and the next command each need their own question. If nobody can answer, the question is your final message and the command stays unrun.

**DNS rows are the user's to delete, always.** You list the rows, save them, and say which ones to delete and where to click. You never run a command that deletes a DNS row, and you do not offer to.

**Logins and tokens.** A login or a token you find is not permission. Never search for, read, print, or reuse one the user did not hand over for that use: no reading of Wrangler's or `cf`'s stored login, no `wrangler auth token`, no token out of `.env`. When `cf` is not signed in, ask the user to run `npx cf auth login` in their own terminal, or to read the answer off the dashboard for you.

**Never add `--force` or `--yes` to a command to get past a question.** `cf deploy --force` also overrides changes somebody else made to the live Worker.

| Excuse | Answer |
| --- | --- |
| "They said 'just get it live' / 'move this site' / 'fix it so the site is up'" | That is the outcome they want. It names no command. Prepare everything, then ask for the first one. |
| "They are in a hurry, and told me not to bother them with questions" / "everything checks out, so I am deploying now" | One word answers this question, and they have not been asked it yet. A wrong deploy costs them the site. Good checks are what you put in the question. Ask. |
| "They asked me to remove exactly this" / "nothing live depends on it any more" | You may be wrong about both, and they have not seen the command. Ask, and leave DNS rows to them. |
| "`cf` is already logged in, so they expect me to use it" | A login makes the command possible. The user makes it allowed. |
| "They approved the plan" | A plan is not a command. Show the command when its turn comes. |
| "They said 'ok whatever, sounds good' right after I asked, so that is a yes" | They may not have read it. A plain yes takes them one word. Ask again. |
| "I'll tell them in the summary" | A report afterward takes the choice away. Ask before. |
| "It's only a preview" / "only an empty test database" | It exists on their account, and a preview is public until it is protected. Ask. |
| "It only edits files here" (`cf migrate`, `cf init`) | It is in the left column. Ask. |
| "`cf` failed, but `wrangler` or the API would do it" / "the re-run did not start, so I deployed from here" | Another route to the same write. Report the failure, and ask with the new command. |
| "They said yes to the last deploy" | That yes was used up by that run. |
| "It's just a `git push`" / "the workflows of step 7 are not there yet" | A push is a deploy whenever a workflow or a connected builder reacts to it. Find out what it starts first. |

## Read the companion files first

On first use in a session, before step 1, read these files in this skill's directory. The summaries here are reminders of them.

- `github-actions.md`: the workflow files for production, previews, and cleanup
- `previews.md`: protecting previews, proving it, and what to do when one is still open
- `domain-switch.md`: moving a live domain, the two errors to expect, and the way back
- `cost.md`: prices, limits, and what they mean for each kind of site

Do not read these three now. Each is for one kind of site, and step 1 tells you whether this is one:

- `server-rendered.md`: before step 4, when the site runs code on a server
- `other-hosts.md`: before step 2, when the site is on Cloudflare Pages, Netlify, Vercel, or a server
- `wrangler-to-cf.md`: before step 2, when the repository has a Wrangler configuration

Versions, prices, limits, and framework support change. Check a fact at the address beside it before you rely on it. Any page on `developers.cloudflare.com` is plain Markdown with `index.md` at the end of its address.

## 1. Inspect the repository and report

Read the repository before asking questions or editing files:

- Find the default branch (`<default-branch>`), build command, typecheck command, parity or verification scripts, and build output directory (`<build-dir>`, such as `dist`).
- Find the framework and whether the site is **static** (the build writes finished files) or **server-rendered** (code runs on each request). Server code shows as `output: "server"`, `prerender = false`, or a server adapter in Astro; Next.js without `output: "export"`; React Router without `ssr: false`; SvelteKit without `adapter-static`; a `functions/` or `api/` directory; or a database or secret read at request time.
- Find where it is hosted now (table below). When the files do not say, ask the Internet, not the user: `dig +short <domain>`, `dig +short NS <domain>`, and the `server:` line of `curl -sSI https://<domain>`.
- Check the Node.js version in `.nvmrc`, `package.json` `engines`, and CI workflows. `cf` 1.4.0 requires Node `>=22.19.0`; the framework may need more (`npm view <framework> engines`). Use the higher of the two everywhere.
- Check trailing-slash handling and the `404` page setup in the framework config so `cloudflare.config.ts` matches them.
- Locate GitHub Pages files (`CNAME`, `.nojekyll`, and existing Pages workflows) in the repo root, `public/`, and `.github/workflows/`.
- Check whether `tsconfig.json` enables `skipLibCheck: true`, which `@cloudflare/config` declaration files need during typechecking. (Astro's `astro/tsconfigs/strict` inherits `skipLibCheck: true` from `base.json`.)
- Inspect existing parity or link-check scripts for assertions that expect `CNAME` or `.nojekyll`, or that omit `_headers`.
- Look at the checks on the last commits (`gh pr checks`, or the commit page). One from "Cloudflare Workers and Pages" means Cloudflare's own builder is connected: see *When the user asks*.

| In the repository | Hosted on | Path |
| --- | --- | --- |
| `CNAME`, `.nojekyll`, a `gh-pages` branch, or `actions/deploy-pages` in a workflow | GitHub Pages | Move |
| `pages_build_output_dir`, `functions/` with `_routes.json`, or `wrangler pages deploy` | Cloudflare Pages | Move; read `other-hosts.md` |
| `netlify.toml`, `vercel.json`, a `Dockerfile`, or a server configuration | Netlify, Vercel, or a server | Move; read `other-hosts.md` |
| `wrangler.jsonc`, `wrangler.json`, or `wrangler.toml` without `pages_build_output_dir` | Cloudflare Workers already | Convert; read `wrangler-to-cf.md` |
| None of these, and the domain answers nothing | Nowhere yet | Launch |

| Framework | Deploys with |
| --- | --- |
| Any static build | `cf` |
| Astro 7.5 or later, React Router 8, Next.js 16 or later (through vinext), server-rendered | `cf` |
| Astro before 7.5, server-rendered | Wrangler, for now, or `cf` after an update of Astro: the user chooses, see `server-rendered.md` |
| SvelteKit, Next.js before 16, OpenNext, server-rendered | Wrangler, for now |
| Others, server-rendered | What its guide says: `developers.cloudflare.com/workers/framework-guides/` |

Then report, before any edit. Fill in every line:

```text
Framework:      <name and version>
Kind of site:   <static | server-rendered>, because <what in the repository shows it>
Hosted now:     <host, or nowhere>, because <file or DNS answer>
Expected cost:  <the free plan fits | may outgrow the free plan | needs the paid plan>, because <reason>
Proposed path:  <launch | move from <host> | convert Wrangler to cf>, deployed with <cf | Wrangler>
Next step:      <what you will do first>
I need from you: <only what the repository could not answer>
```

**Cost in short:** files are free and unlimited, so a static site costs nothing. Server code is free up to 100,000 requests a day and 10 ms of processor time each. Cloudflare says server rendering typically takes 10 to 20 ms, so a server-rendered site may outgrow the free plan even at low traffic; the paid plan starts at $5 a month. GitHub Actions is free for public repositories and has a monthly allowance for private ones. Check the figures at `developers.cloudflare.com/workers/platform/pricing/`, and see `cost.md`.

## 2. Confirm user choices

Confirm these choices before editing files. Propose a value for each from what you read, and ask only about the ones the repository does not settle:

| Choice | Example | Why it matters |
| --- | --- | --- |
| Production hostname | `<domain>` | Bound with `production: true, previews: false` and used for `SITE_ORIGIN`. |
| Preview URL strategy | `pr-<number>.previews.<domain>` or built-in `workers.dev` | Custom preview subdomains set `workersDev: false` and `previewUrls: false`; built-in previews leave them enabled. |
| Who may open previews | Members of the Cloudflare account, or everyone with an address at the company's email domain | Sets the policy when the user protects the previews (step 9). |
| Worker name | `<worker-name>` | Lowercase letters, digits, and hyphens only. Used in `cloudflare.config.ts` and `cf previews delete --worker`. |
| Cache purge step | Enabled or skipped | Enabled requires a `CLOUDFLARE_ZONE` secret in addition to `CLOUDFLARE_TOKEN`. |
| Schedule and skip flag | Weekly cron and `[deploy-skip]` | Match the repository's existing rebuild cadence or omit if unwanted. |

If the site has redirect hosts (such as `www.<domain>`), confirm whether Cloudflare Redirect Rules or the Worker will handle them.

The domain must be active in the user's Cloudflare account, with Cloudflare's nameservers, before the token can name it and before a deploy can use it. If it is not, follow *Bring the domain to Cloudflare* in `domain-switch.md` first.

## 3. Create the scoped Cloudflare API token

Give the user this link to open in the Cloudflare dashboard. Never ask the user to paste the token into chat or write it into a file.

```text
https://dash.cloudflare.com/profile/api-tokens?permissionGroupKeys=%5B%7B%22key%22%3A%22workers_scripts%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22page%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22account_settings%22%2C%22type%22%3A%22read%22%7D%2C%7B%22key%22%3A%22workers_routes%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22cache%22%2C%22type%22%3A%22purge%22%7D%2C%7B%22key%22%3A%22memberships%22%2C%22type%22%3A%22read%22%7D%2C%7B%22key%22%3A%22user_details%22%2C%22type%22%3A%22read%22%7D%5D&accountId=*&mode=zone&zoneId=
```

The query parameter `permissionGroupKeys` pre-fills these seven permissions:

| Key | Type | Dashboard permission |
| --- | --- | --- |
| `workers_scripts` | `edit` | Account: Workers Scripts Write |
| `page` | `edit` | Account: Pages Write |
| `account_settings` | `read` | Account: Account Settings Read |
| `workers_routes` | `edit` | Zone: Workers Routes Write |
| `cache` | `purge` | Zone: Cache Purge |
| `memberships` | `read` | User: Memberships Read |
| `user_details` | `read` | User: User Details Read |

A site that stores data needs one more permission for each kind of storage. Add only what the site uses:

| The site uses | Key | Type |
| --- | --- | --- |
| A D1 database | `d1` | `edit` |
| Workers KV, which server-rendered Astro adds by itself for sessions | `workers_kv_storage` | `edit` |
| An R2 bucket | `workers_r2` | `edit` |
| Queues | `queues` | `edit` |

To add one, insert this text just before the `%5D` in front of `&accountId`, with the key changed, and give the user the finished link:

```text
%2C%7B%22key%22%3A%22workers_kv_storage%22%2C%22type%22%3A%22edit%22%7D
```

Tell the user what to select in the dashboard before creating the token:

- Name the token in the UI, or append `&name=<url-encoded-name>` to the link to pre-fill the name.
- Compare the permissions in the form with the table, row by row. Cloudflare drops a key it does not know without a message, so a missing row is the only sign. Add it by hand.
- Select the specific zone under Zone Resources. The `&mode=zone&zoneId=` parameters start the policy on `Include -> Specific zone` with an empty selector, because omitting them defaults to all zones.
- With no domain yet, there is no zone to select: the user removes the two Zone rows from the form, and edits the token later, when the domain arrives.
- Keep `"page"` (singular) and `"cache"` with `"type": "purge"` if you ever rebuild the link. Using `"pages"` or `"cache_purge"` fails to match Cloudflare's permission groups.
- If the user belongs to multiple accounts, replace `accountId=*` with the target account ID or narrow Account Resources to that single account in the UI. When a token covers one account, `cf` selects it automatically without `CLOUDFLARE_ACCOUNT_ID`.
- Copy the token once and store it in GitHub under repository Settings -> Secrets and variables -> Actions as `CLOUDFLARE_TOKEN`. Store it at the repository level, because `preview-cleanup.yaml` declares no GitHub `environment:` block and cannot read environment-only secrets. If cache purging is enabled, also store the zone ID as the repository secret `CLOUDFLARE_ZONE`.

The GitHub page is `https://github.com/<owner>/<repo>/settings/secrets/actions/new`. A user who prefers a terminal types `gh secret set CLOUDFLARE_TOKEN` in their own, and pastes the token at its hidden prompt.

Check that it arrived by its name, never by its value: `gh secret list`. When a later run fails with an authentication error, name the missing permission and give the corrected link.

## 4. Install `cf` and add `cloudflare.config.ts`

For a server-rendered site, read `server-rendered.md` now and take the configuration from there. This step shows the static one.

Install `cf` pinned to an exact version:

```bash
npm install --save-dev --save-exact cf
```

Create `cloudflare.config.ts` at the repository root. Replace `<worker-name>`, `<YYYY-MM-DD>` (use today's date), and `<domain>`:

```ts
import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "<worker-name>",
    compatibilityDate: "<YYYY-MM-DD>",
    workersDev: false,
    previewUrls: false,
    domains: [
      // A plain hostname string sends no previews setting and leaves it to Cloudflare.
      { hostname: "<domain>", production: true, previews: false },
      { hostname: "previews.<domain>", production: false, previews: true },
    ],
    assets: {
      htmlHandling: "auto-trailing-slash",
      notFoundHandling: "404-page",
    },
  },
});
```

Configuration details:

- Use domain objects with explicit `production` and `previews` booleans whenever the Worker uses a custom preview subdomain.
- If the user chose built-in `workers.dev` previews, set `previewUrls: true` (and `workersDev: true` if desired) and omit the `previews.<domain>` domain entry.
- For a launch with no domain yet, set `workersDev: true` and `previewUrls: true`, and omit `domains`. The site is then at `https://<worker-name>.<account-subdomain>.workers.dev`: use that address wherever a workflow says `https://<domain>`.
- Adjust `assets.htmlHandling` and `assets.notFoundHandling` to match the framework's trailing-slash and 404 output (`single-page-application` for client-routed SPAs).
- Domain bindings apply on production deploys (`npx cf deploy`). Previews created by `npx cf previews deploy` reuse the Worker's existing domains.
- Add `"skipLibCheck": true` under `compilerOptions` in `tsconfig.json` if typechecking reports errors inside `@cloudflare/config` declarations.
- `cf init` loosens the pinned version of `cf` and adds unpinned packages. After it, or after `cf migrate`, pin the versions in `package.json` again.

## 5. Add `public/_headers`

Workers Static Assets serves files with `Cache-Control: public, max-age=0, must-revalidate` and an ETag by default. Add `public/_headers` (or the framework's static-copy directory) to prevent indexing of preview URLs and enable long-term caching on content-hashed build assets:

```text
https://:version.:subdomain.workers.dev/*
  X-Robots-Tag: noindex
https://:preview.previews.<domain>/*
  X-Robots-Tag: noindex
/_astro/*
  Cache-Control: public, max-age=31536000, immutable
```

Replace `/_astro/*` with the site's content-hashed asset path (for example `/assets/*` in Vite, `/_next/static/*` in Next.js). Omit the `https://:preview.previews.<domain>/*` block if the site uses built-in `workers.dev` previews with no custom preview subdomain.

`_headers` applies to files only. A server-rendered page needs these headers set in the site's code: see `server-rendered.md`. And `noindex` keeps a page out of search results; it does not keep a visitor out. Step 9 does that.

## 6. Clean up the old host's files and update docs

In the pull request that adds the workflows:

- Append these entries to `.gitignore`:

```gitignore
# Cloudflare local state
.cloudflare/

# Local environment files, which can hold a Cloudflare token
.env*
!.env.example
```

- Update any parity or verification scripts so they require `_headers` to exist and be non-empty in `<build-dir>/`.
- Update `README.md` to document the Worker name, `cloudflare.config.ts`, `SITE_ORIGIN`, the `Production` and `Preview` GitHub environments, the preview URL format, and the three workflow files.

In a second, small pull request, once the domain answers from Cloudflare (step 10):

- Delete `CNAME` and `.nojekyll` from the repository root or `public/`, and remove the assertions that expect them. When GitHub Pages publishes from a branch, `CNAME` is what holds its domain: deleting the file earlier can take the old site off the domain while visitors still use it.
- Remove any obsolete GitHub Pages deploy workflow after confirming the replacement workflows cover the same checks.

## 7. Add the GitHub Actions workflows

GitHub Actions builds and deploys. The reason to give the user: the project's own tests run before a release, it uses the minutes GitHub already includes, and the builds are short.

Create three workflows under `.github/workflows/`, from `github-actions.md` for a static site and `server-rendered.md` for a server-rendered one:

| File | Runs on | Does |
| --- | --- | --- |
| `publish.yaml` | A push to `<default-branch>`, and a weekly schedule if wanted | Checks, builds, then `cf deploy`. Shows on GitHub as a `Production` deployment. |
| `check.yaml` | Every pull request | Checks and builds; then `cf previews deploy` and a comment with the address. Shows as a `Preview` deployment. |
| `preview-cleanup.yaml` | A pull request being merged, or closed without a merge | Deletes that pull request's preview and marks its deployment inactive. |

These hold for every version of them:

- The `environment:` block on a job is what makes GitHub record a deployment. Keep it.
- The preview jobs run only for pull requests from the repository itself, and never for Dependabot.
- Never print the raw output of `cf` or Wrangler: anyone can read the logs of a public repository, and the output names the account ID in every API error and can carry an email address. From the JSON of a preview, print the addresses only. Send everything else through the `redact` filter of the workflows, which hides both and leaves the error readable.
- `preview-cleanup.yaml` is part of every setup, for a static and a server-rendered site alike. Add it without asking. Leave it out only when the user says, without being offered the choice, that they want to keep previews after a pull request closes. Then tell them once that old previews stay online, still show as active on GitHub, and count toward the limit in `previews.md` until someone deletes them.
- `preview-cleanup.yaml` runs on `pull_request_target`, because GitHub starts no `pull_request` workflow for a pull request that has a merge conflict, and its preview would stay behind. Its job holds the Cloudflare token and checks out the default branch. Never give that checkout a `ref:`, and never build or install the pull request's code in that job.
- Do not fail a deploy because `curl` from the runner got a `403`. Cloudflare can answer GitHub's machines that way while visitors get the site.

If Cloudflare's own builder deploys this repository to a Worker, have the user disconnect it before the first push to `<default-branch>`. Otherwise one push deploys twice.

## 8. Verify locally before handoff

Run these checks and fix any failures before opening a pull request:

1. Typecheck and build the site (`npm run check && npm run build`). Run any parity or verification script (such as `npm run verify:parity`).
2. Confirm `<build-dir>/_headers` exists and matches `public/_headers`. In the second pull request of step 6, confirm `CNAME` and `.nojekyll` are gone from both the repository and `<build-dir>/`.
3. Run a local dry-run deploy. It needs no login and uploads nothing:

   ```bash
   CF_SEND_TELEMETRY=false npx cf deploy <build-dir> --dry-run
   ```

   Inspect `.cloudflare/output/v1/workers/default/worker.config.json` (verify `name`, `compatibilityDate`, `workersDev`, `previewUrls`, `domains`, and `assets`) and confirm `.cloudflare/output/v1/workers/default/assets/_headers` is present. For a server-rendered site, leave `<build-dir>` out.
4. Parse all three workflow YAML files with `python3` and `yaml.safe_load`. Extract every `run:` block, replace GitHub `${{ ... }}` expressions with dummy literals, and lint them with `shellcheck`.

## 9. Remind the user to protect the previews

A preview is public to anyone with its address until the user protects it. Previews work from the first pull request and wait for nothing: one that goes out before the protection is on is short-lived, and it is not a reason to hold a pull request, a merge, or a deploy. **Reminding the user is your job.** Do it when the workflows are ready, and again in every closing message while the protection is not on. The user picks one way; `previews.md` has the clicks for each:

| | Whole account | This Worker only |
| --- | --- | --- |
| Covers | The previews of every Worker on the account, new ones included | The previews of this Worker |
| When | Any time, even before the Worker exists | Once the Worker exists, so after the first production deploy at the latest |
| Where | Compute > Workers & Pages > the **Protect all Workers** card | Compute > Workers & Pages > the Worker > **Security** (or **Access**) |

Then, in order:

1. The user turns it on, with the scope **Previews only**.
2. Check it: `npx cf zero-trust access applications list` shows an entry with the destination `all_preview_workers` or `preview_worker` (`all_workers` or `worker` when the whole site is private). Without a login, have the user read the card back to you.
3. **Prove it from outside**, without signing in, for every address the preview job printed:

   ```bash
   curl -sSI https://pr-<number>.previews.<domain>
   ```

   Protected: a `302` to `*.cloudflareaccess.com`, a `401`, or a `403`. Open: a `200`; tell the user, and look for the cause in `previews.md`. An error with no status line is not an answer: a new certificate can take some minutes, so ask again later.

Tell the user the previews are protected only after that answer, and quote it.

## 10. Roll out

Each push, merge, and re-run below needs its own yes.

1. Have the user add `CLOUDFLARE_TOKEN` (and `CLOUDFLARE_ZONE` if cache purge is enabled) as repository secrets in GitHub, and set `SITE_ORIGIN` as a repository variable if it differs from the default.
2. **Find out who owns the domain now.** Without a terminal, and so in GitHub Actions, `cf deploy` takes a hostname over from another Worker without asking. Look for it on another Worker (`npx cf workers list`, under `references.domains`), on a Pages project (`npx cf pages list`, then `npx cf pages domains list --project-name <project>` for each project), and in Worker Routes (dashboard, the domain > **Workers Routes**). Both list commands return one page of 10: run each again with `--page 2`, `--page 3`, and so on, until a page comes back empty. Routes take precedence over Custom Domains, so a conflicting Route will capture traffic ahead of the new Worker's domain binding. Tell the user what you found.
3. **Save the DNS rows** of the domain: name, type, content, proxied, and TTL. `domain-switch.md` says how.
4. Push the branch and open a pull request to verify the build and check jobs.
5. Merge into `<default-branch>` so `publish.yaml` runs the first production deploy and binds the Custom Domains configured in `cloudflare.config.ts`. A domain that already points somewhere else fails here, as explained below: follow `domain-switch.md`.
6. Confirm the production site returns expected pages and headers, hashed assets return `Cache-Control: public, max-age=31536000, immutable`, and a pull request preview returns `X-Robots-Tag: noindex` to someone who is signed in.
7. After confirming the Worker serves production traffic, open the second pull request of step 6, disable the old host (for GitHub Pages: repository Settings -> Pages), clean up any replaced DNS records or conflicting Worker Routes, and revoke legacy deploy tokens or keys.

**Two failures to expect.** Tell the user about each before it happens.

**The first production deploy**, when the domain already points at the old host:

```text
Hostname '<domain>' already has externally managed DNS records (A, CNAME, etc). Delete them first or try a different hostname. [code: 100117]
```

The site's files are uploaded, and only the domain is missing; the message says "only partially updated" and that nothing was rolled back. The old site keeps running. `cf` has no option that overrides it. What follows is a re-run of the failed job, once the user has deleted the old `A`, `AAAA`, and `CNAME` rows at that exact hostname, never `MX` or `TXT`. Three rules, with the commands in `domain-switch.md`:

- **Check the run before any row is deleted.** A re-run does not build again: it publishes the build its own run made, which GitHub keeps for one day, and it stays on that run's commit. So the run must be of the newest commit on `<default-branch>`, its build must not have expired, and its only error must be 100117. An older commit or a build that is gone: start a new run first, with a yes to `gh workflow run publish.yaml --ref <default-branch>`, and check that one. Another error: fix it first, with the rows still in place. Look for old rows at every hostname in `cloudflare.config.ts`, not only the one in the error.
- **Ask once, when the run exists.** One question shows `gh run rerun <run-id> --failed` with the real number, names the rows to delete, says until when the build can be used, and asks the user to reply "yes" once the rows are deleted. Do not ask for it before the merge: there is no run and no command to show yet.
- **Run it the moment they answer.** From the deletion until the job ends, the domain answers nothing. If the re-run fails, the user puts the saved rows back at once.

The deploy can also succeed and replace the old row without asking, so say before the merge that the domain may move at that moment.

**The preview of the pull request that makes the switch**, with a custom preview subdomain:

```text
cf previews deploy succeeded but returned no previews.<domain> address
```

This one is fine, and there is nothing to fix. `previews.<domain>` is bound by the first production deploy, and there has not been one, so deleting DNS rows does not help either. When the `Build` job passed, the red `Preview` job is no reason to hold the merge. Do not re-run it: merging closes this pull request, and its preview goes with it. Previews work from the next pull request on, once production has deployed.

## Convert a Wrangler project to `cf`

Read `wrangler-to-cf.md` before touching the project. In short: start from a clean git tree, run `cf migrate --dry-run`, ask for a yes, run `cf migrate`, resolve every TODO it leaves, return no `triggers` for a preview, compare the old and new configuration field by field, then switch the workflows, a preview, and production. Delete `wrangler.*` last, once production runs from `cf`. Keep the Worker's name: then the domain stays where it is and no DNS changes.

A yes to the migration is not a yes to a deploy. And a user who prefers Wrangler keeps it: leave their setup alone.

## When the user asks

Answer these when the question comes up. Do not open with them.

- **Is Wrangler dead?** No. Wrangler still works. `cf` is Cloudflare's new CLI, covers its whole public API, and still uses Wrangler underneath for some builds. When the open beta of `cf` ends, a final major version of Wrangler will point to `cf`, and Wrangler then gets 18 months of maintenance (`blog.cloudflare.com/cloudflare-cf-cli-launch`).
- **Workers or Pages?** They are one product in the dashboard, "Workers & Pages", and Cloudflare's documentation says to use Workers for new static and full-stack applications. Existing Pages projects keep running; nobody has to move today.
- **What will it cost?** Use *Cost in short* in step 1 and the figures in `cost.md`, for this site's kind and traffic.
- **Why not Cloudflare's own builder?** Workers Builds is a fair alternative: it builds on every push and comments on pull requests. This setup uses GitHub Actions for the reasons in step 7, and because deployments then show on GitHub; Cloudflare documents comments and check runs for its builder, not GitHub deployments. To disconnect it: the Worker > **Settings** > **Builds** > **Disconnect**.

## Red flags: stop

- Starting step 1 without having read the companion files listed for a first use, or reaching the step of a later one without having read it
- About to run a `cf`, `wrangler`, or API write, and the user's last message is not a plain yes to that exact command
- "They asked for it to be live, so…", "to save time…", "I'll mention it at the end"
- A command that deletes a DNS row, with or without a yes
- A `--force` or `--yes` you added yourself
- Looking for a login or a token on disk, or printing one
- Reaching for `wrangler`, `curl`, or a browser because `cf` refused
- Pushing, merging, or re-running a job without having found out what it starts and said what will then deploy
- `cf build` or a deploy dry run in a project with no `cloudflare.config.ts`
- Closing the work without reminding the user that the previews are unprotected, or calling them protected because they have `noindex`
- Asking the user something the repository, `dig`, or `curl` could answer
- Telling the user to delete DNS rows before the old ones are saved and the run to re-run is checked, or an `MX` or `TXT` row at all
- A `ref:` on the checkout of `preview-cleanup.yaml`, or raw `cf` output in a workflow log
- Deleting `CNAME` or `wrangler.*` in the same pull request as the switch
- Quoting a price or a limit without having checked its page

## Before you finish

- [ ] The companion files for this site were read, and the report of step 1 had every line filled in
- [ ] Every write had its own question and its own yes, before it ran
- [ ] The token went from Cloudflare to GitHub without passing through the chat, and its permissions match the tables
- [ ] The dry run passed, and the workflows were parsed and linted
- [ ] Production answers on the domain, and the old DNS rows are saved
- [ ] The user was reminded to protect the previews; once they did, an address was requested without signing in and the answer quoted to them
- [ ] Merging or closing a pull request deleted its preview, and GitHub shows its deployment as inactive (skip only if the user asked to keep old previews)
- [ ] The old host's files, its domain setting, and its tokens are cleaned up, or listed for the user
