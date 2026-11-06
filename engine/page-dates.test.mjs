import test from "node:test";
import assert from "node:assert/strict";
import { lastUpdated, pageChanges, nextBaseline, textHash, pagesToCheck, seedBaseline } from "./page-dates.mjs";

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

test("textHash hashes the <main> text, ignoring markup and whitespace, and differs when the text changes (R14)", () => {
  const h = textHash("<html><body><nav>Menu</nav><main><h1>Title</h1><p>Some  text.</p><script>x=1</script></main><footer>2026</footer></body></html>");
  assert.match(h, /^sha256:[0-9a-f]{64}$/);
  assert.equal(textHash("<body><nav>Other menu</nav><main class='m'>\n  <h2>Title</h2>\n<div>Some text.</div><style>p{}</style></main></body>"), h, "markup, whitespace, scripts, styles and text outside <main> do not count");
  assert.notEqual(textHash("<main><h1>Title</h1><p>Some text!</p></main>"), h);
  assert.equal(textHash("<body><p>Hello <b>world</b></p></body>"), textHash("<body>\n<div>Hello world</div></body>"), "no <main>: the whole body");
});

test("pageChanges with hash baselines flags exactly the changed page as { kind: 'hash' }; dates behave as before (R14)", () => {
  const [h1, h2, h3] = ["a", "b", "c"].map(t => textHash(`<main>${t}</main>`));
  const base = { a: h1, b: h2, c: "2026-01-01" };
  const now = { a: h1, b: h3, c: "2026-02-02" };
  assert.deepEqual(pageChanges(base, now, {}, "text-hash"), { b: { kind: "hash" }, c: { was: "2026-01-01", now: "2026-02-02" } });
  assert.deepEqual(pageChanges(base, now), { c: { was: "2026-01-01", now: "2026-02-02" } }, "learn-date ignores hash baselines");
  assert.deepEqual(pageChanges({ b: h2 }, { b: "HTTP 429" }, { b: { kind: "hash" } }, "text-hash"), { b: { kind: "hash" } }, "a failed read keeps the last entry");
  assert.deepEqual(nextBaseline({ b: h2 }, { b: h3 }), { b: h3 }, "--save stores the new hash");
});

test("the checked pages are the cited sources plus the outline URL (R15)", () => {
  const data = { questions: [{ source: "https://x/b" }, { source: "https://x/a" }], cases: [{ questions: [{ source: "https://x/b" }] }] };
  assert.deepEqual(pagesToCheck(data, { url: "https://x/guide", lastUpdated: "2026-10-31" }), ["https://x/a", "https://x/b", "https://x/guide"]);
  assert.deepEqual(pagesToCheck(data), ["https://x/a", "https://x/b"]);
  const outline = { url: "https://x/guide", lastUpdated: "2026-10-31" };
  assert.deepEqual(seedBaseline({ "https://x/a": "2026-01-01" }, outline), { "https://x/guide": "2026-10-31", "https://x/a": "2026-01-01" }, "lastUpdated seeds a missing outline baseline");
  assert.deepEqual(seedBaseline({ "https://x/guide": "2026-11-01" }, outline), { "https://x/guide": "2026-11-01" }, "a saved baseline wins");
  assert.deepEqual(pageChanges(seedBaseline({}, outline), { "https://x/guide": "2026-11-05" }), { "https://x/guide": { was: "2026-10-31", now: "2026-11-05" } }, "a moved outline is flagged");
  assert.deepEqual(pageChanges(seedBaseline({}, outline), { "https://x/guide": "2026-10-31" }), {}, "and clears once it matches");
});
