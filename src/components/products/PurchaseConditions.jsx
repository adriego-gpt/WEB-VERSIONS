import React from "react";
import { getPurchaseConditions } from "../../domain/products/purchasePolicy.js";

export function PurchaseConditions({ onSale = false, address = "", mapsLink = "", onOpenLegal }) {
  const { exchange, delivery, pickup } = getPurchaseConditions({ onSale, address, mapsLink });
  const openPolicy = (event) => {
    // Keep "open in a new tab" working for whoever asks for it.
    if (!onOpenLegal || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    onOpenLegal("exchanges");
  };
  return (
    <dl className="purchase-note">
      <div>
        <dt>Cambios:</dt>
        <dd><strong>{exchange.title}</strong> {exchange.detail} <a href="/legal/cambios" onClick={openPolicy}>Ver política</a></dd>
      </div>
      <div>
        <dt>Entrega:</dt>
        <dd>
          {delivery}{" "}
          {pickup.mapsLink
            ? <a className="purchase-note-place" href={pickup.mapsLink} target="_blank" rel="noopener noreferrer" aria-label={`${pickup.place}, ver la ubicación en Google Maps`}>{pickup.place}</a>
            : pickup.place}.
        </dd>
      </div>
    </dl>
  );
}
