"use client";

/**
 * Offline-first persistence layer backed by IndexedDB (no external deps).
 *
 * Stores:
 *   kv      — arbitrary JSON snapshots (app snapshot, auth session)
 *   outbox  — queued outbound messages waiting for connectivity
 */

const DB_NAME = "vertex-offline";
const DB_VERSION = 1;
const STORE_KV = "kv";
const STORE_OUTBOX = "outbox";

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB unavailable"));
  }
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
      if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
        db.createObjectStore(STORE_OUTBOX, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx<T>(
  store: string,
  mode: IDBTransactionMode,
  run: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode);
        const req = run(t.objectStore(store));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }),
  );
}

/* ------------------------------- kv ------------------------------- */

export async function offlineGet<T>(key: string): Promise<T | null> {
  try {
    const v = await tx<unknown>(STORE_KV, "readonly", (s) => s.get(key));
    return (v ?? null) as T | null;
  } catch {
    return null;
  }
}

export async function offlineSet(key: string, value: unknown): Promise<void> {
  try {
    await tx(STORE_KV, "readwrite", (s) => s.put(value, key));
  } catch {
    /* storage full/blocked — non-fatal */
  }
}

export async function offlineDel(key: string): Promise<void> {
  try {
    await tx(STORE_KV, "readwrite", (s) => s.delete(key));
  } catch {
    /* ignore */
  }
}

/* ----------------------------- outbox ----------------------------- */

export interface OutboxPush {
  userIds?: string[];
  broadcast?: boolean;
  title: string;
  body: string;
  url: string;
  tag?: string;
}

export interface OutboxItem {
  /** client-generated id; also used to tag the pending UI message */
  id: string;
  /** channel slug (community) or dm conversation id */
  channelId: string;
  /** resolved community group id — survives slug-map reloads */
  groupId: string | null;
  isDm: boolean;
  text: string;
  replyTo?: string;
  /** Slack-style thread root for community replies */
  threadRootId?: string;
  createdAt: string;
  /** push notification to dispatch for recipients once the send succeeds */
  push?: OutboxPush;
}

export async function outboxAdd(item: OutboxItem): Promise<void> {
  try {
    await tx(STORE_OUTBOX, "readwrite", (s) => s.put(item));
  } catch {
    /* ignore */
  }
}

export async function outboxAll(): Promise<OutboxItem[]> {
  try {
    const all = await tx<OutboxItem[]>(STORE_OUTBOX, "readonly", (s) => s.getAll());
    return (all ?? []).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  } catch {
    return [];
  }
}

export async function outboxRemove(id: string): Promise<void> {
  try {
    await tx(STORE_OUTBOX, "readwrite", (s) => s.delete(id));
  } catch {
    /* ignore */
  }
}

export function newClientId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `c-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function isOffline(): boolean {
  return typeof navigator !== "undefined" && !navigator.onLine;
}
