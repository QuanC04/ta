import assert from "node:assert/strict";
import test from "node:test";
import { dictationGroups, dictationLines, timedDictationParts } from "../lib/transcript.ts";

const lines = [
  { text: "Hello.", startSec: 0, endSec: 1.8 },
  { text: "Hi!", startSec: 1.8, endSec: 3 },
];
const times = { lines: [[[1.3, 1.8]], [[1.8, 2.2]]] };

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
