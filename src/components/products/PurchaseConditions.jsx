import React from "react";
import { getPurchaseConditions } from "../../domain/products/purchasePolicy.js";

export function PurchaseConditions({ onSale = false, whatsappLink = "", address = "" }) {
  const { exchange, delivery } = getPurchaseConditions({ onSale, address });
  return (
    <section className="purchase-note" aria-label="Cambios y entrega">
      <div className="purchase-note-lead">
        <h4>{exchange.title}</h4>
        <p>{exchange.detail}</p>
        <div className="purchase-note-links">
          {whatsappLink && <a href={whatsappLink} target="_blank" rel="noopener noreferrer">Consultar mi talla</a>}
          <a href="/legal/cambios" target="_blank" rel="noopener noreferrer">Política de cambios</a>
        </div>
      </div>
      <dl className="purchase-note-delivery">
        {delivery.map(({ title, detail }) => <div key={title}><dt>{title}</dt><dd>{detail}</dd></div>)}
      </dl>
    </section>
  );
}
