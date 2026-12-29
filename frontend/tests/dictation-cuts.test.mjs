import assert from "node:assert/strict";
import test from "node:test";
import { dictationGroups, dictationLines, splitForDictation, timedDictationParts, wordsToTranscript } from "../lib/transcript.ts";

const lines = [
  { text: "Hello.", startSec: 0, endSec: 1.8 },
  { text: "Hi!", startSec: 1.8, endSec: 3 },
];
const times = { lines: [[[1.3, 1.8]], [[1.8, 2.2]]] };

const announcement = "The next train arrives at the main station in ten minutes, so please have your tickets ready for inspection.";
const timedWords = (text, step) => text.split(" ").map((text, i) => ({
  text, startSec: i * step, endSec: (i + 1) * step,
}));

test("keep a fast 19-word sentence and split the same slow announcement at its comma", () => {
  assert.deepEqual(splitForDictation(announcement), [announcement]);
  assert.deepEqual(wordsToTranscript(timedWords(announcement, 0.3)).lines.map(l => l.text), [announcement]);
  const expected = ["The next train arrives at the main station in ten minutes,", "so please have your tickets ready for inspection."];
  const slow = timedWords(announcement, 0.45);
  assert.deepEqual(wordsToTranscript(slow).lines.map(l => l.text), expected);
  const line = { text: announcement, speaker: "A", startSec: 0, endSec: 9 };
  const spans = slow.map(w => [w.startSec, w.endSec]);
  assert.deepEqual(timedDictationParts(line, spans, null).map(p => p.text), expected);
});

test("keep a complete two-word reply even between sentences by the same speaker", () => {
  const text = "Not yet. We should wait for the driver.";
  assert.deepEqual(splitForDictation(text), ["Not yet.", "We should wait for the driver."]);
  const pair = lines.map((line, i) => ({ ...line, text: splitForDictation(text)[i], speaker: "A" }));
  assert.equal(dictationGroups(pair, null, null).length, 2);
});

test("leave silence between exercises but do not skip speech when word times disagree with audio", () => {
  const gap = { lines: [[[0.4, 1]], [[1.8, 2.2]]] };
  const peaks = new Uint8Array(60).fill(180);
  const wave = { pointsPerSec: 20, peaks };
  const continuous = dictationLines(lines, gap, wave);
  assert.equal(continuous[0].endSec, continuous[1].startSec);
  peaks.fill(0, 24, 40);
  const spaced = dictationLines(lines, gap, wave);
  assert.equal(spaced[0].endSec, 1.32);
  assert.equal(spaced[1].startSec, 1.88);
});

test("prefer a genuine clause pause over a fixed duration split", () => {
  const words = timedWords(announcement, 0.3);
  for (const word of words.slice(11)) {
    word.startSec += 0.5;
    word.endSec += 0.5;
  }
  const parts = wordsToTranscript(words).lines;
  assert.equal(parts.length, 2);
  assert(parts[0].text.endsWith("minutes,"));
  assert.equal(parts.map(p => p.text).join(" "), announcement);
});

test("a breath after an introductory word must not force a cut in the middle of a phrase", () => {
  const text = "Well, this is the first day of my new job.";
  const words = timedWords(text, 0.52);
  for (const word of words.slice(1)) {
    word.startSec += 0.45;
    word.endSec += 0.45;
  }
  assert.deepEqual(wordsToTranscript(words).lines.map(line => line.text), [text]);
});

test("a 20-word sentence spoken in under seven seconds stays intact", () => {
  const text = announcement.replace("next train", "next express train");
  const words = timedWords(text, 0.33);
  assert.equal(words.length, 20);
  assert.deepEqual(wordsToTranscript(words).lines.map(line => line.text), [text]);
});

test("keep a short final clause together when splitting a long sentence", () => {
  const text = "Our meeting will begin at the main entrance near the east gate at noon, so please be on time.";
  const words = timedWords(text, 0.4);
  const parts = wordsToTranscript(words).lines;
  assert.deepEqual(parts.map(line => line.text), [
    "Our meeting will begin at the main entrance near the east gate at noon,",
    "so please be on time.",
  ]);
});

test("keep short phrases together until the speaker changes", () => {
  const clips = [
    { text: "Well,", speaker: "A", startSec: 0, endSec: 1 },
    { text: "I was thinking", speaker: "A", startSec: 1, endSec: 2 },
    { text: "about going home.", speaker: "A", startSec: 2, endSec: 4 },
    { text: "Right.", speaker: "B", startSec: 4, endSec: 5 },
  ];
  const groups = dictationGroups(clips, null, null);
  assert.deepEqual(groups.map(g => [g.first, g.last]), [[0, 2], [3, 3]]);
  assert.equal(groups[0].clip.text, "Well, I was thinking about going home.");
  assert.equal(groups[0].clip.endSec, 4);
  assert.equal(clips[0].text, "Well,");
});

test("respect pauses, duration, unknown speakers and explicit gaps", () => {
  const same = lines.map(line => ({ ...line, speaker: "A" }));
  assert.equal(dictationGroups(same, times, null).length, 1);
  assert.equal(dictationGroups(lines, times, null).length, 2);
  assert.equal(dictationGroups(same, { lines: [[[1, 1.3]], [[1.8, 2]]] }, null).length, 2);
  assert.equal(dictationGroups(same, null, { pointsPerSec: 20, peaks: new Uint8Array(60).fill(200).fill(0, 32, 40) }).length, 2);
  assert.equal(dictationGroups([same[0], { ...same[1], endSec: 10 }], null, null).length, 2);
  assert.equal(dictationGroups([same[0], { ...same[1], startSec: 2 }], null, null).length, 2);
});

test("keep a continuous 14-word sentence intact even without a speaker label", () => {
  const line = { text: "I wanted to go to the library and borrow a book for my sister.", speaker: null, startSec: 0, endSec: 6 };
  const spans = Array.from({length: 14}, (_, i) => [i * 0.4, (i + 1) * 0.4]);
  assert.equal(timedDictationParts(line, spans, null).length, 1);
});

test("find a short dip in fast speech", () => {
  const peaks = new Uint8Array(60).fill(180);
  peaks[39] = 2;
  assert.equal(dictationLines(lines, times, { peaks, pointsPerSec: 20 })[0].endSec, 1.975);
});

test("remove the highlighting lead without changing stored timestamps", () => {
  const clips = dictationLines(lines, times, null);
  assert.equal(clips[0].endSec, 2);
  assert.equal(clips[1].startSec, 2);
  assert.equal(lines[0].endSec, 1.8);
  assert.equal(lines[1].startSec, 1.8);
});

test("prefer a nearby quiet interval to cutting during speech", () => {
  const wave = { peaks: new Uint8Array(60).fill(180), pointsPerSec: 20 };
  wave.peaks.fill(5, 37, 39);
  const clips = dictationLines(lines, times, wave);
  assert.equal(clips[0].endSec, 1.9);
  assert.equal(clips[1].startSec, 1.9);
});

test("preserve gaps, adjusted timestamps and boundaries with missing words", () => {
  for (const pair of [
    [{ ...lines[0], endSec: 1.7 }, lines[1]],
    [{ ...lines[0], endSec: 1.9 }, { ...lines[1], startSec: 1.9 }],
  ]) assert.deepEqual(dictationLines(pair, times, null), pair);
  assert.deepEqual(dictationLines(lines, { lines: [[null], [[1.8, 2.2]]] }, null), lines);
  assert.deepEqual(dictationLines(lines, null, null), lines);
});

test("split inside a line at the pause and avoid guessing missing word times", () => {
  const line = { text: "Here we go. How are you?", startSec: 0, endSec: 4 };
  const spans = [[0, 0.4], [0.4, 1], [1, 1.6], [1.8, 2.2], [2.2, 2.6], [2.6, 3]];
  const parts = timedDictationParts(line, spans, null);
  assert.equal(parts.length, 2);
  assert(Math.abs(parts[0].endSec - 1.9) < 0.001);
  assert.equal(parts[0].endSec, parts[1].startSec);
  spans[2] = null;
  assert.deepEqual(timedDictationParts(line, spans, null), [line]);
});
