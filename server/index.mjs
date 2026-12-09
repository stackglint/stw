// StackGlint inquiry mailer: POST /inquiry (JSON) -> email via Gmail SMTP.
// Settings (server/.env, from the APP_ENV secret): GMAIL_USER, GMAIL_APP_PASSWORD, optional MAIL_TO.
import { createServer } from "node:http";
import nodemailer from "nodemailer";

const env = (k, d) => process.env[k]?.trim() || d;   // trim: tolerate stray spaces / Windows line endings

const GMAIL_USER = env("GMAIL_USER");
const GMAIL_APP_PASSWORD = env("GMAIL_APP_PASSWORD")?.replace(/\s+/g, ""); // Google shows it as "abcd efgh ijkl mnop"
const missing = [!GMAIL_USER && "GMAIL_USER", !GMAIL_APP_PASSWORD && "GMAIL_APP_PASSWORD"].filter(Boolean);
if (missing.length) {
  console.error(`Missing required settings: ${missing.join(", ")}. Set them in server/.env (APP_ENV secret) as KEY=value lines.`);
  process.exit(1);
}

const MAIL_TO = env("MAIL_TO", GMAIL_USER);           // inbox that receives inquiries
const PORT = Number(env("PORT", 8787));
const ORIGINS = env("ALLOWED_ORIGINS", "https://stackglint.net,https://www.stackglint.net")
  .split(",").map(s => s.trim().replace(/\/$/, "")).filter(Boolean);
const TRUST_PROXY = env("TRUST_PROXY", "false") === "true";
const RATE_MAX = 5;                  // inquiries per IP…
const RATE_WINDOW = 15 * 60_000;     // …per 15 minutes

// Gmail SMTP (smtp.gmail.com:465, TLS) with an App Password
const transport = nodemailer.createTransport({ service: "gmail", auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD } });

const LIMITS = { name: 120, email: 200, company: 160, need: 120, message: 5000 };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const hits = new Map();

function rateLimited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter(t => now - t < RATE_WINDOW);
  if (recent.length >= RATE_MAX) { hits.set(ip, recent); return true; }
  recent.push(now); hits.set(ip, recent);
  return false;
}
setInterval(() => { const now = Date.now(); for (const [ip, ts] of hits) if (ts.every(t => now - t >= RATE_WINDOW)) hits.delete(ip); }, RATE_WINDOW).unref();

const clean = (v, max) => String(v ?? "").replace(/\r/g, "").trim().slice(0, max);
const oneLine = s => s.replace(/\s+/g, " ");
const esc = s => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function cors(req, res) {
  const origin = (req.headers.origin ?? "").replace(/\/$/, "");
  if (origin && ORIGINS.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Access-Control-Max-Age", "86400");
  }
  return !origin || ORIGINS.includes(origin);
}

const send = (res, code, body) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };

function readJson(req, max = 20_000) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", c => { size += c.length; if (size > max) { reject(Object.assign(new Error("too large"), { code: 413 })); req.destroy(); } else chunks.push(c); });
    req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); } catch { reject(Object.assign(new Error("bad json"), { code: 400 })); } });
    req.on("error", reject);
  });
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://x");
  if (req.method === "GET" && url.pathname === "/health") return send(res, 200, { ok: true });
  if (url.pathname !== "/inquiry") return send(res, 404, { ok: false, error: "Not found" });

  const allowed = cors(req, res);
  if (req.method === "OPTIONS") { res.writeHead(allowed ? 204 : 403); return res.end(); }
  if (req.method !== "POST") return send(res, 405, { ok: false, error: "Method not allowed" });
  if (!allowed) return send(res, 403, { ok: false, error: "Origin not allowed" });
  if (!String(req.headers["content-type"]).startsWith("application/json")) return send(res, 415, { ok: false, error: "Send JSON" });

  const ip = (TRUST_PROXY && String(req.headers["x-forwarded-for"] ?? "").split(",")[0].trim()) || req.socket.remoteAddress || "unknown";
  if (rateLimited(ip)) return send(res, 429, { ok: false, error: "Too many requests. Please try again later or email us directly." });

  let data;
  try { data = await readJson(req); } catch (e) { return send(res, e.code ?? 400, { ok: false, error: "Invalid request" }); }

  // Honeypot: real visitors never fill the hidden "website" field. Pretend success.
  if (clean(data.website, 200)) return send(res, 200, { ok: true });

  const f = Object.fromEntries(Object.entries(LIMITS).map(([k, max]) => [k, clean(data[k], max)]));
  for (const k of ["name", "email", "company", "need"]) f[k] = oneLine(f[k]);
  if (!f.name || !f.email || !f.message) return send(res, 422, { ok: false, error: "Add your name, email and a few words about the project." });
  if (!EMAIL_RE.test(f.email)) return send(res, 422, { ok: false, error: "That email address looks incomplete." });

  const rows = [["Name", f.name], ["Email", f.email], ["Company", f.company || "-"], ["Need", f.need || "-"]];
  try {
    await transport.sendMail({
      from: { name: "StackGlint website", address: GMAIL_USER },
      to: MAIL_TO,
      replyTo: { name: f.name, address: f.email },
      subject: `Project enquiry: ${f.need || "General"} — ${f.name}`,
      text: `${rows.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\n${f.message}\n`,
      html: `<table cellpadding="4">${rows.map(([k, v]) => `<tr><td><b>${k}</b></td><td>${esc(v)}</td></tr>`).join("")}</table>`
        + `<p style="white-space:pre-wrap">${esc(f.message)}</p>`,
    });
    console.log(`[inquiry] sent from ${ip}`);
    send(res, 200, { ok: true });
  } catch (err) {
    console.error("[inquiry] SMTP error:", err.message);
    send(res, 502, { ok: false, error: "We couldn't send your message right now. Please email us directly." });
  }
}).listen(PORT, () => {
  console.log(`Inquiry mailer listening on :${PORT} (origins: ${ORIGINS.join(", ") || "none"})`);
  transport.verify().then(() => console.log("Gmail SMTP connection OK"), e => console.error("Gmail SMTP check failed:", e.message));
});

// Exit cleanly on docker stop / Ctrl+C (Node as PID 1 ignores SIGTERM otherwise).
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
});
