// Test helpers for exams other than AI-103: a temp root holding exams/<id>/, and a way to run an engine script against it.
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { ENGINE_ROOT } from "./exam.mjs";

/** A temp root with exams/<id>/ copied from exams/ai103/, exam.json merged with `overrides` and `id` set to `id`. */
export function makeFixtureRoot(id, overrides = {}) {
  const root = mkdtempSync(path.join(os.tmpdir(), "exam-fixture-"));
  const dest = path.join(root, "exams", id);
  cpSync(path.join(ENGINE_ROOT, "exams", "ai103"), dest, { recursive: true });
  const file = path.join(dest, "exam.json");
  const cfg = { ...JSON.parse(readFileSync(file, "utf8")), ...overrides, id };
  writeFileSync(file, JSON.stringify(cfg, null, 2) + "\n");
  return root;
}

/** Runs engine/<script> from the real repo with cwd and EXAM_ROOT set to `root`. */
export function runEngine(script, args = [], root = ENGINE_ROOT) {
  const r = spawnSync(process.execPath, [path.join(ENGINE_ROOT, "engine", script), ...args],
    { cwd: root, env: { ...process.env, EXAM_ROOT: root }, encoding: "utf8" });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}
