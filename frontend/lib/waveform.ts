/** Peaks per second of audio: enough to see the pauses between sentences when zoomed in. */
export const POINTS_PER_SEC = 20;
/** Decoding needs memory roughly proportional to length; skip very large files. */
export const MAX_DECODE_BYTES = 80 * 1024 * 1024;
/** Decode at a low sample rate: peaks need no more, and it keeps memory small. */
const DECODE_SAMPLE_RATE = 8000;

export class WaveformTooLargeError extends Error {}

/**
 * Downloads the MP3 and computes one peak level (0-255) per 1/POINTS_PER_SEC second.
 * Runs once per track; the result is stored on the backend.
 */
export async function computePeaks(url: string, signal?: AbortSignal): Promise<Uint8Array> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Audio request failed (${res.status})`);
  const length = Number(res.headers.get("Content-Length") ?? 0);
  if (length > MAX_DECODE_BYTES) throw new WaveformTooLargeError();
  const encoded = await res.arrayBuffer();
  if (encoded.byteLength > MAX_DECODE_BYTES) throw new WaveformTooLargeError();

  const context = new OfflineAudioContext(1, 1, DECODE_SAMPLE_RATE);
  const audio = await context.decodeAudioData(encoded);

  const samplesPerPoint = audio.sampleRate / POINTS_PER_SEC;
  const count = Math.max(1, Math.ceil(audio.length / samplesPerPoint));
  const raw = new Float32Array(count);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const data = audio.getChannelData(c);
    for (let i = 0; i < data.length; i++) {
      const p = Math.floor(i / samplesPerPoint);
      const v = Math.abs(data[i]);
      if (v > raw[p]) raw[p] = v;
    }
  }

  let max = 0;
  for (const v of raw) if (v > max) max = v;
  const peaks = new Uint8Array(count);
  if (max === 0) return peaks; // silence
  for (let i = 0; i < count; i++) {
    // A gentle curve lifts quiet speech so it stays visible next to loud parts.
    peaks[i] = Math.round(Math.pow(raw[i] / max, 0.7) * 255);
  }
  return peaks;
}

export function peaksToBase64(peaks: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < peaks.length; i += chunk) {
    binary += String.fromCharCode(...peaks.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function peaksFromBase64(base64: string): Uint8Array {
  const binary = atob(base64);
  const peaks = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) peaks[i] = binary.charCodeAt(i);
  return peaks;
}
