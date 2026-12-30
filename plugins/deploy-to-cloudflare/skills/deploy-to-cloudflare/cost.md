# What it costs

Read this file on first use in a session. The figures are from Cloudflare's and GitHub's pages as of December 2026. Prices and limits change: open the page beside each before you quote one.

## Cloudflare

Pages to check: `developers.cloudflare.com/workers/platform/pricing/` and `developers.cloudflare.com/workers/platform/limits/`.

| | Free plan | Paid plan, from $5 a month for the account |
| --- | --- | --- |
| Requests for files | Free, unlimited | Free, unlimited |
| Requests that run code | 100,000 a day, for all Workers of the account together | 10 million a month included, then $0.30 per million |
| Processor time | 10 ms for each request | 30 million ms a month included, then $0.02 per million ms; 30 seconds for each request unless raised |
| Files in one version | 20,000 | 100,000 |
| Size of one file | 25 MiB | 25 MiB |

There is no charge for bandwidth or for storing the files.

What a visitor sees past the free limits:

- Over 100,000 requests in a day: error `1027`, until midnight UTC. Pages that are plain files keep working.
- Over 10 ms, again and again: error `1102`. Time spent waiting for a database or another service does not count.

## What to tell the user

**A static site** fits the free plan at any traffic. Say so plainly: it costs nothing to host. The two limits that can matter are 20,000 files and 25 MiB for one file.

**A server-rendered site** may outgrow the free plan at low traffic, because of the 10 ms and not because of the number of visitors. Cloudflare says server rendering typically uses 10 to 20 ms. Say it before the move, not after: "It will probably need the $5 plan. We can start on the free one and watch for error 1102." After an upgrade, deploy again: a version uploaded on the free plan keeps the free limit.

To make a server-rendered site cheaper, build the pages that are the same for everybody as files.

**Storage** (D1, KV, R2, Queues) has its own free allowance and prices, further down the pricing page.

**A cap on the bill.** Cloudflare can send an email or block requests at an amount the user sets: `developers.cloudflare.com/workers/platform/spend-management/`.

## Three settings that make files cost money or fail

- `runWorkerFirst` sends matching requests for files through the code. They are then billed as code, and past the free limit they fail with a `429`. Keep its patterns narrow.
- Workers Caching bills every request it answers, files included.
- Files are served whole: Cloudflare ignores a request for part of one. Safari asks for parts to play a video, so a video in the site's files may not play there. Put it on a video host or in R2, or answer the partial request in code.

## GitHub Actions

Page to check: `docs.github.com/en/billing/concepts/product-billing/github-actions`.

- Public repository: free.
- Private repository: a monthly amount is included, $12 on GitHub Free (about 2,000 minutes on Linux) and $18 on Pro and Team (about 3,000). A build and deploy of a normal site takes a few minutes.

The weekly rebuild uses the same allowance. Leave it out if the site has nothing that goes stale.

## Cloudflare Access, for locked previews

Free for fewer than 50 users. The setup asks for payment details; see `previews.md`.
