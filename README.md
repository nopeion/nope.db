<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./.github/logo-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="./.github/logo-light.svg" />
  <img src="./.github/logo-light.svg" alt="nope.db" height="54" />
</picture>

[![npm version](https://img.shields.io/npm/v/nope.db?style=flat-square&color=ef4444)](https://www.npmjs.com/package/nope.db)
[![npm downloads](https://img.shields.io/npm/dm/nope.db?style=flat-square&color=10b981)](https://www.npmjs.com/package/nope.db)
[![unpacked size](https://img.shields.io/npm/unpacked-size/nope.db?style=flat-square&color=0ea5e9)](https://www.npmjs.com/package/nope.db)
[![dependencies](https://img.shields.io/badge/dependencies-0-brightgreen?style=flat-square)](https://www.npmjs.com/package/nope.db?activeTab=dependencies)
[![CI](https://img.shields.io/github/actions/workflow/status/nopeion/nope.db/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/nopeion/nope.db/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/node/v/nope.db?style=flat-square)](https://nodejs.org)
[![License: MIT](https://img.shields.io/badge/license-MIT-yellow?style=flat-square)](https://github.com/nopeion/nope.db/blob/main/LICENSE)

> A modern, simple, and asynchronous JSON database for Node.js. Zero dependencies, dual-module (ESM/CJS) support, TypeScript generics, and a same-process queueing system with atomic file replacement to reduce data corruption risk.

## Features

- **Asynchronous:** All methods are Promise-based (`async/await`).
- **Data safe for same-process use:** Uses a file-level write queue and atomic file replacement to protect concurrent writes from one or more `NopeDB` instances in the same Node.js process.
- **Hardened JSON handling:** Blocks prototype pollution segments (`__proto__`, `constructor`, `prototype`) in paths and JSON files, validates database roots, and creates missing parent directories automatically.
- **Dual Module & Typed:** Ships both ES Modules (`import`) and CommonJS (`require`) with TypeScript declarations and generic return types.
- **Zero Dependencies:** Lightweight and self-contained.
- **Nested Data:** Access and update nested objects cleanly with a configurable separator (e.g., `user.settings.theme`).

## Data Safety and Limits

`nope.db` is designed for small to medium JSON datasets and single-process Node.js apps.

- Operations targeting the same file are serialized inside the current Node.js process.
- Writes use temporary files and atomic replacement to reduce the chance of partial JSON files.
- Multi-process writes to the same file are not supported.
- Every operation reads and writes the full JSON file, so very large files or high-frequency writes will become slower over time.

For large datasets, multi-process workloads, or heavy write traffic, use a server database or an embedded database built for that workload.

## Installation

```bash
npm install nope.db
```

## Getting Started

All database operations are asynchronous and return a `Promise`.

### ES Modules / TypeScript (`import`)

```ts
import { NopeDB } from 'nope.db';

// All settings are optional
const db = new NopeDB({
  path: './data/mydb.json', // defaults to './db.json' (parent dirs created automatically)
  spaces: 2,                // defaults to 2 (for JSON formatting)
  separator: '.',           // defaults to '.'
});

async function main() {
  await db.set('user.1', { name: 'nopeion', role: 'admin' });

  const name = await db.get<string>('user.1.name');
  console.log(name); // 'nopeion'

  // Set default only if key does not exist yet
  await db.ensure('user.1.theme', 'dark');

  // Atomic read-modify-write inside the queue
  const visits = await db.update<number>('stats.visits', (current) => (current ?? 0) + 1);
  console.log(visits); // 1
}

main();
```

### CommonJS (`require`)

```js
const { NopeDB } = require('nope.db');

const db = new NopeDB(); // Using all default settings

(async () => {
  await db.set('counter', 10);
  await db.add('counter', 5);
  const count = await db.get('counter');
  console.log(count); // 15
})();
```

## API Reference

All methods are asynchronous and return a `Promise`.

### `new NopeDB(settings?)`

Creates a new database instance.

- **`settings`** (optional):
  - **`path`** (`string`): Path to the `.json` database file. Default: `'./db.json'`.
  - **`spaces`** (`number`): Non-negative integer indentation for JSON formatting. Default: `2`.
  - **`separator`** (`string`): Single character for nested object paths. Default: `'.'`.

### Core Methods

| Method | Description | Returns |
| --- | --- | --- |
| `set<T>(id, value)` | Sets or updates a key. | `Promise<T>` |
| `get<T>(id)` | Reads a key, or `null` if not found. | `Promise<T \| null>` |
| `ensure<T>(id, defaultValue)` | Returns existing value if present (including stored `null`), otherwise stores and returns `defaultValue`. | `Promise<T>` |
| `update<T>(id, updater)` | Atomically reads, transforms `(current, exists) => next`, and saves inside the queue. | `Promise<T>` |
| `has(id)` | Checks whether a key exists (distinguishes stored `null` from missing keys). | `Promise<boolean>` |
| `delete(id)` | Deletes a key. | `Promise<boolean>` |
| `all<T>()` | Returns the entire root JSON object. | `Promise<T>` |
| `clear({ confirm: true })` | Clears all data (requires `{ confirm: true }`). | `Promise<true>` |

### Numeric Methods

- **`add(id, value)`**: Adds a finite number to a key (creates it starting at `0` if missing). Returns `Promise<number>`.
- **`subtract(id, value)`**: Subtracts a finite number from a key. Returns `Promise<number>`.

### Array Methods

- **`push<T>(id, ...values)`**: Appends one or more items to an array (creates it if missing). Returns `Promise<T[]>`.
- **`unshift<T>(id, ...values)`**: Prepends one or more items to an array. Returns `Promise<T[]>`.
- **`pull<T>(id, value)`**: Removes all matching occurrences (`!==`) from an array. Returns `Promise<T[]>`.

### Inspection Methods

- **`keys(id?)`**: Returns keys of the root database or nested object at `id`. Returns `Promise<string[]>`.
- **`values<T>(id?)`**: Returns values of the root database or nested object at `id`. Returns `Promise<T[]>`.
- **`entries<T>(id?)`**: Returns `[key, value]` pairs of the root database or nested object at `id`. Returns `Promise<Array<[string, T]>>`.
- **`count(id?)`**: Returns key count of the root/nested object, or length if the target is an array (`0` if missing). Returns `Promise<number>`.
- **`randomKey(id?)`**: Returns a random key from the root or nested object, or `null` if empty. Returns `Promise<string | null>`.

### Backup & Restore

- **`backup(filePath)`**: Writes a snapshot of the database to a `.json` file (creating parent directories if needed). Returns `Promise<true>`.
- **`loadBackup(filePath)`**: Validates and loads a `.json` object backup into the database. Returns `Promise<true>`.

### Aliases

- **`fetch<T>(id)`**: Alias for `get<T>(id)`.
- **`remove(id)`**: Alias for `delete(id)`.
- **`reset(options)`**: Alias for `clear(options)`.

## Errors

All failed operations throw or reject with `DatabaseError`:

```ts
import { NopeDB, DatabaseError } from 'nope.db';

const db = new NopeDB();

try {
  await db.set('user', 10);
  await db.add('user', 5);
} catch (error) {
  if (error instanceof DatabaseError) {
    console.error(error.message);
  }
}
```

## Contributing and Security

See [CONTRIBUTING.md](CONTRIBUTING.md) and [CHANGELOG.md](CHANGELOG.md).
Report security problems privately as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
