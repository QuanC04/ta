/** Limit decoded mono PCM to 57.6 MB. Decoding stereo input needs extra temporary memory. */
export const MAX_DICTATION_SECONDS = 10 * 60;
export const MAX_DICTATION_BYTES = 20 * 1024 * 1024;
export const DICTATION_SAMPLE_RATE = 24_000;
const WAV_HEADER_BYTES = 44;

export function canBufferDictation(seconds: number, bytes: number) {
  return seconds > 0 && seconds <= MAX_DICTATION_SECONDS && bytes > 0 && bytes <= MAX_DICTATION_BYTES;
}

/** Decode once at speech quality. decodeAudioData retains the input channel count. */
export async function decodeDictation(file: Blob, signal: AbortSignal): Promise<AudioBuffer> {
  if (file.size > MAX_DICTATION_BYTES) throw new Error("Audio file too large");
  const decoder = new OfflineAudioContext(1, 1, DICTATION_SAMPLE_RATE);
  const bytes = await file.arrayBuffer();
  signal.throwIfAborted();
  const decoded = await decoder.decodeAudioData(bytes);
  signal.throwIfAborted();
  if (!canBufferDictation(decoded.duration, file.size)) throw new Error("Audio duration out of bounds");
  if (decoded.numberOfChannels === 1) return decoded;

  const mix = new OfflineAudioContext(1, decoded.length, decoded.sampleRate);
  const source = mix.createBufferSource();
  source.buffer = decoded;
  source.connect(mix.destination);
  source.start();
  return mix.startRendering();
}

/** Slice on sample boundaries. A short PCM file lets the browser preserve pitch at all speeds.
 * Even a stalled UI thread cannot play samples belonging to the next exercise. */
export function dictationClip(buffer: AudioBuffer, start: number, end: number): Blob {
  const rate = buffer.sampleRate;
  const first = Math.max(0, Math.round(start * rate));
  const last = Math.min(buffer.length, Math.round(end * rate));
  if (!(last > first)) throw new Error("Invalid audio clip");
  const samples = buffer.getChannelData(0).subarray(first, last);
  const dataBytes = samples.length * 2;
  const wav = new DataView(new ArrayBuffer(WAV_HEADER_BYTES + dataBytes));
  wav.setUint32(0, 0x52494646); // RIFF
  wav.setUint32(4, 36 + dataBytes, true);
  wav.setUint32(8, 0x57415645); // WAVE
  wav.setUint32(12, 0x666d7420); // fmt
  wav.setUint32(16, 16, true);
  wav.setUint16(20, 1, true); // linear PCM
  wav.setUint16(22, 1, true); // mono
  wav.setUint32(24, rate, true);
  wav.setUint32(28, rate * 2, true);
  wav.setUint16(32, 2, true);
  wav.setUint16(34, 16, true);
  wav.setUint32(36, 0x64617461); // data
  wav.setUint32(40, dataBytes, true);
  for (let i = 0; i < samples.length; i++) {
    const sample = Math.max(-1, Math.min(1, samples[i]));
    wav.setInt16(WAV_HEADER_BYTES + i * 2, Math.round(sample * 32767), true);
  }
  return new Blob([wav.buffer], { type: "audio/wav" });
}
