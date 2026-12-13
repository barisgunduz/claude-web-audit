# Changelog

## Unreleased

- Add the project skeleton, tooling and documentation structure.
- Add argument parsing and validation for every parameter in SCOPE.md.
- Add the config validator, loader and settings merge.
- Add the crawler: host variant detection, robots.txt, sitemaps, redirect tracing, TLS probe and external link checks.
- Add the modules links, ssl, headers, seo, content, email and ai with 120 finding codes. Speed and a11y report "not measured".
- Add `audit.json` (schema version `0-interim`) and the terminal summary.
- Add the config fields `concurrency`, `thinContentWords` and `email.dkimSelectors`.
- Add `docs/checks.md` with every code, its severity and its fix.
- Refuse requests to private addresses, stay on the given domain when it redirects elsewhere, match robots.txt patterns in linear time and stop SPF lookups at the limit.
- Judge IPv6 addresses by their bytes and refuse public names that resolve to private addresses.
- Read sitemaps that start with a stylesheet instruction, as sitemap plugins write them.
- Check the address of every connection inside the DNS lookup of the socket, which stops DNS rebinding. Add undici as a dependency for this.
- Add the speed module with two Lighthouse engines (PageSpeed Insights and local Lighthouse), automatic fallback, median of several runs and direct compression and caching checks.
- Add the a11y module, which runs axe-core in the installed Chrome.
- Add `cwa doctor`, and the config fields `speedPages`, `a11yPages` and `chromePath`.
- Fix the axe runs that timed out on sites with a request that never finishes: wait for DOMContentLoaded and a bounded quiet network instead of the load event, and answer every intercepted request exactly once. `--verbose` now logs request decisions, failed requests and the moment of a timeout.
- Report external links that could not be verified (status 401, 403, 429, 999, or no response) as the improvement LINK-019, and keep them out of LINK-004. Retry an unreachable link or a 5xx once after a pause with a longer timeout, and repeat a HEAD that returns a 5xx as GET.
- Add scoring (`src/scoring`): module scores from 0 to 100, the weighted total with renormalized weights, the coverage, and the speed score from the Lighthouse performance score. Add the `scores` block to `audit.json`, raise its schema version to `1`, sort findings by severity, module weight and code, and show the scores in the terminal summary. A weight table where every weight is 0 is now rejected. See [docs/scoring.md](docs/scoring.md).
- Add the `FIX_PLAN.md` generator (`src/fixplan`): one task per finding with priority P0 to P3, evidence, steps, acceptance criteria and a verify command, ordered by priority and module with user input tasks last. The text of each of the 155 finding codes is in `src/fixplan/tasks.json`, and a test fails when a code has none. Modules that were not fully measured are listed in the file and never read as clean. The summary now prints the paths of both files.
- Add the PDF report, the summary card (PNG and PDF) and the three social images (`src/report`), made with the installed Chrome from the same data as `audit.json`. Modules that were not fully measured are marked in every file. Add the Inter font under the SIL Open Font License and the `report.*`, `card.*` and `social.*` texts in English and Turkish. Without Chrome these files are skipped with a notice. See [docs/report.md](docs/report.md).
- Add compare mode (`src/compare`): `--compare last` or a path compares the new audit with an earlier `audit.json`, `cwa recheck` runs again with the stored settings, and `cwa compare <a> <b>` compares two stored audits. It reports score changes, resolved, new and changed findings, speed metrics and the reasons why two audits may not be comparable. A module that was not measured is never counted as 0, and a finding of a module that was not fully measured is never called resolved. The report and the card show the change. `audit.json` gets an optional `comparison` block and a longer `settings` block, the schema version stays `1`. See [docs/compare.md](docs/compare.md).
- Add the commands `cwa list`, `cwa init`, `cwa fix` and `cwa verify`, and the `/cwa` skill in `skills/cwa`. `verify` measures only the module of one task again with the settings of the newest audit, and passes only when the finding is gone from a module that was fully measured (exit codes 0, 3 and 4). `audit.json` lists the tasks of `FIX_PLAN.md` in `fixTasks`. The "not implemented" exit code is removed because every command works. See [docs/skill.md](docs/skill.md).
- Add a demo: a real audit of barisgunduz.com in `docs/examples` (audit.json, FIX_PLAN.md, report.pdf, the card and the social images, made twice with `--compare last`), the README images in `docs/images` cropped from the generated report and card, and a test that reads the demo with the current reader and checks that it holds only the demo site.
- Add the 155 Turkish finding messages to `src/i18n/tr.json`, so a Turkish report no longer shows English finding text, and a test that makes `tr` hold every key of `en` with the same placeholders. Add `translations/tr` (README, how it works, demo page and two screenshots). Evidence lines and the "why not measured" notes of modules stay English.
- Lower the supported Node version to 22.19 (the lowest that Lighthouse supports) and run CI on 22.19.0 and the current LTS.
- Fix `list`, `fix`, `verify`, `recheck` and `--compare last` for a site whose canonical host has "www." while the domain that was typed does not: an audit is stored under the canonical host, and these commands looked for the typed name and found nothing.
- Make `--fail-under` work. It was read but never used. An audit below the limit, or without a total score, now exits with code 5 after it has written its files.
- Check the output folder before the crawl starts. A folder that cannot be written used to fail after the whole audit with "something unexpected went wrong", and now stops at once with the folder name and the error code.
- Say so when a crawl is stopped before it finishes (Ctrl+C). The terminal summary, the report method notes and the two inbound link checks (`links.orphans` and `content.link-distribution`, which become partial) now use the `stopped` flag that was recorded but never read. Before, an interrupted audit looked like a complete one.
- Add `docs/validation.md`, the record of the local validation on a clean clone and an installed package, with the checklist for trying the skill by hand.
- Fix the plural of the 88 English finding messages that start with a count, so that "1 pages have no meta description" reads "1 page has no meta description". A message can now hold `{count|one|other}`, and a test requires it for every message that starts with a count. The demo files in `docs/examples` keep the old wording because they are output of the tool as it was.
