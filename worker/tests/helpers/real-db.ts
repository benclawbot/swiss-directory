/**
 * real-db.ts — D1-compatible wrapper around the real dev.db SQLite file
 * Use this in tests instead of mocks to get real data from our seed DB.
 */
import Database from 'better-sqlite3';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

// Compute __dirname equivalent in ESM
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DB_PATH = resolve(__dirname, '../../dev.db');

let _db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!_db) {
    _db = new Database(DB_PATH, { readonly: false });
    _db.pragma('journal_mode = WAL');
    _db.pragma('foreign_keys = ON');
  }
  return _db;
}

export function closeDb() {
  if (_db) {
    _db.close();
    _db = null;
  }
}

// ─── D1 Prepared Statement wrapper ─────────────────────────────────────────────

class RealPreparedStatement {
  private db: Database.Database;
  private query: string;
  private bindings: any[] = [];

  constructor(db: Database.Database, query: string) {
    this.db = db;
    this.query = query;
  }

  bind(...args: any[]): this {
    this.bindings = args;
    return this;
  }

  async first<T = Record<string, any>>(): Promise<T | null> {
    try {
      // Detect if it's a SELECT query
      const isSelect = /^\s*(select|pragma)/i.test(this.query.trim());
      if (isSelect) {
        const stmt = this.db.prepare(this.query);
        const result = stmt.get(...this.bindings) as Record<string, any> | undefined;
        if (!result) return null;
        // Convert Buffer values to strings (D1 returns TEXT as strings)
        return this._normalizeRow(result) as T;
      }
      // For non-SELECT, run and return changes
      const { changes } = this._run();
      return { changes } as unknown as T;
    } catch (e: any) {
      console.error(`[RealDB first()] Error: ${e.message} — query: ${this.query}`);
      return null;
    }
  }

  async all<T = Record<string, any>>(): Promise<{ results: T[] }> {
    try {
      const isSelect = /^\s*(select|pragma)/i.test(this.query.trim());
      if (isSelect) {
        const stmt = this.db.prepare(this.query);
        const rows = (stmt.all(...this.bindings) as Record<string, any>[]).map(r => this._normalizeRow(r));
        return { results: rows as T[] };
      }
      // Non-SELECT — run and return empty results
      this._run();
      return { results: [] };
    } catch (e: any) {
      console.error(`[RealDB all()] Error: ${e.message} — query: ${this.query}`);
      return { results: [] };
    }
  }

  async run(): Promise<{ success: boolean; meta: { changes: number; last_row_id: number } }> {
    try {
      const { changes, lastInsertRowid } = this._run();
      return { success: true, meta: { changes, last_row_id: Number(lastInsertRowid) } };
    } catch (e: any) {
      console.error(`[RealDB run()] Error: ${e.message} — query: ${this.query}`);
      return { success: false, meta: { changes: 0, last_row_id: 0 } };
    }
  }

  private _run(): { changes: number; lastInsertRowid: number } {
    const stmt = this.db.prepare(this.query);
    const info = stmt.run(...this.bindings);
    return { changes: info.changes, lastInsertRowid: info.lastInsertRowid };
  }

  private _normalizeRow(row: Record<string, any>): Record<string, any> {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(row)) {
      if (v instanceof Uint8Array || Buffer.isBuffer(v)) {
        // Binary → hex string
        out[k] = Buffer.from(v).toString('hex');
      } else if (typeof v === 'bigint') {
        out[k] = Number(v);
      } else {
        out[k] = v;
      }
    }
    return out;
  }
}

// ─── D1 Database wrapper ───────────────────────────────────────────────────────

export interface D1Database {
  prepare(query: string): RealPreparedStatement;
  exec(sql: string): Promise<void>;
  batch(queries: RealPreparedStatement[]): Promise<{ results: any[] }>;
}

export function createRealDatabase(): D1Database {
  const db = getDb();
  return {
    prepare(query: string): RealPreparedStatement {
      return new RealPreparedStatement(db, query);
    },
    async exec(sql: string): Promise<void> {
      db.exec(sql);
    },
    async batch(queries: RealPreparedStatement[]): Promise<{ results: any[] }> {
      const results: any[] = [];
      for (const q of queries) {
        results.push(await q.all());
      }
      return { results };
    },
  };
}

// ─── Mock R2 for photo URL generation ────────────────────────────────────────

export function createMockR2() {
  return {
    key: '',
    async createSignedUrl(opts: { key: string; expiresIn?: number }) {
      return `https://mock-r2.example.com/${opts.key}?signed=1`;
    },
    async head(key: string) {
      return { key, size: 0, httpMetadata: {}, customMetadata: {} };
    },
  };
}
