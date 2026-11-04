const CODE_RE = /^AI103(-[A-Z0-9]{4}){4}$/;
const MAX_PAYLOAD = 512 * 1024;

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
    try {
      // One transaction: archive the row about to be replaced, CAS write, prune to ten.
      // The archive runs first and selects only the current row at the client's base, so a
      // stale 409 archives nothing and an insert (base 0) has no prior version.
      const archive = env.DB.prepare(
        "INSERT INTO progress_history (code, payload, updated_at) " +
        "SELECT code, payload, updated_at FROM progress WHERE code = ? AND updated_at = ?"
      ).bind(code, base);
      const write = base === 0
        ? env.DB.prepare(
            "INSERT OR IGNORE INTO progress (code, payload, updated_at) VALUES (?, ?, ?)"
          ).bind(code, text, now)
        : env.DB.prepare(
            "UPDATE progress SET payload = ?, updated_at = ? WHERE code = ? AND updated_at = ?"
          ).bind(text, now, code, base);
      const prune = env.DB.prepare(
        "DELETE FROM progress_history WHERE code = ? AND id NOT IN " +
        "(SELECT id FROM progress_history WHERE code = ? ORDER BY id DESC LIMIT 10)"
      ).bind(code, code);
      const results = await env.DB.batch([archive, write, prune]);
      const changes = (results && results[1] && results[1].meta && results[1].meta.changes) || 0;
      if (!changes){
        const row = await env.DB.prepare(
          "SELECT updated_at FROM progress WHERE code = ?"
        ).bind(code).first();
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
    if (url.pathname === "/"){
      return Response.redirect(new URL("/quiz" + url.search, url).toString(), 302);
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
