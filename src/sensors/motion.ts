import type { MotionSample } from '../dsp/accel';

export function motionSupported(): boolean {
  return typeof window !== 'undefined' && 'DeviceMotionEvent' in window;
}

/** iOS needs an explicit permission prompt, triggered from a tap. */
export async function requestMotionPermission(): Promise<boolean> {
  const DME = (window as unknown as { DeviceMotionEvent?: { requestPermission?: () => Promise<string> } }).DeviceMotionEvent;
  if (DME && typeof DME.requestPermission === 'function') {
    try {
      return (await DME.requestPermission()) === 'granted';
    } catch {
      return false;
    }
  }
  return motionSupported();
}

/**
 * Collect acceleration samples until stop() is called. Uses gravity-free
 * acceleration when the phone provides it; otherwise the raw reading
 * (the analysis removes the mean, so gravity only adds a DC offset).
 */
export function startMotion(): { stop: () => MotionSample[] } {
  const samples: MotionSample[] = [];
  const handler = (e: DeviceMotionEvent) => {
    const a = e.acceleration && e.acceleration.x != null ? e.acceleration : e.accelerationIncludingGravity;
    if (!a || a.x == null || a.y == null || a.z == null) return;
    samples.push({ t: e.timeStamp || performance.now(), x: a.x, y: a.y, z: a.z });
  };
  window.addEventListener('devicemotion', handler);
  return {
    stop: () => {
      window.removeEventListener('devicemotion', handler);
      return samples;
    },
  };
}
