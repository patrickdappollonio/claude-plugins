# GitHub Actions workflows

Read this file on first use in a session, and again at step 7. It holds the three workflows of a static site. A server-rendered site takes `publish.yaml` and `check.yaml` from `server-rendered.md`, and `preview-cleanup.yaml` from here.

Replace `<default-branch>`, `<build-dir>`, `<domain>`, `<escaped-domain>` (dots escaped for regex, such as `example\\.com`), and `<worker-name>`. Adjust the check and build commands to match `package.json`, and the install command and `cache:` value to the package manager (`pnpm install --frozen-lockfile`, `yarn install --immutable`).

**Node.js version.** `cf` 1.4.0 needs 22.19.0, and Astro 7.5 needs 22.23.4. `22.x` accepts any version 22 already on GitHub's machine, which can be older than the site needs. When the framework asks for more than `cf` does, write its minimum as a range, such as `node-version: ">=22.23.4 <23"`.

**Action versions.** The major versions below are current as of `cf` 1.4.0. Look at the releases page of each action before you copy them, and keep a newer one the repository already uses.

**Logs.** Every step that calls `cf` with the token sends its output through `redact`, a `sed` filter that replaces each 32-character hexadecimal ID (the account ID is one) and each email address with `[hidden]`. Error codes and messages pass unchanged, so a failed run can still be diagnosed. Keep the filter in every version of these workflows, and add it to any step you write that calls `cf` or Wrangler with the token.

## Production deploy (`.github/workflows/publish.yaml`)

Keep the `environment:` block on the `deploy` job so GitHub records a deployment only when that job runs (skipping records on `[deploy-skip]` commits). Keep `workflow_dispatch:`, which the domain switch needs to deploy the newest commit when the last run is too old to re-run (`domain-switch.md`). Remove the `schedule:` block if weekly rebuilds are unnecessary, remove the `Cache Astro image assets` step for non-Astro sites, and remove the `Clear Cloudflare cache` step if cache purging was skipped.

```yaml
name: Publish to Cloudflare

on:
  push:
    branches:
      - <default-branch>

  # Weekly build refreshes time-sensitive metadata and keeps caches warm.
  schedule:
    - cron: "0 0 * * 0"

  # A manual run deploys the newest commit; a re-run of an older run deploys that run's commit.
  workflow_dispatch:

# Deploys run one at a time: a newer run waits for the one in progress.
concurrency:
  group: production
  cancel-in-progress: false

jobs:
  build:
    permissions:
      contents: read
    runs-on: ubuntu-latest
    steps:
      - name: Check out
        uses: actions/checkout@v7

      - name: Setup NodeJS
        uses: actions/setup-node@v7
        with:
          node-version: "22.x"
          cache: npm

      - name: Install dependencies
        run: npm ci

      # Optional: remove for non-Astro sites.
      - name: Cache Astro image assets
        uses: actions/cache@v6
        with:
          path: node_modules/.astro
          key: ${{ runner.os }}-astro-assets-${{ hashFiles('src/assets/**') }}
          restore-keys: |
            ${{ runner.os }}-astro-assets-

      - name: Check site
        run: npm run check

      - name: Build site
        run: npm run build
        env:
          # Canonical, Open Graph, JSON-LD, and sitemap URLs for the published site.
          SITE_ORIGIN: ${{ vars.SITE_ORIGIN || 'https://<domain>' }}

      - name: Upload site
        uses: actions/upload-artifact@v7
        with:
          name: dist
          path: <build-dir>
          include-hidden-files: true
          retention-days: 1

  # A job that declares an environment records a deployment only when it runs.
  deploy:
    needs: build
    if: ${{ !contains(github.event.head_commit.message, '[deploy-skip]') }}
    runs-on: ubuntu-latest
    permissions:
      contents: read
    environment:
      name: Production
      url: https://<domain>
    steps:
      - name: Check out
        uses: actions/checkout@v7

      - name: Setup NodeJS
        uses: actions/setup-node@v7
        with:
          node-version: "22.x"
          cache: npm

      - name: Install dependencies
        run: npm ci

      - name: Download site
        uses: actions/download-artifact@v8
        with:
          name: dist
          path: <build-dir>

      - name: Deploy to Cloudflare
        run: |
          set -o pipefail
          # cf names the account ID in API errors; it and email addresses stay out of a log anyone can read.
          redact() { sed -E -e 's/[0-9a-f]{32}/[hidden]/g' -e 's/[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}/[hidden]/g'; }
          npx cf deploy <build-dir> 2>&1 | redact
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_TOKEN }}
          CF_SEND_TELEMETRY: "false"

      # Optional: requires CLOUDFLARE_ZONE repository secret.
      - name: Clear Cloudflare cache
        uses: docker://patrickdappollonio/cloudflare-cache-purger:v1.0.0
        with:
          token: ${{ secrets.CLOUDFLARE_TOKEN }}
          zone: ${{ secrets.CLOUDFLARE_ZONE }}
```

`include-hidden-files: true` preserves dotfiles such as `.well-known/` in the build artifact.

`SITE_ORIGIN` only works when the site's configuration reads it, for example `site: process.env.SITE_ORIGIN` in `astro.config.mjs`. Use the framework's own setting if it has one, and drop the variable if nothing reads it.

## Pull request check and preview (`.github/workflows/check.yaml`)

This workflow shares the `preview-${{ github.event.pull_request.number }}` concurrency group with `preview-cleanup.yaml`. `cancel-in-progress: true` cancels superseded uploads on new pushes. The `if:` guard checks `head.repo.full_name` to block forks and checks `user.login` because the PR opener identifies Dependabot even when someone else pushes to its branch. It also checks `PREVIEWS_LOCKED`, a repository variable that nobody sets until the previews are locked: until then the `preview` job shows as skipped, and nothing goes out.

```yaml
name: Check

on:
  pull_request:

# Same group as preview-cleanup.yaml: a close waits for an upload in progress.
concurrency:
  group: preview-${{ github.event.pull_request.number }}
  cancel-in-progress: true

jobs:
  build:
    name: Build
    runs-on: ubuntu-latest
    permissions:
      contents: read
    steps:
      - name: Check out
        uses: actions/checkout@v7

      - name: Setup NodeJS
        uses: actions/setup-node@v7
        with:
          node-version: "22.x"
          cache: npm

      - name: Install dependencies
        run: npm ci

      # Optional: remove for non-Astro sites.
      - name: Cache Astro image assets
        uses: actions/cache@v6
        with:
          path: node_modules/.astro
          key: ${{ runner.os }}-astro-assets-${{ hashFiles('src/assets/**') }}
          restore-keys: |
            ${{ runner.os }}-astro-assets-

      - name: Check site
        run: npm run check

      - name: Build site
        run: npm run build

      - name: Upload site
        uses: actions/upload-artifact@v7
        with:
          name: dist
          path: <build-dir>
          include-hidden-files: true
          retention-days: 1

  preview:
    name: Preview
    needs: build
    # The opener identifies Dependabot; the actor can be anyone who pushes to its branch.
    if: ${{ vars.PREVIEWS_LOCKED == 'true' && github.event.pull_request.head.repo.full_name == github.repository && github.event.pull_request.user.login != 'dependabot[bot]' }}
    runs-on: ubuntu-latest
    permissions:
      contents: read
      pull-requests: write
    environment:
      name: Preview
      url: ${{ steps.preview.outputs.url }}
    steps:
      - name: Check out
        uses: actions/checkout@v7

      - name: Setup NodeJS
        uses: actions/setup-node@v7
        with:
          node-version: "22.x"
          cache: npm

      - name: Install dependencies
        run: npm ci

      - name: Download site
        uses: actions/download-artifact@v8
        with:
          name: dist
          path: <build-dir>

      - name: Create or update preview
        id: preview
        run: |
          set -o pipefail
          # cf names the account ID in API errors; it and email addresses stay out of a log anyone can read.
          redact() { sed -E -e 's/[0-9a-f]{32}/[hidden]/g' -e 's/[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}/[hidden]/g'; }
          status=0
          output="$(npx cf previews deploy <build-dir> --preview-name "pr-${{ github.event.pull_request.number }}" 2>"$RUNNER_TEMP/cf.log")" || status=$?
          redact < "$RUNNER_TEMP/cf.log"
          if [ "$status" -ne 0 ]; then
            printf '%s\n' "$output" | redact
            exit "$status"
          fi
          # Addresses only: anyone can read the logs of a public repository.
          printf '%s' "$output" | jq -r '.preview_urls[]?, .deployment_urls[]?'
          url="$(printf '%s' "$output" | jq -r '[.preview_urls[]? | select(test("^https://[^/]+\\.previews\\.<escaped-domain>(/|$)"))][0] // empty')"
          if [ -z "$url" ]; then
            echo "::error::cf previews deploy succeeded but returned no previews.<domain> address"
            exit 1
          fi
          echo "url=$url" >> "$GITHUB_OUTPUT"
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_TOKEN }}
          CF_SEND_TELEMETRY: "false"

      - name: Comment preview address
        run: |
          gh pr comment "${{ github.event.pull_request.number }}" --edit-last --create-if-none --body "Preview: $PREVIEW_URL"
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
          PREVIEW_URL: ${{ steps.preview.outputs.url }}
```

If the site uses built-in `workers.dev` previews instead of a custom preview subdomain, change the `jq` filter regex to match `^https://[^/]+\\.workers\\.dev(/|$)` and update the `::error::` message to match.

## Preview cleanup (`.github/workflows/preview-cleanup.yaml`)

`cancel-in-progress: false` queues deletion behind any in-progress upload in the shared concurrency group. `--worker <worker-name>` is required on `cf previews delete`. The error handler treats a delete as already clean when output contains both `[10025]` (missing preview) and the `404 Not Found` line for this exact DELETE endpoint, and exits `1` on every other failure. `--force` belongs here: nobody can answer a question inside a job, and the command names the one preview of the pull request that closed.

GitHub does not know that the preview is gone, so the last step tells it: every `Preview` deployment of the pull request's branch is set to `inactive`. The previews of other pull requests keep their state.

The trigger is `pull_request_target`, not `pull_request`. GitHub starts no `pull_request` workflow while a pull request has a merge conflict, so on that event a pull request closed with a conflict would keep its preview and its active deployment, and nothing would say so. `pull_request_target` runs in that case too (`docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows`). It runs the workflow file and the code of the default branch, with the repository's secrets, also for a pull request from a fork. That is safe here for two reasons, and both stay: the `if:` skips forks, and the checkout has no `ref:`, so `npm ci` and `cf` come from the default branch. **Never check out, install, or build the pull request's code in this job.** Because the file that runs is the one on the default branch, the cleanup starts to work once the workflows are merged, and a change to it takes effect after its own merge.

```yaml
name: Delete preview

on:
  # pull_request_target also runs for a pull request with a merge conflict; pull_request does not.
  pull_request_target:
    types: [closed]

# Same group as check.yaml: this run waits for an upload in progress instead of overlapping it.
concurrency:
  group: preview-${{ github.event.pull_request.number }}
  cancel-in-progress: false

jobs:
  delete:
    # The opener identifies Dependabot; on a close the actor is whoever closed or merged it.
    if: ${{ vars.PREVIEWS_LOCKED == 'true' && github.event.pull_request.head.repo.full_name == github.repository && github.event.pull_request.user.login != 'dependabot[bot]' }}
    runs-on: ubuntu-latest
    permissions:
      contents: read
      deployments: write
    steps:
      # Deliberately no ref: this checks out the default branch, so no pull request code runs in the job that holds the token.
      - name: Check out
        uses: actions/checkout@v7

      - name: Setup NodeJS
        uses: actions/setup-node@v7
        with:
          node-version: "22.x"
          cache: npm

      - name: Install dependencies
        run: npm ci

      - name: Delete preview
        run: |
          # cf names the account ID in API errors; it and email addresses stay out of a log anyone can read.
          redact() { sed -E -e 's/[0-9a-f]{32}/[hidden]/g' -e 's/[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}/[hidden]/g'; }
          name="pr-${{ github.event.pull_request.number }}"
          if output="$(npx cf previews delete "$name" --worker <worker-name> --force 2>&1)"; then
            printf '%s\n' "$output" | redact
            exit 0
          fi
          printf '%s\n' "$output" | redact
          # 10025 is the API code for a missing preview; the 404 line ties the error to this DELETE.
          if printf '%s\n' "$output" | grep -qF '[10025]' &&
            printf '%s\n' "$output" | grep -qE "404 Not Found · HTTP /accounts/[^/]+/workers/workers/<worker-name>/previews/$name\$"; then
            echo "Preview does not exist; nothing to delete."
            exit 0
          fi
          exit 1
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_TOKEN }}
          CF_SEND_TELEMETRY: "false"

      - name: Mark the preview deployments inactive
        run: |
          set -o pipefail
          gh api --paginate --method GET "repos/$GITHUB_REPOSITORY/deployments" \
            -f environment=Preview -f ref="$HEAD_REF" --jq '.[].id' |
            while read -r id; do
              gh api --method POST "repos/$GITHUB_REPOSITORY/deployments/$id/statuses" -f state=inactive --silent
            done
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
          # A branch name can hold shell syntax, so it reaches the script as a variable.
          HEAD_REF: ${{ github.event.pull_request.head.ref }}
```

While `PREVIEWS_LOCKED` is anything but `true`, this job is skipped too. If the variable is ever turned off with pull requests open, list their previews for the user and ask about deleting each one.

## What GitHub shows

- The repository's front page lists **Deployments** in the right column: `Production` with the domain, and `Preview` with the addresses. A pull request shows its own preview deployment in its timeline.
- A closed pull request's preview shows as inactive once the cleanup job ran.
- To check from a terminal: `gh api "repos/<owner>/<repo>/deployments?environment=Preview&ref=<branch>" --jq '.[].id'`, then `gh api repos/<owner>/<repo>/deployments/<id>/statuses --jq '.[0].state'`.

The API is documented at `docs.github.com/en/rest/deployments/statuses`.
