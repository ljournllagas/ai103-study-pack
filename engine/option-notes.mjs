// Wrong-option notes: `why` is parallel to `options` in author order; a note per wrong option, null per correct one.
export const WHY_MAX = 220;

/** Returns error strings for a question's `why`; [] when it is absent or valid. */
export function validateWhy(q) {
  if (!("why" in q)) return [];
  const id = q.id, why = q.why, errs = [];
  if (q.type !== "single" && q.type !== "multi") return [`${id}: why is only for single or multi questions`];
  if (!Array.isArray(why)) return [`${id}: why must be an array`];
  if (!Array.isArray(q.options) || !Array.isArray(q.answer)) return [];   // the build already reports these
  if (why.length !== q.options.length) return [`${id}: why needs one entry per option (${why.length} for ${q.options.length})`];
  if (new Set(q.options).size !== q.options.length) errs.push(`${id}: option texts must be unique when why is set`);
  why.forEach((n, i) => {
    const k = i + 1;
    if (q.answer.includes(i)) { if (n !== null) errs.push(`${id}: why for correct option ${k} must be null`); return; }
    if (typeof n !== "string" || !n.trim()) return errs.push(`${id}: wrong option ${k} needs a note`);
    if (n.length > WHY_MAX) errs.push(`${id}: why for option ${k} is over ${WHY_MAX} characters`);
    if (/[\r\n]/.test(n)) errs.push(`${id}: why for option ${k} must be one line`);
  });
  return errs;
}

/** Before shuffling: option text -> note. */
export const whyByText = q => new Map(q.options.map((t, i) => [t, q.why[i]]));

/** After all shuffles and balancing: re-lay the notes onto the final option order. */
export function relayWhy(q, map) {
  q.why = q.options.map(t => map.get(t) ?? null);
}
