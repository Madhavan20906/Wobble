// Raw microphone capture through an AudioWorklet, with the phone's voice
// processing turned OFF. Echo cancellation / noise suppression / AGC treat a
// steady motor tone as noise and remove it, which is exactly the signal we need.

const WORKLET = `
class WobbleRecorder extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(2048); this.n = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) {
      for (let i = 0; i < ch.length; i++) {
        this.buf[this.n++] = ch[i];
        if (this.n === this.buf.length) { this.port.postMessage(this.buf); this.buf = new Float32Array(2048); this.n = 0; }
      }
    }
    return true;
  }
}
registerProcessor('wobble-recorder', WobbleRecorder);
`;

export interface Recording {
  samples: Float32Array;
  sampleRate: number;
  /** Processing options the browser left switched on despite our request. */
  warnings: string[];
}

export interface Progress {
  /** All samples captured so far (a view, do not keep). */
  samples: Float32Array;
  sampleRate: number;
  fraction: number;
  /** RMS level of the last 0.25 s, dBFS. */
  levelDb: number;
}

export function micSupported(): boolean {
  return !!(navigator.mediaDevices && 'getUserMedia' in navigator.mediaDevices && 'AudioWorkletNode' in window);
}

export async function recordMic(seconds: number, onProgress: (p: Progress) => void, signal?: AbortSignal): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      channelCount: 1,
      sampleRate: 48000,
    } as MediaTrackConstraints,
    video: false,
  });
  const track = stream.getAudioTracks()[0];
  const st = track.getSettings() as MediaTrackSettings & Record<string, unknown>;
  const warnings: string[] = [];
  if (st.echoCancellation) warnings.push('echoCancellation');
  if (st.noiseSuppression) warnings.push('noiseSuppression');
  if (st.autoGainControl) warnings.push('autoGainControl');

  let ctx: AudioContext;
  try {
    ctx = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' });
  } catch {
    ctx = new AudioContext();
  }
  const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
  try {
    await ctx.audioWorklet.addModule(url);
  } finally {
    URL.revokeObjectURL(url);
  }
  if (ctx.state === 'suspended') await ctx.resume();
  const src = ctx.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(ctx, 'wobble-recorder');
  const mute = ctx.createGain();
  mute.gain.value = 0;
  src.connect(node);
  node.connect(mute);
  mute.connect(ctx.destination);

  const sr = ctx.sampleRate;
  const total = Math.round(seconds * sr);
  // Skip the first 0.3 s: some phones ramp the mic up.
  const skip = Math.round(0.3 * sr);
  const buf = new Float32Array(total);
  let written = 0;
  let skipped = 0;

  const cleanup = () => {
    node.port.onmessage = null;
    try {
      src.disconnect();
      node.disconnect();
      mute.disconnect();
    } catch {
      /* ignore */
    }
    stream.getTracks().forEach((t) => t.stop());
    void ctx.close();
  };

  return new Promise<Recording>((resolve, reject) => {
    let lastUi = 0;
    signal?.addEventListener('abort', () => {
      cleanup();
      reject(new DOMException('Cancelled', 'AbortError'));
    });
    node.port.onmessage = (e: MessageEvent<Float32Array>) => {
      let chunk = e.data;
      if (skipped < skip) {
        const s = Math.min(skip - skipped, chunk.length);
        skipped += s;
        chunk = chunk.subarray(s);
      }
      const n = Math.min(chunk.length, total - written);
      buf.set(chunk.subarray(0, n), written);
      written += n;
      const now = performance.now();
      if (now - lastUi > 120 || written >= total) {
        lastUi = now;
        const w = Math.min(written, Math.round(sr * 0.25));
        let ss = 0;
        for (let i = written - w; i < written; i++) ss += buf[i] * buf[i];
        const levelDb = w > 0 ? 10 * Math.log10(ss / w + 1e-12) : -120;
        onProgress({ samples: buf.subarray(0, written), sampleRate: sr, fraction: written / total, levelDb });
      }
      if (written >= total) {
        cleanup();
        resolve({ samples: buf, sampleRate: sr, warnings });
      }
    };
  });
}

/** Decode an audio file (WAV, M4A, MP3 …) to mono samples. */
export async function decodeFile(file: Blob): Promise<{ samples: Float32Array; sampleRate: number }> {
  const ab = await file.arrayBuffer();
  const ctx = new OfflineAudioContext(1, 1, 48000);
  const audio = await ctx.decodeAudioData(ab);
  const n = audio.length;
  const out = new Float32Array(n);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const d = audio.getChannelData(c);
    for (let i = 0; i < n; i++) out[i] += d[i] / audio.numberOfChannels;
  }
  return { samples: out, sampleRate: audio.sampleRate };
}

/** 16-bit PCM mono WAV encoder (for exporting recordings as demo / test samples). */
export function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const n = samples.length;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  w(0, 'RIFF');
  v.setUint32(4, 36 + n * 2, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, 'data');
  v.setUint32(40, n * 2, true);
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(samples[i]));
  const g = peak > 1 ? 1 / peak : 1;
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-32768, Math.min(32767, Math.round(samples[i] * g * 32767))), true);
  return new Blob([buf], { type: 'audio/wav' });
}
