// Fills quiz.template.html's {{token}} placeholders from exam.json before the CSS and data are inlined.

export const TOKENS = ["examId", "name", "shortName", "keyProgress", "keyExam", "keyPrefs", "keySync", "syncRe", "syncPlaceholder",
  "syncPrefix", "examMinutes", "questionCount", "passMark", "secsPerQuestion", "draw", "drawSplit", "domainPages", "urlBase",
  "manifestHref", "iconHrefs", "swHref", "pagePath", "sourceLabel", "sourceLabelUpper", "learnSearch", "outlineDate", "fullTitle",
  "coachTitle", "accentCss", "legacyImport"];

// Values land inside JS string literals, template literals and HTML attributes.
const UNSAFE = /['"`\\<>$\r\n]/;
const safe = (what, v) => {
  if (UNSAFE.test(String(v))) throw new Error(`exam.json ${what} "${v}" may not contain quotes, backslashes, $, < > or line breaks`);
  return String(v);
};
/** Names of the exam.json text fields bound for the page that hold an unsafe character; validateExamConfig reports them at load. */
export const unsafePageTexts = c => [["name", c.name], ["shortName", c.shortName], ["source.label", c.source?.label], ["source.searchUrl", c.source?.searchUrl],
  ...Object.entries(c.texts ?? {}).map(([k, v]) => [`texts.${k}`, v])].filter(([, v]) => typeof v === "string" && UNSAFE.test(v)).map(([k]) => k);
const key = id => /^[A-Za-z_$][\w$]*$/.test(id) ? id : `'${safe("domain id", id)}'`;

/** Every token's text for one exam; `eol` is the template's line ending, used inside the multi-line DOMAIN_PAGES. */
export function tokensFor(exam, eol = "\n") {
  const { id, prefix, urlBase, domains, source, texts } = exam;
  const drawn = domains.filter(d => d.draw != null);
  const text = {
    examId: id, name: exam.name, shortName: exam.shortName,
    keyProgress: `${id}.progress.v1`, keyExam: `${id}.exam.v1`, keyPrefs: `${id}.prefs.v1`, keySync: `${id}.sync.v1`,
    syncRe: `^${prefix}(-[A-Z0-9]{4}){4}$`, syncPlaceholder: `${prefix}-XXXX-XXXX-XXXX-XXXX`, syncPrefix: prefix,
    examMinutes: exam.examMinutes, questionCount: exam.questionCount, passMark: exam.passMarkPercent,
    secsPerQuestion: Math.round(exam.examMinutes * 60 / exam.questionCount),
    drawSplit: drawn.map(d => d.draw).join(" / "),
    urlBase, manifestHref: urlBase + "manifest.webmanifest", iconHrefs: urlBase + "icon", swHref: urlBase + "sw.js", pagePath: urlBase + "quiz",
    sourceLabel: source.label, sourceLabelUpper: source.label.toUpperCase(), learnSearch: source.searchUrl,
    outlineDate: texts.outlineDate, fullTitle: texts.fullTitle, coachTitle: texts.coachTitle,
  };
  for (const k of Object.keys(text)) if (k !== "syncRe") text[k] = safe(k, text[k]);   // syncRe's $ is the regex anchor; prefix is [A-Z0-9]
  return {
    ...text,
    // Formatted exactly as the hand-written literals were, so AI-103's page stays byte-identical.
    draw: "{ " + drawn.map(d => `${key(d.id)}: ${d.draw}`).join(", ") + " }",
    domainPages: "{" + eol + domains.map(d => `  ${key(d.id)}: [${(d.chapters ?? []).map(c => `'${safe("chapter", c)}'`).join(", ")}]`).join("," + eol) + eol + "}",
    // Progress files written before exports carried an exam id came from AI-103, so only it accepts a file without one.
    legacyImport: String(id === "ai103"),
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
