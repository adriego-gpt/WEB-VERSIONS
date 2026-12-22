import crypto from "node:crypto";
import { readStore, updateStore } from "./store.js";
import { parseCookies, requireCsrf, verifySignedToken } from "./security.js";

const MAX_MOBILE_SESSIONS = 10;

function tokenHash(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function activeSessions(store, now = Date.now()) {
  return (Array.isArray(store?.meta?.adminMobileSessions) ? store.meta.adminMobileSessions : [])
    .filter((entry) => entry && /^[a-f0-9]{64}$/.test(entry.hash)
      && Number.isFinite(entry.expiresAt) && entry.expiresAt > now
      && typeof entry.username === "string")
    .slice(-MAX_MOBILE_SESSIONS);
}

function readBearer(req) {
  const raw = req.headers?.authorization;
  if (raw === undefined) return { present: false, token: "" };
  if (typeof raw !== "string") return { present: true, token: "" };
  const match = /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(raw);
  return { present: true, token: match ? match[1] : "" };
}

async function resolveAdminAuth(req, store = null) {
  const bearer = readBearer(req);
  if (bearer.present) {
    // An invalid Authorization header must never fall back to a browser cookie.
    if (!bearer.token) return null;
    const current = store || await readStore();
    const hash = tokenHash(bearer.token);
    const entry = activeSessions(current).find((session) => {
      const candidate = Buffer.from(session.hash, "hex");
      return crypto.timingSafeEqual(candidate, Buffer.from(hash, "hex"));
    });
    if (!entry) return null;
    return {
      transport: "bearer",
      tokenHash: hash,
      session: { sub: entry.username, iat: entry.issuedAt, exp: entry.expiresAt },
    };
  }

  const secret = String(process.env.ADMIN_SESSION_SECRET || "").trim();
  if (!secret) return null;
  const cookies = parseCookies(req.headers?.cookie || "");
  const session = verifySignedToken(cookies.adriego_admin_session || cookies.atelier_admin_session || "", secret);
  return session ? { transport: "cookie", session } : null;
}

function requireAdminCsrf(req, res, auth, context = {}) {
  if (auth?.transport === "bearer") return true;
  return requireCsrf(req, res, context);
}

async function issueMobileAdminSession(username, ttlMs) {
  const token = crypto.randomBytes(32).toString("base64url");
  const now = Date.now();
  const entry = {
    hash: tokenHash(token),
    username: String(username),
    issuedAt: now,
    expiresAt: now + ttlMs,
  };
  await updateStore((draft) => {
    draft.meta.adminMobileSessions = [...activeSessions(draft, now), entry].slice(-MAX_MOBILE_SESSIONS);
    return draft;
  });
  return { token, session: { sub: entry.username, iat: entry.issuedAt, exp: entry.expiresAt } };
}

async function revokeMobileAdminSession(auth) {
  if (auth?.transport !== "bearer") return false;
  let revoked = false;
  await updateStore((draft) => {
    const sessions = activeSessions(draft);
    draft.meta.adminMobileSessions = sessions.filter((entry) => {
      if (entry.hash !== auth.tokenHash) return true;
      revoked = true;
      return false;
    });
    const pushDevices = Array.isArray(draft.meta.adminPushDevices) ? draft.meta.adminPushDevices : [];
    draft.meta.adminPushDevices = pushDevices.filter((device) => device.sessionHash !== auth.tokenHash);
    return draft;
  });
  return revoked;
}

async function rotateMobileAdminSession(auth, ttlMs) {
  if (auth?.transport !== "bearer") return null;
  const token = crypto.randomBytes(32).toString("base64url");
  const now = Date.now();
  const entry = {
    hash: tokenHash(token),
    username: auth.session.sub,
    issuedAt: now,
    expiresAt: now + ttlMs,
  };
  let rotated = false;
  await updateStore((draft) => {
    const sessions = activeSessions(draft, now);
    if (!sessions.some((session) => session.hash === auth.tokenHash)) return draft;
    draft.meta.adminMobileSessions = [...sessions.filter((session) => session.hash !== auth.tokenHash), entry]
      .slice(-MAX_MOBILE_SESSIONS);
    const pushDevices = Array.isArray(draft.meta.adminPushDevices) ? draft.meta.adminPushDevices : [];
    draft.meta.adminPushDevices = pushDevices.map((device) => (
      device.sessionHash === auth.tokenHash ? { ...device, sessionHash: entry.hash, updatedAt: now } : device
    ));
    rotated = true;
    return draft;
  });
  return rotated ? { token, session: { sub: entry.username, iat: entry.issuedAt, exp: entry.expiresAt } } : null;
}

export {
  issueMobileAdminSession,
  requireAdminCsrf,
  resolveAdminAuth,
  revokeMobileAdminSession,
  rotateMobileAdminSession,
};
