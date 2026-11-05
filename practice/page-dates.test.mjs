import test from "node:test";
import assert from "node:assert/strict";
import { lastUpdated } from "./page-dates.mjs";

test("reads the Learn 'Last updated on' date, or null", () => {
  assert.equal(lastUpdated("<p>Additional resources</p><time>Last updated on <b>2026-08-23</b></time>"), "2026-08-23");
  assert.equal(lastUpdated("<p>no date here</p>"), null);
});
