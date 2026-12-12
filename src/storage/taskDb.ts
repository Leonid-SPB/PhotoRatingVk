import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { APP_CONFIG } from '../config/constants';
import type { RatingScanCheckpoint } from '../domain/types';

interface PhotoRatingDbSchema extends DBSchema {
  checkpoints: {
    key: string;
    value: RatingScanCheckpoint;
    indexes: {
      by_updatedAt: number;
    };
  };
}

export interface TaskDb {
  saveCheckpoint(checkpoint: RatingScanCheckpoint): Promise<void>;
  getCheckpoint(id: string): Promise<RatingScanCheckpoint | null>;
  listCheckpoints(): Promise<RatingScanCheckpoint[]>;
  deleteCheckpoint(id: string): Promise<void>;
  clearCheckpoints(): Promise<void>;
}

export function createMemoryTaskDb(): TaskDb {
  const checkpoints = new Map<string, RatingScanCheckpoint>();

  return {
    async saveCheckpoint(checkpoint: RatingScanCheckpoint): Promise<void> {
      checkpoints.set(checkpoint.id, structuredClone(checkpoint));
    },

    async getCheckpoint(id: string): Promise<RatingScanCheckpoint | null> {
      const found = checkpoints.get(id);
      return found ? structuredClone(found) : null;
    },

    async listCheckpoints(): Promise<RatingScanCheckpoint[]> {
      return Array.from(checkpoints.values())
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map((c) => structuredClone(c));
    },

    async deleteCheckpoint(id: string): Promise<void> {
      checkpoints.delete(id);
    },

    async clearCheckpoints(): Promise<void> {
      checkpoints.clear();
    },
  };
}

export function createIndexedDbTaskDb(dbName: string = APP_CONFIG.IDB_NAME): TaskDb {
  let dbPromise: Promise<IDBPDatabase<PhotoRatingDbSchema>> | null = null;

  function getDb(): Promise<IDBPDatabase<PhotoRatingDbSchema>> {
    if (!dbPromise) {
      dbPromise = openDB<PhotoRatingDbSchema>(dbName, APP_CONFIG.IDB_VERSION, {
        upgrade(db) {
          if (!db.objectStoreNames.contains('checkpoints')) {
            const cpStore = db.createObjectStore('checkpoints', { keyPath: 'id' });
            cpStore.createIndex('by_updatedAt', 'updatedAt');
          }
        },
      });
    }
    return dbPromise;
  }

  return {
    async saveCheckpoint(checkpoint: RatingScanCheckpoint): Promise<void> {
      const db = await getDb();
      await db.put('checkpoints', checkpoint);
    },

    async getCheckpoint(id: string): Promise<RatingScanCheckpoint | null> {
      const db = await getDb();
      return (await db.get('checkpoints', id)) ?? null;
    },

    async listCheckpoints(): Promise<RatingScanCheckpoint[]> {
      const db = await getDb();
      const all = await db.getAll('checkpoints');
      return all.sort((a, b) => b.updatedAt - a.updatedAt);
    },

    async deleteCheckpoint(id: string): Promise<void> {
      const db = await getDb();
      await db.delete('checkpoints', id);
    },

    async clearCheckpoints(): Promise<void> {
      const db = await getDb();
      await db.clear('checkpoints');
    },
  };
}

export function createTaskDb(): TaskDb {
  if (typeof indexedDB === 'undefined') {
    return createMemoryTaskDb();
  }
  const idb = createIndexedDbTaskDb(APP_CONFIG.IDB_NAME);
  const fallback = createMemoryTaskDb();
  let useFallback = false;

  async function withFallback<T>(op: (db: TaskDb) => Promise<T>): Promise<T> {
    if (useFallback) return op(fallback);
    try {
      return await op(idb);
    } catch {
      useFallback = true;
      return op(fallback);
    }
  }

  return {
    saveCheckpoint: (cp) => withFallback((db) => db.saveCheckpoint(cp)),
    getCheckpoint: (id) => withFallback((db) => db.getCheckpoint(id)),
    listCheckpoints: () => withFallback((db) => db.listCheckpoints()),
    deleteCheckpoint: (id) => withFallback((db) => db.deleteCheckpoint(id)),
    clearCheckpoints: () => withFallback((db) => db.clearCheckpoints()),
  };
}
