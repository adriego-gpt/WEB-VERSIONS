import crypto from "node:crypto";
import { resolveAdminAuth } from "./adminAuth.js";
import { updateStore } from "./store.js";
import {
  consumeRateLimit,
  getClientIp,
  monitorApiRequest,
  requireJsonBody,
  setCommonSecurityHeaders,
} from "./security.js";

const ENDPOINT_NAME = "admin-push";
const MAX_DEVICES = 20;
const EXPO_TOKEN_PATTERN = /^(?:Expo|Exponent)PushToken\[[A-Za-z0-9_-]{8,200}\]$/;

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export default async function handler(req, res) {
  monitorApiRequest(req, res, ENDPOINT_NAME);
  setCommonSecurityHeaders(res);
  res.setHeader("Cache-Control", "private, no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ ok: false, message: "Method not allowed" });
    return;
  }

  const auth = await resolveAdminAuth(req);
  if (!auth || auth.transport !== "bearer") {
    res.status(401).json({ ok: false, message: "Se requiere una sesión móvil de administrador." });
    return;
  }

  const clientIp = getClientIp(req);
  const rateLimit = await consumeRateLimit("admin-push-ip", clientIp, 30, 10 * 60 * 1000, {
    endpoint: ENDPOINT_NAME,
    ip: clientIp,
  });
  if (!rateLimit.ok) {
    res.setHeader("Retry-After", String(Math.ceil(rateLimit.retryAfterMs / 1000)));
    res.status(429).json({ ok: false, message: "Demasiadas solicitudes." });
    return;
  }

  const body = requireJsonBody(req, res, { endpoint: ENDPOINT_NAME });
  if (!body) return;
  const action = String(body.action || "").trim();
  const token = String(body.token || "").trim();
  if (!["register", "unregister"].includes(action) || !EXPO_TOKEN_PATTERN.test(token)) {
    res.status(400).json({ ok: false, message: "Solicitud de notificación inválida." });
    return;
  }

  const tokenHash = hashToken(token);
  let registered = false;
  await updateStore((draft) => {
    const devices = Array.isArray(draft.meta.adminPushDevices) ? draft.meta.adminPushDevices : [];
    if (action === "unregister") {
      draft.meta.adminPushDevices = devices.filter((device) => (
        !(device.tokenHash === tokenHash && device.sessionHash === auth.tokenHash)
      ));
      registered = true;
      return draft;
    }

    const next = devices.filter((device) => device.tokenHash !== tokenHash);
    next.push({
      token,
      tokenHash,
      sessionHash: auth.tokenHash,
      username: auth.session.sub,
      updatedAt: Date.now(),
    });
    draft.meta.adminPushDevices = next.slice(-MAX_DEVICES);
    registered = true;
    return draft;
  });

  res.status(200).json({ ok: registered, action });
}
