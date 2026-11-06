// Fills quiz.template.html's {{token}} placeholders from exam.json before the CSS and data are inlined.

export const TOKENS = ["examId", "name", "shortName", "keyProgress", "keyExam", "keyPrefs", "keySync", "syncRe", "syncPlaceholder",
  "syncPrefix", "examMinutes", "questionCount", "passMark", "draw", "domainPages", "urlBase", "manifestHref", "iconHrefs", "swHref",
  "pagePath", "sourceLabel", "learnSearch", "outlineDate", "fullTitle", "coachTitle", "accentCss"];

// Values land inside JS string literals and HTML attributes, so they may not hold quotes, backslashes, angle brackets or newlines.
const safe = (what, v) => {
  if (/['"`\\<>\r\n]/.test(String(v))) throw new Error(`exam.json ${what} "${v}" may not contain quotes, backslashes, < > or line breaks`);
  return String(v);
};
const key = id => /^[A-Za-z_$][\w$]*$/.test(id) ? id : `'${safe("domain id", id)}'`;

/** Every token's text for one exam; `eol` is the template's line ending, used inside the multi-line DOMAIN_PAGES. */
export function tokensFor(exam, eol = "\n") {
  const { id, prefix, urlBase, domains, source, texts } = exam;
  const text = {
    examId: id, name: exam.name, shortName: exam.shortName,
    keyProgress: `${id}.progress.v1`, keyExam: `${id}.exam.v1`, keyPrefs: `${id}.prefs.v1`, keySync: `${id}.sync.v1`,
    syncRe: `^${prefix}(-[A-Z0-9]{4}){4}$`, syncPlaceholder: `${prefix}-XXXX-XXXX-XXXX-XXXX`, syncPrefix: prefix,
    examMinutes: exam.examMinutes, questionCount: exam.questionCount, passMark: exam.passMarkPercent,
    urlBase, manifestHref: urlBase + "manifest.webmanifest", iconHrefs: urlBase + "icon", swHref: urlBase + "sw.js", pagePath: urlBase + "quiz",
    sourceLabel: source.label, learnSearch: source.searchUrl,
    outlineDate: texts.outlineDate, fullTitle: texts.fullTitle, coachTitle: texts.coachTitle,
  };
  for (const k of Object.keys(text)) text[k] = safe(k, text[k]);
  return {
    ...text,
    // Formatted exactly as the hand-written literals were, so AI-103's page stays byte-identical.
    draw: "{ " + domains.filter(d => d.draw != null).map(d => `${key(d.id)}: ${d.draw}`).join(", ") + " }",
    domainPages: "{" + eol + domains.map(d => `  ${key(d.id)}: [${(d.chapters ?? []).map(c => `'${safe("chapter", c)}'`).join(", ")}]`).join("," + eol) + eol + "}",
    accentCss: exam.accent == null ? "" : `:root[data-theme]{--primary:${exam.accent}}`,   // beats html[data-theme=...] in both themes
  };
}

/** The template with every {{token}} filled; an unknown token or any {{ left over throws. */
export function substitute(template, exam) {
  const t = tokensFor(exam, template.includes("\r\n") ? "\r\n" : "\n");
  const out = template.replace(/\{\{(\w+)\}\}/g, (_, k) => {
    if (!Object.hasOwn(t, k)) throw new Error(`quiz.template.html: unknown token {{${k}}}`);
    return t[k];
  });
  const left = out.match(/\{\{.{0,30}/);
  if (left) throw new Error(`quiz.template.html: unreplaced placeholder ${left[0]}`);
  return out;
}
