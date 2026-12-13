# Security

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub security advisories:

https://github.com/barisgunduz/claude-web-audit/security/advisories/new

Do not open a public issue for a vulnerability. You will get a first answer as soon as the maintainer can read the report.

## API keys

The PageSpeed Insights API key is read only from the `PSI_API_KEY` environment variable. It is never a command-line parameter and never goes into the repo, the config file, a report, a log or any output file. If you find a path where the key can leak, report it as a vulnerability.

## Scope

The crawler obeys robots.txt, uses a polite request rate and stays on the given domain. Report any case where it does not.

## Known advisories in dependencies

`npm audit` reports four moderate advisories in `css-what` and the packages that depend on it (`css-select`, `cheerio-select` and `cheerio`). They are about selectors that come from an untrusted source, and about selectors that are nested very deeply. This tool parses HTML from the audited site with `cheerio`, but every selector it passes is a fixed text in its own code. The one built selector (`meta[property="..."]`) takes its value from a fixed list of Open Graph names. The site cannot put a selector into the parser. `cheerio` 1.2.0 is the latest version, so there is nothing to upgrade to. The advisories will be closed when `cheerio` ships a fixed `css-what`.
