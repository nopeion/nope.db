import * as pathUtils from 'node:path';
import { DatabaseError } from './error.js';
import { type ClearOptions, StorageManager, type UpdateCallback } from './utils.js';

export interface NopeDbSettings {
    path?: string;
    spaces?: number;
    separator?: string;
}

interface ResolvedNopeDbSettings {
    path: string;
    file: string;
    spaces: number;
    separator: string;
}

export class NopeDB {
    private settings: ResolvedNopeDbSettings;
    private storage: StorageManager;

    /**
     * Creates a new database instance or loads an existing one.
     * @param {NopeDbSettings} [settings] Database settings.
     * @throws {DatabaseError} Throws an error if the provided settings are invalid.
     */
    constructor(settings: NopeDbSettings = {}) {
        const defaultPath = pathUtils.join(process.cwd(), 'db.json');

        const path = settings.path ?? defaultPath;
        const spaces = settings.spaces ?? 2;
        const separator = settings.separator ?? '.';

        if (typeof path !== 'string') throw new DatabaseError("The 'path' setting must be a string.");
        if (!path.endsWith('.json')) throw new DatabaseError("The database 'path' must end with '.json'.");
        if (typeof spaces !== 'number' || !Number.isInteger(spaces) || spaces < 0)
            throw new DatabaseError("The 'spaces' setting must be a non-negative integer.");
        if (typeof separator !== 'string') throw new DatabaseError("The 'separator' setting must be a string.");
        if (separator.length !== 1) throw new DatabaseError("Invalid 'separator'. Must be a single character.");

        this.settings = {
            path,
            spaces,
            separator,
            file: pathUtils.resolve(path),
        };

        this.storage = new StorageManager({
            file: this.settings.file,
            spaces: this.settings.spaces,
            separator: this.settings.separator,
        });
    }

    /**
     * Adds a value to an element in the database.
     * @returns {Promise<number>} The total result.
     */
    public add(id: string, value: number): Promise<number> {
        return this.storage.add(id, value);
    }

    /**
     * Returns all data in the database.
     * @returns {Promise<T>} All data.
     */
    public all<T extends Record<string, any> = Record<string, any>>(): Promise<T> {
        return this.storage.all<T>();
    }

    /**
     * Clears all data in the database.
     * Requires a confirmation object to prevent accidental deletion.
     * @param {ClearOptions} options Must be { confirm: true }
     * @returns {Promise<true>}
     */
    public clear(options: ClearOptions): Promise<true> {
        return this.storage.clear(options);
    }

    /**
     * Deletes an element from the database.
     * @returns {Promise<boolean>} Indicates if the deletion was successful.
     */
    public delete(id: string): Promise<boolean> {
        return this.storage.delete(id);
    }

    /**
     * Gets an element from the database.
     * @returns {Promise<T | null>} The requested data, or null if not found.
     */
    public get<T = any>(id: string): Promise<T | null> {
        return this.storage.get<T>(id);
    }

    /**
     * Returns the existing value at ID if present, otherwise stores and returns defaultValue atomically.
     * @returns {Promise<T>} The existing or newly stored value.
     */
    public ensure<T = any>(id: string, defaultValue: T): Promise<T> {
        return this.storage.ensure<T>(id, defaultValue);
    }

    /**
     * Atomically reads, transforms, and saves the value at ID inside the write queue.
     * @returns {Promise<T>} The updated value.
     */
    public update<T = any>(id: string, updater: UpdateCallback<T>): Promise<T> {
        return this.storage.update<T>(id, updater);
    }

    /**
     * Checks if data exists in the database.
     * @returns {Promise<boolean>} Indicates the presence of the data.
     */
    public has(id: string): Promise<boolean> {
        return this.storage.has(id);
    }

    /**
     * Pushes one or more elements into an array in the database.
     * @returns {Promise<T[]>} The updated array.
     */
    public push<T = any>(id: string, ...values: T[]): Promise<T[]> {
        return this.storage.push<T>(id, ...values);
    }

    /**
     * Prepends one or more elements to an array in the database.
     * @returns {Promise<T[]>} The updated array.
     */
    public unshift<T = any>(id: string, ...values: T[]): Promise<T[]> {
        return this.storage.unshift<T>(id, ...values);
    }

    /**
     * Removes all occurrences of a value from an array in the database.
     * @returns {Promise<T[]>} The updated array.
     */
    public pull<T = any>(id: string, value: T): Promise<T[]> {
        return this.storage.pull<T>(id, value);
    }

    /**
     * Returns the keys of the database, or of the object stored at a given ID.
     * @param {string} [id] Optional ID to read keys from.
     * @returns {Promise<string[]>} The keys.
     */
    public keys(id?: string): Promise<string[]> {
        return this.storage.keys(id);
    }

    /**
     * Returns the values of the database, or of the object stored at a given ID.
     * @param {string} [id] Optional ID to read values from.
     * @returns {Promise<T[]>} The values.
     */
    public values<T = any>(id?: string): Promise<T[]> {
        return this.storage.values<T>(id);
    }

    /**
     * Returns the key-value entries of the database, or of the object stored at a given ID.
     * @param {string} [id] Optional ID to read entries from.
     * @returns {Promise<Array<[string, T]>>} The entries.
     */
    public entries<T = any>(id?: string): Promise<Array<[string, T]>> {
        return this.storage.entries<T>(id);
    }

    /**
     * Returns the number of keys in the database/object, or the length of an array at a given ID.
     * @param {string} [id] Optional ID to count items from.
     * @returns {Promise<number>} The count.
     */
    public count(id?: string): Promise<number> {
        return this.storage.count(id);
    }

    /**
     * Returns a random key of the database, or of the object stored at a given ID.
     * @param {string} [id] Optional ID to pick a key from.
     * @returns {Promise<string | null>} A random key, or null if empty or not an object.
     */
    public randomKey(id?: string): Promise<string | null> {
        return this.storage.randomKey(id);
    }

    /**
     * Sets or updates an element in the database.
     * @returns {Promise<T>} The value that was set.
     */
    public set<T = any>(id: string, value: T): Promise<T> {
        return this.storage.set<T>(id, value);
    }

    /**
     * Subtracts a value from an element in the database.
     * @returns {Promise<number>} The remaining result.
     */
    public subtract(id: string, value: number): Promise<number> {
        return this.storage.subtract(id, value);
    }

    /**
     * Creates a backup of the current database to a new file.
     * @param {string} filePath The full path for the backup file (e.g., './my-backup.json').
     * @returns {Promise<true>}
     */
    public backup(filePath: string): Promise<true> {
        return this.storage.backup(filePath);
    }

    /**
     * Loads data from a backup file, overwriting the current database.
     * @param {string} filePath The full path of the backup file to load.
     * @returns {Promise<true>}
     */
    public loadBackup(filePath: string): Promise<true> {
        return this.storage.loadBackup(filePath);
    }

    // --- Aliases ---

    /**
     * Gets an element from the database (alias for get).
     * @returns {Promise<T | null>} The requested data.
     */
    public fetch<T = any>(id: string): Promise<T | null> {
        return this.get<T>(id);
    }

    /**
     * Deletes an element from the database (alias for delete).
     * @returns {Promise<boolean>} Indicates if the deletion was successful.
     */
    public remove(id: string): Promise<boolean> {
        return this.delete(id);
    }

    /**
     * Clears all data in the database (alias for clear).
     * Requires a confirmation object to prevent accidental deletion.
     * @param {ClearOptions} options Must be { confirm: true }
     * @returns {Promise<true>}
     */
    public reset(options: ClearOptions): Promise<true> {
        return this.clear(options);
    }
}
