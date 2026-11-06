/* Rules for the optional code block on a question. Shared by the build and the tests. */
export const CODE_LANGS = ["python", "json", "xml"];

export function validateCode(q, { caseStudy = false } = {}) {
  const errors = [];
  const hasCode = "code" in q, hasLang = "lang" in q;
  if (caseStudy) {
    if (hasCode || hasLang) errors.push(`${q.id}: case-study questions cannot have code or lang`);
    return errors;
  }
  if (hasCode && (typeof q.code !== "string" || !q.code.trim())) errors.push(`${q.id}: code must be a non-empty string`);
  if (hasCode && !CODE_LANGS.includes(q.lang)) errors.push(`${q.id}: lang must be one of ${CODE_LANGS.join(", ")}`);
  if (hasLang && !hasCode) errors.push(`${q.id}: lang without code`);
  if (typeof q.code === "string" && q.code.includes("```")) errors.push(q.id + ": code cannot contain a ``` fence, which would break the markdown exports");
  return errors;
}
