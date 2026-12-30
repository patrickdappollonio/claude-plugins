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
| `pages_build_output_dir`, or the output directory in the dashboard | The directory given to `cf deploy <build-dir>`. Delete the setting |
| A `404.html` or single-page app that Pages recognized by itself | `assets.notFoundHandling`: `"404-page"` or `"single-page-application"`. Workers does not guess |
| `functions/` | One Worker file. `npx wrangler pages functions build --outdir=./dist/worker/` compiles the folder into `dist/worker/index.js`; use that as the `entrypoint`, with `ASSETS: bindings.assets()` in `env`. The site is then server-rendered: read `server-rendered.md` |
| `_worker.js` | The `entrypoint`, moved out of the output directory so it is not served as a file |
| `_routes.json` and `_middleware` | `assets.runWorkerFirst`, with the paths whose code must run before the files. `/api/*` does not match `/api` there: list both |
| Variables and storage of the project | `env` in `cloudflare.config.ts`, for production and for previews |
| `_headers` and `_redirects` | The same files, unchanged |
| `<project>.pages.dev` | Stays with the Pages project. If people use that address, say it does not come along |

`runWorkerFirst` does not limit the code to those paths: a request that matches no file still reaches it. When `_routes.json` kept the code away from some paths, check the path in the code too.

The switch of the domain has one more step than others. The user deletes the `CNAME` row that points at `pages.dev`, and removes the domain from the Pages project. `domain-switch.md` has the clicks.

Turn off the project's own deploys, so that one push does not deploy twice: the Pages project > **Settings** > **Build** > **Branch control** > turn off **Enable automatic production branch deployments**, and set previews to **None**. Do it after the switch. Deleting the project comes last, and it is the user's to do.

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
