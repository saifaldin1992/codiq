/** The storefront's front-page slider (ق-198, ق-210), shared by the opening and middle strips. */
import { useEffect, useState } from "react";
import { Link } from "wouter";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from "@/components/ui/carousel";
import { MotionButton } from "@/components/storefront/motion-button";
import { SlideDots } from "@/components/ui/slide-dots";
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

/** The slides move by themselves, except while he is on them (`paused`) or once he stopped them. */
function useMotion(api: CarouselApi, count: number) {
  const [paused, setPaused] = useState(false);
  const [stopped, setStopped] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
  useEffect(() => {
    if (!api || count < 2 || paused || stopped) return;
    const timer = window.setInterval(() => api.scrollNext(), SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [api, count, paused, stopped]);
  const press = () => {
    setStopped(!stopped);
    setPaused(false); // the finger, mouse or key that pressed the button is still on it
  };
  return { setPaused, stopped, press };
}

/**
 * ق-210 — ONE slider for both placements.
 *
 * The opening slider is full-bleed and tall; the middle strip is inset and short,
 * the way a promotional band between two rails is. Everything else about them is
 * the same — autoplay, pause under a mouse, a finger or the keyboard, the arrows, the optional
 * link — so they are one component with a `variant`, and not two that drift apart.
 *
 * ق-514: a button beside the arrows stops the movement until it is pressed again; whoever asked his
 * device for less movement finds it stopped.
 * ق-491: the arrows and the dots stand under the picture, never on the merchant's words in it.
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
  const motion = useMotion(api, banners.length);
  const { setPaused } = motion;
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (!api) return;
    const read = () => setAt(api.selectedScrollSnap());
    api.on("select", read);
    return () => void api.off("select", read);
  }, [api]);
  const hero = variant === "hero";
  return (
    <section
      aria-label={label}
      data-testid={hero ? "storefront-hero" : "storefront-banners-mid"}
      className={hero ? "-mx-3 sm:mx-0" : undefined}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onTouchEnd={() => setPaused(false)}
      onTouchCancel={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <Carousel setApi={setApi} opts={{ loop: true }}>
        <div className={`overflow-hidden ${hero ? "sm:rounded-[28px]" : "rounded-[24px]"}`}>
          <CarouselContent className="ml-0">
            {banners.map((banner) => (
              <CarouselItem key={banner.id} className="pl-0">
                <BannerSlide banner={banner} name={name} hero={hero} />
              </CarouselItem>
            ))}
          </CarouselContent>
        </div>
        {banners.length > 1 ? (
          <div className="flex items-center justify-center gap-3 pt-2">
            <CarouselPrevious />
            <SlideDots count={banners.length} at={at} />
            <CarouselNext />
            <MotionButton variant="outline" playing={!motion.stopped} onPress={motion.press} />
          </div>
        ) : null}
      </Carousel>
    </section>
  );
}
