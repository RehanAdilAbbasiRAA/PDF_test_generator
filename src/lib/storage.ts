"use client";

import type { Bank } from "./types";
import type { TestSession, AttemptSummary } from "./quiz";

/* Tiny IndexedDB key/value store for question banks (they can be large). */
const DB_NAME = "pdf-test-generator";
const STORE = "banks";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const r = fn(t.objectStore(STORE));
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export async function loadBanks(): Promise<Bank[]> {
  try {
    const all = await tx<Bank[]>("readonly", (s) => s.getAll() as IDBRequest<Bank[]>);
    return all.sort((a, b) => a.createdAt - b.createdAt);
  } catch {
    return [];
  }
}

export const saveBank = (b: Bank) => tx("readwrite", (s) => s.put(b));
export const deleteBank = (id: string) => tx("readwrite", (s) => s.delete(id));

/* Small things in localStorage */
const SEEN_KEY = "ptg:seen";
const SESSION_KEY = "ptg:session";
const HISTORY_KEY = "ptg:history";
const PREFS_KEY = "ptg:prefs";

function readJson<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function writeJson(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* storage full or unavailable */
  }
}

export const getSeen = () => new Set(readJson<string[]>(SEEN_KEY, []));
export function addSeen(ids: string[]) {
  const s = getSeen();
  ids.forEach((i) => s.add(i));
  writeJson(SEEN_KEY, [...s]);
}
export function clearSeenFor(prefix: string) {
  writeJson(
    SEEN_KEY,
    [...getSeen()].filter((i) => !i.startsWith(prefix + "-")),
  );
}

export const loadSession = () => readJson<TestSession | null>(SESSION_KEY, null);
export const saveSession = (s: TestSession | null) => (s ? writeJson(SESSION_KEY, s) : localStorage.removeItem(SESSION_KEY));

export const loadHistory = () => readJson<AttemptSummary[]>(HISTORY_KEY, []);
export function pushHistory(a: AttemptSummary) {
  writeJson(HISTORY_KEY, [a, ...loadHistory()].slice(0, 30));
}

export interface Prefs {
  sound: boolean;
  engine: "system" | "kokoro";
  voice?: string;
  kokoroVoice: string;
  rate: number;
  autoRead: boolean;
}
const DEFAULT_PREFS: Prefs = { sound: true, engine: "system", kokoroVoice: "af_heart", rate: 1, autoRead: false };
export const loadPrefs = (): Prefs => ({ ...DEFAULT_PREFS, ...readJson<Partial<Prefs>>(PREFS_KEY, {}) });
export const savePrefs = (p: Prefs) => writeJson(PREFS_KEY, p);

/* Listen-mode position per selection */
const LISTEN_KEY = "ptg:listen";
export const loadListenPos = (key: string) => readJson<Record<string, number>>(LISTEN_KEY, {})[key] ?? 0;
export function saveListenPos(key: string, i: number) {
  writeJson(LISTEN_KEY, { ...readJson<Record<string, number>>(LISTEN_KEY, {}), [key]: i });
}
