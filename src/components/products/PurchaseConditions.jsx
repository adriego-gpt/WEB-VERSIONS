import React from "react";
import { Banknote, Shirt, Truck } from "lucide-react";
import { getPurchaseConditions, PURCHASE_CONDITIONS_NOTE } from "../../domain/products/purchasePolicy.js";

const CONDITION_ICONS = { exchange: Shirt, refund: Banknote, delivery: Truck };

export function PurchaseConditions({ onSale = false, whatsappLink = "" }) {
  return (
    <section className="care-label" aria-label="Cambios, devoluciones y entrega">
      <ul className="care-label-symbols">
        {getPurchaseConditions({ onSale }).map(({ id, allowed, title, detail }) => {
          const Icon = CONDITION_ICONS[id];
          return (
            <li key={id}>
              <span className={`care-label-symbol${allowed ? "" : " is-crossed"}`} aria-hidden="true">
                <Icon size={30} strokeWidth={1.4} />
              </span>
              <strong>{title}</strong>
              <span>{detail}</span>
            </li>
          );
        })}
      </ul>
      <div className="care-label-footer">
        {!onSale && <p>{PURCHASE_CONDITIONS_NOTE}</p>}
        {whatsappLink && <a href={whatsappLink} target="_blank" rel="noopener noreferrer">Preguntar por mi talla</a>}
        <a href="/legal/cambios" target="_blank" rel="noopener noreferrer">Ver política completa</a>
      </div>
    </section>
  );
}
