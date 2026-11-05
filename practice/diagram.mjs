// Build-time renderer for a small, honest subset of Mermaid flowcharts, so chapters and questions can carry a diagram
// without shipping the multi-megabyte Mermaid library in an offline single-file app.
//
//   flowchart LR            (or TD / TB)
//   A[Square] --> B(Round) -->|label| C{Decision}
//   B --> D
//
// Nodes: id, id[text], id(text), id{text}. Edges: -->, -->|label|, chained on one line. Anything else throws, so a typo
// fails the build instead of shipping a broken picture. Output is inline SVG that inherits the page's text colour.

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const MAX_EDGE_LABEL = 9;   // a label chip must fit the gap between two ranks
const CHAR = 7.2, LINE = 16, PADX = 14, PADY = 10, GAP_RANK = 64, GAP_NODE = 22, WRAP = 20, MAX_NODES = 24;

function wrap(text) {
  const lines = [];
  let cur = "";
  for (const word of text.split(/\s+/)) {
    if (cur && (cur + " " + word).length > WRAP) { lines.push(cur); cur = word; }
    else cur = cur ? cur + " " + word : word;
  }
  if (cur) lines.push(cur);
  return lines;
}

export function parseDiagram(src) {
  const rows = String(src).replace(/\r\n/g, "\n").split("\n").map(l => l.trim()).filter(Boolean);
  const head = /^(?:flowchart|graph)\s+(LR|TD|TB)$/.exec(rows[0] || "");
  if (!head) throw new Error("diagram must start with 'flowchart LR' or 'flowchart TD'");
  const dir = head[1] === "LR" ? "LR" : "TD";
  const nodes = new Map(), edges = [];
  const node = tok => {
    const m = /^([A-Za-z][A-Za-z0-9_]*)(?:\[([^\]]+)\]|\(([^)]+)\)|\{([^}]+)\})?$/.exec(tok.trim());
    if (!m) throw new Error("cannot read node '" + tok + "'");
    let label = m[2] || m[3] || m[4];
    // Mermaid shapes this subset cannot draw, and markup it would show as text, fail instead of rendering wrongly.
    if (label && (/^[([/\\]/.test(label) || /<[a-z]/i.test(label))) throw new Error("label '" + label + "' uses Mermaid syntax this subset does not draw");
    if (label && /^".*"$/.test(label)) label = label.slice(1, -1);
    const shape = m[3] ? "round" : m[4] ? "decision" : "box";
    if (!nodes.has(m[1])) nodes.set(m[1], { id: m[1], label: label || m[1], shape });
    else if (label) Object.assign(nodes.get(m[1]), { label, shape });
    return m[1];
  };
  for (const row of rows.slice(1)) {
    const parts = row.split(/\s*--+>\s*(?:\|([^|]*)\|\s*)?/);   // node, label, node, label, node ...
    if (parts.length < 3) { node(row); continue; }
    let from = node(parts[0]);
    for (let k = 1; k < parts.length; k += 2) {
      const to = node(parts[k + 1]);
      if (from === to) throw new Error("'" + from + " --> " + from + "' is a loop onto itself, which this subset does not draw");
      const label = (parts[k] || "").trim();
      if (label.length > MAX_EDGE_LABEL) throw new Error("edge label '" + label + "' is longer than " + MAX_EDGE_LABEL + " characters");
      edges.push({ from, to, label });
      from = to;
    }
  }
  if (!nodes.size) throw new Error("diagram has no nodes");
  if (nodes.size > MAX_NODES) throw new Error("diagram has more than " + MAX_NODES + " nodes");
  return { dir, nodes: [...nodes.values()], edges };
}

export function renderDiagram(src, title = "Diagram") {
  const { dir, nodes, edges } = parseDiagram(src);
  const byId = new Map(nodes.map(n => [n.id, n]));
  // One marker id per diagram: duplicate ids on a page would point every arrow at the first marker, which may be hidden.
  const arrow = 'dg' + [...String(src)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36);
  // Ranks by longest path from the sources; the pass count is capped so a cycle cannot loop forever.
  for (const n of nodes) n.rank = 0;
  for (let pass = 0; pass < nodes.length; pass++) {
    let moved = false;
    for (const e of edges) if (byId.get(e.to).rank <= byId.get(e.from).rank && byId.get(e.from).rank < nodes.length - 1) { byId.get(e.to).rank = byId.get(e.from).rank + 1; moved = true; }
    if (!moved) break;
  }
  // Edges are straight lines, so one that skips a rank or points back would cut through the boxes in between.
  for (const e of edges) if (byId.get(e.to).rank - byId.get(e.from).rank !== 1) throw new Error("edge " + e.from + " --> " + e.to + " skips a rank or points backwards; reorder the diagram so every arrow goes to the next step");
  for (const n of nodes) {
    n.lines = wrap(n.label);
    n.w = Math.max(...n.lines.map(l => l.length)) * CHAR + PADX * 2 + (n.shape === "decision" ? 24 : 0);
    n.h = n.lines.length * LINE + PADY * 2 + (n.shape === "decision" ? 10 : 0);
  }
  const ranks = [];
  for (const n of nodes) (ranks[n.rank] ??= []).push(n);
  const cols = ranks.filter(Boolean);
  const horiz = dir === "LR";
  // Along the flow: rank thickness; across the flow: the stack of nodes in a rank, centred on the widest rank.
  const thick = c => Math.max(...c.map(n => horiz ? n.w : n.h));
  const span = c => c.reduce((t, n) => t + (horiz ? n.h : n.w), 0) + GAP_NODE * (c.length - 1);
  const widest = Math.max(...cols.map(span));
  let pos = 8;
  for (const c of cols) {
    let across = 8 + (widest - span(c)) / 2;
    const t = thick(c);
    for (const n of c) {
      if (horiz) { n.x = pos + (t - n.w) / 2; n.y = across; across += n.h + GAP_NODE; }
      else { n.y = pos + (t - n.h) / 2; n.x = across; across += n.w + GAP_NODE; }
    }
    pos += t + GAP_RANK;
  }
  const W = horiz ? pos - GAP_RANK + 8 : widest + 16, H = horiz ? widest + 16 : pos - GAP_RANK + 8;
  const parts = [];
  for (const e of edges) {
    const a = byId.get(e.from), b = byId.get(e.to);
    let x1, y1, x2, y2;
    if (a === b) continue;
    if (horiz) {
      const fwd = b.x >= a.x;
      x1 = fwd ? a.x + a.w : a.x; y1 = a.y + a.h / 2; x2 = fwd ? b.x : b.x + b.w; y2 = b.y + b.h / 2;
    } else {
      const fwd = b.y >= a.y;
      x1 = a.x + a.w / 2; y1 = fwd ? a.y + a.h : a.y; x2 = b.x + b.w / 2; y2 = fwd ? b.y : b.y + b.h;
    }
    parts.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="currentColor" stroke-opacity="0.6" stroke-width="1.5" marker-end="url(#${arrow})"/>`);
    if (e.label) {
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2 - 5, w = e.label.length * 6.2 + 8;
      parts.push(`<rect x="${(mx - w / 2).toFixed(1)}" y="${(my - 11).toFixed(1)}" width="${w.toFixed(1)}" height="16" rx="3" fill="var(--card, Canvas)" fill-opacity="0.9"/><text x="${mx.toFixed(1)}" y="${my.toFixed(1)}" text-anchor="middle" font-size="11" fill="currentColor" fill-opacity="0.8">${esc(e.label)}</text>`);
    }
  }
  for (const n of nodes) {
    const cx = n.x + n.w / 2, cy = n.y + n.h / 2;
    const shape = n.shape === "decision"
      ? `<polygon points="${cx},${n.y} ${n.x + n.w},${cy} ${cx},${n.y + n.h} ${n.x},${cy}" fill="currentColor" fill-opacity="0.07" stroke="currentColor" stroke-opacity="0.55" stroke-width="1.5"/>`
      : `<rect x="${n.x.toFixed(1)}" y="${n.y.toFixed(1)}" width="${n.w.toFixed(1)}" height="${n.h.toFixed(1)}" rx="${n.shape === "round" ? n.h / 2 : 6}" fill="currentColor" fill-opacity="0.07" stroke="currentColor" stroke-opacity="0.55" stroke-width="1.5"/>`;
    const text = n.lines.map((l, k) => `<tspan x="${cx.toFixed(1)}" y="${(cy - (n.lines.length - 1) * LINE / 2 + k * LINE + 4.5).toFixed(1)}">${esc(l)}</tspan>`).join("");
    parts.push(shape + `<text text-anchor="middle" font-size="13" fill="currentColor">${text}</text>`);
  }
  // The same facts as words, for screen readers and for anyone who cannot make out the picture.
  const words = edges.map(e => byId.get(e.from).label + " leads to " + byId.get(e.to).label + (e.label ? " (" + e.label + ")" : "")).join("; ");
  const alt = nodes.length === 1 ? nodes[0].label : words;
  return `<figure class="diagram"><svg role="img" aria-label="${esc(title + ": " + alt)}" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" width="${W.toFixed(0)}" height="${H.toFixed(0)}" style="max-width:100%;height:auto"><defs><marker id="${arrow}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="currentColor" fill-opacity="0.7"/></marker></defs>${parts.join("")}</svg></figure>`;
}
