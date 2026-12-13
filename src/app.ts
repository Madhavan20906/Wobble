// Shared application state.
import { loadSettings, saveSettings, type Settings } from './settings';
import { all, get, put, uid, type Machine, type Reading } from './store/db';
import type { Analysis } from './dsp/analyze';
import type { MotionSample } from './dsp/accel';
import type { Verdict } from './dsp/verdict';

export interface LastCapture {
  audio: { samples: Float32Array; sampleRate: number } | null;
  motion: MotionSample[] | null;
  source: 'mic' | 'contact' | 'demo' | 'file';
  label: string;
  warnings: string[];
}

export const state = {
  settings: loadSettings() as Settings,
  machines: [] as Machine[],
  last: null as LastCapture | null,
  analysis: null as Analysis | null,
  verdict: null as Verdict | null,
  reading: null as Reading | null,
};

export function updateSettings(p: Partial<Settings>): void {
  Object.assign(state.settings, p);
  saveSettings(state.settings);
}

export async function refreshMachines(): Promise<Machine[]> {
  state.machines = (await all<Machine>('machines')).sort((a, b) => a.createdAt - b.createdAt);
  return state.machines;
}

export function currentMachine(): Machine | null {
  return state.machines.find((m) => m.id === state.settings.lastMachineId) ?? state.machines[0] ?? null;
}

export async function createMachine(p: Omit<Machine, 'id' | 'createdAt' | 'baselineId'>): Promise<Machine> {
  const m: Machine = { ...p, id: uid(), createdAt: Date.now(), baselineId: null };
  await put('machines', m);
  await refreshMachines();
  updateSettings({ lastMachineId: m.id });
  return m;
}

export async function baselineFor(m: Machine | null): Promise<Reading | null> {
  if (!m || !m.baselineId) return null;
  return (await get<Reading>('readings', m.baselineId)) ?? null;
}

type Listener = () => void;
const listeners: Listener[] = [];
export function onChange(l: Listener) {
  listeners.push(l);
}
export function emitChange() {
  listeners.forEach((l) => l());
}
