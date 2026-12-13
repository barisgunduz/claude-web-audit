# Compare mode

`--compare last` (or `--compare <path>`) compares the audit that just ran with an earlier one. `cwa recheck` runs the audit again with the earlier settings and compares it. `cwa compare <a> <b>` compares two stored audits without crawling. The code is in `src/compare/`.

Without `--compare` no comparison is made and nothing in the output changes.

## Where the earlier audit comes from

- `last` is the newest dated folder of the same domain under `--out` (`audits/<domain>/<date>/audit.json`).
- A path can be an audit folder or an `audit.json` file.
- The file is read before the new `audit.json` is written. An audit of the same day is written to the same folder, so the earlier one is read first.
- The date of an audit is its folder name.
- An audit of another domain is refused.

A stored file is treated as untrusted input. It must be at most 20 MiB, valid JSON, schema version `1`, and every field that is used is checked. An error names the problem and never repeats the file content.

If the earlier audit cannot be used, the new audit is still written and the reason is printed on stderr ("No comparison was made. ..."). A path given to `cwa compare` that cannot be read exits with code 1.

## What is compared

- **Scores:** the total and each module, with the earlier score, the new score and the difference. A module without a score is never counted as 0. It shows as "not measured" and has no difference.
- **Coverage:** the share of the weight that was scored, before and now.
- **Findings** are matched by module and code:
  - `resolved`: in the earlier audit, gone now, and the module was fully measured this time.
  - `added`: not in the earlier audit, and the module was measured in the earlier audit.
  - `changed`: in both, with a different count (the count is the number of items the finding covers).
  - `unconfirmed`: in the earlier audit, not seen now, because the module was only partly measured or not measured. These are never called resolved.
- **Speed:** each metric that exists in both audits for the same page and device.

## When the audits may not be comparable

`caveats` lists the reasons, and the report prints them above the changes. Empty means comparable.

| Code | Meaning |
| --- | --- |
| `toolVersion` | The tool versions differ, so the scoring may differ |
| `engine` | The speed engine differs (PSI or local Lighthouse) |
| `lighthouseVersion` | The Lighthouse version differs |
| `runs` | The runs per page differ |
| `strategy` | The speed strategy differs |
| `speedPages` | The number of pages measured for speed differs |
| `weights` | The module weights differ, so totals are not comparable |
| `modules` | The set of modules that were measured differs |
| `pageLimit` | The page limit was reached in only one audit |

## Output

- `audit.json` gets a `comparison` block next to `scores`. The schema version stays `1` because the block is optional. The `settings` block now also holds everything `recheck` needs (domain, engine, strategy, runs, speed and a11y page counts, language, prepared by, DKIM selectors and outputs).
- The terminal summary adds the change to the total score line, for example `(was 90, +6 since 2026-11-20)`.
- `report.pdf` has Before and Change columns in the module table and a "Changes since" section. The card shows the change next to each module score and the total against the earlier date.
- The "Changes since" section lists resolved, new and changed findings, and the findings that were not confirmed.

## recheck

`cwa recheck [domain]` reads the newest stored audit of the domain, uses its `settings` block, and runs the audit with `--compare last`. Options on the command line win over the stored settings. `chromePath` and `--out` are not stored. The output folder comes from `--out` and Chrome is found as usual. Without an earlier audit it exits with code 1 and makes no request.

## Limits

- The two audits are compared as they were written. Nothing is re-measured.
- A finding that moved to another code or module shows as one resolved and one new.
- Task ids in `FIX_PLAN.md` are numbered per audit. The comparison uses finding codes, not task ids.
