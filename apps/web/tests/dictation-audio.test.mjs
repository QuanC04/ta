import assert from "node:assert/strict";
import test from "node:test";
import { canBufferDictation, dictationClip, DICTATION_SAMPLE_RATE } from "../lib/dictation-audio.ts";

const sampleRate = DICTATION_SAMPLE_RATE;
function buffer(samples) {
  return { sampleRate, length: samples.length, getChannelData: () => samples };
}

test("include the limits and stream oversized or unknown tracks", () => {
  const maxSize = 20 * 1024 * 1024;
  assert.equal(canBufferDictation(600, maxSize), true);
  assert.equal(canBufferDictation(600.1, 1), false);
  assert.equal(canBufferDictation(300, maxSize + 1), false);
  assert.equal(canBufferDictation(0, 1024), false);
  assert.equal(canBufferDictation(300, NaN), false);
});

test("each WAV includes the first selected sample and excludes the next sentence", async () => {
  const audio = buffer(Float32Array.of(-1, 0.25, 0.5, -0.25, 1));
  const clip = dictationClip(audio, 1 / sampleRate, 4 / sampleRate);
  const bytes = new DataView(await clip.arrayBuffer());
  assert.equal(clip.type, "audio/wav");
  assert.equal(clip.size, 44 + 3 * 2);
  assert.equal(bytes.getUint32(4, true), clip.size - 8);
  assert.equal(bytes.getUint16(22, true), 1);
  assert.equal(bytes.getUint32(24, true), 24000);
  assert.equal(bytes.getUint32(40, true), 6);
  assert.deepEqual([44, 46, 48].map(i => bytes.getInt16(i, true)), [8192, 16384, -8192]);
});

test("adjacent clips share a frame boundary and never duplicate or drop a sample", () => {
  const audio = buffer(new Float32Array(sampleRate));
  const boundary = 0.331234;
  const first = dictationClip(audio, 0, boundary);
  const second = dictationClip(audio, boundary, 1.1);
  assert.equal(first.size + second.size - 2 * 44, sampleRate * 2);
  assert.throws(() => dictationClip(audio, 1.1, 1.2), /Invalid audio clip/);
  assert.throws(() => dictationClip(audio, 0.5, 0.5), /Invalid audio clip/);
});
