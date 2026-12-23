/**
 * Short purchase conditions for the product page. They must say the same as
 * the exchange policy in LegalModal: offers and one-off pieces are final sale.
 */
export function getPurchaseConditions({ onSale = false } = {}) {
  return [
    onSale
      ? { term: "Venta final", detail: "Esta prenda está en oferta: no tiene cambios." }
      : { term: "Cambios", detail: "Tienes 7 días para cambiar la talla o la prenda, sin uso y con etiquetas. Las piezas únicas y las ofertas no tienen cambio." },
    { term: "Devoluciones", detail: "No devolvemos dinero. Si tienes dudas con la talla o el color, escríbenos antes de comprar." },
    { term: "Entrega", detail: "Envíos a todo Ecuador o retiro en el local." },
  ];
}
