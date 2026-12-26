/**
 * ق-483 — a product's pictures: a finger moves from one to the next, a tap opens the picture on
 * the whole screen (image-viewer.tsx), and the small ones below jump to theirs.
 */
import { Suspense, useRef, useState, type ReactNode } from "react";
import { arProductGallery as words } from "@/i18n/ar-product-gallery";
import { lazyScreen } from "@/lib/lazy-page";
import { storefrontApi, type ProductDetail } from "@/lib/storefront-api";
import type { Slide } from "./image-viewer";

/** It comes with the first tap on a picture. */
const ImageViewer = lazyScreen(() => import("./image-viewer"), "ImageViewer");

const FRAME =
  "relative aspect-square overflow-hidden rounded-[22px] bg-[var(--storefront-accent-soft)]";
const THUMB = "block h-16 w-16 overflow-hidden rounded-xl border-2";

/** The strip the finger moves; which picture it rests on is read from where it is scrolled to. */
function useStrip() {
  const strip = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useState(0);
  const onScroll = () => {
    const at = strip.current;
    if (at?.clientWidth) setIndex(Math.round(Math.abs(at.scrollLeft) / at.clientWidth));
  };
  const go = (to: number) => {
    const at = strip.current;
    if (!at) return;
    const forward = getComputedStyle(at).direction === "rtl" ? -1 : 1;
    at.scrollTo({ left: forward * to * at.clientWidth });
  };
  return { strip, index, onScroll, go };
}

function Thumbs(props: { slides: Slide[]; index: number; onPick: (index: number) => void }) {
  return (
    <ul className="flex gap-2 overflow-auto" aria-label={words.list}>
      {props.slides.map((slide, at) => (
        <li key={slide.id}>
          <button
            type="button"
            aria-pressed={at === props.index}
            aria-label={words.pick.replace("{n}", String(at + 1))}
            onClick={() => props.onPick(at)}
            className={`${THUMB} ${at === props.index ? "border-[var(--storefront-accent)]" : "border-transparent"}`}
          >
            <img loading="lazy" src={slide.thumb} alt="" className="h-full w-full object-cover" />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function ProductGallery(props: {
  slug: string;
  product: Pick<ProductDetail, "id" | "name" | "images">;
  /** What stands on the picture's corner («جديد»). */
  children?: ReactNode;
}) {
  const { slug, product } = props;
  const { strip, index, onScroll, go } = useStrip();
  const [open, setOpen] = useState<number | null>(null);
  const slides = product.images.map(({ id }) => ({
    id,
    full: storefrontApi.imageUrl(slug, product.id, id, "full"),
    thumb: storefrontApi.imageUrl(slug, product.id, id, "thumb"),
  }));
  return (
    <div className="space-y-3" data-testid="product-gallery">
      <div className={FRAME}>
        {slides.length ? (
          <ul
            ref={strip}
            onScroll={onScroll}
            data-testid="gallery-strip"
            data-shown={index}
            className="flex h-full snap-x snap-mandatory overflow-x-auto scroll-smooth [scrollbar-width:none] motion-reduce:scroll-auto"
          >
            {slides.map((slide, at) => (
              <li key={slide.id} className="h-full w-full shrink-0 snap-center">
                <button
                  type="button"
                  aria-label={words.open.replace("{n}", String(at + 1))}
                  onClick={() => setOpen(at)}
                  className="block h-full w-full cursor-zoom-in"
                >
                  <img
                    loading={at ? "lazy" : "eager"}
                    src={slide.full}
                    alt={product.name}
                    className="h-full w-full object-cover"
                  />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="grid h-full place-items-center text-sm font-bold text-[var(--storefront-muted)]">
            {words.none}
          </div>
        )}
        {props.children}
      </div>
      {slides.length > 1 ? <Thumbs slides={slides} index={index} onPick={go} /> : null}
      {open === null ? null : (
        <Suspense>
          <ImageViewer
            slides={slides}
            start={open}
            name={product.name}
            onClose={() => setOpen(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
