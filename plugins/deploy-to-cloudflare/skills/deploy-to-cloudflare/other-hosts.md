# Moving from Cloudflare Pages, Netlify, Vercel, or a server

Read this file before step 2 when the site is on one of these. GitHub Pages is covered in `SKILL.md`, steps 6 and 10.

The rule for each of them: find what the old host does that is not in the build output, and give every item a new home before the switch. Show the user that list. The old host stays on until the new one has served the domain for some days.

| Look for | Its new home |
| --- | --- |
| Build command and output directory | The workflows (step 7) |
| Redirects and headers | `public/_redirects` and `public/_headers`, for files. In the site's code when a server renders the page |
| Functions and middleware | The site's own framework, or a Worker file as the `entrypoint` |
| Environment variables used while building | GitHub: repository Settings -> Secrets and variables -> Actions, passed to the build step |
| Secrets used while running | GitHub secrets, entered by the user and passed on at each deploy: *Secrets* in `server-rendered.md` |
| Forms, login, analytics, image resizing, scheduled jobs | A service or Cloudflare product for each. Ask the user which of them they still use |

`_redirects` takes the form both Cloudflare Pages and Netlify use, with limits: `developers.cloudflare.com/workers/static-assets/redirects/`.

## Cloudflare Pages

Pages and Workers are one product in the dashboard, **Workers & Pages**, and a Pages project keeps running. Tell the user that this move is a choice. Its reason: Cloudflare recommends Workers for new sites, and newer features come to Workers.

Guide: `developers.cloudflare.com/workers/static-assets/migration-guides/migrate-from-pages/`. It shows Wrangler's settings; `developers.cloudflare.com/cf/wrangler/reference/` gives the `cf` form.

| Pages | Workers with `cf` |
| --- | --- |
| `pages_build_output_dir`, or the output directory in the dashboard | The directory given to `cf deploy <build-dir>`, or `assetsDirectory` in `wrangler.config.ts` when the project has a `functions/` folder. Leave the setting in the old file until the switch is done: without it, Pages stops reading its variables and storage from that file, and the old site can lose them at its next build |
| A `404.html` or single-page app that Pages recognized by itself | `assets.notFoundHandling`: `"404-page"` or `"single-page-application"`. Workers does not guess |
| `functions/` | One Worker file, compiled from the folder and used as the `entrypoint`. The site then has server code: follow *A project with a `functions/` folder* below, and read `server-rendered.md` |
| `_worker.js` | The `entrypoint`, moved out of the output directory so it is not served as a file. Then the steps of *A project with a `functions/` folder* below, without the compile |
| `_routes.json` and `_middleware` | `assets.runWorkerFirst`, with the paths whose code must run before the files. `/api/*` does not match `/api` there: list both |
| Variables and storage of the project | `env` in `cloudflare.config.ts`, for production and for previews |
| `_headers` and `_redirects` | The same files, unchanged |
| `<project>.pages.dev` | Stays with the Pages project. If people use that address, say it does not come along |

`runWorkerFirst` does not limit the code to those paths: a request that matches no file still reaches it. When `_routes.json` kept the code away from some paths, check the path in the code too.

### A project with a `functions/` folder

The folder becomes one Worker file, and the site becomes a Worker with code and files. `cf deploy` then takes no directory: with an `entrypoint` in the configuration, `cf deploy <build-dir>` stops with `Omit the directory so cf can build and include its server-side code`. Wrangler compiles the folder, and `cf` builds the Worker through Wrangler.

1. **Packages.** `npm install --save-dev --save-exact cf wrangler`. `cf` needs `wrangler` 4.163.0 or later in `package.json` for this kind of project. Without it, `cf build` stops with `No Cloudflare dev server is installed`.
2. **Compile the folder**, into a directory outside `<build-dir>`, so that the code is never served as a file:

   ```bash
   npx wrangler pages functions build --outdir=./functions-build/ --compatibility-date="<date of the Pages project>" --compatibility-flags="<flag of the Pages project>"
   ```

   It writes `functions-build/index.js`. This command does not read the project's settings, so give it the date and the flags of the Pages project (step 3 says where they are), with `--compatibility-flags` once for each flag and left out when there is none. Without `nodejs_compat`, code that needs Node.js does not compile. It needs no login and uploads nothing. Add `functions-build/` to `.gitignore`.
3. **Configuration.** Two files at the repository root. Take `compatibilityDate` and `compatibilityFlags` from the Pages project, in its `wrangler.toml` or in its settings in the dashboard, and not today's date: a new date changes how the code runs.

   ```ts
   // cloudflare.config.ts
   import { bindings, defineConfig } from "cf/config";

   export default defineConfig({
     worker: {
       name: "<worker-name>",
       compatibilityDate: "<date of the Pages project>",
       entrypoint: "./functions-build/index.js",
       assets: {
         htmlHandling: "auto-trailing-slash",
         notFoundHandling: "404-page",
       },
       env: {
         ASSETS: bindings.assets(),
       },
     },
   });
   ```

   ```ts
   // wrangler.config.ts
   import { defineWranglerConfig } from "wrangler/experimental-config";

   export default defineWranglerConfig({
     assetsDirectory: "./<build-dir>",
   });
   ```

   Apply the hostname settings from step 4, add the project's variables and storage under `env`, and set `assets.runWorkerFirst` as the table says.
4. **Check it** before any workflow exists. Run the site's build, then the compile, then `CF_SEND_TELEMETRY=false npx cf deploy --dry-run`. Afterward `.cloudflare/output/v1/workers/default/` must hold `worker.config.json` and an `assets` folder with the site's files.
5. **Workflows.** Take `publish.yaml` and `check.yaml` from `server-rendered.md`. Here `cf` runs neither the site's build nor the compile, so add this step in three places: before the step that runs `npx cf build`, before the one that runs `npx cf deploy --dry-run`, and before the one that runs `npx cf previews deploy`. Leave out its first line when the site has no build. The site is built in this step, so the variables its build reads go here: `SITE_ORIGIN` in `publish.yaml`, copied from the `npx cf build` step, and every build variable of the old Pages project in all three places.

   ```yaml
   - name: Build site and compile functions
     run: |
       npm run build
       npx wrangler pages functions build --outdir=./functions-build/ --compatibility-date="<date of the Pages project>" --compatibility-flags="<flag of the Pages project>"
   ```

**When the check of step 4 stops.** `cf` builds some frameworks itself and then does not use this setup: the dry run stops, for example with `cf can only run <framework> projects as static sites`, or the output is not there. Do not work around it. That site deploys with Wrangler for now: write the `wrangler.jsonc` of the guide (`main`, `assets.directory`, `assets.binding`), keep the compile step, and take the workflows from *A site that stays on Wrangler* in `server-rendered.md`.

### The domain and the old project

Verify the first production deploy on `workers.dev` before moving the domain. When ready to attach it to the Worker, the user removes the old Pages domain association and the conflicting `CNAME` record for that hostname, if present. See `domain-switch.md` for the DNS checks and rollback steps.

Turn off the project's own deploys, so that one push does not deploy twice: the Pages project > **Settings** > **Build** > **Branch control** > turn off **Enable automatic production branch deployments**, and set previews to **None**. Do it after the switch, and only then delete `pages_build_output_dir`, with the rest of the old Wrangler file. Deleting the project comes last, and it is the user's to do.

## Netlify

Read `netlify.toml`: `[build]` has the command and the output directory (`publish`), `[[redirects]]` and `[[headers]]` have rules to move, and `[functions]` or `netlify/functions/` means code. What the file does not say is in Netlify's dashboard under **Project configuration** > **Build & deploy**: ask the user to read it to you.

Netlify's forms, identity, and functions do not run on Cloudflare. Search the pages for `data-netlify` and `netlify-identity`. A form that nobody moved looks fine and loses every message.

Guide: `developers.cloudflare.com/workers/static-assets/migration-guides/netlify-to-workers/`.

## Vercel

Read `vercel.json` (`redirects`, `rewrites`, `headers`, `crons`) and the `@vercel/*` packages in `package.json`. The guide has a page for each framework and a table with the Cloudflare product for each Vercel one: `developers.cloudflare.com/workers/static-assets/migration-guides/vercel-to-workers/`. A Next.js site goes through vinext: see `server-rendered.md`.

The addresses `/_vercel/image` and `/_vercel/insights` stop working. Search for them. Variables marked sensitive cannot be read back from Vercel, so the user needs their original values.

## A server

Look for a `Dockerfile`, an `nginx.conf` or `.htaccess`, and a deploy step that copies files with `rsync`, `scp`, or FTP. Files that a server only hands out move as a static site, and its redirect and header rules move to `_redirects` and `_headers`.

A program that has to keep running (PHP, Python, Ruby, a Node.js server with its own state) does not move with this skill. Say so in the report. Its static pages can move, and Cloudflare can stay in front of the server for the rest.
