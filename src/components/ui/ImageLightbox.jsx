import React, { useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useBodyScrollLock } from "../../hooks/useBodyScrollLock";
import { useOverlayHistory } from "../../hooks/useOverlayHistory";
import { useModalA11y } from "../../hooks/useModalA11y";

export function ImageLightbox({ open, src, alt = "Imagen ampliada", title = "Vista completa", onClose }) {
  const closeButtonRef = useRef(null);
  const titleId = useId();
  const [failed, setFailed] = useState({ src: "", attempt: 0 });
  const hasFailed = Boolean(src) && failed.src === src;
  const visible = Boolean(open && src);
  const containerRef = useModalA11y(visible, onClose, { initialFocusRef: closeButtonRef });
  useBodyScrollLock(visible);
  useOverlayHistory({ open: visible, onClose });

  if (!open || !src || typeof document === "undefined") return null;

  return createPortal(
    <div className="image-lightbox-backdrop" role="presentation" onClick={onClose}>
      <div ref={containerRef} className="image-lightbox" role="dialog" aria-modal="true" aria-labelledby={titleId} onClick={(event) => event.stopPropagation()}>
        <div className="image-lightbox-header">
          <strong id={titleId}>{title}</strong>
          <button ref={closeButtonRef} type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar imagen ampliada">
            <X size={19} />
          </button>
        </div>
        <div className="image-lightbox-stage">
          {hasFailed ? (
            <div className="image-lightbox-error" role="alert">
              <p>No pudimos cargar la imagen. Revisa tu conexión.</p>
              <button type="button" className="btn btn-outline" onClick={() => setFailed(({ attempt }) => ({ src: "", attempt: attempt + 1 }))}>Reintentar</button>
            </div>
          ) : (
            <img key={failed.attempt} src={src} alt={alt} decoding="async" onError={() => setFailed(({ attempt }) => ({ src, attempt }))} />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default ImageLightbox;
