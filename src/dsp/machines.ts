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
