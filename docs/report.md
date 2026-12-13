# Report, card and social images

Three outputs are made from the same data as `audit.json`: `report.pdf`, `summary-card.png` with `summary-card.pdf`, and (with `--social`) `social-1.png` to `social-3.png`. The code is in `src/report/`. They are written after `audit.json` and `FIX_PLAN.md`.

They need Chrome, the one that is installed on your machine. Without Chrome, or if rendering fails, these files are skipped, the reason is printed, and the audit still succeeds. `--no-pdf`, `--no-card` and `--social` choose the files, see [parameters.md](parameters.md).

## What is in each file

**report.pdf** (A4): a cover, the executive summary with the score gauge and the finding counts, the module scores, speed (the method statement, the engine and its version, one row per measured page and device), the findings of each module with up to 5 evidence items each, the priorities (the tasks of `FIX_PLAN.md`), the method and limits, and the list of modules that were not fully measured.

**summary-card.png and .pdf** (1920 by 1080): the total score gauge and coverage, one row per module, mobile speed bars with a tick at the good limit of each metric, and three figures (issues to fix, improvements, pages crawled). A value above its target is drawn in the accent color.

**social-1.png to social-3.png** (1080 by 1350): the score, the mobile speed bars and the module rows, in the same theme.

With `--compare`, the module table gets Before and Change columns, a "Changes since" section lists resolved, new and changed findings, and the card shows the change next to each score. See [compare.md](compare.md).

## Modules that were not measured

A module without a score is shown as "Not measured" with an empty bar and its reason. A partly measured module is marked "Partly measured" (an asterisk on the card). The report never writes "No findings" for a module that was not fully measured, and it says that the score does not describe the whole site when any module is missing.

## Language and branding

Fixed texts come from `src/i18n/<lang>.json` (the `report.*`, `card.*`, `social.*`, `status.*` and `strategy.*` keys). A missing key falls back to English. Finding messages are English until the translations of step 11 arrive. Task titles in the priorities section are always English, as in `FIX_PLAN.md`. Text from the audited site is never translated.

The only brand text is the optional `prepared_by` value (`--by`). When it is empty, the line is left out.

## Theme

The default theme is the light corporate design of SCOPE section 11: ink `#1c2128`, accent `#e4501e`, ok `#2e7d5b`, warn `#b9770e`, tint `#f6f5f2`, and the font Inter. The colors are CSS variables built from one `Palette` object in `src/report/theme.ts`, so a theme only has to give other values for those five colors.

Inter is bundled in `assets/fonts/inter/` (Latin and Latin Extended, weights 400, 600 and 700, under the SIL Open Font License, the license text is next to the files). It is embedded in each page, so the output looks the same on every machine and needs no network.

## Safety

The pages are built from text that comes from the audited site (evidence, URLs, titles), so they are treated as untrusted:

- Every value is HTML escaped when it is written.
- Every page has a Content Security Policy with `default-src 'none'`: no script and no network.
- Chrome refuses every request that is not a `data:` URL, so a page cannot load anything from outside.
