import { isUnansweredRequest } from "../orders/cartAvailability.js";

export const RETRY_DELAYS = [1200, 4000, 8000, 15000, 30000, 60000];

/** Pause between tries. It ends early when the connection returns or on `stop()`. */
export function createRetryPause() {
  let finish = null;
  const pause = (delay) => new Promise((resolve) => {
    const done = () => {
      window.clearTimeout(timer);
      window.removeEventListener("online", done);
      finish = null;
      resolve();
    };
    const timer = window.setTimeout(done, delay);
    window.addEventListener("online", done);
    finish = done;
  });
  return { pause, stop: () => finish?.() };
}

/**
 * Asks again by itself until the store answers, so a dropped connection is never
 * taken for a "no". Returns the function that stops asking.
 */
export function askUntilAnswered(request, { onAnswer, onUnanswered, delays = RETRY_DELAYS, retryPause = createRetryPause() }) {
  let stopped = false;
  void (async () => {
    for (let attempt = 0; !stopped; attempt += 1) {
      let result;
      try { result = await request(); } catch { /* Counts as unanswered. */ }
      if (stopped) return;
      if (!isUnansweredRequest(result)) {
        await onAnswer(result);
        return;
      }
      onUnanswered?.(result, attempt);
      await retryPause.pause(Math.max(result?.retryAfterMs || 0, delays[Math.min(attempt, delays.length - 1)]));
    }
  })();
  return () => {
    stopped = true;
    retryPause.stop();
  };
}

const BRIEF_RETRIES = [1200, 3000];
const BRIEF_LIMIT_MS = 8000;

/** For a button just pressed: gets past a brief cut before telling the shopper. */
export async function retryBriefly(ask, { pause = (delay) => new Promise((resolve) => setTimeout(resolve, delay)), delays = BRIEF_RETRIES } = {}) {
  const startedAt = Date.now();
  let result = await ask();
  for (const delay of delays) {
    const offline = typeof navigator !== "undefined" && navigator.onLine === false;
    if (!result?.unverified || offline || result.retryAfterMs > delay || Date.now() - startedAt > BRIEF_LIMIT_MS) break;
    await pause(delay);
    result = await ask();
  }
  return result;
}
