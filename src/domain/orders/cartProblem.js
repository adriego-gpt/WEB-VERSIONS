import { getStockNotificationPresentation, isMaintenanceAvailability } from "../notifications/stock.js";

const NO_ANSWER = {
  OFFLINE: "Estás sin conexión. Confirmaremos tus prendas en cuanto vuelva.",
  RESERVE_UNANSWERED: "No pudimos reservar tus prendas. Vuelve a tocar el botón para continuar.",
};
const label = ({ name, color, size }) => `${name} (${color} / ${size})`;

/**
 * Turns the availability answer into the one sentence the cart shows.
 * `unavailable` lists the lines without enough stock: { key, name, color, size, available }.
 * Returns null when nothing stops the purchase.
 */
export function describeCartProblem({ availability = {}, unavailable = [] } = {}) {
  if (unavailable.length) {
    const soldOut = unavailable.filter((line) => line.available <= 0);
    if (unavailable.length > 1) {
      return {
        tone: "blocked",
        text: soldOut.length === unavailable.length
          ? `${soldOut.length} prendas se agotaron. Quítalas para continuar.`
          : "Algunas prendas cambiaron de stock. Ajusta las marcadas para continuar.",
      };
    }
    const [line] = unavailable;
    if (line.available <= 0) return { tone: "blocked", text: `${label(line)} se agotó.`, removeKey: line.key };
    return { tone: "blocked", text: `${line.available === 1 ? "Solo queda 1" : `Solo quedan ${line.available}`} de ${label(line)}. Baja la cantidad para continuar.` };
  }
  if (availability.ok || availability.checking) return null;
  if (availability.unverified) {
    return {
      tone: "calm",
      retry: true,
      text: NO_ANSWER[availability.code] || `${availability.message} Seguimos intentando.`,
    };
  }
  const { sentence, message } = getStockNotificationPresentation(availability);
  return {
    tone: "blocked",
    retry: true,
    text: isMaintenanceAvailability(availability) ? "La tienda está en mantenimiento. Tu carrito sigue guardado." : sentence || message,
  };
}
