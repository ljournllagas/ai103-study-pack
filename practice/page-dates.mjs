// Lists cited Microsoft Learn pages whose "Last updated on" date moved since the baseline in page-dates.json,
// so the chapters and questions built on them can be re-checked. `--save` rewrites the baseline from the live pages.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const lastUpdated = html => (html.replace(/<[^>]+>/g, " ").match(/Last updated on\s+(\d{4}-\d{2}-\d{2})/) || [])[1] || null;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  const file = path.join(dir, "page-dates.json");
  const data = JSON.parse(await readFile(path.join(dir, "questions.json"), "utf8"));
  const urls = [...new Set([...data.questions, ...data.cases.flatMap(c => c.questions)].map(q => q.source))].sort();
  const base = await readFile(file, "utf8").then(JSON.parse, () => ({}));

  const now = {};
  for (let i = 0; i < urls.length; i += 8) {
    await Promise.all(urls.slice(i, i + 8).map(async url => {
      const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0" } });
      now[url] = res.status === 200 ? lastUpdated(await res.text()) : `HTTP ${res.status}`;
    }));
  }

  const changed = urls.filter(u => base[u] !== undefined && base[u] !== now[u]);
  const fresh = urls.filter(u => base[u] === undefined);
  console.log(`checked ${urls.length} pages against a baseline of ${Object.keys(base).length}`);
  for (const u of changed) console.log(` - CHANGED ${base[u]} -> ${now[u]}  ${u}`);
  if (fresh.length) console.log(` ${fresh.length} page(s) not in the baseline yet (run with --save)`);
  const none = urls.filter(u => !now[u] || String(now[u]).startsWith("HTTP"));
  for (const u of none) console.log(` - no date read (${now[u]})  ${u}`);

  if (process.argv.includes("--save")) {
    await writeFile(file, JSON.stringify(Object.fromEntries(urls.map(u => [u, now[u]])), null, 2) + "\n");
    console.log(`baseline saved: ${urls.length} pages`);
  }
  process.exit(changed.length || none.length ? 1 : 0);
}
