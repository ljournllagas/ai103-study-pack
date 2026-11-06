/* Turns the decision tables into recall cards, so 08-decision-tables.md stays the only copy of the facts. */

function fnv(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

/* The first table after a heading, as rows of trimmed cells. Null when the heading is absent. */
export function tableAfter(md, prefix) {
  const lines = md.split(/\r?\n/);
  const at = lines.findIndex(l => l.startsWith(prefix));
  if (at < 0) return null;
  const rows = [];
  for (const line of lines.slice(at + 1)) {
    if (line.startsWith("## ")) break;
    if (line.startsWith("|")) rows.push(line.trim().replace(/^\||\|$/g, "").split("|").map(c => c.trim()));
    else if (rows.length) break;
  }
  return rows;
}

/* `cfg` is the exam config: cards.sections and the minimums come from it. */
export function parseCards(tablesMd, readmeMd, cfg) {
  const cards = [], sections = [], errors = [], ids = new Set();
  for (const s of cfg.cards.sections) {
    const prefix = s.heading ?? `## ${s.n}. `;
    const rows = tableAfter(s.readme ? readmeMd : tablesMd, prefix);
    if (!rows) { errors.push(`cards: heading "${prefix}" not found`); continue; }
    const [header = [], , ...body] = rows; // rows[1] is the |---| separator
    let count = 0;
    for (const cells of body) {
      if (cells[1]?.startsWith("*(legacy")) continue;
      if (cells.length !== header.length) { errors.push(`cards: ${s.id} row has ${cells.length} cells, expected ${header.length}: ${cells.join(" | ")}`); continue; }
      const rest = cells.length === 2
        ? cells[1]
        : cells.slice(1).map((c, i) => (c ? `${header[i + 1]}: ${c}` : "")).filter(Boolean).join(" · ");
      const front = s.flip ? rest : cells[0];
      const back = s.flip ? cells[0] : rest;
      if (!front || !back) { errors.push(`cards: empty cell in ${s.id}: ${cells.join(" | ")}`); continue; }
      const id = `${s.id}-${fnv(front)}`;
      if (ids.has(id)) errors.push(`cards: duplicate card ${id} in ${s.id}: ${front}`);
      ids.add(id);
      cards.push({ id, section: s.id, front, back });
      count++;
    }
    if (!count) errors.push(`cards: section ${s.id} has no cards`);
    sections.push({ id: s.id, label: s.label, count });
  }
  return { cards, sections, errors };
}

/* The final-week table in 12-exam-day.md: rows "−7" … "−1" and "Day 0". */
export function parseFinalWeek(md) {
  const errors = [];
  const rows = tableAfter(md, "## Final week plan");
  if (!rows) return { finalWeek: [], errors: ["finalWeek: heading \"## Final week plan\" not found"] };
  const finalWeek = rows.slice(2).map(([day = "", text = ""]) => {
    if (!/^(Day\s*)?[−-]?\d+$/i.test(day)) errors.push(`finalWeek: bad day cell "${day}"`);
    return { day: Number(day.replace(/^Day\s*/i, "").replace("−", "-")), text };
  });
  const days = finalWeek.map(r => r.day).join(",");
  if (days !== "-7,-6,-5,-4,-3,-2,-1,0") errors.push(`finalWeek: expected days -7 to 0 in order, got ${days}`);
  for (const row of finalWeek) if (!row.text) errors.push(`finalWeek: day ${row.day} has no text`);
  return { finalWeek, errors };
}

/* Source traps: claims from 10-source-conflicts.md, both the ones the audit ruled on and the
   ones it confirmed, so assuming every claim is a trap does not work. */
export function parseTraps(md, cfg) {
  const { minConflicts, minRightClaims } = cfg.cards;
  const cards = [], errors = [], ids = new Set();
  // Quoted claims show only the quoted words, in plain text, so neither italics nor the audit's
  // own commentary distinguishes a trap from a confirmed claim. Ids hash the claim alone.
  const plain = line => {
    const quotes = [...line.matchAll(/\*"(.+?)"\*/g)].map(m => m[1]);
    return (quotes.length ? quotes.join(" … ") : line).trim().replace(/\.$/, "");
  };
  const ask = claim => `Claim: «${claim}» What does the audit rule?`;
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  const add = (claim, back) => {
    const id = `traps-${fnv(claim)}`;
    if (ids.has(id)) errors.push(`traps: duplicate card ${id}: ${claim}`);
    ids.add(id);
    cards.push({ id, section: "traps", front: ask(claim), back });
  };
  const sections = md.split(/\r?\n(?=## )/).filter(b => /^## Conflict \d+/.test(b));
  for (const b of sections) if (!/^## Conflict \d+ — /.test(b)) errors.push(`traps: heading "${b.split(/\r?\n/)[0]}" does not match "## Conflict N — "`);
  const blocks = sections.filter(b => /^## Conflict \d+ — /.test(b));
  if (blocks.length < minConflicts) errors.push(`traps: expected at least ${minConflicts} "## Conflict N — " sections, found ${blocks.length}`);
  for (const block of blocks) {
    const lines = block.split(/\r?\n/);
    const n = lines[0].match(/^## Conflict (\d+)/)[1];
    const head = lines[0].match(/^.*\p{Extended_Pictographic}\s*(.+?)\s*$/u);
    const claim = plain((lines.find(l => l.startsWith("**Claim")) || "").replace(/^\*\*Claim[^*]*\*\*\s*/, ""));
    // A ruling runs to the next blank line, so a wrapped paragraph is read whole.
    const at = lines.findIndex(l => l.startsWith("**Ruling:**"));
    let ruling = "";
    if (at >= 0) {
      const end = lines.findIndex((l, i) => i > at && !l.trim());
      ruling = lines.slice(at, end < 0 ? undefined : end).join(" ").replace(/^\*\*Ruling:\*\*\s*/, "").trim();
    }
    if (!head) { errors.push(`traps: conflict ${n} heading has no verdict after its emoji`); continue; }
    if (!claim) { errors.push(`traps: conflict ${n} has no claim`); continue; }
    if (!ruling) { errors.push(`traps: conflict ${n} has no ruling`); continue; }
    let pointer = `(Conflict ${n} in ${cfg.files.conflicts})`;
    if (ruling.endsWith(":")) {
      ruling = ruling.replace(/\s*[^.!?]*:$/, "");
      pointer = `(the full ruling has a table: Conflict ${n} in ${cfg.files.conflicts})`;
    }
    add(claim, `${cap(head[1])}. ${cap(ruling)} ${pointer}`);
  }
  const rows = tableAfter(md, "## Where the community sources are *right*");
  const body = rows ? rows.slice(2) : [];
  if (!rows) errors.push("traps: right-claims table not found");
  else if (body.length < minRightClaims) errors.push(`traps: right-claims table has ${body.length} body rows, expected at least ${minRightClaims}`);
  const width = rows ? rows[0].length : 0;
  for (const cells of body) {
    const [claim = "", , verified = ""] = cells;
    if (cells.length !== width) { errors.push(`traps: right-claims row has ${cells.length} cells, expected ${width}: ${claim}`); continue; }
    if (!claim || !verified) { errors.push(`traps: right-claims row has an empty cell: ${claim}`); continue; }
    add(plain(claim), `Right. Verified against ${verified}.`);
  }
  return { cards, section: { id: "traps", label: "Source traps", count: cards.length }, errors };
}

/* The labs in 11-labs.md: "## Lab N — title (domain…)" with an "**Exam link:**" line. */
export function parseLabs(md, cfg) {
  const labs = [], errors = [];
  const blocks = md.split(/\r?\n(?=## )/).filter(b => /^## Lab \d+/.test(b));
  for (const block of blocks) {
    const lines = block.split(/\r?\n/);
    const m = lines[0].match(/^## Lab (\d+) — (.+) \(([^()]+)\)\s*$/);
    if (!m) { errors.push(`labs: heading "${lines[0]}" does not match "## Lab N — title (domain)"`); continue; }
    const n = Number(m[1]);
    // The exam link runs to the next blank line, so a wrapped paragraph is read whole.
    const at = lines.findIndex(l => l.startsWith("**Exam link:**"));
    const end = at < 0 ? -1 : lines.findIndex((l, i) => i > at && !l.trim());
    const examLink = at < 0 ? "" : lines.slice(at, end < 0 ? undefined : end).join(" ").replace(/^\*\*Exam link:\*\*\s*/, "").trim();
    if (!examLink) { errors.push(`labs: lab ${n} has no exam link`); continue; }
    const lab = { id: `lab-${n}`, n, title: m[2].trim(), domains: m[3].charAt(0).toUpperCase() + m[3].slice(1), examLink };
    // Optional "**Cost:**" / "**Cleanup:**" paragraphs; keys are set only when present, so AI-103's payload is unchanged.
    for (const [key, label] of [["cost", "Cost"], ["cleanup", "Cleanup"]]) {
      const s = lines.findIndex(l => l.startsWith(`**${label}:**`));
      const e = s < 0 ? -1 : lines.findIndex((l, i) => i > s && !l.trim());
      const text = s < 0 ? "" : lines.slice(s, e < 0 ? undefined : e).join(" ").replace(`**${label}:**`, "").trim();
      if (text) lab[key] = text;
      else if (cfg.requireCostCleanup) errors.push(`labs: lab ${n} has no ${label.toLowerCase()} line (requireCostCleanup is on)`);
    }
    labs.push(lab);
  }
  if (labs.length < cfg.cards.minLabs) errors.push(`labs: expected at least ${cfg.cards.minLabs} labs, found ${labs.length}`);
  labs.forEach((lab, i) => { if (lab.n !== i + 1) errors.push(`labs: lab ${lab.n} is out of order, expected lab ${i + 1}`); });
  return { labs, errors };
}
