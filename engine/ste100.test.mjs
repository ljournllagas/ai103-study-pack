import { test } from "node:test";
import assert from "node:assert/strict";
import { splitSentences, wordCount, lintText, lintQuestion, lintBank, LIMITS } from "./ste100.mjs";

test("splitSentences and wordCount keep the checks simple", () => {
  assert.deepEqual(splitSentences("One. Two? Three!"), ["One.", "Two?", "Three!"]);
  assert.equal(wordCount("one two  three"), 3);
  assert.deepEqual(splitSentences(""), []);
});

test("a sentence over the field limit is flagged; one at the limit is not", () => {
  const at = Array(LIMITS.option).fill("word").join(" ") + ".";
  assert.equal(lintText(at, "option", LIMITS.option).length, 0);
  const over = Array(LIMITS.option + 1).fill("word").join(" ") + ".";
  assert.equal(lintText(over, "option", LIMITS.option)[0].kind, "long");
});

test("an unclear pronoun opening is flagged, a named subject is not", () => {
  assert.equal(lintText("It is scoped to the project.", "option", 30).some(f => f.kind === "ambiguous"), true);
  assert.equal(lintText("The role is scoped to the project.", "option", 30).some(f => f.kind === "ambiguous"), false);
});

test("passive voice is flagged in a stem, not in an explanation", () => {
  assert.equal(lintText("The file is stored by the service.", "stem", 30).some(f => f.kind === "passive"), true);
  assert.equal(lintText("The file is stored by the service.", "explanation", 45).some(f => f.kind === "passive"), false);
});

test("lintQuestion covers stem, options, explanation and why notes", () => {
  const q = {
    id: "Q1", stem: "It is a bad opening for a stem that a learner must read.", options: ["One.", "Two."],
    explanation: "Short.", why: [null, "It is a bad opening for a wrong-option note."]
  };
  const ids = lintQuestion(q).map(f => f.where);
  assert.ok(ids.includes("stem"));
  assert.ok(ids.includes("why"));
  assert.equal(lintBank([q], [{ questions: [q] }]).length, lintQuestion(q).length * 2);
});
