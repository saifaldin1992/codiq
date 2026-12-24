/**
 * ق-483 — a product's pictures on the whole screen. A tap enlarges the spot that was tapped, a
 * finger then moves over it, and a second tap brings the whole picture back.
 */
import { useRef, useState, type MouseEvent } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import { ModalOverlay } from "@/components/ui/modal-overlay";
import { arProductGallery as words } from "@/i18n/ar-product-gallery";

export type Slide = { id: string; full: string; thumb: string };

const BUTTON = "h-11 w-11 bg-codiq-surface text-codiq-text shadow";
const WHOLE = "h-full w-full cursor-zoom-in";
const CLOSE_UP = "h-[250%] w-[250%] max-w-none cursor-zoom-out";

/** The enlarged picture scrolls so that the tapped point is in the middle of the screen. */
function useZoom() {
  const pane = useRef<HTMLDivElement>(null);
  const [zoomed, setZoomed] = useState(false);
  function toggle(event: MouseEvent<HTMLImageElement>) {
    event.stopPropagation();
    const box = event.currentTarget.getBoundingClientRect();
    const across = (event.clientX - box.left) / box.width;
    const down = (event.clientY - box.top) / box.height;
    setZoomed(!zoomed);
    if (zoomed) return;
    requestAnimationFrame(() => {
      const view = pane.current;
      view?.scrollTo(
        view.scrollWidth * across - view.clientWidth / 2,
        view.scrollHeight * down - view.clientHeight / 2
      );
    });
  }
  return { pane, zoomed, toggle, reset: () => setZoomed(false) };
}

export function ImageViewer(props: {
  slides: Slide[];
  start: number;
  name: string;
  onClose: () => void;
}) {
  const { slides, name, onClose } = props;
  const [index, setIndex] = useState(props.start);
  const { pane, zoomed, toggle, reset } = useZoom();
  const step = (by: number) => {
    reset();
    setIndex((index + by + slides.length) % slides.length);
  };
  return (
    <ModalOverlay
      label={words.viewer.replace("{name}", name)}
      onClose={onClose}
      className="fixed inset-0 z-50 bg-codiq-text"
      testId="image-viewer"
    >
      {/* Left to right in every page: the scroll that centres a tap counts from the left. */}
      <div ref={pane} dir="ltr" className="flex h-full w-full overflow-auto">
        <img
          loading="eager"
          src={slides[index].full}
          alt={name}
          title={zoomed ? words.zoomOut : words.zoomIn}
          data-testid="image-viewer-picture"
          data-zoomed={zoomed}
          onClick={toggle}
          className={`shrink-0 object-contain ${zoomed ? CLOSE_UP : WHOLE}`}
        />
      </div>
      <div
        className="absolute inset-x-0 top-0 flex items-center justify-between p-3"
        onClick={(event) => event.stopPropagation()}
      >
        <IconButton icon={X} label={words.close} onClick={onClose} className={BUTTON} />
        {slides.length > 1 ? (
          <span className="flex gap-2">
            <IconButton
              icon={ChevronRight}
              label={words.previous}
              onClick={() => step(-1)}
              className={BUTTON}
            />
            <IconButton
              icon={ChevronLeft}
              label={words.next}
              onClick={() => step(1)}
              className={BUTTON}
            />
          </span>
        ) : null}
      </div>
    </ModalOverlay>
  );
}
