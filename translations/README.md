# Translations

The repo, its docs and the code are English. Other languages live only in this folder and in the language files.

## Language files

All fixed texts of the report, card and social slides (headings, status labels, table columns, finding descriptions and "not measured") live in one file per language in `src/i18n/`, for example `en.json` and `tr.json`. A missing key falls back to English. Text that comes from the audited site (titles, descriptions, URLs) is never translated.

To add a language:

1. Copy `src/i18n/en.json` to `src/i18n/<code>.json` and translate the values. Keep the keys.
2. Register the file in `src/i18n/index.ts`.
3. Run `npm run check`.

Write the values the way a native speaker would write them. Do not translate word for word.

## Translated READMEs

Each language gets a folder here, such as `translations/tr/`. It holds the translated README, the how-it-works guidance, the examples and small screenshots. These files are community documentation, so the English files stay the source of truth.

Turkish comes first and is complete. [`tr/`](tr/README.md) holds the Turkish README, the how-it-works page and the demo page with two screenshots made with `--lang tr`. The Turkish report, card and social images use the messages in `src/i18n/tr.json`, which has every key of `en.json`, finding messages included. A test fails when a key or a placeholder is missing.

## Writing a finding message

A finding message is a template in `src/i18n/<language>.json` under `finding.<CODE>`. `{count}` is replaced with a number from the finding. English has a plural form for the words that follow a number: `{count|page has|pages have}` gives "1 page has" and "3 pages have", and zero counts as plural. A language that does not change its words after a number, such as Turkish, writes `{count}` alone. A test checks that every language has the same placeholder names for every key.
