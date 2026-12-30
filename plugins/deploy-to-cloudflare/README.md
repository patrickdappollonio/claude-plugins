# deploy-to-cloudflare

A skill for putting a website on Cloudflare Workers with the `cf` CLI and GitHub Actions. Point it at any repository with a website, and the agent works out what to deploy and how, and guides you through the parts only you can do.

## What the skill does

1. **Reads the repository first.** It reports the framework, whether the site is static or server-rendered, where it is hosted now, and what Cloudflare will cost, and asks only what it cannot find.
2. **Takes one of three paths.** A new launch, a move from another host such as GitHub Pages, or a conversion from Wrangler to `cf`.
3. **Guides you through the API token.** A prefilled link creates the Cloudflare API token with the right permissions. The token goes straight from Cloudflare to GitHub and never through the chat.
4. **Deploys from GitHub Actions.** GitHub Actions builds and deploys, so the project's own tests run first, and deployments show on GitHub.
5. **Sets up previews.** Each pull request from the repository itself gets a preview, and the agent reminds you to protect previews behind a Cloudflare login and shows you where. When the pull request is merged or closed, its preview is deleted, unless you ask to keep old previews. Pull requests from forks and from Dependabot are only built and checked.
6. **Plans the domain switch.** The old DNS rows are saved first.

One rule is absolute: **no `cf` command that writes or modifies anything runs without your explicit yes**, one command at a time.

## Cost

Files are free and unlimited on Cloudflare. Server code has a free allowance.

## Frameworks

A static site deploys with `cf`, whatever built it. For a server-rendered site, the tool depends on the framework:

| Framework, server-rendered | Tool |
|---|---|
| Astro 7.5 or later, React Router, Next.js 16 or later | `cf` |
| Astro before 7.5 | Wrangler, for now, or `cf` once Astro is updated: your choice |
| SvelteKit, older Next.js, OpenNext | Wrangler, for now |
| Others | Follows Cloudflare's current guide |

## Install

This plugin is not in the `all` bundle, so install it on its own.

**Claude Code:**

```
/plugin marketplace add patrickdappollonio/claude-plugins
/plugin install deploy-to-cloudflare@patrickdappollonio
```

**Codex CLI:**

```
codex plugin add deploy-to-cloudflare@patrickdappollonio
```

**Any other agent** — Cursor, Copilot, opencode, Gemini, and 70+ more — via [`npx skills`](https://github.com/vercel-labs/skills):

```bash
npx skills add patrickdappollonio/claude-plugins --skill deploy-to-cloudflare
```

Add `-g` to install for your user instead of just this project, and `-a <agent>` to target one agent.

**To update** an `npx skills` install later:

```bash
npx skills update deploy-to-cloudflare -y
```

If you installed with `-g`, update with `-g` in place of `-y`. A session that is already open may keep the old version, so start a new one after updating.

Then say: *"Move this site to Cloudflare."*

## License

MIT.
