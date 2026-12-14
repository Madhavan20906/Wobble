import { state } from '../app';
import { bandFor, magnify, motionEnergy, type LensInput } from '../lens/magnify';
import { h, clear, appendAll, toast } from './dom';
import { glyph } from './glyphs';
import { download } from './report';

const W = 192;
const H = 144;
const SECONDS = 6;

let clip: LensInput | null = null;
let output: Uint8ClampedArray[] | null = null;
let playing = 0;

function toGray(g: CanvasRenderingContext2D): Uint8Array {
  const d = g.getImageData(0, 0, W, H).data;
  const out = new Uint8Array(W * H);
  for (let i = 0, j = 0; i < out.length; i++, j += 4) out[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
  return out;
}

/** Grab ~SECONDS of frames from a playing <video>, using frame callbacks when available. */
async function grabFrames(video: HTMLVideoElement, onProgress: (f: number) => void, useMediaTime: boolean): Promise<LensInput> {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const frames: Uint8Array[] = [];
  const times: number[] = [];
  const draw = () => {
    // centre-crop to 4:3
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const target = W / H;
    let sw = vw;
    let sh = vh;
    if (vw / vh > target) sw = vh * target;
    else sh = vw / target;
    g.drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, W, H);
    frames.push(toGray(g));
  };
  const v = video as HTMLVideoElement & { requestVideoFrameCallback?: (cb: (now: number, meta: { mediaTime: number }) => void) => number };
  await new Promise<void>((resolve) => {
    const start = performance.now();
    const done = () => (performance.now() - start) / 1000 >= SECONDS + 0.2 || video.ended || (useMediaTime && times.length > 1 && times[times.length - 1] - times[0] >= SECONDS);
    if (v.requestVideoFrameCallback) {
      const cb = (now: number, meta: { mediaTime: number }) => {
        draw();
        times.push(useMediaTime ? meta.mediaTime : now / 1000);
        onProgress(Math.min(1, (performance.now() - start) / 1000 / SECONDS));
        if (done()) resolve();
        else v.requestVideoFrameCallback!(cb);
      };
      v.requestVideoFrameCallback(cb);
    } else {
      const tick = () => {
        draw();
        times.push(useMediaTime ? video.currentTime : performance.now() / 1000);
        onProgress(Math.min(1, (performance.now() - start) / 1000 / SECONDS));
        if (done()) resolve();
        else setTimeout(tick, 1000 / 30);
      };
      tick();
    }
  });
  const span = times[times.length - 1] - times[0];
  const fps = span > 0 ? (frames.length - 1) / span : 30;
  return { frames, width: W, height: H, fps };
}

export function renderLens(root: HTMLElement): void {
  clear(root);
  const status = h('p', { class: 'status', role: 'status' });
  const video = h('video', { playsinline: true, muted: true, autoplay: true, class: 'lens-video' }) as HTMLVideoElement;
  video.muted = true;
  const out = h('canvas', { class: 'lens-canvas', width: W * 2, height: H }) as HTMLCanvasElement;
  const lastF0 = state.analysis?.best?.found ? state.analysis.best.f0 : 0;
  const freq = h('input', { type: 'number', step: '0.1', min: '0.2', max: '14', value: (lastF0 && lastF0 < 13.5 ? lastF0 : 5).toFixed(2), inputmode: 'decimal' }) as HTMLInputElement;
  const alpha = h('input', { type: 'range', min: '5', max: '60', value: '20' }) as HTMLInputElement;
  const alphaLbl = h('span', {}, '×20');
  alpha.oninput = () => (alphaLbl.textContent = `×${alpha.value}`);
  const fileIn = h('input', { type: 'file', accept: 'video/*', style: { display: 'none' } }) as HTMLInputElement;

  const recordCam = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } }, audio: false });
      video.srcObject = stream;
      video.classList.add('live');
      await video.play();
      status.textContent = 'Hold the phone still (lean it on something). Recording 6 s…';
      await new Promise((r) => setTimeout(r, 600));
      clip = await grabFrames(video, (f) => (status.textContent = `Recording… ${Math.round(f * 100)} %`), false);
      stream.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
      video.classList.remove('live');
      afterClip();
    } catch (e) {
      video.classList.remove('live');
      status.textContent = `Camera unavailable: ${(e as Error).message}`;
    }
  };

  fileIn.onchange = async () => {
    const f = fileIn.files?.[0];
    if (!f) return;
    video.srcObject = null;
    video.src = URL.createObjectURL(f);
    try {
      await video.play();
      clip = await grabFrames(video, (p) => (status.textContent = `Reading video… ${Math.round(p * 100)} %`), true);
      video.pause();
      afterClip();
    } catch (e) {
      status.textContent = `Could not read video: ${(e as Error).message}`;
    }
    fileIn.value = '';
  };

  const afterClip = () => {
    if (!clip) return;
    const nyq = clip.fps / 2;
    status.textContent = `Captured ${clip.frames.length} frames at ${clip.fps.toFixed(1)} fps. Motion up to ${nyq.toFixed(1)} Hz (${Math.round(nyq * 60)} RPM) can be shown.`;
    freq.max = (nyq * 0.95).toFixed(1);
    if (parseFloat(freq.value) > nyq * 0.9) freq.value = (nyq * 0.5).toFixed(1);
    process();
  };

  const process = async () => {
    if (!clip) return toast('Record or load a clip first');
    const fc = parseFloat(freq.value);
    if (!(fc > 0) || fc >= clip.fps / 2) return toast(`Pick a frequency below ${(clip.fps / 2).toFixed(1)} Hz`);
    status.textContent = 'Amplifying…';
    await new Promise((r) => setTimeout(r, 30));
    const t0 = performance.now();
    const band = bandFor(fc, clip.fps);
    output = magnify(clip, { ...band, alpha: parseFloat(alpha.value), down: 2 });
    const before = motionEnergy(clip.frames);
    const after = motionEnergy(output);
    status.textContent = `Band ${band.fLo.toFixed(2)}–${band.fHi.toFixed(2)} Hz, ×${alpha.value}. Processed in ${((performance.now() - t0) / 1000).toFixed(1)} s. Frame-to-frame change ${before.toFixed(2)} → ${after.toFixed(2)}. Left: original, right: amplified.`;
    play();
  };

  const play = () => {
    cancelAnimationFrame(playing);
    if (!clip || !output) return;
    const g = out.getContext('2d')!;
    const img = g.createImageData(W, H);
    const start = performance.now();
    const c = clip;
    const o = output;
    const loop = () => {
      const i = Math.floor(((performance.now() - start) / 1000) * c.fps) % c.frames.length;
      for (const [frame, dx] of [[c.frames[i], 0], [o[i], W]] as [ArrayLike<number>, number][]) {
        for (let p = 0, q = 0; p < W * H; p++, q += 4) {
          const v = frame[p];
          img.data[q] = v;
          img.data[q + 1] = v;
          img.data[q + 2] = v;
          img.data[q + 3] = 255;
        }
        g.putImageData(img, dx, 0);
      }
      playing = requestAnimationFrame(loop);
    };
    loop();
  };

  const saveVideo = async () => {
    if (!clip || !output) return toast('Nothing to save yet');
    const c0 = clip;
    const MR = (window as unknown as { MediaRecorder?: typeof MediaRecorder }).MediaRecorder;
    if (!MR || !out.captureStream) return toast('This browser cannot record the canvas');
    const stream = out.captureStream(Math.round(c0.fps));
    const types = ['video/webm;codecs=vp9', 'video/webm', 'video/mp4'];
    const mime = types.find((t) => MR.isTypeSupported?.(t)) ?? '';
    const rec = new MR(stream, mime ? { mimeType: mime } : undefined);
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    const stopped = new Promise((r) => (rec.onstop = r));
    play();
    rec.start();
    status.textContent = 'Recording 2 loops…';
    const loopMs = (c0.frames.length / c0.fps) * 2000;
    await new Promise((r) => setTimeout(r, loopMs));
    rec.stop();
    await stopped;
    download(new Blob(chunks, { type: mime || 'video/webm' }), `wobble-motion-lens.${mime.includes('mp4') ? 'mp4' : 'webm'}`);
    status.textContent = 'Saved.';
  };

  const loupe = h('div', { class: 'loupe', 'data-marking': 'MOTION LENS · 30 FPS · SHOWS < 15 Hz' },
    h('div', { class: 'halves', 'aria-hidden': 'true' }, h('span', {}, 'Original'), h('span', {}, 'Amplified')),
    out,
    video,
  );
  appendAll(root,
    h('h1', { class: 'page-title' }, 'Motion Lens'),
    h('p', {}, 'Amplifies tiny repeating movement so you can see which part shakes. Record 6 s of the machine with the phone held still: lean it on something.'),
    loupe,
    h('p', { class: 'hint' }, 'A 30 fps camera can only show motion below 15 Hz (900 RPM): aim at the 1× wobble of a ceiling fan or the shake of a mount, not the blade pass. A slow-motion video file raises the limit.'),
    h('div', { class: 'row' },
      h('button', { class: 'primary', onclick: () => void recordCam() }, glyph('camera', 20), 'Record 6 s'),
      h('button', { onclick: () => fileIn.click() }, glyph('file', 20), 'Load a video…'),
      fileIn,
    ),
    h('div', { class: 'dial-row' },
      h('label', {}, 'Target frequency (Hz)', freq),
      h('label', {}, h('span', {}, 'Amplification ', alphaLbl), alpha),
    ),
    h('div', { class: 'row' },
      h('button', { onclick: () => void process() }, 'Re-process'),
      h('button', { onclick: () => void saveVideo() }, glyph('download', 20), 'Save as video'),
    ),
    lastF0 ? h('p', { class: 'hint' }, `Last check found 1× = ${lastF0.toFixed(2)} Hz (${Math.round(lastF0 * 60)} RPM)${lastF0 >= 13.5 ? ': too fast for a 30 fps camera, so the default is 5 Hz' : ''}.`) : null,
    status,
  );
  if (!clip) {
    const g = out.getContext('2d')!;
    g.fillStyle = '#000';
    g.fillRect(0, 0, out.width, out.height);
    g.fillStyle = '#CFC9B9';
    g.font = "12px 'IBM Plex Mono', monospace";
    g.textAlign = 'center';
    g.fillText('record or load a clip', out.width / 2, out.height / 2);
  }
  if (clip && output) play();
}

export function stopLens() {
  cancelAnimationFrame(playing);
}
