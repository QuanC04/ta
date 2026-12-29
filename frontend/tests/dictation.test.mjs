import assert from "node:assert/strict";
import test from "node:test";
import { compareDictation, editDictation, ownWordCount } from "../lib/dictation.ts";
import { transcriptNames } from "../lib/dictation-names.ts";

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
