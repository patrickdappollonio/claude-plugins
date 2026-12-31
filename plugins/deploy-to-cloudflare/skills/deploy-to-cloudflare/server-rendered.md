# Server-rendered sites

Read this file before step 4 when the site runs code on each request. It replaces the configuration of step 4 and two of the workflows of step 7. Everything else in `SKILL.md` stands.

Four things differ from a static site:

- `cf deploy` takes **no directory**. With one it fails. `cf` runs the framework's build and puts the result in `.cloudflare/output/v1/`.
- `cf build` runs the framework's own command (`astro build`, `vite build`), not the `build` script in `package.json`. Put extra steps of that script in front: `npm run prepare-data && npx cf build`.
- `_headers` does not reach a page the code renders. Set those headers in the code.
- Each visit runs code, so the free plan's limits apply: see `cost.md`.

## Which tool

| Framework | Tool | Guide |
| --- | --- | --- |
| Astro 7.5 or later | `cf`, with `@astrojs/cloudflare` 15 or later | `web-apps/astro/` |
| Astro before 7.5 | Wrangler, or `cf` after an update of Astro: see below | `web-apps/astro/` |
| Next.js 16 or later | `cf`, through vinext | `web-apps/nextjs/` |
| React Router 8 | `cf`, with `@cloudflare/vite-plugin` | `web-apps/react-router/` |
| SvelteKit | Wrangler: `cf init` refuses it | `web-apps/sveltekit/` |
| Next.js before 16, and OpenNext | Wrangler: `cf` refuses it | `web-apps/opennext/` |
| TanStack Start, Nuxt, and the rest | Decide from the guide | `web-apps/tanstack-start/`, `web-apps/more-web-frameworks/` |

The guides are under `developers.cloudflare.com/workers/framework-guides/`. Read the one for this framework before you write anything: support changes from month to month. Most of them still show Wrangler commands; `developers.cloudflare.com/cf/wrangler/reference/` gives the `cf` form of each setting.

**Astro before 7.5.** Read the installed version with `npm ls astro` before you propose a tool: the range in `package.json` can allow a newer one. `cf` stops on Astro 6 or older with `cf only supports Astro 7 or later`, and `@astrojs/cloudflare` 15, the first adapter that reads `cloudflare.config.ts`, needs Astro 7.5 (check with `npm view @astrojs/cloudflare peerDependencies`). Give the user the choice:

- **Update Astro first**, in a pull request of its own that deploys nothing, and then follow this file. From 7.0 to 7.4 it is a small update. From 6 or older it is a major upgrade that can change the site's code, and it is work of its own: `docs.astro.build/en/guides/upgrade-to/v7/`, and *Upgrading to v15* in `docs.astro.build/en/guides/integrations-guide/cloudflare/` for the adapter.
- **Stay on Wrangler**, with the adapter made for that Astro (`@astrojs/cloudflare` 14 for Astro 7.0 to 7.4, 13 for Astro 6, 12 for Astro 5; within 14, each release asks for its own minimum, so look for one that fits with `npm view @astrojs/cloudflare@14 peerDependencies.astro`), its settings in `wrangler.jsonc`, and the workflows of *A site that stays on Wrangler*. Nothing has to change in the site's code.

A static Astro site is not affected: it deploys as files, whatever its version.

**A Next.js 16 site on OpenNext.** `cf build` converts it to vinext without saying so. vinext is a different implementation of Next.js, and it is in beta. Ask the user first, with this choice: stay on OpenNext and Wrangler, or move to vinext after `npx vinext check` shows what it does not support.

Two ways to set a project up. Write the files below by hand, which needs no yes. Or run `npx cf init .` (or `npx vinext init` for Next.js), which needs one, on a clean git tree; then read the diff, pin the versions it loosened, and compare it with the files below.

## Configurations

Apply the hostname settings from step 4 to each configuration. Use today's date for `<YYYY-MM-DD>`.

### Astro

This needs Astro 7.5 or later; for an older one, see *Astro before 7.5* above. Install the adapter, version 15 or later: `npm install @astrojs/cloudflare`. Astro 7.5 needs Node.js 22.23.4 or later, more than `cf` does.

```js
// astro.config.mjs
import { defineConfig } from "astro/config";
import cloudflare from "@astrojs/cloudflare";

export default defineConfig({
  output: "server",
  adapter: cloudflare(),
});
```

```ts
// cloudflare.config.ts
import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "@astrojs/cloudflare/entrypoints/server" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "<worker-name>",
    compatibilityDate: "<YYYY-MM-DD>",
    compatibilityFlags: ["global_fetch_strictly_public"],
    entrypoint,
    env: {
      ASSETS: bindings.assets(),
    },
    observability: { enabled: true },
  },
});
```

The adapter adds storage for sessions by itself: a KV binding named `SESSION`, which Cloudflare creates at the first deploy. The token therefore needs `workers_kv_storage` (step 3). Pages that are the same for everybody can stay files, with `export const prerender = true`.

**Sessions in previews.** That storage exists for production only. The binding the adapter adds has no ID, `cf deploy` creates the namespace for it, and a preview upload leaves out a KV binding that has no ID. A page that uses sessions then fails in every preview and works in production. Search the site's `src/` for the word `session`, whatever stands before it: `Astro.session`, `context.session`, `ctx.session`, and `({ session })` in an endpoint, a middleware, or an action are all the same thing. No use of it: nothing to do. A use: give previews a namespace of their own, in three steps.

1. Create it. It changes the account, so it needs its own yes: `npx cf kv namespaces create --title <worker-name>-preview-sessions`. The answer holds its ID. The user can also create it in the dashboard, at `https://dash.cloudflare.com/?to=/:account/workers/kv/namespaces`, and read the ID to you.
2. Declare the binding yourself, with the function form of the configuration. The adapter then leaves it alone:

   ```ts
   // cloudflare.config.ts
   import { bindings, defineConfig } from "cf/config";
   import * as entrypoint from "@astrojs/cloudflare/entrypoints/server" with { type: "cf-worker" };

   export default defineConfig(({ isPreview }) => ({
     worker: {
       name: "<worker-name>",
       compatibilityDate: "<YYYY-MM-DD>",
       compatibilityFlags: ["global_fetch_strictly_public"],
       entrypoint,
       env: {
         ASSETS: bindings.assets(),
         // Without an ID, cf deploy creates the namespace; a preview upload drops a KV binding that has none.
         SESSION: isPreview ? bindings.kv({ id: "<preview-kv-id>" }) : bindings.kv(),
       },
       observability: { enabled: true },
     },
   }));
   ```

3. Have the user open, on the next preview, a page that uses a session, and tell you that it answers. All previews share that namespace: say so to the user.

### Next.js 16, through vinext

```ts
// cloudflare.config.ts
import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "<worker-name>",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "<YYYY-MM-DD>",
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      IMAGES: bindings.images(),
    },
  },
});
```

```ts
// vite.config.ts
import { defineConfig } from "vite";
import vinext from "vinext";
import { cloudflare } from "@cloudflare/vite-plugin";
import { imagesOptimizer } from "@vinext/cloudflare/images/images-optimizer";

export default defineConfig({
  plugins: [
    vinext({
      images: { optimizer: imagesOptimizer() },
    }),
    cloudflare({
      viteEnvironment: {
        name: "rsc",
        childEnvironments: ["ssr"],
      },
    }),
  ],
});
```

- The guide's `npx @vinext/cloudflare deploy` runs `cf deploy --prebuilt` inside. It is a deploy: same rule, same yes.
- Files under `/_next/static/` come out with no long-term caching. Add them to `public/_headers`, as in step 5.
- A site with pages that refresh on a timer (ISR, `revalidate`) needs a cache set up through other options of `vinext init`. Read the guide.

### React Router 8

```ts
// cloudflare.config.ts
import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "<worker-name>",
    compatibilityDate: "<YYYY-MM-DD>",
    entrypoint: "./workers/app.ts",
    observability: { enabled: true },
  },
});
```

```ts
// vite.config.ts
import { reactRouter } from "@react-router/dev/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [reactRouter(), cloudflare({ viteEnvironment: { name: "ssr" } })],
});
```

`workers/app.ts` is the file that receives each request; the guide has it. If `cf init` wrote the setup, check `tsconfig.json`: `"jsx"` must be `"react-jsx"`, not `"preserve"`.

## Headers, set in the code

Cloudflare sets `noindex` on its `workers.dev` Preview URLs. If the user chooses a custom preview hostname, set `noindex` on dynamic preview pages in the framework's middleware. For example, for previews under `previews.example.com` in Astro:

```ts
// src/middleware.ts
import { defineMiddleware } from "astro:middleware";

export const onRequest = defineMiddleware(async ({ url }, next) => {
  const response = await next();
  if (!url.hostname.endsWith(".previews.example.com")) return response;
  const marked = new Response(response.body, response);
  marked.headers.set("X-Robots-Tag", "noindex");
  return marked;
});
```

Use the same middleware for any other headers the old host set on dynamic pages. Keep `public/_headers` for files, including any custom preview host rule. Astro and SvelteKit add the caching rule for their own hashed files.

## Previews and data

**A preview that is bound to the production database writes to the production database.** The same `id` means the same data. Give previews their own:

```ts
import { bindings, defineConfig, triggers } from "cf/config";

export default defineConfig(({ isPreview }) => ({
  worker: {
    name: "<worker-name>",
    compatibilityDate: "<YYYY-MM-DD>",
    entrypoint: "./workers/app.ts",
    env: {
      APP_ENV: bindings.text(isPreview ? "preview" : "production"),
      DB: bindings.d1({ id: isPreview ? "<preview-database-id>" : "<production-database-id>" }),
      SESSION: bindings.kv({ id: isPreview ? "<preview-kv-id>" : "<production-kv-id>" }),
      UPLOADS: bindings.r2({ name: isPreview ? "<preview-bucket>" : "<production-bucket>" }),
      API_KEY: bindings.secret(),
    },
    // A preview upload stops at any trigger, and none of them runs in a preview.
    triggers: isPreview ? [] : [triggers.scheduled({ schedule: "0 3 * * *" })],
  },
}));
```

- Creating a database, a KV namespace, or a bucket changes the account. Each one needs its own yes, the preview's empty one too.
- All previews share the preview database. Say so to the user.
- A Durable Object bound by name (`bindings.durableObject({ worker, exportName })`) is the production one, even in a preview. Reach it through `ctx.exports` in the code and each preview gets its own.
- A message that a preview sends to a production queue, and a call it makes to another Worker, reach production. Give previews a queue of their own. Scheduled jobs and queue consumers do not run in a preview. See `developers.cloudflare.com/workers/previews/resources/`.
- **A configuration with `triggers` cannot be uploaded as a preview.** Scheduled jobs (`triggers.scheduled`), routes (`triggers.fetch`), queue consumers (`triggers.queue`), and the other triggers all count, and the preview job stops with ``Preview uploads from Build Output don't support the `triggers` field.`` Return an empty list for a preview, as the last line of the example does. Production keeps its triggers, and `domains` is not a trigger: leave it as it is.

**Secrets.** Declare each one as `bindings.secret()`. The first deploy of a new Worker stops when a declared secret has no value, with `The following required secrets have not been set`, so the deploy has to bring the values along. The user stores each value as a GitHub secret, a test value for previews and the real one for production. The deploy step writes them to a file that is gone when the job ends, and passes it with `--secrets-file`:

```yaml
- name: Deploy to Cloudflare
  run: |
    set -o pipefail
    # cf names the account ID in API errors; it and email addresses stay out of a log anyone can read.
    redact() { sed -E -e 's/[0-9a-f]{32}/[hidden]/g' -e 's/[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}/[hidden]/g'; }
    secrets_file="$RUNNER_TEMP/secrets.json"
    jq -n '{API_KEY: env.API_KEY}' > "$secrets_file"
    npx cf deploy --prebuilt --secrets-file "$secrets_file" 2>&1 | redact
  env:
    API_KEY: ${{ secrets.API_KEY }}
    CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_TOKEN }}
    CF_SEND_TELEMETRY: "false"
```

In the preview step, write the file the same way from a secret such as `PREVIEW_API_KEY`, and add `--secrets-file "$secrets_file"` to `npx cf previews deploy`.

## Workflows

`preview-cleanup.yaml` is the one in `github-actions.md`, unchanged, and so are the notes there on versions, Node.js, logs, and placeholders. The other two follow. The differences: production uploads what `cf build` wrote and deploys it with `--prebuilt`; a preview is built again in its own job, because a preview build has its own settings and a production build cannot be used for it.

### Production deploy (`.github/workflows/publish.yaml`)

```yaml
name: Publish to Cloudflare

on:
  push:
    branches:
      - <default-branch>

  # A manual run deploys the newest commit; a re-run of an older run deploys that run's commit.
  workflow_dispatch:

# Deploys run one at a time: a newer run waits for the one in progress.
concurrency:
  group: production
  cancel-in-progress: false

jobs:
  build:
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

      - name: Check site
        run: npm run check

      - name: Build site
        run: npx cf build
        env:
          CF_SEND_TELEMETRY: "false"
          SITE_ORIGIN: ${{ vars.SITE_ORIGIN }}

      - name: Upload build
        uses: actions/upload-artifact@v7
        with:
          name: build
          path: .cloudflare/output
          # .cloudflare is a hidden directory, which the action skips by default.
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
      url: ${{ vars.PRODUCTION_URL }}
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

      - name: Download build
        uses: actions/download-artifact@v8
        with:
          name: build
          path: .cloudflare/output

      - name: Deploy to Cloudflare
        run: |
          set -o pipefail
          # cf names the account ID in API errors; it and email addresses stay out of a log anyone can read.
          redact() { sed -E -e 's/[0-9a-f]{32}/[hidden]/g' -e 's/[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}/[hidden]/g'; }
          npx cf deploy --prebuilt 2>&1 | redact
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_TOKEN }}
          CF_SEND_TELEMETRY: "false"
```

### Pull request check and preview (`.github/workflows/check.yaml`)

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

      - name: Check site
        run: npm run check

      - name: Build and validate
        run: npx cf deploy --dry-run
        env:
          CF_SEND_TELEMETRY: "false"

  preview:
    name: Preview
    needs: build
    # The opener identifies Dependabot; the actor can be anyone who pushes to its branch.
    if: ${{ github.event.pull_request.head.repo.full_name == github.repository && github.event.pull_request.user.login != 'dependabot[bot]' }}
    runs-on: ubuntu-latest
    permissions:
      contents: read
      pull-requests: write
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

      - name: Build and deploy preview
        id: preview
        run: |
          set -o pipefail
          # cf names the account ID in API errors; it and email addresses stay out of a log anyone can read.
          redact() { sed -E -e 's/[0-9a-f]{32}/[hidden]/g' -e 's/[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}/[hidden]/g'; }
          status=0
          output="$(npx cf previews deploy --preview-name "pr-${{ github.event.pull_request.number }}" 2>"$RUNNER_TEMP/cf.log")" || status=$?
          redact < "$RUNNER_TEMP/cf.log"
          if [ "$status" -ne 0 ]; then
            printf '%s\n' "$output" | redact
            exit "$status"
          fi
          # Addresses only: anyone can read the logs of a public repository.
          printf '%s' "$output" | jq -r '.preview_urls[]?, .deployment_urls[]?'
          url="$(printf '%s' "$output" | jq -r '
            "[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?" as $label |
            first(.preview_urls[]? | strings |
              select(test("\\Ahttps://\($label)(?:[.]\($label))+(?:[/?#][^[:space:][:cntrl:]]*)?\\z"))
            ) // empty')"
          if [ -z "$url" ]; then
            echo "::error::cf previews deploy succeeded but returned no usable named preview URL"
            exit 1
          fi
          echo "url=$url" >> "$GITHUB_OUTPUT"
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_TOKEN }}
          CF_SEND_TELEMETRY: "false"

      - name: Comment preview address
        run: |
          set -o pipefail
          marker='<!-- deploy-to-cloudflare:preview -->'
          commit="$(git rev-parse --short HEAD)"
          body="$(printf "%s\n🚀 **Preview is ready!**\n\n[Open the Cloudflare preview](<%s>) · Built from \`%s\`\n" "$marker" "$PREVIEW_URL" "$commit")"
          comments="repos/$GITHUB_REPOSITORY/issues/$PR_NUMBER/comments"
          comment_id="$(gh api --method GET --paginate "$comments" |
            jq -sr --arg marker "$marker" '
              [.[][] | select(.user.login == "github-actions[bot]" and (.body | startswith($marker + "\n"))) | .id]
              | last // empty
            ')"
          if [ -n "$comment_id" ]; then
            gh api --method PATCH "repos/$GITHUB_REPOSITORY/issues/comments/$comment_id" -f body="$body" --silent
          else
            gh api --method POST "$comments" -f body="$body" --silent
          fi
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
          PR_NUMBER: ${{ github.event.pull_request.number }}
          PREVIEW_URL: ${{ steps.preview.outputs.url }}
```

Both hostname options use the same URL selection as `github-actions.md`.

Commit `cloudflare.config.ts` together with the workflows. Without it, `cf deploy --dry-run` succeeds without having built anything, and `cf build` edits the files on GitHub's machine.

### A site that stays on Wrangler

Keep the shape of the workflows, the `if:` conditions, the `Production` environment and its link, and the preview comment step. Its settings stay in `wrangler.jsonc`. For a launch or move to a new Worker, set `workers_dev` and `preview_urls` to `true` and leave out Custom Domain routes until step 10. Preserve an established Worker's existing routes and URL settings. Change the commands:

| `cf` | Wrangler |
| --- | --- |
| `npx cf deploy --dry-run` | `npm run build && npx wrangler deploy --dry-run` |
| `npx cf build`, then `npx cf deploy --prebuilt` in the deploy job | `npm run build && npx wrangler deploy`, both in the deploy job, without the upload and download steps |
| `npx cf previews deploy --preview-name "pr-…"` | `npm run build`, then `npx wrangler preview --name "pr-…" --json`. Read and log `.preview.urls[]?` for the named preview links. Select the first usable named URL in the order Wrangler returns and pass it to the same comment step. |
| `npx cf previews delete "$name" --worker <worker-name> --force` | `npx wrangler preview delete --name "$name" --skip-confirmation` |

- Put `npm run build` in a step of its own before the preview step, so its messages do not end up in the JSON that `jq` reads.
- Keep the `redact` lines around every Wrangler command that has the token: Wrangler names the account ID in its API errors too.
- OpenNext builds and deploys with its own commands, `npx opennextjs-cloudflare build` and `npx opennextjs-cloudflare deploy`.
- Previews need Wrangler 4.135.0 or later, a `previews` block in `wrangler.jsonc` for their variables and storage, and, for a custom subdomain, a route with `"custom_domain": true, "previews_enabled": true, "enabled": false`.
- The cleanup job reads `cf`'s message for a preview that does not exist. Wrangler's can read differently: look at the first real one before you match it.

Commands: `developers.cloudflare.com/workers/previews/examples/`.
