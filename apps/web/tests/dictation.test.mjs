import assert from "node:assert/strict";
import test from "node:test";
import { compareDictation, editDictation, isPerfect, ownWordCount } from "../lib/dictation.ts";
import { transcriptNames } from "../lib/dictation-names.ts";

test("accept contractions in both directions while scoring the original words", () => {
  for (const [short, long] of [
    ["We’re ready.", "we are ready"],
    ["I'm sure you're right.", "I am sure you are right."],
    ["We'll leave at 4.", "we will leave at four"],
    ["They've seen it.", "they have seen it"],
    ["He’s here.", "he is here"],
    ["She's just finished.", "she has just finished"],
    ["It's been fun.", "it has been fun"],
    ["There's a bus.", "there is a bus"],
    ["I'd like tea.", "I would like tea."],
    ["I'd already eaten.", "I had already eaten."],
    ["You'd better go.", "you had better go"],
    ["What'd you say?", "what did you say"],
    ["Let's go!", "let us go"],
    ["I can't wait.", "I cannot wait."],
    ["I can't wait.", "I can not wait."],
    ["They won't come.", "they will not come"],
    ["Don't panic.", "do not panic"],
    ["He isn't here.", "he is not here"],
    ["You shouldn't go.", "you should not go"],
    ["They could've told us.", "they could have told us"],
    ["We're not sure they've got 24.", "we are not sure they have got twenty four"],
  ]) {
    for (const [expected, typed] of [[short, long], [long, short]]) {
      const result = compareDictation(expected, typed);
      assert.ok(isPerfect(result), `${expected} vs ${typed}`);
      assert.deepEqual(result.words.map(w => w.word), expected.split(" "));
      assert.equal(result.score, 100);
    }
  }
});

test("keep possessives, missing apostrophes and incompatible auxiliaries distinct", () => {
  for (const [expected, typed] of [
    ["We're ready", "were ready"], ["I'll go", "ill go"], ["we're ready", "we were ready"],
    ["Sam's bag", "Sam is bag"], ["its tail", "it is tail"], ["he's happy", "he has happy"],
    ["I'd go", "I had go"], ["I'd gone", "I would gone"], ["don't go", "do go"],
    ["We're ready", "we, are ready"], ["we're here", "we're are here"],
  ]) assert.equal(isPerfect(compareDictation(expected, typed)), false, `${expected} vs ${typed}`);
});

test("keep edits and hints aligned after contracted and expanded words", () => {
  for (const [expected, typed, at, fixed] of [
    ["We're at home.", "we are at work", 2, "we are at home."],
    ["We are at home.", "we're at work", 3, "we're at home."],
    ["We are ready.", "we're very ready", 2, "we're ready"],
    ["We're not late.", "we are late", 1, "we are not late"],
  ]) {
    const comparison = compareDictation(expected, typed);
    assert.equal(editDictation(typed, comparison, at).text, fixed);
  }
  const result = compareDictation("We are ready.", "we're ready");
  const correct = new Set(result.words.map(w => w.index));
  assert.equal(ownWordCount(correct, new Set([1]), null), 2);
});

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
