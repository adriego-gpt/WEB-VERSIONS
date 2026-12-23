import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { CHECKING_AVAILABILITY, unverifiedAvailability } from "../domain/orders/cartAvailability.js";

// How long a confirmed answer survives a moment without connection.
const CONFIRMED_FOR_MS = 60000;
const RETRY_MS = 4000;
const MAX_RETRY_MS = 60000;

export function useCheckoutAvailability({ open, cart, onCheckAvailability, onAvailabilityWarning, refreshKey, intervalMs = 10000 }) {
  const signature = JSON.stringify(cart.map(({ id, color, size, quantity, price }) => [id, color, size, quantity, price]));
  const latest = useRef({ signature, cart, open, checker: onCheckAvailability, warning: onAvailabilityWarning });
  const generation = useRef(0);
  useLayoutEffect(() => {
    if (latest.current.signature !== signature || latest.current.open !== open || latest.current.checker !== onCheckAvailability) generation.current += 1;
    latest.current = { signature, cart, open, checker: onCheckAvailability, warning: onAvailabilityWarning };
  }, [signature, cart, open, onCheckAvailability, onAvailabilityWarning]);
  const pending = useRef(null);
  const lastWarning = useRef("");
  const confirmed = useRef({ signature: "", checker: null, until: 0 });
  const [status, setStatus] = useState({ ...CHECKING_AVAILABILITY, signature: "" });

  const warn = useCallback((result, cartSignature) => {
    if (result.ok) { lastWarning.current = ""; return; }
    // No answer is not news about the garment: the next try is already on its way.
    if (result.unverified) return;
    const key = JSON.stringify([cartSignature, result.code, result.message]);
    if (lastWarning.current === key) return;
    lastWarning.current = key;
    latest.current.warning?.(result);
  }, []);

  const check = useCallback(async ({ background = false, reserve = false } = {}) => {
    const snapshot = latest.current;
    if (!snapshot.open || !snapshot.cart.length) return { ok: false, message: "Tu carrito está vacío o cerrado." };
    if (!reserve && pending.current?.signature === snapshot.signature && pending.current.checker === snapshot.checker && pending.current.generation === generation.current && (background || !pending.current.background)) return pending.current.promise;
    const requestGeneration = ++generation.current;
    const promise = (async () => {
      let result;
      try {
        result = typeof onCheckAvailability === "function"
          ? await onCheckAvailability(snapshot.cart, { background, reserve })
          : unverifiedAvailability();
      } catch {
        result = unverifiedAvailability();
      }
      if (typeof navigator !== "undefined" && navigator.onLine === false) result = unverifiedAvailability({ code: "OFFLINE", message: "Estás sin conexión." });
      if (generation.current !== requestGeneration || latest.current.signature !== snapshot.signature || latest.current.checker !== snapshot.checker || !latest.current.open) return { ok: false, message: "La comprobación cambió. Revisa el carrito y vuelve a continuar." };
      const now = Date.now();
      if (result.ok) {
        const held = result.reservationId ? result.expiresAt - result.serverNow : 0;
        confirmed.current = { signature: snapshot.signature, checker: snapshot.checker, until: now + (held > 0 ? held : CONFIRMED_FOR_MS) };
      } else if (!result.unverified) {
        confirmed.current.until = 0;
      } else if (background && confirmed.current.signature === snapshot.signature && confirmed.current.checker === snapshot.checker && confirmed.current.until > now) {
        // One lost request does not undo what the store confirmed moments ago.
        return result;
      }
      // Stock polling cannot lift a purchase limit, so it must not hide the notice.
      setStatus(previous => (background && result.ok && previous.code === "HOLD_LIMIT" && previous.signature === snapshot.signature) || previous.ok === result.ok && previous.message === result.message && previous.signature === snapshot.signature && previous.checker === snapshot.checker && JSON.stringify(previous.stock) === JSON.stringify(result.stock) && previous.expiresAt === result.expiresAt && previous.reservationId === result.reservationId
        ? previous : {
          // Without an answer, a hold and its units still belong to the shopper.
          ...(result.unverified && previous.signature === snapshot.signature && previous),
          ...result, ...(!result.unverified && { receivedAt: now }), signature: snapshot.signature, checker: snapshot.checker });
      warn(result, snapshot.signature);
      return result;
    })();
    pending.current = { signature: snapshot.signature, checker: snapshot.checker, generation: requestGeneration, promise, background };
    try { return await promise; } finally {
      if (pending.current?.promise === promise) pending.current = null;
    }
  }, [onCheckAvailability, warn]);

  useEffect(() => {
    if (!open || !status.ok || !status.reservationId || !status.expiresAt || status.signature !== signature || status.checker !== onCheckAvailability) return undefined;
    const remaining = Math.max(0, status.expiresAt - status.serverNow);
    const timer = window.setTimeout(() => {
      if (!latest.current.open || latest.current.signature !== signature || latest.current.checker !== onCheckAvailability) return;
      generation.current += 1;
      const expired = { ...status, ok: false, code: "RESERVATION_EXPIRED", message: "Tu reserva de 5 minutos terminó. No realices el pago. Revisa la disponibilidad y reserva nuevamente. Si ya pagaste, conserva tu comprobante y contacta a la tienda; no pagues otra vez." };
      setStatus(expired);
      warn(expired, signature);
      void check({ background: true });
    }, remaining);
    return () => window.clearTimeout(timer);
  }, [open, status, signature, onCheckAvailability, check, warn]);

  useEffect(() => {
    if (!open || !cart.length) return undefined;
    let stopped = false;
    let timer;
    let failures = 0;
    const refresh = async () => {
      window.clearTimeout(timer);
      if (document.hidden || stopped) return;
      const result = await check({ background: true });
      failures = result.unverified ? failures + 1 : 0;
      window.clearTimeout(timer);
      const delay = failures ? Math.min(MAX_RETRY_MS, Math.max(RETRY_MS * 2 ** (failures - 1), result.retryAfterMs || 0)) : intervalMs;
      if (!stopped && !document.hidden) timer = window.setTimeout(refresh, delay);
    };
    const offline = () => {
      generation.current += 1;
      setStatus(previous => ({ ...previous, ...unverifiedAvailability({ code: "OFFLINE", message: "Estás sin conexión." }), signature, checker: onCheckAvailability }));
    };
    window.addEventListener("offline", offline);
    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    void refresh();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", refresh);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [open, signature, cart.length, check, onCheckAvailability, refreshKey, intervalMs]);

  const reportAvailabilityFailure = useCallback((result) => {
    const snapshot = latest.current;
    if (!snapshot.open || !snapshot.cart.length || result?.ok !== false) return;
    generation.current += 1;
    confirmed.current.until = 0;
    setStatus({ ...result, signature: snapshot.signature, checker: snapshot.checker });
    warn(result, snapshot.signature);
  }, [warn]);
  // A hold just confirmed stays on screen while the next step checks it again.
  const current = status.signature === signature && (status.checker === onCheckAvailability || (status.ok && status.reservationId));
  return { availability: current ? status : CHECKING_AVAILABILITY, checkAvailability: check, reportAvailabilityFailure };
}
