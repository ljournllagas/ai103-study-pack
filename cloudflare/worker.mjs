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
      // Compare-and-swap on the timestamp the client last saw. This stops a slow,
      // stale upload from overwriting a newer copy written by another device.
      const result = base === 0
        ? await env.DB.prepare(
            "INSERT OR IGNORE INTO progress (code, payload, updated_at) VALUES (?, ?, ?)"
          ).bind(code, text, now).run()
        : await env.DB.prepare(
            "UPDATE progress SET payload = ?, updated_at = ? WHERE code = ? AND updated_at = ?"
          ).bind(text, now, code, base).run();
      const changes = (result && result.meta && result.meta.changes) || 0;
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
    if (url.pathname === "/api/progress"){
      return progress(request, env);
    }
    return env.ASSETS.fetch(request);
  }
};
