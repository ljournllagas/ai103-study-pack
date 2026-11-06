import test from "node:test";
import assert from "node:assert/strict";
import { normalise } from "./parity.mjs";

test("parity normalises the generated date and CRLF", () => {
  const a = 'x\r\n{"generated":"2026-01-01","n":1}\r\n';
  const b = 'x\n{"generated": "2026-11-06","n":1}\n';
  assert.equal(normalise(a), normalise(b));
  assert.notEqual(normalise(a), normalise(a.replace('"n":1', '"n":2')));
});
