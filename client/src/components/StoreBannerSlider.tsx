/** The storefront's front-page slider (ق-198, ق-210), shared by the opening and middle strips. */
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Link } from "wouter";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  type CarouselApi,
} from "@/components/ui/carousel";
import type { StoreBanner } from "@/lib/storefront-api";

const SLIDE_INTERVAL_MS = 6000;

const FRAME = "block w-full overflow-hidden bg-[var(--storefront-accent-soft)]";
const SHAPE = { hero: "aspect-[16/9] sm:aspect-[21/9]", mid: "aspect-[16/6] sm:aspect-[32/9]" };

function BannerSlide(props: { banner: StoreBanner; name: string; hero: boolean }) {
  const { banner, name, hero } = props;
  const frame = `${FRAME} ${hero ? SHAPE.hero : SHAPE.mid}`;
  const image = (
    <img
      src={banner.url}
      alt={banner.altText ?? ""}
      className="h-full w-full object-cover"
      loading={hero ? "eager" : "lazy"}
    />
  );
  if (!banner.linkUrl) return <div className={frame}>{image}</div>;
  const link = { className: frame, "aria-label": banner.altText ?? name, children: image };
  // ق-483: a link inside this store opens its page without loading the store again.
  const inside = ownPath(banner.linkUrl);
  return inside ? <Link href={inside} {...link} /> : <a href={banner.linkUrl} {...link} />;
}

/** The merchant wrote the link: it is read as text, never parsed as an address that may be none. */
function ownPath(linkUrl: string): string | null {
  const { origin } = window.location;
  return linkUrl.startsWith(`${origin}/store/`) ? linkUrl.slice(origin.length) : null;
}

/**
 * ق-210 — ONE slider for both placements.
 *
 * The opening slider is full-bleed and tall; the middle strip is inset and short,
 * the way a promotional band between two rails is. Everything else about them is
 * the same — autoplay, pause under a mouse, a finger or the keyboard, the arrows, the optional
 * link — so they are one component with a `variant`, and not two that drift apart.
 */
export function BannerSlider({
  banners,
  name,
  variant,
  label,
}: {
  banners: StoreBanner[];
  name: string;
  variant: "hero" | "mid";
  label: string;
}) {
  const [api, setApi] = useState<CarouselApi>();
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (!api || banners.length < 2 || paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => api.scrollNext(), SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [api, banners.length, paused]);
  const hero = variant === "hero";
  return (
    <section
      aria-label={label}
      data-testid={hero ? "storefront-hero" : "storefront-banners-mid"}
      className={
        hero
          ? "relative -mx-3 overflow-hidden sm:mx-0 sm:rounded-[28px]"
          : "relative overflow-hidden rounded-[24px]"
      }
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onTouchEnd={() => setPaused(false)}
      onTouchCancel={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <Carousel setApi={setApi} opts={{ direction: "rtl", loop: true }}>
        <CarouselContent className="ml-0">
          {banners.map((banner) => (
            <CarouselItem key={banner.id} className="pl-0">
              <BannerSlide banner={banner} name={name} hero={hero} />
            </CarouselItem>
          ))}
        </CarouselContent>
        {banners.length > 1 ? (
          <>
            <button
              type="button"
              aria-label="الشريحة السابقة"
              onClick={() => api?.scrollPrev()}
              className="absolute right-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-[var(--storefront-text)] shadow hover:bg-codiq-surface"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label="الشريحة التالية"
              onClick={() => api?.scrollNext()}
              className="absolute left-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-[var(--storefront-text)] shadow hover:bg-codiq-surface"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          </>
        ) : null}
      </Carousel>
    </section>
  );
}
