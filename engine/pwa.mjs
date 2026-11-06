// Per-exam service worker and manifest, rendered from engine/sw.template.js and engine/manifest.template.json.
import { readFileSync } from "node:fs";
import path from "node:path";
import { ENGINE_ROOT } from "./exam.mjs";

const read = name => readFileSync(path.join(ENGINE_ROOT, "engine", name), "utf8");
const fill = (text, values) => text.replace(/\{\{(\w+)\}\}/g, (_, k) => {
  if (!Object.hasOwn(values, k)) throw new Error(`unknown token {{${k}}}`);
  return values[k];
});

/** The service worker for `exam`; `others` are the published exams, each base is ignored except an ancestor of this one
 *  (a bare prefix such as "/" would match every path and switch this worker off). */
export function renderSw(exam, others) {
  const { id, urlBase } = exam;
  const ignoreBases = others.map(o => o.urlBase).filter(b => b !== urlBase && !urlBase.startsWith(b));
  const ignore = ignoreBases.length ? `if (${JSON.stringify(ignoreBases)}.some(b => url.pathname.startsWith(b))) return;\n` : "";
  // shortcut: AI-103 shipped as v2, so its name is pinned here; move to exam.json when a second exam needs a bump
  const cache = `${id}-v${id === "ai103" ? 2 : 1}`;
  const tpl = read("sw.template.js").replace(/^[ \t]*\{\{ignore\}\}\r?\n/m, () => ignore && "  " + ignore);
  return fill(tpl, { id, cache, base: urlBase, page: urlBase + "quiz" });
}

/** The manifest file's text, laid out as the template is. */
export const renderManifestText = exam => {
  const tpl = read("manifest.template.json");
  // the installed app's description must not advertise a part the exam does not have
  return fill(exam.parts.caseStudies ? tpl : tpl.replace("case studies, ", ""),
    { base: exam.urlBase, name: exam.name, shortName: exam.shortName });
};

export const renderManifest = exam => JSON.parse(renderManifestText(exam));
