/**
 * Short purchase conditions for the product page. They must say the same as
 * the exchange policy in LegalModal: offers and one-off pieces are final sale.
 * `onSale` means the product is active in the admin "Ofertas" section; an old
 * price shown crossed out does not make it final sale.
 */
export function getPurchaseConditions({ onSale = false, address = "" } = {}) {
  const place = String(address || "").split(",")[0].trim();
  return {
    exchange: onSale
      ? { title: "Precio de oferta, venta final", detail: "Esta prenda no tiene cambio. Si dudas con la talla o el color, te ayudamos a elegir antes de comprar." }
      : { title: "Cámbiala en 7 días", detail: "Por otra talla o por otra prenda, sin uso y con sus etiquetas. Las piezas únicas son venta final." },
    delivery: [
      { title: "En tu casa", detail: "Envíos a todo Ecuador" },
      { title: "En la tienda", detail: place ? `Retiro en ${place}` : "Retiro en el local" },
    ],
  };
}
