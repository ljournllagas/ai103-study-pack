/* Rules for the optional code block on a question. Shared by the build and the tests. */
export const CODE_LANGS = ["python", "json", "xml", "yaml", "kql", "sql", "dockerfile"];

// Returns "" or a short reason. Skips comments (-- and // for sql/kql, # for yaml/dockerfile) and yaml block scalars.
function scan(code, lang) {
  const hash = lang === "yaml" || lang === "dockerfile", close = { ")": "(", "]": "[", "}": "{" };
  const stack = []; let quote = "", skipIndent = -1;
  for (const line of code.split("\n")) {
    const indent = line.search(/\S|$/);
    if (!quote && skipIndent >= 0) { if (!line.trim() || indent > skipIndent) continue; skipIndent = -1; }
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (quote) { if (c === "\\" && (quote === '"' || lang === "kql")) i++; else if (c === quote) quote = ""; continue; }
      if (hash ? c === "#" && (!i || /\s/.test(line[i - 1])) : (c === "-" || c === "/") && line[i + 1] === c) break;
      // in yaml/dockerfile an apostrophe inside a word ("don't") is text, not a quote
      if ((c === '"' || c === "'") && (!hash || !i || /[\s\[{(,:=]/.test(line[i - 1]))) quote = c;
      else if ("([{".includes(c)) stack.push(c);
      else if (c in close && stack.pop() !== close[c]) return "unbalanced brackets";
    }
    if (lang === "yaml" && !quote && /[|>][+-]?\d?\s*(#.*)?$/.test(line)) skipIndent = indent;
  }
  return quote ? "unterminated quote" : stack.length ? "unbalanced brackets" : "";
}

export function validateCode(q, { caseStudy = false } = {}) {
  const errors = [];
  const hasCode = "code" in q, hasLang = "lang" in q;
  if (caseStudy) {
    if (hasCode || hasLang || "fix" in q) errors.push(`${q.id}: case-study questions cannot have code, lang or fix`);
    return errors;
  }
  const blank = hasCode && (typeof q.code !== "string" || !q.code.trim());
  if (blank) errors.push(`${q.id}: code must be a non-empty string${CODE_LANGS.includes(q.lang) ? ` (${q.lang})` : ""}`);
  if (hasCode && !CODE_LANGS.includes(q.lang)) errors.push(`${q.id}: lang must be one of ${CODE_LANGS.join(", ")}`);
  // shortcut: syntax sanity only, not a parser; upgrade if a bad snippet slips through
  if (hasCode && !blank && CODE_LANGS.includes(q.lang)) {
    const { code, lang } = q;
    if (lang === "json") { try { JSON.parse(code); } catch (e) { errors.push(`${q.id}: ${lang} code is not valid JSON (${e.message})`); } }
    if ((lang === "yaml" || lang === "dockerfile") && /^[ \t]*\t/m.test(code)) errors.push(`${q.id}: ${lang} code has tab indentation`);
    const why = ["yaml", "kql", "sql", "dockerfile"].includes(lang) && scan(code, lang);
    if (why) errors.push(`${q.id}: ${lang} code has ${why}`);
  }
  if ("fix" in q && (q.fix !== true || !hasCode)) errors.push(`${q.id}: fix must be true, on a question with code`);
  if (hasLang && !hasCode)errors.push(`${q.id}: lang without code`);
  if (typeof q.code === "string" && q.code.includes("```")) errors.push(q.id + ": code cannot contain a ``` fence, which would break the markdown exports");
  return errors;
}
