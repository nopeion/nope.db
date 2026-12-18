import fs from 'node:fs/promises';
import path from 'node:path';
import { DatabaseError } from './error.js';

export interface ClearOptions {
    confirm: boolean;
}

export type UpdateCallback<T = any> = (current: T | null, exists: boolean) => T | Promise<T>;

interface StorageManagerSettings {
    file: string;
    spaces: number;
    separator: string;
}

interface FindResult {
    exists: boolean;
    value: any;
}

function safeJsonReviver(key: string, value: unknown): unknown {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
        return undefined;
    }
    return value;
}

function isPlainObject(value: unknown): value is Record<string, any> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export class StorageManager {
    private static queues = new Map<string, Promise<any>>();
    private file: string;
    private spaces: number;
    private separator: string;
    private errors = {
        dataNotANumber: "Existing data for this ID is not of type 'number'.",
        mustBeANumber: 'The provided value must be a finite number.',
        mustBeArray: "The existing data must be of type 'array'.",
        mustBeFunction: 'The updater must be a function.',
        nonValidID:
            'Invalid ID. It cannot be empty, start/end with a separator, contain repeated separators, or use unsafe path segments.',
        undefinedID: 'ID is undefined.',
        undefinedValue: 'Value is undefined.',
        parseError: 'Failed to parse database file. Check for corrupt JSON.',
        invalidRoot: 'Database root must be a JSON object.',
        clearConfirm: 'Accidental clear prevented. Must pass { confirm: true } to clear().',
    };

    constructor(settings: StorageManagerSettings) {
        this.file = settings.file;
        this.spaces = settings.spaces;
        this.separator = settings.separator;

        this._enqueue(async () => {
            try {
                await fs.access(this.file);
            } catch (error: any) {
                if (error?.code === 'ENOENT') {
                    await this._write({});
                    return;
                }
                throw new DatabaseError(`Unable to access database file: ${error?.message ?? error}`);
            }
        });
    }

    private _enqueue<T>(task: () => Promise<T>): Promise<T> {
        const currentQueue = StorageManager.queues.get(this.file) ?? Promise.resolve();
        const nextTask = currentQueue.catch(() => {}).then(task);
        StorageManager.queues.set(this.file, nextTask);
        nextTask
            .finally(() => {
                if (StorageManager.queues.get(this.file) === nextTask) {
                    StorageManager.queues.delete(this.file);
                }
            })
            .catch(() => {});
        return nextTask;
    }

    private async _read(): Promise<Record<string, any>> {
        try {
            const raw = await fs.readFile(this.file, 'utf-8');
            const parsed = JSON.parse(raw, safeJsonReviver);
            if (!isPlainObject(parsed)) {
                throw new DatabaseError(this.errors.invalidRoot);
            }
            return parsed;
        } catch (error: any) {
            if (error instanceof DatabaseError) {
                throw error;
            }
            if (error?.code === 'ENOENT') {
                await this._write({});
                return {};
            }
            if (error instanceof SyntaxError) {
                throw new DatabaseError(this.errors.parseError);
            }
            throw new DatabaseError(`Unable to read database file: ${error?.message ?? error}`);
        }
    }

    private async _write(data: Record<string, any>, targetFile: string = this.file): Promise<void> {
        const dir = path.dirname(targetFile);
        const base = path.basename(targetFile);
        const suffix = `${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}`;
        const tempFile = path.join(dir, `.${base}.${suffix}.tmp`);
        try {
            await fs.mkdir(dir, { recursive: true });
            await fs.writeFile(tempFile, JSON.stringify(data, null, this.spaces));
            await this._rename(tempFile, targetFile);
        } catch (error) {
            await fs.rm(tempFile, { force: true });
            throw error;
        }
    }

    private async _rename(tempFile: string, targetFile: string): Promise<void> {
        const maxAttempts = 10;
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
            try {
                await fs.rename(tempFile, targetFile);
                return;
            } catch (error: any) {
                const retriable = error?.code === 'EPERM' || error?.code === 'EACCES';
                if (attempt === maxAttempts || !retriable) {
                    throw error;
                }
                await new Promise((resolve) => setTimeout(resolve, 20 * attempt));
            }
        }
    }

    private _parsePath(id: string): string[] {
        if (
            typeof id !== 'string' ||
            !id ||
            id.startsWith(this.separator) ||
            id.endsWith(this.separator) ||
            id.includes(this.separator + this.separator)
        ) {
            throw new DatabaseError(this.errors.nonValidID);
        }
        const parts = id.split(this.separator);
        if (parts.some((part) => part === '__proto__' || part === 'constructor' || part === 'prototype')) {
            throw new DatabaseError(this.errors.nonValidID);
        }
        return parts;
    }

    private _find(data: Record<string, any>, id: string): FindResult {
        const parts = this._parsePath(id);
        let current: any = data;
        for (const part of parts) {
            if (typeof current !== 'object' || current === null) {
                return { exists: false, value: null };
            }
            if (!Object.hasOwn(current, part)) {
                return { exists: false, value: null };
            }
            current = current[part];
        }
        return { exists: true, value: current };
    }

    private _findAndSet(data: Record<string, any>, id: string, value: any): Record<string, any> {
        const parts = this._parsePath(id);
        let current: any = data;
        for (let i = 0; i < parts.length; i++) {
            const part = parts[i];
            if (i === parts.length - 1) {
                current[part] = value;
            } else {
                if (!isPlainObject(current[part])) {
                    current[part] = {};
                }
                current = current[part];
            }
        }
        return data;
    }

    public set<T = any>(id: string, value: T): Promise<T> {
        return this._enqueue(async () => {
            if (!id) throw new DatabaseError(this.errors.undefinedID);
            if (value === undefined) throw new DatabaseError(this.errors.undefinedValue);

            const data = await this._read();
            this._findAndSet(data, id, value);
            await this._write(data);
            return value;
        });
    }

    public get<T = any>(id: string): Promise<T | null> {
        return this._enqueue(async () => {
            if (!id) throw new DatabaseError(this.errors.undefinedID);
            const data = await this._read();
            const result = this._find(data, id);
            return result.exists ? (result.value as T) : null;
        });
    }

    public ensure<T = any>(id: string, defaultValue: T): Promise<T> {
        return this._enqueue(async () => {
            if (!id) throw new DatabaseError(this.errors.undefinedID);
            if (defaultValue === undefined) throw new DatabaseError(this.errors.undefinedValue);

            const data = await this._read();
            const result = this._find(data, id);
            if (result.exists) {
                return result.value as T;
            }

            this._findAndSet(data, id, defaultValue);
            await this._write(data);
            return defaultValue;
        });
    }

    public update<T = any>(id: string, updater: UpdateCallback<T>): Promise<T> {
        return this._enqueue(async () => {
            if (!id) throw new DatabaseError(this.errors.undefinedID);
            if (typeof updater !== 'function') throw new DatabaseError(this.errors.mustBeFunction);

            const data = await this._read();
            const result = this._find(data, id);
            const nextValue = await updater(result.exists ? (result.value as T) : null, result.exists);

            if (nextValue === undefined) {
                throw new DatabaseError(this.errors.undefinedValue);
            }

            this._findAndSet(data, id, nextValue);
            await this._write(data);
            return nextValue;
        });
    }

    public add(id: string, value: number): Promise<number> {
        return this._enqueue(async () => {
            if (!id) throw new DatabaseError(this.errors.undefinedID);
            if (value === undefined) throw new DatabaseError(this.errors.undefinedValue);
            if (typeof value !== 'number' || !Number.isFinite(value)) {
                throw new DatabaseError(this.errors.mustBeANumber);
            }

            const data = await this._read();
            const result = this._find(data, id);
            const currentVal = result.value;

            if (result.exists && typeof currentVal !== 'number') {
                throw new DatabaseError(this.errors.dataNotANumber);
            }

            const newVal = (result.exists ? currentVal : 0) + value;
            this._findAndSet(data, id, newVal);
            await this._write(data);
            return newVal;
        });
    }

    public subtract(id: string, value: number): Promise<number> {
        return this._enqueue(async () => {
            if (!id) throw new DatabaseError(this.errors.undefinedID);
            if (value === undefined) throw new DatabaseError(this.errors.undefinedValue);
            if (typeof value !== 'number' || !Number.isFinite(value)) {
                throw new DatabaseError(this.errors.mustBeANumber);
            }

            const data = await this._read();
            const result = this._find(data, id);
            const currentVal = result.value;

            if (result.exists && typeof currentVal !== 'number') {
                throw new DatabaseError(this.errors.dataNotANumber);
            }

            const newVal = (result.exists ? currentVal : 0) - value;
            this._findAndSet(data, id, newVal);
            await this._write(data);
            return newVal;
        });
    }

    public all<T extends Record<string, any> = Record<string, any>>(): Promise<T> {
        return this._enqueue(() => this._read() as Promise<T>);
    }

    public has(id: string): Promise<boolean> {
        return this._enqueue(async () => {
            if (!id) throw new DatabaseError(this.errors.undefinedID);
            const data = await this._read();
            return this._find(data, id).exists;
        });
    }

    public delete(id: string): Promise<boolean> {
        return this._enqueue(async () => {
            if (!id) throw new DatabaseError(this.errors.undefinedID);

            const data = await this._read();
            const parts = this._parsePath(id);
            let current: any = data;

            for (let i = 0; i < parts.length; i++) {
                const part = parts[i];
                if (typeof current !== 'object' || current === null) {
                    return false;
                }
                if (i === parts.length - 1) {
                    if (!Object.hasOwn(current, part)) return false;
                    delete current[part];
                } else {
                    if (!Object.hasOwn(current, part)) return false;
                    current = current[part];
                }
            }

            await this._write(data);
            return true;
        });
    }

    public clear(options: ClearOptions): Promise<true> {
        return this._enqueue(async (): Promise<true> => {
            if (options?.confirm !== true) {
                throw new DatabaseError(this.errors.clearConfirm);
            }
            await this._write({});
            return true;
        });
    }

    public push<T = any>(id: string, ...values: T[]): Promise<T[]> {
        return this._enqueue(async () => {
            if (!id) throw new DatabaseError(this.errors.undefinedID);
            if (values.length === 0 || values.some((value) => value === undefined)) {
                throw new DatabaseError(this.errors.undefinedValue);
            }

            const data = await this._read();
            const result = this._find(data, id);
            let arr = result.value;

            if (!result.exists) {
                arr = [];
            } else if (!Array.isArray(arr)) {
                throw new DatabaseError(this.errors.mustBeArray);
            }

            arr.push(...values);
            this._findAndSet(data, id, arr);
            await this._write(data);
            return arr as T[];
        });
    }

    public unshift<T = any>(id: string, ...values: T[]): Promise<T[]> {
        return this._enqueue(async () => {
            if (!id) throw new DatabaseError(this.errors.undefinedID);
            if (values.length === 0 || values.some((value) => value === undefined)) {
                throw new DatabaseError(this.errors.undefinedValue);
            }

            const data = await this._read();
            const result = this._find(data, id);
            let arr = result.value;

            if (!result.exists) {
                arr = [];
            } else if (!Array.isArray(arr)) {
                throw new DatabaseError(this.errors.mustBeArray);
            }

            arr.unshift(...values);
            this._findAndSet(data, id, arr);
            await this._write(data);
            return arr as T[];
        });
    }

    public pull<T = any>(id: string, value: T): Promise<T[]> {
        return this._enqueue(async () => {
            if (!id) throw new DatabaseError(this.errors.undefinedID);

            const data = await this._read();
            const result = this._find(data, id);

            if (!result.exists) {
                return [];
            }
            if (!Array.isArray(result.value)) {
                throw new DatabaseError(this.errors.mustBeArray);
            }

            const filtered = result.value.filter((item) => item !== value);
            if (filtered.length === result.value.length) {
                return result.value as T[];
            }

            this._findAndSet(data, id, filtered);
            await this._write(data);
            return filtered as T[];
        });
    }

    public keys(id?: string): Promise<string[]> {
        return this._enqueue(async () => {
            const data = await this._read();
            let target: unknown = data;

            if (id !== undefined) {
                const result = this._find(data, id);
                if (!result.exists) return [];
                target = result.value;
            }

            if (!isPlainObject(target)) {
                return [];
            }
            return Object.keys(target);
        });
    }

    public values<T = any>(id?: string): Promise<T[]> {
        return this._enqueue(async () => {
            const data = await this._read();
            let target: unknown = data;

            if (id !== undefined) {
                const result = this._find(data, id);
                if (!result.exists) return [];
                target = result.value;
            }

            if (!isPlainObject(target)) {
                return [];
            }
            return Object.values(target) as T[];
        });
    }

    public entries<T = any>(id?: string): Promise<Array<[string, T]>> {
        return this._enqueue(async () => {
            const data = await this._read();
            let target: unknown = data;

            if (id !== undefined) {
                const result = this._find(data, id);
                if (!result.exists) return [];
                target = result.value;
            }

            if (!isPlainObject(target)) {
                return [];
            }
            return Object.entries(target) as Array<[string, T]>;
        });
    }

    public count(id?: string): Promise<number> {
        return this._enqueue(async () => {
            const data = await this._read();
            let target: unknown = data;

            if (id !== undefined) {
                const result = this._find(data, id);
                if (!result.exists) return 0;
                target = result.value;
            }

            if (Array.isArray(target)) {
                return target.length;
            }
            if (isPlainObject(target)) {
                return Object.keys(target).length;
            }
            return 0;
        });
    }

    public randomKey(id?: string): Promise<string | null> {
        return this._enqueue(async () => {
            const data = await this._read();
            let target: unknown = data;

            if (id !== undefined) {
                const result = this._find(data, id);
                if (!result.exists) return null;
                target = result.value;
            }

            if (!isPlainObject(target)) {
                return null;
            }
            const keys = Object.keys(target);
            if (keys.length === 0) return null;
            return keys[Math.floor(Math.random() * keys.length)];
        });
    }

    public backup(filePath: string): Promise<true> {
        return this._enqueue(async (): Promise<true> => {
            if (!filePath || typeof filePath !== 'string') {
                throw new DatabaseError('Invalid backup file path provided.');
            }
            if (!filePath.endsWith('.json')) {
                throw new DatabaseError("The backup file path must end with '.json'.");
            }
            const data = await this._read();
            await this._write(data, filePath);
            return true;
        });
    }

    public loadBackup(filePath: string): Promise<true> {
        return this._enqueue(async (): Promise<true> => {
            if (!filePath || typeof filePath !== 'string') {
                throw new DatabaseError('Invalid backup file path provided.');
            }

            let backupData: unknown;
            try {
                const data = await fs.readFile(filePath, 'utf-8');
                backupData = JSON.parse(data, safeJsonReviver);
            } catch {
                throw new DatabaseError(`Failed to read or parse backup file: ${filePath}`);
            }

            if (!isPlainObject(backupData)) {
                throw new DatabaseError('Backup file root must be a JSON object.');
            }

            await this._write(backupData);
            return true;
        });
    }
}
