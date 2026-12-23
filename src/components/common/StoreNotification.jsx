import { useEffect, useLayoutEffect, useState } from "react";
import { Check, CircleAlert, Info, X } from "lucide-react";
import { getNotificationScreen, measureNotificationPlacement } from "../../domain/notifications/placement.js";
import { getNotificationPresentation } from "../../domain/notifications/presentation.js";

export function StoreNotification({ notification, onDismiss, onOpenCart, cartOpen, durationMs }) {
  const [hoveredNotification, setHoveredNotification] = useState(null);
  const [focusedNotification, setFocusedNotification] = useState(null);
  const [placement, setPlacement] = useState(null);
  const { tone, duration, title, hasAction } = getNotificationPresentation(notification, { cartOpen, durationMs });

  useEffect(() => {
    if (!notification || hoveredNotification === notification || focusedNotification === notification) return undefined;
    const timer = window.setTimeout(onDismiss, duration);
    return () => window.clearTimeout(timer);
  }, [notification, hoveredNotification, focusedNotification, duration, onDismiss]);

  // Measured before painting, so the notice appears directly in its free space.
  useLayoutEffect(() => {
    if (!notification) return undefined;
    let screen = "";
    const place = () => {
      screen = getNotificationScreen();
      const next = measureNotificationPlacement();
      setPlacement((previous) => (JSON.stringify(previous) === JSON.stringify(next) ? previous : next));
    };
    place();
    // A panel may open or close while the notice is showing, and the product
    // page may still be finishing its entrance.
    const watcher = window.setInterval(() => { if (screen === "product" || getNotificationScreen() !== screen) place(); }, 200);
    // On the product page the notice follows its button when the column scrolls.
    const follow = () => { if (screen === "product") place(); };
    window.addEventListener("resize", place);
    document.addEventListener("scroll", follow, { capture: true, passive: true });
    return () => {
      window.clearInterval(watcher);
      window.removeEventListener("resize", place);
      document.removeEventListener("scroll", follow, { capture: true });
    };
  }, [notification, cartOpen]);

  const { align = "center", ...position } = placement || {};
  const Icon = tone === "success" ? Check : tone === "info" ? Info : CircleAlert;

  return (
    <div className={`notification-region is-${align}`} style={position} aria-live={tone === "error" || notification?.kind === "stock" ? "assertive" : "polite"} aria-atomic="true">
      {notification && (
          <div
            key={notification.id}
            className={`toast-stack ${tone}${notification.kind ? ` toast-kind-${notification.kind}` : ""}${hasAction ? " has-action" : ""}`}
            onMouseEnter={() => setHoveredNotification(notification)}
            onMouseLeave={() => setHoveredNotification(null)}
            onFocusCapture={() => setFocusedNotification(notification)}
            onBlurCapture={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setFocusedNotification(null);
            }}
          >
            <span className="toast-icon" aria-hidden="true"><Icon size={17} strokeWidth={1.8} /></span>
            <span className="toast-copy">
              {title && <strong className="toast-title">{title}</strong>}
              {notification.message && <span className="toast-message">{notification.message}</span>}
            </span>
            {hasAction && <button type="button" className="toast-action" onClick={() => { onDismiss(); onOpenCart(); }}>Ver carrito</button>}
            <button type="button" className="toast-close" aria-label="Cerrar notificación" onClick={onDismiss}><X size={17} /></button>
          </div>
      )}
    </div>
  );
}
