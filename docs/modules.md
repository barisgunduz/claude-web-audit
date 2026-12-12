# Modules

Each module scores 0 to 100. Default weights are in the last column and can be changed in the config file. The formula, the statuses and the known limits are in [scoring.md](scoring.md).

| Module | What it checks | Weight |
| --- | --- | --- |
| `links` | Status of internal and external links, redirect chains and loops, orphan pages, correct status code on the 404 page, "#" and empty links, generic link text | 10 |
| `ssl` | Certificate validity, expiry date, chain, protocol version, HTTP to HTTPS 301, one canonical host (www or non-www), mixed content | 10 |
| `headers` | HSTS, CSP, X-Content-Type-Options, frame protection, Referrer-Policy, Permissions-Policy, server and version information leaks | 8 |
| `seo` | Title, description, canonical, robots meta, H1 to H3 hierarchy, hreflang, Open Graph and Twitter card, JSON-LD validation, sitemap and robots.txt, favicon, viewport, lang, image alt text and dimensions | 20 |
| `content` | Duplicate or near-duplicate titles and descriptions, thin content, heading depth, internal link distribution, click depth | 8 |
| `speed` | Lighthouse for mobile and desktop (LCP, FCP, TBT, CLS, Speed Index), opportunities, gzip and brotli, cache headers, image formats, page weight | 20 |
| `a11y` | PageSpeed accessibility plus axe-core rules page by page (contrast, form labels, landmarks, touch targets) | 10 |
| `email` | SPF, DMARC and its policy, MX presence. DKIM only when the selector is known. | 6 |
| `ai` | llms.txt, status of AI bots in robots.txt (GPTBot, ClaudeBot, PerplexityBot, Google-Extended), Content-Signal, content readable without JavaScript, sameAs and entity data | 8 |

## Status in this version

| Module | Checks | Finding codes | State |
| --- | --- | --- | --- |
| `links` | 9 | 19 | implemented |
| `ssl` | 5 | 14 | implemented |
| `headers` | 3 | 12 | implemented |
| `seo` | 9 | 47 | implemented |
| `content` | 5 | 7 | implemented |
| `email` | 4 | 12 | implemented, DKIM needs selectors |
| `ai` | 4 | 10 | implemented |
| `speed` | 3 | 32 | implemented, needs PageSpeed Insights or Chrome for the Lighthouse part |
| `a11y` | 1 | 2 | implemented, needs Chrome |

Every code is listed with its severity and fix in [checks.md](checks.md). The crawler reads static HTML only and runs no JavaScript. The speed and a11y modules use a browser, see [speed-and-engines.md](speed-and-engines.md).

## How to read the results

- A module that is partial or not measured never reads as clean. Partial modules are scored from what was measured and say so. Modules that were not measured have no score (not 0) and are left out of the total, and the coverage in `audit.json` and in the summary shows how much of the weight was scored.
- A page can be affected by a limit. When the page limit is reached, the checks that depend on inbound links (orphan pages and link distribution) report "not measured" and say why.
- The email module checks the host name without `www`. For a site on a subdomain, SPF, DMARC and MX records often live on the parent domain, so these findings can be false positives there.
- "Content readable without JavaScript" is a heuristic with low confidence. It compares the static text with script and root element signs.
- External links are sorted into broken (LINK-004) and could not be verified (LINK-019). Statuses 401, 403, 429 and 999, and any case where no response arrived (timeout, connection reset, TLS failure), are "could not be verified", because sites often block automated clients and some servers send an incomplete certificate chain that browsers repair and Node does not. A HEAD request that fails or returns a 5xx is repeated as GET, and an unreachable link or a 5xx is tried once more after a pause with a longer timeout before it is judged.
- AI bot names and purposes come from each vendor's own documentation, with the source URL next to each entry in `src/modules/ai/bots.ts`. The Content-Signal syntax follows the Cloudflare announcement of 2025-09-24, because the formal specification page could not be read. Unrecognized signal names are reported as unrecognized, not as errors in the file.
- Blocked AI training bots are listed in the facts, and not reported as findings. Blocked search and user-triggered bots are reported as an improvement.

## Speed and accessibility

- The speed module has two parts. The Lighthouse part (metrics and audits) measures the home page and the most linked pages, on mobile and desktop. The header part checks compression and caching of the HTML and up to 30 same-site static assets from response headers, and needs no browser. If only one part can run, the module is "partial" and says why.
- Lighthouse numbers differ between PageSpeed Insights and a local run, and between runs. That is expected. See [speed-and-engines.md](speed-and-engines.md).
- axe-core waits for DOMContentLoaded and then up to 10 seconds for the network to go quiet, not for the load event. One resource that never answers (seen with an image optimizer on a real site) would otherwise keep the load event from firing. A page that cannot be tested makes the module "partial", and it is "not measured" only when no page could be tested.
- The a11y module runs axe-core in Chrome on up to `a11yPages` pages. Automated checks find only part of the accessibility problems. A page with no axe findings can still have problems, such as unclear wording or a bad reading order.
- Lighthouse 13 replaced several older audits with "insight" audits. This tool uses the audits that exist in the installed Lighthouse version. When Lighthouse is updated, `audit-findings.json` may need new audit ids.
- Chrome launched by the tool visits the pages that were crawled, and page scripts run as in any browser. Requests from the browser to private addresses are blocked in the axe runs. Local Lighthouse runs cannot be filtered in the same way, so audit only sites that you trust.

## Not measured

The tool measures what can be measured. These items cannot be measured from the outside, so they are shown as "not measured" and never as a zero score:

- Google Business Profile
- Search Console data
- Real rankings
- Backlinks
- Brand tests in AI chat assistants

Each of them becomes a task in `FIX_PLAN.md` that needs user input. Social media scoring is out of scope.

A module can also be "not measured" when it fails, for example when the site is unreachable for Lighthouse. Its weight is then removed and the other weights are renormalized. The report says which modules were left out.
