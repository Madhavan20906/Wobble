export type MachineType = 'fan' | 'motor' | 'grinder' | 'other';

export interface MachineProfile {
  /** Rotation search range, Hz (RPM / 60). */
  fmin: number;
  fmax: number;
  /** Highest harmonic frequency used in the comb search, Hz. */
  maxHarmonicHz: number;
}

// Ranges chosen from typical nameplate speeds:
//  ceiling fans 150–400 RPM, table/pedestal fans 900–1400 RPM, exhaust fans up to ~2400 RPM;
//  induction motors 600–6000 RPM; mixer grinders 3000–24000 RPM.
export const PROFILES: Record<MachineType, MachineProfile> = {
  fan: { fmin: 1, fmax: 45, maxHarmonicHz: 1500 },
  motor: { fmin: 5, fmax: 100, maxHarmonicHz: 2000 },
  grinder: { fmin: 40, fmax: 420, maxHarmonicHz: 5000 },
  other: { fmin: 2, fmax: 200, maxHarmonicHz: 2500 },
};

export const MACHINE_TYPES: MachineType[] = ['fan', 'motor', 'grinder', 'other'];

/**
 * Fans differ by an order of magnitude in speed, so knowing the kind narrows
 * the search a lot and rules out impossible answers (a 350 RPM ceiling fan
 * read as 1749 RPM, a 1200 RPM table fan read as 2407 RPM).
 * Ranges are generous around typical nameplate speeds.
 */
export type FanKind = 'table' | 'ceiling' | 'exhaust';
export const FAN_KINDS: FanKind[] = ['table', 'ceiling', 'exhaust'];
export const FAN_KIND_LABEL: Record<FanKind, string> = {
  table: 'Table / pedestal / wall',
  ceiling: 'Ceiling',
  exhaust: 'Exhaust / cooler',
};
export const FAN_PROFILES: Record<FanKind, MachineProfile> = {
  table: { fmin: 8, fmax: 27, maxHarmonicHz: 1500 }, // 480–1620 RPM
  ceiling: { fmin: 1.5, fmax: 7.5, maxHarmonicHz: 1500 }, // 90–450 RPM
  exhaust: { fmin: 10, fmax: 48, maxHarmonicHz: 2000 }, // 600–2880 RPM
};

/** Search range for a machine: the fan kind's range when known, else the type's. */
export function profileFor(type: MachineType, fanKind?: FanKind): MachineProfile {
  return type === 'fan' && fanKind && FAN_PROFILES[fanKind] ? FAN_PROFILES[fanKind] : PROFILES[type];
}
