import type { Lang } from './i18n';

export interface Settings {
  lang: Lang;
  mainsHz: 50 | 60;
  mainsRejection: boolean;
  bladeCheck: boolean;
  /** Verdict threshold, dB. */
  threshold: number;
  /** Capture length, seconds. */
  seconds: number;
  /** Build label written into test-log rows (bump it after every fix: v1, v2, v3 …). */
  buildLabel: string;
  lastMachineId: string | null;
}

const KEY = 'wobble.settings';

export const DEFAULTS: Settings = {
  lang: 'en',
  mainsHz: 50,
  mainsRejection: true,
  bladeCheck: true,
  threshold: 6,
  seconds: 8,
  buildLabel: 'v1',
  lastMachineId: null,
};

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return { ...DEFAULTS };
}

export function saveSettings(s: Settings): void {
  localStorage.setItem(KEY, JSON.stringify(s));
}
