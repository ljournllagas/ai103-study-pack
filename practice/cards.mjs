/* Turns the decision tables into recall cards, so 08-decision-tables.md stays the only copy of the facts. */

const SECTIONS = [
  { id: "s1", n: 1, label: "Stem → answer" },
  { id: "s2", n: 2, label: "Deployment types" },
  { id: "s3", n: 3, label: "Roles" },
  { id: "s4", n: 4, label: "Agent tools" },
  { id: "s5", n: 5, label: "Evaluators" },
  { id: "s6", n: 6, label: "Search query modes" },
  { id: "s7", n: 7, label: "Speech" },
  { id: "s8", n: 8, label: "Content Understanding vs Document Intelligence" },
  { id: "s9", n: 9, label: "Responsible AI controls" },
  { id: "s10", n: 10, label: "Numbers", flip: true },
  { id: "naming", heading: "## Naming you must know", label: "Naming", readme: true },
];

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

export function parseCards(tablesMd, readmeMd) {
  const cards = [], sections = [], errors = [], ids = new Set();
  for (const s of SECTIONS) {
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
export function parseTraps(md) {
  const cards = [], errors = [], ids = new Set();
  const ask = claim => `Claim: «${claim.replace(/\.$/, "")}» What does the audit rule?`;
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  const add = (front, back) => {
    const id = `traps-${fnv(front)}`;
    if (ids.has(id)) errors.push(`traps: duplicate card ${id}: ${front}`);
    ids.add(id);
    cards.push({ id, section: "traps", front, back });
  };
  const blocks = md.split(/\r?\n(?=## )/).filter(b => /^## Conflict \d+ — /.test(b));
  if (blocks.length < 12) errors.push(`traps: expected at least 12 "## Conflict N — " sections, found ${blocks.length}`);
  for (const block of blocks) {
    const lines = block.split(/\r?\n/);
    const n = lines[0].match(/^## Conflict (\d+)/)[1];
    const head = lines[0].match(/\p{Extended_Pictographic}\s*(.+?)\s*$/u);
    const claim = (lines.find(l => l.startsWith("**Claim")) || "").replace(/^\*\*Claim[^*]*\*\*\s*/, "").trim();
    let ruling = (lines.find(l => l.startsWith("**Ruling:**")) || "").replace(/^\*\*Ruling:\*\*\s*/, "").trim();
    if (!head) { errors.push(`traps: conflict ${n} heading has no verdict after its emoji`); continue; }
    if (!claim) { errors.push(`traps: conflict ${n} has no claim`); continue; }
    if (!ruling) { errors.push(`traps: conflict ${n} has no ruling`); continue; }
    let pointer = `(Conflict ${n} in 10-source-conflicts.md)`;
    if (ruling.endsWith(":")) {
      ruling = ruling.replace(/\s*[^.!?]*:$/, "");
      pointer = `(the full ruling has a table: Conflict ${n} in 10-source-conflicts.md)`;
    }
    add(ask(claim), `${cap(head[1])}. ${cap(ruling)} ${pointer}`);
  }
  const rows = tableAfter(md, "## Where the community sources are *right*");
  const body = rows ? rows.slice(2) : [];
  if (!rows) errors.push("traps: right-claims table not found");
  else if (body.length < 12) errors.push(`traps: right-claims table has ${body.length} body rows, expected at least 12`);
  for (const [claim = "", , verified = ""] of body) {
    if (!claim || !verified) { errors.push(`traps: right-claims row has an empty cell: ${claim}`); continue; }
    add(ask(claim), `Right. Verified against ${verified}.`);
  }
  return { cards, section: { id: "traps", label: "Source traps", count: cards.length }, errors };
}
