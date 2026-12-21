// The Worker deploys without exams/, so these are literals; engine.test.mjs checks them against every exam.json.
// Kept sorted: the test compares it, sorted, against the prefix of every exam.json (drafts included).
export const EXAM_PREFIXES = ["AI103", "AI200"];
// urlBase of every published non-root exam; the root exam's "/" is handled below.
export const REDIRECT_BASES = [];
const CODE_RE = new RegExp(`^(${EXAM_PREFIXES.join("|")})(-[A-Z0-9]{4}){4}$`);
// A full record with every note maxed out and escape-heavy is ~333 KB at 254 questions (see app.test.mjs).
// shortcut: counts UTF-16 units; D1 rejects rows over 2,000,000 bytes (3 bytes/unit worst case), so do not raise this past ~650K.
const MAX_PAYLOAD = 640 * 1024;
// Worst case 60 codes x 11 rows x 640 KB ≈ 422 MB, inside the free plan's 500 MB. A full record (a 500-character note on every question) is ~1 KB a question: 583 items today (543 keep a record) fit with a full note on every one, unless almost every character needs JSON escaping; then the upload gets a 413 and the device keeps its copy.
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
// rewriting within IDLE_EXPIRY_MS; add a per-IP cap on new codes if that happens.
// No binding (local tests, `wrangler dev` without it) means no limit.
async function rateLimited(request, env, prefix = ""){
  if (!env.WRITE_LIMIT) return false;
  const key = prefix + (request.headers.get("cf-connecting-ip") || "unknown");
  const { success } = await env.WRITE_LIMIT.limit({ key });
  return !success;
}

/* ---------- accounts: a username and password over the same D1 row ---------- */
const COOKIE = "ai103_session";
const SESSION_MS = 180 * 24 * 60 * 60 * 1000;
// PBKDF2-SHA256 is the only key-derivation WebCrypto has in a Worker. The free plan charges 10 ms of
// CPU a request, so time a login before raising this.
const PBKDF2_ITERATIONS = 100000;
const USERNAME_RE = /^[a-z0-9._-]{3,32}$/;
const TOKEN_RE = /^[a-f0-9]{64}$/;
// 32 letters, so the modulo in makeAccountCode stays uniform. I, O, 0 and 1 are left out to be readable.
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function b64(bytes){
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s);
}
function randomHex(n){
  return [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, "0")).join("");
}
async function sha256Hex(text){
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
}
async function hashPassword(password, saltB64 = "", iterations = PBKDF2_ITERATIONS){
  const salt = saltB64 ? Uint8Array.from(atob(saltB64), c => c.charCodeAt(0)) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations, hash: "SHA-256" }, key, 256);
  return `pbkdf2$sha256$${iterations}$${saltB64 || b64(salt)}$${b64(bits)}`;
}
async function verifyPassword(password, stored){
  const parts = String(stored || "").split("$");
  if (parts.length !== 5 || parts[0] !== "pbkdf2" || parts[1] !== "sha256") return false;
  const iterations = Number(parts[2]);
  if (!Number.isInteger(iterations) || iterations < 1000 || iterations > 1000000) return false;
  return await hashPassword(password, parts[3], iterations) === stored;
}
function sameSecret(given, expected){
  const a = new TextEncoder().encode(given), b = new TextEncoder().encode(expected);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
function sessionCookie(request, token, maxAge){
  // Secure is dropped on http, otherwise `wrangler dev` on localhost would never receive the cookie.
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}
function cookieToken(request){
  for (const part of (request.headers.get("cookie") || "").split(";")){
    const [name, ...rest] = part.trim().split("=");
    if (name === COOKIE) return rest.join("=");
  }
  return "";
}
async function accountFromRequest(request, env){
  const token = cookieToken(request);
  if (!env.DB || !TOKEN_RE.test(token)) return null;
  try {
    return await env.DB.prepare(
      "SELECT a.id, a.username, a.password_hash, a.code, s.expires_at FROM sessions s " +
      "JOIN accounts a ON a.id = s.account_id WHERE s.token_hash = ? AND s.expires_at > ?"
    ).bind(await sha256Hex(token), Date.now()).first();
  } catch (_) {
    return null;
  }
}
// Rolling lifetime, reissued once at the halfway point: a device used inside 180 days never signs in again.
async function extendSession(request, env, account){
  if (account.expires_at - Date.now() > SESSION_MS / 2) return "";
  const token = cookieToken(request);
  try {
    await env.DB.prepare("UPDATE sessions SET expires_at = ? WHERE token_hash = ?")
      .bind(Date.now() + SESSION_MS, await sha256Hex(token)).run();
  } catch (_) {
    return "";
  }
  return sessionCookie(request, token, Math.floor(SESSION_MS / 1000));
}
async function startSession(request, env, accountId){
  const token = randomHex(32);
  await env.DB.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(Date.now()).run();
  await env.DB.prepare(
    "INSERT OR REPLACE INTO sessions (token_hash, account_id, expires_at) VALUES (?, ?, ?)"
  ).bind(await sha256Hex(token), accountId, Date.now() + SESSION_MS).run();
  return sessionCookie(request, token, Math.floor(SESSION_MS / 1000));
}
function makeAccountCode(){
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let out = EXAM_PREFIXES[0];
  for (let i = 0; i < 16; i++){
    if (i % 4 === 0) out += "-";
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}
// The sync routes accept either identity: a sync code from the Authorization header, or the session
// cookie of a signed-in device. The account's own code never reaches the browser.
async function identity(request, env){
  const code = bearer(request);
  if (code) return code;
  const account = await accountFromRequest(request, env);
  return account ? account.code : "";
}
async function readJson(request){
  if (Number(request.headers.get("content-length") || 0) > 4096) return null;
  let text;
  try { text = await request.text(); } catch (_) { return null; }
  if (text.length > 4096) return null;
  try {
    const body = JSON.parse(text);
    return body && typeof body === "object" ? body : null;
  } catch (_) {
    return null;
  }
}
async function register(request, env, body){
  const secret = typeof env.REGISTRATION_SECRET === "string" ? env.REGISTRATION_SECRET : "";
  if (!secret) return json({ error: "registration_closed" }, 403);
  if (!sameSecret(String(body.secret || ""), secret)) return json({ error: "bad_secret" }, 403);
  const username = String(body.username || "").trim().toLowerCase();
  const password = String(body.password || "");
  if (!USERNAME_RE.test(username)) return json({ error: "bad_username" }, 400);
  if (password.length < 10 || password.length > 200) return json({ error: "bad_password" }, 400);
  try {
    if (await env.DB.prepare("SELECT id FROM accounts WHERE username = ?").bind(username).first()){
      return json({ error: "username_taken" }, 409);
    }
    const code = makeAccountCode();
    await env.DB.prepare(
      "INSERT INTO accounts (username, password_hash, code, created_at) VALUES (?, ?, ?, ?)"
    ).bind(username, await hashPassword(password), code, Date.now()).run();
    // A race between the check and the insert is left to the unique index: the loser gets a 503, not a lost row.
    const account = await env.DB.prepare("SELECT id FROM accounts WHERE username = ?").bind(username).first();
    const cookie = await startSession(request, env, account.id);
    return json({ username }, 200, { "set-cookie": cookie });
  } catch (_) {
    return json({ error: "database_error" }, 503);
  }
}
async function login(request, env, body){
  const username = String(body.username || "").trim().toLowerCase();
  const password = String(body.password || "");
  if (!USERNAME_RE.test(username) || !password) return json({ error: "bad_credentials" }, 401);
  try {
    const account = await env.DB.prepare(
      "SELECT id, password_hash FROM accounts WHERE username = ?"
    ).bind(username).first();
    // shortcut: an unknown username answers before PBKDF2, so response time hints at which names exist.
    // Names are not secret and registration is gated, so that is cheaper than a dummy hash per attempt.
    if (!account || !await verifyPassword(password, account.password_hash)){
      return json({ error: "bad_credentials" }, 401);
    }
    const cookie = await startSession(request, env, account.id);
    return json({ username }, 200, { "set-cookie": cookie });
  } catch (_) {
    return json({ error: "database_error" }, 503);
  }
}
async function logout(request, env){
  const token = cookieToken(request);
  try {
    if (TOKEN_RE.test(token)) {
      await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256Hex(token)).run();
    }
  } catch (_) {
    return json({ error: "database_error" }, 503);
  }
  return json({ ok: true }, 200, { "set-cookie": sessionCookie(request, "", 0) });
}
async function changePassword(request, env, body){
  const account = await accountFromRequest(request, env);
  if (!account) return json({ error: "signed_out" }, 401);
  const next = String(body.next || "");
  if (next.length < 10 || next.length > 200) return json({ error: "bad_password" }, 400);
  if (!await verifyPassword(String(body.current || ""), account.password_hash)) {
    return json({ error: "bad_credentials" }, 401);
  }
  try {
    await env.DB.prepare("UPDATE accounts SET password_hash = ? WHERE id = ?")
      .bind(await hashPassword(next), account.id).run();
    // Every other device has to sign in again; this one keeps its cookie.
    await env.DB.prepare("DELETE FROM sessions WHERE account_id = ? AND token_hash != ?")
      .bind(account.id, await sha256Hex(cookieToken(request))).run();
    return json({ ok: true });
  } catch (_) {
    return json({ error: "database_error" }, 503);
  }
}
async function authRoute(request, env, action){
  if (!env.DB) return json({ error: "database_unavailable" }, 503);
  if (action === "me"){
    if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405, { allow: "GET" });
    const account = await accountFromRequest(request, env);
    if (!account) return json({ error: "signed_out" }, 401);
    const cookie = await extendSession(request, env, account);
    return json({ username: account.username }, 200, cookie ? { "set-cookie": cookie } : {});
  }
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, { allow: "POST" });
  if (await rateLimited(request, env, "auth:")) return json({ error: "rate_limited" }, 429, { "retry-after": "60" });
  if (action === "logout") return logout(request, env);
  const body = await readJson(request);
  if (!body) return json({ error: "bad_json" }, 400);
  if (action === "register") return register(request, env, body);
  if (action === "login") return login(request, env, body);
  if (action === "password") return changePassword(request, env, body);
  return json({ error: "not_found" }, 404);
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
  const code = await identity(request, env);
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
  const code = await identity(request, env);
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

  const code = await identity(request, env);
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
        // still produce a 409, not be silently replaced. An account's copy never expires.
        const cutoff = now - IDLE_EXPIRY_MS;
        statements.unshift(
          env.DB.prepare(
            "DELETE FROM progress_history WHERE code IN (SELECT code FROM progress WHERE updated_at < ? AND code != ?) " +
            "AND code NOT IN (SELECT code FROM accounts)"
          ).bind(cutoff, code),
          env.DB.prepare(
            "DELETE FROM progress WHERE updated_at < ? AND code != ? AND code NOT IN (SELECT code FROM accounts)"
          ).bind(cutoff, code)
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
    if (url.pathname.startsWith("/api/auth/")){
      return authRoute(request, env, url.pathname.slice("/api/auth/".length));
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
