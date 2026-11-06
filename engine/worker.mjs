// The Worker deploys without exams/, so these are literals; engine.test.mjs checks them against every exam.json.
// Kept sorted: the test compares it, sorted, against the prefix of every exam.json (drafts included).
export const EXAM_PREFIXES = ["AI103", "AI200"];
// urlBase of every published non-root exam; the root exam's "/" is handled below.
export const REDIRECT_BASES = [];
const CODE_RE = new RegExp(`^(${EXAM_PREFIXES.join("|")})(-[A-Z0-9]{4}){4}$`);
// A full record with every note maxed out and escape-heavy is ~333 KB at 254 questions (see app.test.mjs).
// shortcut: counts UTF-16 units; D1 rejects rows over 2,000,000 bytes (3 bytes/unit worst case), so do not raise this past ~650K.
const MAX_PAYLOAD = 640 * 1024;
// Worst case 60 codes x 11 rows x 640 KB ≈ 422 MB, inside the free plan's 500 MB. A full record (a 500-character note on every question) is ~1.3 KB a question: revisit past ~450 questions.
const MAX_CODES = 60;
// Codes unsynced this long are deleted (with backups) when a new code needs room; devices keep their copy.
const IDLE_EXPIRY_MS = 90 * 24 * 60 * 60 * 1000;
// Autosave writes every few seconds; archiving each one would push real backups out of the ten kept.
const BACKUP_EVERY_MS = 60 * 60 * 1000;

const json = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), {
  status,
  headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    ...extra
  }
});

function bearer(request){
  const raw = request.headers.get("authorization") || "";
  const match = /^Bearer\s+(\S+)$/i.exec(raw);
  if (!match) return "";
  const code = match[1].toUpperCase();
  return CODE_RE.test(code) ? code : "";
}

// shortcut: per-IP only. One IP can still claim every MAX_CODES slot in minutes and hold them by
// rewriting within IDLE_EXPIRY_MS; add auth or a per-IP cap on new codes if that happens.
// No binding (local tests, `wrangler dev` without it) means no limit.
async function rateLimited(request, env){
  if (!env.WRITE_LIMIT) return false;
  const key = request.headers.get("cf-connecting-ip") || "unknown";
  const { success } = await env.WRITE_LIMIT.limit({ key });
  return !success;
}

function validPayload(p){
  return !!p && typeof p === "object" && p.v === 1
    && p.questions && typeof p.questions === "object"
    && p.cards && typeof p.cards === "object"
    && p.cases && typeof p.cases === "object"
    && Array.isArray(p.exams);
}

async function historyList(request, env){
  if (!env.DB) return json({ error: "database_unavailable" }, 503);
  const code = bearer(request);
  if (!code) return json({ error: "bad_code" }, 400);
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405, { allow: "GET" });
  try {
    const out = await env.DB.prepare(
      "SELECT id, updated_at FROM progress_history WHERE code = ? ORDER BY id DESC LIMIT 10"
    ).bind(code).all();
    return json({ versions: (out.results || []).map(r => ({ id: r.id, updatedAt: r.updated_at })) });
  } catch (_) {
    return json({ error: "database_error" }, 503);
  }
}

async function historyVersion(request, env, rawId){
  if (!env.DB) return json({ error: "database_unavailable" }, 503);
  const code = bearer(request);
  if (!code) return json({ error: "bad_code" }, 400);
  if (request.method !== "GET" && request.method !== "DELETE"){
    return json({ error: "method_not_allowed" }, 405, { allow: "GET, DELETE" });
  }
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) return json({ error: "bad_id" }, 400);
  if (request.method === "DELETE"){
    if (await rateLimited(request, env)) return json({ error: "rate_limited" }, 429, { "retry-after": "60" });
    try {
      const result = await env.DB.prepare(
        "DELETE FROM progress_history WHERE id = ? AND code = ?"
      ).bind(id, code).run();
      const changes = (result && result.meta && result.meta.changes) || 0;
      if (!changes) return json({ error: "not_found" }, 404);
      return json({ deleted: true });
    } catch (_) {
      return json({ error: "database_error" }, 503);
    }
  }
  try {
    const row = await env.DB.prepare(
      "SELECT payload, updated_at FROM progress_history WHERE id = ? AND code = ?"
    ).bind(id, code).first();
    if (!row) return json({ error: "not_found" }, 404);
    let payload;
    try { payload = JSON.parse(row.payload); }
    catch (_) { return json({ error: "corrupt_record" }, 500); }
    return json({ payload, updatedAt: row.updated_at });
  } catch (_) {
    return json({ error: "database_error" }, 503);
  }
}

async function progress(request, env){
  if (!env.DB) return json({ error: "database_unavailable" }, 503);

  const code = bearer(request);
  if (!code) return json({ error: "bad_code" }, 400);

  if (request.method === "GET"){
    try {
      const row = await env.DB.prepare(
        "SELECT payload, updated_at FROM progress WHERE code = ?"
      ).bind(code).first();
      if (!row) return json({ error: "not_found" }, 404);
      let payload;
      try { payload = JSON.parse(row.payload); }
      catch (_) { return json({ error: "corrupt_record" }, 500); }
      return json({ payload, updatedAt: row.updated_at });
    } catch (_) {
      return json({ error: "database_error" }, 503);
    }
  }

  if (request.method === "PUT"){
    const base = Number(request.headers.get("x-base-updated-at") || "0");
    if (!Number.isInteger(base) || base < 0) return json({ error: "bad_base" }, 400);
    if (await rateLimited(request, env)) return json({ error: "rate_limited" }, 429, { "retry-after": "60" });
    const declared = Number(request.headers.get("content-length") || 0);
    if (declared > MAX_PAYLOAD) return json({ error: "too_large" }, 413);

    let text;
    try { text = await request.text(); }
    catch (_) { return json({ error: "unreadable" }, 400); }
    if (text.length > MAX_PAYLOAD) return json({ error: "too_large" }, 413);

    let payload;
    try { payload = JSON.parse(text); }
    catch (_) { return json({ error: "bad_json" }, 400); }
    if (!validPayload(payload)) return json({ error: "bad_payload" }, 400);

    const now = Date.now();
    // Keep and Restore send x-backup: 1 so the copy they replace is always archived.
    const force = request.headers.get("x-backup") === "1" ? 1 : 0;
    try {
      // One transaction: archive the row about to be replaced, CAS write, prune to ten.
      // The archive runs first and selects only the current row at the client's base, so a
      // stale 409 archives nothing and an insert (base 0) has no prior version. Unforced
      // writes archive at most once per BACKUP_EVERY_MS.
      const archive = env.DB.prepare(
        "INSERT INTO progress_history (code, payload, updated_at) " +
        "SELECT code, payload, updated_at FROM progress WHERE code = ? AND updated_at = ? " +
        "AND (? = 1 OR NOT EXISTS (SELECT 1 FROM progress_history WHERE code = ? AND updated_at > ?))"
      ).bind(code, base, force, code, now - BACKUP_EVERY_MS);
      const write = base === 0
        ? env.DB.prepare(
            "INSERT OR IGNORE INTO progress (code, payload, updated_at) " +
            "SELECT ?, ?, ? WHERE (SELECT COUNT(*) FROM progress) < ?"
          ).bind(code, text, now, MAX_CODES)
        : env.DB.prepare(
            "UPDATE progress SET payload = ?, updated_at = ? WHERE code = ? AND updated_at = ?"
          ).bind(text, now, code, base);
      const prune = env.DB.prepare(
        "DELETE FROM progress_history WHERE code = ? AND id NOT IN " +
        "(SELECT id FROM progress_history WHERE code = ? ORDER BY id DESC LIMIT 10)"
      ).bind(code, code);
      const statements = [archive, write, prune];
      if (base === 0){
        // Free slots held by idle codes before the cap check. Never this code: its old copy must
        // still produce a 409, not be silently replaced.
        const cutoff = now - IDLE_EXPIRY_MS;
        statements.unshift(
          env.DB.prepare(
            "DELETE FROM progress_history WHERE code IN (SELECT code FROM progress WHERE updated_at < ? AND code != ?)"
          ).bind(cutoff, code),
          env.DB.prepare("DELETE FROM progress WHERE updated_at < ? AND code != ?").bind(cutoff, code)
        );
      }
      const results = await env.DB.batch(statements);
      const written = results && results[statements.indexOf(write)];
      const changes = (written && written.meta && written.meta.changes) || 0;
      if (!changes){
        const row = await env.DB.prepare(
          "SELECT updated_at FROM progress WHERE code = ?"
        ).bind(code).first();
        // A first upload that found no row was refused by the code cap, not by a conflict.
        if (!row && base === 0) return json({ error: "storage_full" }, 507);
        return json({ error: row ? "conflict" : "not_found", updatedAt: row ? row.updated_at : 0 }, 409);
      }
      return json({ updatedAt: now });
    } catch (_) {
      return json({ error: "database_error" }, 503);
    }
  }

  return json({ error: "method_not_allowed" }, 405, { allow: "GET, PUT" });
}

export default {
  async fetch(request, env){
    const url = new URL(request.url);
    // Static assets have no index.html; the asset layer serves quiz.html at /quiz.
    if (url.pathname === "/" || REDIRECT_BASES.includes(url.pathname)){
      return Response.redirect(new URL(url.pathname + "quiz" + url.search, url).toString(), 302);
    }
    if (url.pathname === "/api/health"){
      return json({ ok: true, database: !!env.DB });
    }
    if (url.pathname === "/api/progress/history"){
      return historyList(request, env);
    }
    if (url.pathname.startsWith("/api/progress/history/")){
      return historyVersion(request, env, url.pathname.slice("/api/progress/history/".length));
    }
    if (url.pathname === "/api/progress"){
      return progress(request, env);
    }
    return env.ASSETS.fetch(request);
  }
};
