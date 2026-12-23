/** One quiet line inside the cart: what happened and, if it helps, one action. */
export function CartNotice({ tone = "blocked", noticeRef, actionLabel, onAction, busy = false, detailed = false, children }) {
  return (
    <div className={`cart-notice is-${tone}${detailed ? " is-detailed" : ""}`} role={tone === "blocked" ? "alert" : "status"} ref={noticeRef} tabIndex={-1}>
      <div className="cart-notice-copy">{children}</div>
      {actionLabel && <button type="button" className="cart-notice-action" onClick={onAction} disabled={busy}>{busy ? "Comprobando…" : actionLabel}</button>}
    </div>
  );
}
