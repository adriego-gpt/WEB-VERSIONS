/**
 * Short purchase conditions for the product page. They must say the same as
 * the exchange policy in LegalModal: offers and one-off pieces are final sale.
 * `allowed: false` draws the symbol crossed out, like on a garment care label.
 */
export function getPurchaseConditions({ onSale = false } = {}) {
  return [
    onSale
      ? { id: "exchange", allowed: false, title: "Oferta sin cambios", detail: "Es venta final" }
      : { id: "exchange", allowed: true, title: "7 días para cambiarla", detail: "Sin uso y con etiquetas" },
    { id: "refund", allowed: false, title: "No devolvemos dinero", detail: "Revisa bien tu talla" },
    { id: "delivery", allowed: true, title: "Envío a todo Ecuador", detail: "O retiro en el local" },
  ];
}

export const PURCHASE_CONDITIONS_NOTE = "Las piezas únicas y las ofertas no tienen cambio.";
