# Converting a Wrangler project to `cf`

Read this file before step 2 when the repository has `wrangler.jsonc`, `wrangler.json`, or `wrangler.toml`.

First decide whether to convert at all:

- The user asked for something else, and Wrangler works: leave it. Nothing breaks today.
- The user prefers Wrangler: leave it.
- The framework stays on Wrangler (SvelteKit, OpenNext): leave it, and say why.
- The file has `pages_build_output_dir`: it is a Cloudflare Pages project. Read `other-hosts.md` instead.

Documentation: `developers.cloudflare.com/cf/wrangler/migrate/` for the steps, `developers.cloudflare.com/cf/wrangler/reference/` for each setting, `developers.cloudflare.com/cf/ci/` for the workflows.

## 1. Look, without changing anything

1. `git status` must be clean, untracked files included. `cf migrate` refuses otherwise. Have the user commit or set aside their changes; do not use its `--force`.
2. Install the project's packages. A project without `@cloudflare/vite-plugin` needs a current `wrangler` in it: `cf` still uses Wrangler to build it.
3. Write down what is live, from the configuration file and, when signed in, from `npx cf workers get <worker-name>`: name, domains, routes, bindings with their IDs, scheduled jobs, compatibility date and flags, and the **names** of the secrets (`npx cf workers secrets list --worker <worker-name>`; it never shows the values).
4. Preview the conversion:

   ```bash
   npx cf migrate --dry-run
   ```

   It exits with `1` when it lists `[required]` items. That is normal. It is the list of what you will finish by hand.

Show the user the list, in plain words, and what each item means for their site.

## 2. Convert

Ask for a yes to `npx cf migrate`, in the shape of the hard rule. It writes `cloudflare.config.ts`, sometimes `wrangler.config.ts` and the framework's configuration, and adds `cf` to `package.json`. It leaves `wrangler.*` and the source code alone, and it deploys nothing. Undo: `git checkout .` and delete the new files.

Then:

1. Resolve every `TODO(@cloudflare)` comment in `cloudflare.config.ts`. Delete the comments, and the `throw` at the top last: while it is there, no build runs.
2. Pin the version of `cf` in `package.json`.
3. Change the `package.json` scripts: `wrangler dev` to `cf dev`, `wrangler deploy` to `cf deploy`, `--env <name>` to `--mode <name>`. `cf build` does not run the project's `build` script, so chain its extra steps in front.
4. Add `.cloudflare/` to `.gitignore`, and `"type": "module"` to `package.json` if nothing in the project depends on its absence.

### Durable Objects: get the storage right

A Durable Object holds live data. `cf migrate` does not convert its history, and its hint suggests `"sqlite"` for every class. Read the old `migrations` instead, and add one entry under `exports` for each class that exists **today**:

| Created in `migrations` with | Write |
| --- | --- |
| `new_sqlite_classes` | `exports.durableObject({ storage: "sqlite" })` |
| `new_classes` | `exports.durableObject({ storage: "legacy-kv" })` |

```ts
import { defineConfig, exports } from "cf/config";

export default defineConfig({
  worker: {
    name: "<worker-name>",
    compatibilityDate: "<date from the old file>",
    entrypoint: "src/index.ts",
    exports: {
      ChatRoom: exports.durableObject({ storage: "legacy-kv" }),
    },
  },
});
```

- A class that was renamed: use its name of today, and the storage from the entry that first created it.
- A class that was deleted: leave it out. Do not copy old renames or deletions.
- The history does not say how a class was created: ask the user. Do not guess.

### Triggers: none for a preview

`cf migrate` writes scheduled jobs, routes, and queue consumers as `triggers`. A configuration that has any cannot be uploaded as a preview: the preview job of every pull request stops with ``Preview uploads from Build Output don't support the `triggers` field.`` None of them runs in a preview anyway. So make the configuration a function of `isPreview`, and give a preview an empty list:

```ts
import { defineConfig, triggers } from "cf/config";

export default defineConfig(({ isPreview }) => ({
  worker: {
    name: "<worker-name>",
    compatibilityDate: "<date from the old file>",
    entrypoint: "src/index.ts",
    // A preview upload stops at any trigger, and none of them runs in a preview.
    triggers: isPreview ? [] : [triggers.scheduled({ schedule: "0 3 * * *" })],
  },
}));
```

When the old file had a `previews` block, `cf migrate` has already written an `if (ctx.isPreview)` branch: check that the configuration it returns there has no `triggers`. Production keeps every trigger the old file had, and `domains` is not a trigger.

### Environments

Each `env.<name>` block becomes a `case` in a `switch (ctx.mode)`, and each case is complete: nothing is inherited from the top. Compare the name of the Worker in every case with the old one (`<name>-<environment>` when the block had none). In a Vite project, a `case` called `production` or `development` has to be renamed, because those are the default modes: without `--mode`, the wrong one would be used.

## 3. Compare the old and the new

Before anything is deployed, put both side by side and account for each line. Show the user every difference:

- the Worker's name, in every environment
- domains and routes, and whether `workers.dev` and preview addresses are on
- every binding, with the same ID or name
- scheduled jobs, routes, and queue consumers: all of them for production, none for a preview
- compatibility date and flags: keep the old ones. A new date changes how the code runs
- secrets: each name declared as `bindings.secret()`. The values stay on the Worker
- Durable Object classes and their storage

A binding with a missing ID does not fail by itself: `cf deploy` creates a new, empty database in its place. Add `--no-provision` to the deploy command of a converted project, and it stops instead.

Then build, and validate the build:

```bash
npx cf build
npx cf deploy --prebuilt --dry-run
```

`npx cf dev` runs the site locally. Try the pages that use the storage.

## 4. Switch over

Keep the Worker's name. The deploy is then a new version of the same Worker: the domain, the secrets, and the data stay where they are, and there is no DNS step.

1. Change the workflows to `cf`: step 7 of `SKILL.md`, in the server-rendered form when the Worker has an `entrypoint`. A `cloudflare.config.ts` that is not committed makes `cf deploy` stop in GitHub Actions.
2. If the project deploys through Cloudflare's own builder, its deploy command still says `wrangler deploy`. The user disconnects it, or both will deploy.
3. Open the preview link in the pull request comment, and remind the user to protect the previews (step 9).
4. Merge, with a yes to what the merge does: production is deployed by `cf` for the first time. The way back is the older version in the dashboard, except after a change to Durable Object classes: Cloudflare refuses a rollback across one. Say so before the merge.
5. Once production runs from `cf`, delete `wrangler.jsonc` (or `.json`, `.toml`) and the `wrangler` scripts in a pull request of its own. Keep the `wrangler` package, and `wrangler.config.ts`, if `cf` still builds with it.
