# Local validation

This page records the validation of the finished tool on a clean copy, before the first release. It was made on 2026-12-13 by Barış Gündüz on macOS 14 with Node.js 26.7.0, Google Chrome 158 and local Lighthouse 13.6.0. The target was the author's own site, barisgunduz.com.

## What was tested

1. **Clean clone.** `git clone` of `main` into an empty folder, then `npm ci`, `npm run build`, `npm run check` (1279 tests passed) and `npm audit`.
2. **Package.** `npm pack` gave a 1.8 MB tarball with 510 files. It was installed with `npm install` into an empty project. `npx cwa --version`, `--help` and `doctor` worked from the installed package.
3. **Real flow from the installed package.** `cwa init` with piped answers, an audit of 30 pages with `--social`, then `list`, `fix`, `verify T-001`, `recheck` and `--compare last`. All files were written and opened: `audit.json`, `FIX_PLAN.md`, `report.pdf`, `summary-card.png`, `summary-card.pdf` and `social-1.png` to `social-3.png`.
4. **Error and edge paths.** An unreachable host, a name that is not a domain, an output folder that cannot be written, Chrome missing (`CHROME_PATH` pointing nowhere), Ctrl+C during a crawl, `--fail-under` above and below the score, and an unknown task id for `verify`.

## What it found, and what was changed

| Finding | Result |
| --- | --- |
| `list`, `fix`, `verify` and `recheck` found no audit when the domain was typed without "www." | An audit is stored under the canonical host (`www.barisgunduz.com`). These commands looked under the typed name. Fixed: both spellings are read. `--compare last` had the same problem. |
| `--fail-under` did nothing | The option was parsed and never used. Fixed: the audit exits with code 5 when the total is below the limit or could not be made, after its files are written. |
| An output folder that cannot be written failed after the whole crawl with "something unexpected went wrong" | Fixed: the folder is checked before the crawl and the error names the folder and the error code. |
| A crawl stopped with Ctrl+C looked complete | The `stopped` flag was recorded and never read. Fixed: the terminal summary says "(stopped before it finished)", the report method notes say so, and the two inbound link checks become partial. |
| The architecture page said private addresses are always refused | A private domain that the user types is audited on purpose (to audit a local site). The page now says so. |

Every fix has a test. For the "www." fix, the fix was broken on purpose and three of the new tests failed, then it was restored.

## What was not tested

- **Node.js 22.19.** CI runs `npm run check` and the build on Node 22.19.0 and on Node 26, and both pass on `main`. A real audit with Chrome was only run on Node 26.7. A real audit on 22.19 is still to do.
- **PageSpeed Insights.** There was no API key, so only the local Lighthouse path was run. The PSI path is covered by tests with fake responses.
- **Windows and Linux.** Only macOS was used.
- **The `/cwa` skill inside Claude Code.** The commands behind it were run from the shell. The skill file itself was not loaded in a Claude Code session. See the checklist below.

## Checklist for the skill, to run by hand

1. Copy `skills/cwa` to `~/.claude/skills/cwa` (see [skill.md](skill.md)) and start a new Claude Code session.
2. Run `/cwa doctor`. It should list Node, Chrome, Lighthouse and axe-core with "ok".
3. Run `/cwa yourdomain.com --pages 30 --no-pdf` and check that a summary of at most 10 lines comes back and that `audits/` holds `audit.json` and `FIX_PLAN.md`.
4. Ask Claude to work through the plan for one task, then run `/cwa verify T-001`. If `/cwa` collides with another command in your setup, use the fallback name `cwebaudit` from [skill.md](skill.md).
