# Contributing

`nope.db` stays small on purpose: TypeScript, zero runtime dependencies, dual ESM/CJS builds, and Node.js 18 or newer. Changes that keep it that way are the easiest to accept.

## Setup

```sh
npm install
npm run lint
npm test
```

## Pull requests

- Keep each pull request focused on one change, with tests covering both ESM and CJS builds.
- Do not add runtime dependencies.
- Run `npm run lint` (Biome) and `npm test` before opening a pull request.
- Note user-visible changes in `CHANGELOG.md`.

Report security problems privately, as described in [SECURITY.md](SECURITY.md).

## Releases

For maintainers:

1. Update `CHANGELOG.md` with the new version section (`## [x.y.z] - YYYY-MM-DD`).
2. Bump the version with `npm version <x.y.z> --no-git-tag-version`.
3. Commit and push `main`, then push a tag: `git tag -a v<x.y.z> -m "Release v<x.y.z>" && git push origin v<x.y.z>`.
   The release workflow runs lint, build, and tests, stages the package on npm with provenance, and creates the GitHub release from `CHANGELOG.md`.
4. Approve the staged version with two-factor authentication:
   `npm stage list nope.db`, then `npm stage approve <id>`, or use the Staged Packages tab on npmjs.com. Unapproved versions expire, and npm never accepts their number again.
