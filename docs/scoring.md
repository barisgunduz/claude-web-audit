# Scoring

Every module that was measured gets a score from 0 to 100. The total is a weighted average of those scores. The code is in `src/scoring/` and is a pure function of the module results, the Lighthouse results and the weights. It uses no clock and no network, so the same input always gives the same output.

## Module score

Modules that are judged by their findings (all but speed) start at 100 and lose points for each finding:

| Severity | Points lost |
| --- | --- |
| critical | 25 |
| important | 10 |
| improvement | 3 |

The score never goes below 0 and is always an integer. The numbers live in `FINDING_PENALTIES` in `src/scoring/constants.ts`.

A finding counts once, however many URLs its evidence lists. A site with 50 pages that miss a title has one SEO finding, not 50.

### Speed

The speed score is not based on findings. It is the Lighthouse performance score:

- For each strategy (mobile, desktop), the median performance score of the measured pages. Each page is already the median of its runs (`--runs`). With an even number of pages the lower middle one is used.
- Mobile counts 60 percent and desktop 40 percent. When only one strategy was measured, it counts fully. The numbers live in `SPEED_STRATEGY_SHARES`.
- The header part of the module (compression and caching) adds findings but does not change the speed score.
- If no Lighthouse score exists (no engine could run), the speed module has no score and is excluded, even when the header part found something.

## Status

| Module status | Score | In the total |
| --- | --- | --- |
| `measured` | scored | yes |
| `partial` | scored from what was measured, `partial` is true and the reason is kept | yes |
| `not_measured` | `null`, never 0 | no, its weight is removed |

A partial or not measured module is never described as clean. The terminal summary writes "(partial)" or "not measured" next to it, and `audit.json` carries the status and the reason.

## Total and coverage

- Weights come from the `weights` field of the config file. The defaults are the table in `SCOPE.md` section 6 (speed 20, seo 20, links 10, ssl 10, a11y 10, headers 8, content 8, ai 8, email 6).
- The total is the weighted average of the scored modules, with the weights renormalized to the scored modules, rounded to an integer. It is `null` when no module was scored.
- `effectiveWeight` of a module is its share of the total in percent after renormalizing. Excluded modules have 0.
- `coverage` is the share of the whole weight table that was scored, from 0 to 100. With `--only a11y` the coverage is low on purpose: the total then describes a small part of the site.
- Invalid weights stop the audit with a clear error: an unknown module name, a negative or non numeric weight, or a table where every weight is 0. A module with weight 0 is still scored, but does not change the total.

## The scores block

`audit.json` (schema version 1) has a `scores` block:

```json
{
  "total": 82,
  "coverage": 90,
  "modules": [
    {
      "module": "seo",
      "score": 87,
      "status": "measured",
      "partial": false,
      "reason": null,
      "weight": 20,
      "effectiveWeight": 22.22,
      "findings": { "critical": 0, "important": 1, "improvement": 1 }
    }
  ],
  "excluded": ["email"],
  "partial": ["speed"],
  "weights": { "speed": 20, "seo": 20 },
  "speedEngine": { "engines": ["lighthouse"], "lighthouseVersions": ["13.0.0"] }
}
```

`weights` lists all nine modules. `speedEngine` is `null` when no Lighthouse run was used.

## Finding order and ids

Findings are sorted by severity (critical first), then by the weight of their module (heavier first), then by code. A finding is identified by its code (for example `SEO-003`), because every code appears once per module in an audit. A separate id would add nothing.

## Known limits

- One finding counts once. A problem that affects every page costs as much as one that affects a single page. The evidence and the finding data show the size.
- Penalties are the same for every module. A single critical finding costs 25 points in a module with 3 checks and in one with 40.
- Many small findings add up. Nine improvements cost 27 points.
- The speed score comes from lab runs and changes between runs. The median of several runs reduces this but does not remove it.
- The a11y module is scored from axe findings. axe finds only part of the accessibility problems, so a high score is not proof of an accessible site.
- A partial module can score higher than it should, because the checks that did not run cannot lose points. Read the reason next to it.
