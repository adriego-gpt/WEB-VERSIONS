import { useState } from "react";
import { applyImageFallback, getResponsiveImageSources } from "../../domain/products/imageSources.js";

const FALLBACK_OPTIONS = Object.freeze([
  {
    id: "peluche",
    label: "Acolchado con peluche",
    description: "Con capucha de peluche, para los días más fríos",
    query: "peluche",
  },
  {
    id: "reversible",
    label: "Gabardina reversible",
    description: "Se usa por los dos lados",
    query: "reversible gabardina",
  },
  {
    id: "ligera",
    label: "Chompa ligera",
    description: "Más liviana, para todos los días",
    query: "chompa",
  },
]);

export function OuterwearFinder({ settings = {}, ready = true, onApplySelection, onBrowseAll }) {
  const image = settings.image || "/editorial/outerwear-finder.png";
  const isDefaultImage = image === "/editorial/outerwear-finder.png";
  const configuredOptions = Array.isArray(settings.options) ? settings.options : [];
  const options = FALLBACK_OPTIONS.map((fallback, index) => ({
    ...fallback,
    ...(configuredOptions.find((option) => option?.id === fallback.id) || configuredOptions[index] || {}),
    id: fallback.id,
  }));
  const [selectedId, setSelectedId] = useState(options[0].id);
  const selectedOption = options.find((option) => option.id === selectedId) || options[0];

  const handleOptionKeyDown = (event, currentIndex) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const lastIndex = options.length - 1;
    const nextIndex = event.key === "Home"
      ? 0
      : event.key === "End"
        ? lastIndex
        : (currentIndex + (["ArrowRight", "ArrowDown"].includes(event.key) ? 1 : -1) + options.length) % options.length;
    const nextOption = options[nextIndex];
    setSelectedId(nextOption.id);
    event.currentTarget.parentElement?.querySelector(`[data-finder-option="${nextOption.id}"]`)?.focus();
  };

  return (
    <section className="outerwear-finder section-shell" aria-labelledby="outerwear-finder-heading">
      <div className="outerwear-finder-layout">
        <div className="outerwear-finder-media">
          {ready && <img
            src={isDefaultImage ? "/editorial/outerwear-finder-1200.webp" : image}
            srcSet={isDefaultImage
              ? "/editorial/outerwear-finder-720.webp 720w, /editorial/outerwear-finder-960.webp 960w, /editorial/outerwear-finder-1200.webp 1200w, /editorial/outerwear-finder-1448.webp 1448w"
              : getResponsiveImageSources(image, [480, 640, 960])}
            alt={settings.imageAlt || "Tres modelos luciendo una gabardina, un acolchado con peluche y una chompa ligera"}
            loading="lazy"
            decoding="async"
            sizes="(min-width: 900px) 42vw, 100vw"
            width="1448"
            height="1086"
            onError={(event) => applyImageFallback(event.currentTarget, "/editorial/outerwear-finder-960.webp")}
          />}
        </div>

        <div className="outerwear-finder-content">
          <div className="outerwear-finder-copy">
            <h2 id="outerwear-finder-heading">{settings.title || "¿Qué abrigo buscas?"}</h2>
            <p>{settings.description || "Elige un estilo y te mostramos lo que hay en la tienda."}</p>
          </div>

          <div className="outerwear-finder-options" role="radiogroup" aria-label="Tipo de abrigo">
            {options.map(({ id, label, description }, index) => {
              const isSelected = id === selectedId;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  tabIndex={isSelected ? 0 : -1}
                  data-finder-option={id}
                  className={`outerwear-finder-option ${isSelected ? "is-selected" : ""}`}
                  onClick={() => setSelectedId(id)}
                  onKeyDown={(event) => handleOptionKeyDown(event, index)}
                >
                  <span className="outerwear-finder-option-copy">
                    <strong>{label}</strong>
                    <small>{description}</small>
                  </span>
                  <span className="outerwear-finder-radio" aria-hidden="true" />
                </button>
              );
            })}
          </div>

          <div className="outerwear-finder-actions">
            <button
              type="button"
              className="outerwear-finder-submit"
              onClick={() => onApplySelection(selectedOption)}
            >
              {settings.primaryCta || "Ver estas prendas"}
            </button>
            <button type="button" className="outerwear-finder-browse" onClick={onBrowseAll}>
              {settings.secondaryCta || "Ver catálogo completo"}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
