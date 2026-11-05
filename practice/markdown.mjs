// Build-time renderer for the study chapters. Handles only what 01-12 use: headings, paragraphs,
// nested lists, tables, fenced code, blockquotes, rules, and bold/italic/code/links inline.
// Everything is escaped first, so the output is safe to inline in the page.
// A ```mermaid fence becomes an inline SVG flowchart (see diagram.mjs); a malformed one fails the build.
import { renderDiagram } from "./diagram.mjs";

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// chapters: Set of chapter filenames; a code span naming one becomes an in-app link.
export function inline(s, chapters = new Set()) {
  return s.split(/(`[^`]+`)/).map(part => {
    if (part.length > 1 && part.startsWith("`") && part.endsWith("`")) {
      const name = part.slice(1, -1);
      return chapters.has(name)
        ? `<a href="#" data-act="study-open" data-id="${esc(name.replace(/\.md$/, ""))}"><code>${esc(name)}</code></a>`
        : `<code>${esc(name)}</code>`;
    }
    return esc(part)
      .replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
  }).join("");
}

const cells = row => row.trim().replace(/^\|/, "").replace(/\|$/, "").split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, "|"));

export function renderMarkdown(md, chapters = new Set()) {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const inl = s => inline(s, chapters);
  const out = [];
  let i = 0, heading = 0;

  function list(indent) {
    const ordered = /^\s*\d+\.\s/.test(lines[i]);
    const tag = ordered ? "ol" : "ul";
    const html = [`<${tag}>`];
    while (i < lines.length) {
      const m = /^(\s*)([-*]|\d+\.)\s+(.*)$/.exec(lines[i]);
      if (!m || m[1].length < indent) break;
      if (m[1].length > indent) {   // deeper item: nest inside the previous <li>
        const sub = list(m[1].length);
        html[html.length - 1] = html[html.length - 1].replace(/<\/li>$/, sub + "</li>");
        continue;
      }
      const task = /^\[([ xX])\]\s+(.*)$/.exec(m[3]);
      html.push(`<li>${task ? (task[1] === " " ? "☐ " : "☑ ") + inl(task[2]) : inl(m[3])}</li>`);
      i++;
    }
    html.push(`</${tag}>`);
    return html.join("");
  }

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }

    const fence = /^```(\w*)\s*$/.exec(line);
    if (fence) {
      const body = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) body.push(lines[i++]);
      i++;
      if (fence[1] === "mermaid") out.push(renderDiagram(body.join("\n"), "Diagram"));
      else out.push(`<pre><code>${esc(body.join("\n"))}</code></pre>`);
      continue;
    }

    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      // The page supplies the chapter's own h1, so ## becomes h2 and the lone # is dropped.
      if (h[1].length > 1) out.push(`<h${h[1].length} id="h-${++heading}">${inl(h[2])}</h${h[1].length}>`);
      i++;
      continue;
    }

    if (/^---+\s*$/.test(line)) { out.push("<hr>"); i++; continue; }

    if (/^\|/.test(line) && /^\|[\s:|-]+\|\s*$/.test(lines[i + 1] || "")) {
      const head = cells(line);
      i += 2;
      const rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) rows.push(cells(lines[i++]));
      out.push(`<div class="tablewrap" role="region" aria-label="Table, scrolls sideways" tabindex="0"><table><thead><tr>${head.map(c => `<th scope="col">${inl(c)}</th>`).join("")}</tr></thead><tbody>${
        rows.map(r => `<tr>${head.map((_, k) => `<td>${inl(r[k] ?? "")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
      continue;
    }

    if (/^>/.test(line)) {
      const body = [];
      while (i < lines.length && /^>/.test(lines[i])) body.push(lines[i++].replace(/^>\s?/, ""));
      out.push(`<blockquote>${inl(body.join(" "))}</blockquote>`);
      continue;
    }

    if (/^\s*([-*]|\d+\.)\s+/.test(line)) { out.push(list(/^\s*/.exec(line)[0].length)); continue; }

    const para = [];
    while (i < lines.length && lines[i].trim() && !/^(```|#{1,4}\s|>|---+\s*$|\|)/.test(lines[i]) && !/^\s*([-*]|\d+\.)\s+/.test(lines[i])) para.push(lines[i++].trim());
    if (!para.length) { para.push(lines[i++]); }   // a stray line no rule claims still renders
    out.push(`<p>${inl(para.join(" "))}</p>`);
  }
  return out.join("\n");
}

// First `# ` line is the chapter title.
export const chapterTitle = md => (/^#\s+(.*)$/m.exec(md) || [, ""])[1].trim();
