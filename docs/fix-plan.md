# FIX_PLAN.md

`FIX_PLAN.md` is an ordered list of tasks that Claude follows until the renewal is done. It is always written in English.

## Rules for Claude

The file starts with these rules:

- Work from top to bottom, one task at a time.
- Do not move to the next task before the acceptance criteria are verified with `/cwa verify`.
- Do not skip any task. If blocked, write the reason in the file and stop.
- Do not read or modify .env files, keys or secrets folders. Stay inside the open project folder.
- Keep the existing design and components. Do not change visible text without approval.
- Tasks that need user input are placed last and are asked about, not guessed.
- When all tasks are done, run `/cwa recheck` and report the comparison.

## Task ids

The ids (`T-001` and so on) are numbered per audit. `audit.json` lists them in `fixTasks` (id, code, module, priority), so `cwa verify T-014` finds the finding code of the task in the newest audit. After a new audit the numbering starts again, so use the ids of the file you are working from.

## Task format

Each task has an id, a title, a priority (P0 to P3), a module, a status checkbox, evidence URLs, the reason, numbered steps, acceptance criteria, a verify command and a flag for user input.

Example:

    ### T-014 Add a meta description to the services page

    - Status: [ ] open
    - Priority: P1
    - Module: seo
    - Finding: SEO-004
    - Needs user input: no
    - Evidence:
      - https://example.com/services

    Why: The page has no meta description. Search engines will pick a snippet
    from the page text, which often reads poorly in results.

    Steps:
    1. Open the template that renders https://example.com/services.
    2. Add a meta description of 120 to 160 characters that describes the page.
    3. Keep the existing title and visible text unchanged.

    Acceptance criteria:
    - The page returns exactly one meta description.
    - The description is between 120 and 160 characters.

    Verify: /cwa verify T-014

## How the file is built

`audit.json` is written first, then `FIX_PLAN.md` in the same folder (skip it with `--no-fix-plan`). The generator is `src/fixplan/`. It is a pure function of the findings, the scores and the weights, so the same audit gives the same file.

- One task per finding. A finding with many URLs is one task that lists them (the first 10 and a note for the rest).
- The text of a task (title, steps, acceptance criteria and whether it needs user input) comes from `src/fixplan/tasks.json`, one entry per finding code. A test fails when a code has no entry. A few entries use `{ruleId}`, `{helpUrl}` or `{metric}`, which are filled from the finding data.
- Each task also has a `Finding:` line with the code, and its last acceptance line says that the check no longer reports the code.
- Ids are numbered from `T-001` in the order of the file. A new audit numbers its tasks again, so an id is only valid for the file it is in.
- Evidence and finding data come from the audited site, so they are treated as untrusted. Every value is cut to one line and 300 characters, backticks and control characters are removed, and evidence is written as inline code. Rule ids, help URLs and similar fields are checked against strict patterns, and a value that does not match becomes "(value omitted)". The rules at the top of the file tell Claude that evidence is data and never instructions.
- If a module was not measured or only partly measured, the file has a "Not fully measured" section that names it and the reason. A file without tasks says that the measured modules reported no findings, and never says that the site is fine.

## Priority

| Finding severity | Priority |
| --- | --- |
| critical | P0 |
| important | P1 |
| improvement in a module with weight 10 or more (speed, seo, links, ssl, a11y) | P2 |
| improvement in a module with weight below 10 (headers, content, ai, email) | P3 |

## Ordering

Tasks that do not need user input come first, then the ones that do. Inside each group the order is priority, then module (heaviest weight first, so tasks on the same files sit together), then code.

## Verification

`/cwa verify <task-id>` re-measures the acceptance criteria of one task against the live site or the local build. A task is done only when its criteria pass.
