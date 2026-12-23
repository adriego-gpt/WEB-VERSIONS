import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/** Moves the related products. Each arrow shows only while there are more on its side. */
export function RecommendationArrows({ trackRef, contentKey }) {
  const [edges, setEdges] = useState({ start: true, end: true });

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return undefined;
    const update = () => {
      const start = track.scrollLeft <= 4;
      const end = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
      setEdges((previous) => (previous.start === start && previous.end === end ? previous : { start, end }));
    };
    update();
    track.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(track);
    return () => {
      track.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [trackRef, contentKey]);

  if (edges.start && edges.end) return null;

  const move = (direction) => {
    const track = trackRef.current;
    track?.scrollBy({ left: direction * Math.max(180, track.clientWidth * 0.72), behavior: "smooth" });
  };

  // aria-disabled keeps the keyboard focus on the arrow when it reaches the end.
  return (
    <div className="product-modal-recommend-controls" role="group" aria-label="Mover recomendaciones">
      <button type="button" className="product-modal-recommend-arrow is-previous" aria-label="Recomendaciones anteriores" aria-disabled={edges.start} onClick={() => { if (!edges.start) move(-1); }}>
        <ChevronLeft size={18} aria-hidden="true" />
      </button>
      <button type="button" className="product-modal-recommend-arrow is-next" aria-label="Más recomendaciones" aria-disabled={edges.end} onClick={() => { if (!edges.end) move(1); }}>
        <ChevronRight size={18} aria-hidden="true" />
      </button>
    </div>
  );
}
