import { resolvePickupLocation } from "../contact/pickupLocation.js";

/**
 * Short purchase conditions for the product page. They must say the same as
 * the exchange policy in LegalPage: offers and one-off pieces are final sale.
 * `onSale` means the product is active in the admin "Ofertas" section; an old
 * price shown crossed out does not make it final sale.
 */
export function getPurchaseConditions({ onSale = false, address = "", mapsLink = "" } = {}) {
  const place = String(address || "").split(",")[0].trim();
  return {
    exchange: onSale
      ? { title: "Venta final", detail: "por ser precio de oferta, sin cambio." }
      : { title: "7 días", detail: "por otra talla o prenda, salvo piezas únicas." },
    delivery: "Envíos a todo Ecuador o retiro en",
    pickup: { place: place || "el local", mapsLink: resolvePickupLocation({ address, mapsLink }).mapsLink },
  };
}
