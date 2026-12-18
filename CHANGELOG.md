# Changelog

All notable changes to `nope.db` are documented in this file.

## [1.2.1] - 2026-12-18

### Added

- `SECURITY.md` with GitHub Private Security Advisories reporting (included in the published npm tarball).

### Changed

- Cleaned up `README.md` footer, normalized `repository.url` in `package.json`, and added `CONTRIBUTING.md`, GitHub issue templates, and npm Trusted Publishing (`release.yml`) with Sigstore provenance.

## [1.2.0] - 2026-12-18

### Added

- `ensure(id, defaultValue)` to atomically initialize missing keys without overwriting existing values (including stored `null`).
- `update(id, updater)` for atomic queued read-modify-write operations.
- `entries(id?)` and `count(id?)` inspection helpers.
- Generic TypeScript return types on `get<T>()`, `set<T>()`, `all<T>()`, `push<T>()`, `unshift<T>()`, `pull<T>()`, `values<T>()`, `entries<T>()`, `ensure<T>()`, `update<T>()`, and `fetch<T>()`.
- Theme-aware light and dark SVG wordmark logos (`.github/logo-light.svg`, `.github/logo-dark.svg`) and updated Shields.io README badges.

### Fixed

- Automatically create missing parent directories (`fs.mkdir(..., { recursive: true })`) when writing database files or backups.
- Prevent silent data loss when writing nested keys under an existing array by replacing non-plain-object intermediate segments cleanly.
- Make `subtract()` consistently reject asynchronously inside the queue (and reject `Infinity`/`NaN`) instead of throwing synchronously on invalid input.
- Reject empty string IDs (`''`) passed to `keys()`, `values()`, `entries()`, `count()`, and `randomKey()` instead of silently reading root data.
- Validate that `spaces` in `NopeDB` settings is a non-negative integer.
- Provide separate `types` conditions for `import` and `require` in `package.json` `exports`.

### Security

- Strip prototype pollution keys (`__proto__`, `constructor`, `prototype`) when parsing database and backup JSON files, and reject non-object JSON roots in `_read()` and `loadBackup()`.

### Changed

- Updated devDependencies (`@biomejs/biome` 2.6, `typescript` 6.0, `@types/node` 24.x), dropped `ts-node` in favor of native Node `--test` TypeScript execution, and updated CI to active Node LTS versions (`22`, `24`).
