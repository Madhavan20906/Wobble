// Tiny promise wrapper around IndexedDB. All data stays on the phone.
import type { Features } from '../dsp/features';
import type { FanKind, MachineType } from '../dsp/machines';
import type { VerdictKey } from '../dsp/verdict';

export interface Machine {
  id: string;
  name: string;
  type: MachineType;
  blades?: number;
  /** Fans only; older machines have none and use the wide fan range. */
  fanKind?: FanKind;
  createdAt: number;
  baselineId: string | null;
}

export type ReadingMode = 'mic' | 'contact' | 'demo' | 'file';

export interface Reading {
  id: string;
  machineId: string;
  at: number;
  mode: ReadingMode;
  build: string;
  rpm: number | null;
  quality: 'good' | 'weak' | 'none';
  features: Features | null;
  accRpm: number | null;
  accFeatures: Features | null;
  accRateHz: number | null;
  confirmedBy2: boolean;
  verdict: VerdictKey;
  findings: VerdictKey[];
  d1: number | null;
  spectrum: { maxHz: number; db: number[] } | null;
  note?: string;
}

export interface TestLogEntry {
  id: string;
  at: number;
  build: string;
  machine: string;
  condition: string;
  groundTruthRpm: number | null;
  wobbleRpm: number | null;
  verdict: string;
  verdictCorrect: 'yes' | 'no' | 'n/a';
  changeNext: string;
  readingId?: string;
}

export interface AudioSample {
  id: string;
  name: string;
  at: number;
  sampleRate: number;
  samples: Float32Array;
}

const DB_NAME = 'wobble';
const VERSION = 1;
type StoreName = 'machines' | 'readings' | 'testlog' | 'samples';

let dbp: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('machines')) db.createObjectStore('machines', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('readings')) {
        const r = db.createObjectStore('readings', { keyPath: 'id' });
        r.createIndex('machineId', 'machineId');
      }
      if (!db.objectStoreNames.contains('testlog')) db.createObjectStore('testlog', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('samples')) db.createObjectStore('samples', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

function wrap<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function store(name: StoreName, mode: IDBTransactionMode = 'readonly'): Promise<IDBObjectStore> {
  const db = await open();
  return db.transaction(name, mode).objectStore(name);
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export async function put<T>(name: StoreName, value: T): Promise<void> {
  await wrap((await store(name, 'readwrite')).put(value));
}
export async function get<T>(name: StoreName, id: string): Promise<T | undefined> {
  return (await wrap((await store(name)).get(id))) as T | undefined;
}
export async function all<T>(name: StoreName): Promise<T[]> {
  return (await wrap((await store(name)).getAll())) as T[];
}
export async function del(name: StoreName, id: string): Promise<void> {
  await wrap((await store(name, 'readwrite')).delete(id));
}
export async function readingsFor(machineId: string): Promise<Reading[]> {
  const s = await store('readings');
  const list = (await wrap(s.index('machineId').getAll(machineId))) as Reading[];
  return list.sort((a, b) => a.at - b.at);
}
export async function deleteMachine(id: string): Promise<void> {
  for (const r of await readingsFor(id)) await del('readings', r.id);
  await del('machines', id);
}
export async function clearAll(): Promise<void> {
  for (const n of ['machines', 'readings', 'testlog', 'samples'] as StoreName[]) {
    await wrap((await store(n, 'readwrite')).clear());
  }
}
