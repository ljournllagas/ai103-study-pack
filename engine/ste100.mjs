// Advisory Simplified-Technical-English-style checks for exam copy.
// This is not ASD-STE100 compliance: it flags long sentences, unclear pronouns
// and passive constructions so a human can rewrite them. Technical terms stay.

export const LIMITS = { stem: 30, option: 30, explanation: 45, why: 35 };

export function splitSentences(text) {
  return String(text || "").split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(Boolean);
}

export function wordCount(text) {
  return String(text || "").split(/\s+/).filter(Boolean).length;
}

const AMBIGUOUS = /^(It|This|They|These|Those)\s+(is|are|was|were|can|may|will|must|should|has|have)\b/i;
const PASSIVE = /\b(is|are|was|were|be|been|being)\s+([a-z]+ed|[a-z]+en)\b/i;

/** One text field: long sentences, plus ambiguous openings and passive voice where they matter. */
export function lintText(text, where, limit) {
  const out = [];
  for (const sentence of splitSentences(text)) {
    const n = wordCount(sentence);
    if (n > limit) out.push({ kind: "long", where, length: n, text: sentence });
    if ((where === "stem" || where === "option" || where === "why") && AMBIGUOUS.test(sentence))
      out.push({ kind: "ambiguous", where, text: sentence });
    if (where === "stem" && PASSIVE.test(sentence))
      out.push({ kind: "passive", where, text: sentence });
  }
  return out;
}

export function lintQuestion(q) {
  const out = [];
  for (const f of lintText(q.stem, "stem", LIMITS.stem)) out.push({ id: q.id, ...f });
  (q.options || []).forEach((o, i) => {
    for (const f of lintText(o, "option", LIMITS.option)) out.push({ id: q.id, option: i, ...f });
  });
  for (const f of lintText(q.explanation, "explanation", LIMITS.explanation)) out.push({ id: q.id, ...f });
  (q.why || []).forEach((w, i) => {
    if (w) for (const f of lintText(w, "why", LIMITS.why)) out.push({ id: q.id, option: i, ...f });
  });
  return out;
}

export function lintBank(questions, cases = []) {
  const all = [...(questions || []), ...(cases || []).flatMap(c => c.questions || [])];
  return all.flatMap(lintQuestion);
}
