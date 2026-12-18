# Security Policy

## Reporting a Vulnerability

Do not open a public issue for a security problem. Report it privately on GitHub instead: open the repository's **Security** tab and choose **Report a vulnerability**, or go to <https://github.com/nopeion/nope.db/security/advisories/new>.

Please include:

- the `nope.db` and Node.js versions,
- reproduction steps or proof of concept,
- impact assessment, if known.

`nope.db` has one maintainer, so reports are handled as time allows. Please allow time for a fix to ship before disclosing the problem.

## Supported Versions

Fixes go into the latest release on npm and the `main` branch.

## Scope

In scope: JSON file reading and writing, path handling and prototype pollution protection, backup/restore behavior, and queue integrity in `nope.db`.

Out of scope: host filesystem permissions outside the database directory, or storing untrusted secrets in plaintext JSON files.
