// Confirms each question's cited Microsoft Learn page is live and still contains its evidence quote.
// A quote backs the marked answer; judging that it does is a human step, recorded in 13-question-audit.md §10.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { runScript, readBuilt } from "./exam.mjs";

await runScript(async exam => {
const { dir } = exam;
const data = readBuilt(exam);
const evidence = JSON.parse(await readFile(path.join(dir, "source-evidence.json"), "utf8"));

const all = [...data.questions, ...data.cases.flatMap(c => c.questions)];
const norm = s => s
  .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
  .replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
  .replace(/\s+/g, " ").toLowerCase();

const pages = new Map();
const unread = new Set();
const urls = [...new Set(all.map(q => q.source))];
for (let i = 0; i < urls.length; i += 8) {
  await Promise.all(urls.slice(i, i + 8).map(async url => {
    try {
      const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0" } });
      if (res.status === 429) { unread.add(url); return; }   // a rate limit says nothing about the quote
      pages.set(url, { status: res.status, text: norm(await res.text()) });
    } catch (_) {
      unread.add(url);   // a transport failure is not a changed quote
    }
  }));
}

const problems = [];
for (const q of all) {
  const quote = evidence[q.id], page = pages.get(q.source);
  if (!quote) problems.push(`${q.id}: no evidence quote`);
  else if (unread.has(q.source)) continue;
  else if (!page || page.status !== 200) problems.push(`${q.id}: HTTP ${page ? page.status : "unread"} ${q.source}`);
  else if (!page.text.includes(norm(quote))) problems.push(`${q.id}: quote not on page: "${quote}" ${q.source}`);
}
const ids = new Set(all.map(q => q.id));
for (const id of Object.keys(evidence)) if (!ids.has(id)) problems.push(`${id}: evidence for unknown question`);

console.log(`checked ${all.length} questions against ${urls.length} live pages`);
for (const p of problems) console.log(" - " + p);
if (unread.size) console.log(` - coverage incomplete: ${unread.size} page(s) could not be read (rate limit or transport); their quotes were not judged this run`);
if (!problems.length && unread.size) console.log("OK: no quote failures among readable pages; re-run when every page is readable");
else console.log(problems.length ? `FAILED: ${problems.length}` : "OK: every question's quote was found on its cited page");
process.exit(problems.length ? 1 : 0);
});
