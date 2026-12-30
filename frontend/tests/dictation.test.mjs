import assert from "node:assert/strict";
import test from "node:test";
import { compareDictation, editDictation, isPerfect, ownWordCount } from "../lib/dictation.ts";
import { transcriptNames } from "../lib/dictation-names.ts";

test("accept digits and English numbers in either direction, keeping the original words", () => {
  for (const [expected, typed] of [
    ["We have FOUR tickets.", "we have 4 tickets"],
    ["Room 4.", "room four"],
    ["Zero, seven, eleven, nineteen, forty.", "0 7 11 19 40"],
    ["I am twenty-four.", "i am 24"],
    ["I am twenty four.", "i am 24"],
    ["I am 24.", "i am twenty four"],
    ["Ninety-nine.", "ninety nine"],
    ["Four four five.", "4 four 5"],
  ]) {
    const result = compareDictation(expected, typed);
    assert.ok(isPerfect(result), expected);
    assert.equal(result.score, 100);
    assert.deepEqual(result.words.map(w => w.word), expected.split(" "));
  }
});

test("reject wrong numbers, homophones, decimals and unrelated digits", () => {
  for (const [expected, typed] of [
    ["four", "5"], ["for", "4"], ["fourth", "4"], ["four", "04"],
    ["twenty-four", "2.4"], ["twenty four", "25"], ["four", "-4"], ["two four", "24"],
  ]) assert.equal(isPerfect(compareDictation(expected, typed)), false, `${expected} vs ${typed}`);
});

test("edit the right word after a number written with different word counts", () => {
  for (const [expected, typed, at, fixed] of [
    ["twenty four cats", "24 dogs", 2, "24 cats"],
    ["24 cats", "twenty four dogs", 1, "twenty four cats"],
  ]) {
    const comparison = compareDictation(expected, typed);
    assert.equal(editDictation(typed, comparison, at).text, fixed);
    assert.equal(comparison.correct, at);
  }
});

test("score each source line separately in a joined exercise", () => {
  const correct = new Set([0, 1, 2, 3]);
  const hinted = new Set([2]);
  assert.equal(ownWordCount(correct, hinted, null, 0, 2), 2);
  assert.equal(ownWordCount(correct, hinted, null, 2, 4), 1);
  assert.equal(ownWordCount(correct, hinted, new Set([0, 1]), 2, 4), 0);
});

test("fix only the selected word and charge one hint", () => {
  const typed = "yes hi davi";
  const comparison = compareDictation("Yes, Hi, Debbie.", typed);
  const edit = editDictation(typed, comparison, 2);
  assert.deepEqual(edit, { text: "yes hi Debbie.", caret: 14, hint: 2 });
  assert.equal(ownWordCount(new Set([0, 1, 2]), new Set([edit.hint]), null), 2);
});

test("insert missing words, remove extras and preserve unrelated text", () => {
  for (const [expected, typed, at, text] of [
    ["I like tea", "I tea", 1, "I like tea"],
    ["Go go now", "go no now", 1, "go go now"],
    ["We agree", "we really agree", 1, "we agree"],
    ["Hi Debbie", "", 1, "Debbie"],
    ["I like tea", "I  hate tea!", 1, "I  like tea!"],
  ]) {
    assert.equal(editDictation(typed, compareDictation(expected, typed), at).text, text);
  }
});

test("suggest names from speaker labels and greetings without exposing the greeting", () => {
  const names = transcriptNames([{ speaker: "Lara", text: "Yes, Hi, Debbie. My name is Zoe." }]);
  assert(names.has("lara"));
  assert(names.has("Debbie"));
  assert(names.has("Zoe"));
  assert(!names.has("Hi"));
  assert(!names.has("Yes"));
});
