# Example audit

A real audit of the author's own site, [barisgunduz.com](https://www.barisgunduz.com). No other site's data is in this folder.

- Made on 2026-12-13 with claude-web-audit 0.0.0 and local Lighthouse 13.6.0, on a laptop.
- Command: `cwa barisgunduz.com --lang en --by "Barış Gündüz" --social --engine lighthouse`, run twice, the second time with `--compare last`. The files are those of the second run, so the report shows the Before and Change columns. The two runs gave the same scores, so every change is 0.
- The site may have changed since, so these files show the state of that day. Speed numbers come from lab runs and vary a little from run to run.

| File | What it is |
| --- | --- |
| `audit.json` | The machine-readable result, with the module scores, the findings, the method and the comparison block |
| `FIX_PLAN.md` | The ordered tasks for Claude |
| `report.pdf` | The full report (13 pages) |
| `summary-card.png` | The one-screen summary card |
| `social-1.png` to `social-3.png` | The three social images |

The audit followed robots.txt, kept a 250 ms delay between requests and stopped at the default limit of 150 pages, so some pages were not checked. The report says so. The links, content and email modules are marked as partly measured for that reason and because no DKIM selector was set.

Findings that look wrong are not edited out. They are what the tool measured that day.
