// Where an exam's files live. Task 2: the id is fixed to "ai103" and siteDir is site/.
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const examDir = (id = "ai103") => path.join(ROOT, "exams", id);
export const generatedDir = (id = "ai103") => path.join(examDir(id), "generated");
export const siteDir = (id = "ai103") => path.join(ROOT, "site");
