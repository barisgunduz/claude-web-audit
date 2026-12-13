<p align="center">
  <img src="https://raw.githubusercontent.com/barisgunduz/claude-web-audit/main/assets/logo.png" alt="claude-web-audit logo: a magnifying glass over three score bars" width="128" height="128">
</p>

<h1 align="center">claude-web-audit</h1>

Open-source website audit for Claude Code. Crawls a site, scores SEO, speed, SSL, links, accessibility and AI visibility, then writes a report and an ordered fix plan Claude can follow.

An independent community project built to work with Claude.

claude-web-audit audits a website end to end. It crawls the site, runs nine modules, scores each one from 0 to 100 and writes a PDF report, a one-screen summary card, a machine-readable `audit.json` and a `FIX_PLAN.md`. Claude works through the fix plan task by task, and re-measures each task before it moves on.

## Status

Version 0.1.0. The crawler and all nine modules work, including speed (PageSpeed Insights or local Lighthouse) and accessibility (axe-core). Scoring, the fix plan, the PDF report, the card, the social images, compare mode (`--compare`, `recheck`, `compare`), all subcommands and the `/cwa` skill work. [docs/validation.md](docs/validation.md) says what was tested on a clean clone and what was not. The full plan is in [SCOPE.md](SCOPE.md).

Roadmap:

1. Lock scope and architecture (done)
2. Repo skeleton and English doc structure (done)
3. Crawler and checks (done)
4. PageSpeed integration with local Lighthouse fallback (done)
5. Scoring and findings model (done)
6. FIX_PLAN.md generator and Claude instructions (done)
7. PDF report template, card and social slides (themeable) (done)
8. Re-audit and compare mode (done)
9. Commands, skill and hub layer (done)
10. Demo report and screenshots (done)
11. Translations folder (Turkish first) (done)
12. Local validation (done, see [docs/validation.md](docs/validation.md))
13. Open-source cleanup and release (done)

## Usage

```
/cwa domain.com
```

The main parameters:

| Parameter | Default | What it does |
| --- | --- | --- |
| `--lang` | `en` | Language of the report, card and social slides |
| `--by "Name"` | empty | "Prepared by" name on the cover and footer |
| `--pages N` | `150` | Maximum pages to crawl |
| `--only a,b` / `--skip a,b` | all / none | Run or skip modules |
| `--engine` | `auto` | `psi`, `lighthouse` or `auto` |
| `--compare last` | none | Compare with the previous audit, see [docs/compare.md](docs/compare.md) |
| `--social` | off | Write three 4:5 social images |

Other commands: `/cwa init`, `/cwa doctor`, `/cwa fix`, `/cwa verify <task-id>`, `/cwa recheck`, `/cwa compare <a> <b>` and `/cwa list`. The full reference is in [docs/parameters.md](docs/parameters.md). The skill that connects `/cwa` to the tool is in `skills/cwa`, see [docs/skill.md](docs/skill.md).

## Outputs

Each audit writes to `audits/<domain>/<date>/`:

- `report.pdf`, the full report (see [docs/report.md](docs/report.md))
- `summary-card.png` and `summary-card.pdf`, a one-screen summary
- `social-1.png` to `social-3.png`, only with `--social`
- `audit.json`, the machine-readable result, with the module scores, the total and the coverage
- `FIX_PLAN.md`, ordered tasks for Claude, one per finding (see [docs/fix-plan.md](docs/fix-plan.md))

The terminal summary of a real audit (the demo below) looks like this. A module that was not fully measured is marked and never shown as clean:

```text
Audit of www.barisgunduz.com: 150 pages crawled in 59.7s (page limit reached)
Total score: 80 of 100, coverage 100%. Findings: 0 critical, 17 important, 24 improvement
Modules: links 87 (partial), ssl 100, headers 51, seo 53, content 97 (partial), speed 90, a11y 84, email 77 (partial), ai 94
Speed engine: lighthouse (Lighthouse 13.6.0), 3 run(s), median
  SEO-004 important: 1 page has no meta description.
  SEO-039 important: 2 sitemap URLs are not the canonical version.
  SPD-002 important: Largest Contentful Paint is poor on 4 and needs improvement on 0 measurements.
  SPD-020 important: 6 measurements report render-blocking resources (estimated savings up to 1350 ms).
  SPD-022 important: 6 measurements report unused JavaScript (estimated savings up to 96 KiB).
Output: audits/www.barisgunduz.com/2026-12-13/audit.json, audits/www.barisgunduz.com/2026-12-13/FIX_PLAN.md, ... (every file that was written)
```

## Demo

The demo is a real audit of the author's own site, [barisgunduz.com](https://www.barisgunduz.com), made on 2026-12-13 with version 0.0.0 and local Lighthouse 13.6.0. The files are in [docs/examples](docs/examples) (see [its README](docs/examples/README.md)). The site may have changed since, so the numbers describe that day only.

![The summary card of the demo audit](docs/images/summary-card.png)

| | |
| --- | --- |
| ![The total score gauge](docs/images/score-gauge.png) | ![Mobile speed bars with a tick at the target of each metric](docs/images/speed-bars.png) |

The speed table of the report. Green means the metric is within the good range of Lighthouse:

![The speed table of the report](docs/images/speed-table.png)

The module table with the Before and Change columns of `--compare last`. Two real measurements a few minutes apart gave the same scores, so every change is 0. This shows that the tool measures the same site the same way twice. A real improvement shows up as a positive change.

![The module scores with the before and change columns](docs/images/compare-table.png)

How the scores are built: [docs/scoring.md](docs/scoring.md).

## Install

```
npm install -g claude-web-audit
cwa doctor
```

`cwa doctor` checks Node.js, Chrome, Lighthouse and axe-core. To use the tool from Claude Code, install the `/cwa` skill, see [docs/skill.md](docs/skill.md). The package is not on npm until the maintainer publishes it, until then use a clone of this repository and `npm ci && npm run build`.

## Requirements

- Node.js 22.19 or newer (the lowest version that Lighthouse supports). An `.nvmrc` file pins the current LTS (26).
- Google Chrome or Chromium, for local Lighthouse, axe-core and PDF and PNG output. The tool uses the Chrome that is installed on your machine and does not download one.
- Optional: a PageSpeed Insights API key in the `PSI_API_KEY` environment variable. Without it, the tool uses local Lighthouse (see [docs/speed-and-engines.md](docs/speed-and-engines.md)). The key is only read from the environment and is never written to a file, a report or a log.

## Languages

English is the default. Other languages live in language files, and translated READMEs live in [translations/](translations/). Turkish is complete: the report, the card and the social images (`--lang tr`), and the documents in [translations/tr](translations/tr/README.md).

## Responsible use

Audit your own sites and sites you have permission to audit. The crawler obeys robots.txt and waits between requests, but a permission to audit is still your responsibility.

## Documentation

- [SCOPE.md](SCOPE.md), the decisions this project follows
- [docs/how-it-works.md](docs/how-it-works.md)
- [docs/parameters.md](docs/parameters.md)
- [docs/modules.md](docs/modules.md)
- [docs/fix-plan.md](docs/fix-plan.md)
- [docs/report.md](docs/report.md)
- [docs/speed-and-engines.md](docs/speed-and-engines.md)
- [docs/checks.md](docs/checks.md)
- [docs/architecture.md](docs/architecture.md)
- [docs/validation.md](docs/validation.md), the local validation of the finished tool

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md). To report a vulnerability, see [SECURITY.md](SECURITY.md).

## License

MIT, see [LICENSE](LICENSE). Copyright (c) 2026 Barış Gündüz.
