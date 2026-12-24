/**
 * A row of slides moved by a finger, by two arrows, or by the keyboard (embla).
 *
 * ق-491: it reads from the right, as its page does: «next» is the left arrow, on the screen and on
 * the keyboard. The arrows have no place of their own; the screen that draws them says where.
 */
import * as React from "react";
import useEmblaCarousel, { type UseEmblaCarouselType } from "embla-carousel-react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

type CarouselApi = UseEmblaCarouselType[1];
type Options = Parameters<typeof useEmblaCarousel>[0];

type Slides = {
  viewport: UseEmblaCarouselType[0];
  previous: () => void;
  next: () => void;
  canGoBack: boolean;
  canGoOn: boolean;
};
const SlidesContext = React.createContext<Slides | null>(null);

function useSlides() {
  const slides = React.useContext(SlidesContext);
  if (!slides) throw new Error("useSlides must be used within a <Carousel />");
  return slides;
}

/** Whether there is a slide before the one shown, and one after it. */
function useEnds(api: CarouselApi) {
  const [ends, setEnds] = React.useState({ canGoBack: false, canGoOn: false });
  React.useEffect(() => {
    if (!api) return;
    const read = () => setEnds({ canGoBack: api.canScrollPrev(), canGoOn: api.canScrollNext() });
    read();
    api.on("reInit", read).on("select", read);
    return () => {
      api.off("reInit", read).off("select", read);
    };
  }, [api]);
  return ends;
}

function Carousel({
  opts,
  setApi,
  className,
  ...props
}: React.ComponentProps<"div"> & { opts?: Options; setApi?: (api: CarouselApi) => void }) {
  const [viewport, api] = useEmblaCarousel({ direction: "rtl", ...opts });
  const ends = useEnds(api);
  const previous = React.useCallback(() => api?.scrollPrev(), [api]);
  const next = React.useCallback(() => api?.scrollNext(), [api]);
  const steps: Record<string, () => void> = { ArrowRight: previous, ArrowLeft: next };

  React.useEffect(() => {
    if (api) setApi?.(api);
  }, [api, setApi]);

  return (
    <SlidesContext.Provider value={{ viewport, previous, next, ...ends }}>
      <div
        onKeyDownCapture={(event) => {
          if (!(event.key in steps)) return;
          event.preventDefault();
          steps[event.key]();
        }}
        className={cn("relative", className)}
        role="region"
        aria-roledescription="carousel"
        data-slot="carousel"
        {...props}
      />
    </SlidesContext.Provider>
  );
}

function CarouselContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div ref={useSlides().viewport} className="overflow-hidden" data-slot="carousel-content">
      <div className={cn("-ml-4 flex", className)} {...props} />
    </div>
  );
}

function CarouselItem({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      role="group"
      aria-roledescription="slide"
      data-slot="carousel-item"
      className={cn("min-w-0 shrink-0 grow-0 basis-full pl-4", className)}
      {...props}
    />
  );
}

function CarouselPrevious(props: { className?: string }) {
  const { previous, canGoBack } = useSlides();
  return (
    <Button
      type="button"
      variant="outline"
      size="icon-xs"
      disabled={!canGoBack}
      onClick={previous}
      {...props}
    >
      <ArrowRight />
      <span className="sr-only">الشريحة السابقة</span>
    </Button>
  );
}

function CarouselNext(props: { className?: string }) {
  const { next, canGoOn } = useSlides();
  return (
    <Button
      type="button"
      variant="outline"
      size="icon-xs"
      disabled={!canGoOn}
      onClick={next}
      {...props}
    >
      <ArrowLeft />
      <span className="sr-only">الشريحة التالية</span>
    </Button>
  );
}

export {
  type CarouselApi,
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselPrevious,
  CarouselNext,
};
