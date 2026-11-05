import test from "node:test";
import assert from "node:assert/strict";
import { lastUpdated, pageChanges, nextBaseline } from "./page-dates.mjs";

test("reads the Learn 'Last updated on' date, or null", () => {
  assert.equal(lastUpdated("<p>Additional resources</p><time>Last updated on <b>2026-08-23</b></time>"), "2026-08-23");
  assert.equal(lastUpdated("<p>no date here</p>"), null);
});

test("pageChanges lists moved and missing pages, keeps entries a failed read could not judge (R1)", () => {
  const base = { a: "2026-01-01", b: "2026-01-01", c: "2026-01-01", d: "2026-01-01", e: "2026-01-01", f: "HTTP 500" };
  const now = { a: "2026-02-02", b: "2026-01-01", c: "HTTP 404", d: "HTTP 429", e: null, f: "2026-03-03", g: "2026-04-04" };
  const prev = { d: { was: "2026-01-01", now: "2026-01-15" }, b: { was: "2026-01-01", now: "2026-01-09" } };
  assert.deepEqual(pageChanges(base, now, prev), {
    a: { was: "2026-01-01", now: "2026-02-02" },   // date moved
    c: { was: "2026-01-01", now: "HTTP 404" },     // page gone
    d: { was: "2026-01-01", now: "2026-01-15" },   // rate-limited: kept from the last run
  });
  assert.deepEqual(Object.keys(pageChanges({ z: "2026-01-01", y: "2026-01-01" }, { z: "2026-02-01", y: "2026-02-01" })), ["y", "z"]);
  assert.deepEqual(pageChanges({ gone: "2026-01-01" }, {}, { gone: { was: "2026-01-01", now: "2026-02-02" } }), {}, "an uncited page drops out");
  assert.deepEqual(pageChanges(base, now), { a: { was: "2026-01-01", now: "2026-02-02" }, c: { was: "2026-01-01", now: "HTTP 404" } });
});

test("nextBaseline never stores a failed read (R2)", () => {
  assert.deepEqual(nextBaseline({ a: "2026-01-01", b: "2026-01-01" }, { a: "HTTP 429", b: "2026-02-02", c: null, d: "HTTP 404" }),
    { a: "2026-01-01", b: "2026-02-02", d: "HTTP 404" });
});
