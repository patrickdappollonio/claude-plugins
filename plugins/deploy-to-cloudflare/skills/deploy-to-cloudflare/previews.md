# Locking previews

Read this file on first use in a session, and again at step 9.

A preview is a full copy of the site at its own address, made for one pull request. Cloudflare serves it to anyone who has the address, and the address is in a comment on the pull request. `noindex` only asks search engines to leave it out of results. The lock is Cloudflare Access: a login page in front of the preview, before any file is served.

It covers the `workers.dev` addresses and the custom preview subdomain. Documentation: `developers.cloudflare.com/workers/configuration/cloudflare-access/`.

## Before the lock: Zero Trust

Access belongs to Cloudflare's Zero Trust product, which has to be set up once per account. It is free for fewer than 50 users. Tell the user before they start that the setup asks for payment details even on the free plan, and that the free plan is not charged.

In the dashboard: **Zero Trust**, choose a team name, choose the free plan, finish. Members of the account can then sign in with their Cloudflare login, with nothing else to configure.

## Way 1: every preview on the account

Best for a new Worker, because it works before the Worker exists. It applies to the previews of every Worker on the account, present and future. Say so, and have the user confirm that no other site there needs public previews.

1. Open `https://dash.cloudflare.com/?to=/:account/workers-and-pages` (**Compute** > **Workers & Pages**).
2. Find the card **Protect all Workers**. It says **Not enabled**. Select **Enable Access**.
3. Scope: **Previews only**.
4. Policy: see *Who may sign in*.
5. Select **Enable Access**, then **Apply Access**. The card now shows it as enabled.

## Way 2: this Worker only

The Worker must exist, so the first production deploy comes first. Until the lock is on, `PREVIEWS_LOCKED` stays unset and no preview goes out.

1. Open **Compute** > **Workers & Pages** and select the Worker.
2. Open the **Security** tab. Cloudflare's documentation calls it **Access**; the name on the page can be either.
3. Select **Enable access** (or **Protect this Worker behind Access**). Once it is on, the same place says **Manage Worker policies**.
4. Scope: **Previews only**. Choose **All traffic** for a site that is private as a whole, production included.
5. Policy: see *Who may sign in*. Then **Apply Access**.

## Who may sign in

| Policy | Who gets in |
| --- | --- |
| **Cloudflare account** | Members of this Cloudflare account. For somebody who works alone, that is only them. |
| **Email domain** | Everyone who can prove an email address at the domain entered, such as `example.com`. For a team whose members are not on the Cloudflare account. |

## Prove it

Do this after the first preview, with `curl` and no cookies or tokens. The user's own browser proves nothing: it may be signed in already.

```bash
curl -sSI https://pr-12.previews.example.com
```

| Answer | Meaning |
| --- | --- |
| `302` with a `location:` at `*.cloudflareaccess.com` | Locked |
| `401` or `403` | Locked |
| `200` | **Open. Stop.** |
| `404`, `5xx`, or an error with no status line | Not proven. The address or its certificate may not be ready; ask again in some minutes. |

Request every address the preview job printed: the `workers.dev` one and the custom one are two doors to the same preview. Quote the status line and the `location:` line to the user.

When one is open, say so at once. Then:

1. The user deletes it, in their own terminal: `npx cf previews delete pr-<number> --worker <worker-name>`. The command asks its own question, and it stops when nobody is at a terminal to answer, so it is theirs to run. Do not add `--force`.
2. Ask for a yes to `gh variable set PREVIEWS_LOCKED --body false`, so that no other preview follows.
3. Look for the cause:

   - The policy is on another Worker or another account.
   - A more specific Access rule wins: one for a hostname comes before one for the Worker, which comes before the one for the account. A rule for this Worker that lets everyone through opens it again.
   - The scope covers production and not previews.

## A tool that must reach a locked preview

A browser test or a link checker cannot sign in. Give it a service token, which is a name and a password for a machine:

1. The user creates one under **Zero Trust** > **Access controls** > **Service credentials** > **Service Tokens**, and adds a policy with the action **Service Auth** that includes it to the Access application of the previews.
2. They store both parts as GitHub secrets, as in step 3 of `SKILL.md`.
3. The tool sends them as the headers `CF-Access-Client-Id` and `CF-Access-Client-Secret`.

Do not open the previews to make a tool work. Guide: `developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/service-tokens/`.

## WebSockets

Under a policy for a Worker or for the account, a WebSocket connection fails with a `403`. A site that uses them (live chat, real-time updates, a multiplayer game) needs an Access application for the hostname instead: **Zero Trust** > **Access controls** > **Applications**, self-hosted, with `*.previews.<domain>` as its domain.

## Limits

The free plan keeps 100 previews per Worker and the paid plan 500. Past that, Cloudflare deletes the one deployed to least recently. Check at `developers.cloudflare.com/workers/previews/`.
