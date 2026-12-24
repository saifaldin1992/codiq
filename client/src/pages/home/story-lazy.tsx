/**
 * Ideas study ع-13 — the landing page's new sections load after the page itself: they sit below
 * the fold, and the entry chunk has a budget (perf:guard). Each renders nothing until it arrives.
 */
import { Suspense, type ComponentProps, type ComponentType } from "react";
import { lazyPage } from "@/lib/lazy-page";
import type { PricingSection as EagerPricingSection } from "./pricing";
import type { ProofNumbers as EagerProofNumbers } from "./proof-numbers";
import type { LandingFaq as EagerLandingFaq } from "./story";

const later = (pick: (story: typeof import("./story")) => ComponentType) => {
  const Section = lazyPage(() => import("./story").then((story) => ({ default: pick(story) })));
  return function LaterSection() {
    return (
      <Suspense fallback={null}>
        <Section />
      </Suspense>
    );
  };
};

export const ProblemSolution = later((story) => story.ProblemSolution);
export const MerchantVoices = later((story) => story.MerchantVoices);

const LaterLandingFaq = lazyPage(() =>
  import("./story").then((story) => ({ default: story.LandingFaq }))
);

export function LandingFaq(props: ComponentProps<typeof EagerLandingFaq>) {
  return (
    <Suspense fallback={null}>
      <LaterLandingFaq {...props} />
    </Suspense>
  );
}

/** The numbers read their lists (ق-456); the lists come with them, not with the entry. */
const LaterProofNumbers = lazyPage(() =>
  import("./proof-numbers").then((m) => ({ default: m.ProofNumbers }))
);

export function ProofNumbers(props: ComponentProps<typeof EagerProofNumbers>) {
  return (
    <Suspense fallback={<div className="mt-9 min-h-[14rem]" aria-busy="true" />}>
      <LaterProofNumbers {...props} />
    </Suspense>
  );
}

/** The prices come with their own words and cards; the section that holds their place is there. */
const LaterPricing = lazyPage(() =>
  import("./pricing").then((m) => ({ default: m.PricingSection }))
);

export function PricingSection(props: ComponentProps<typeof EagerPricingSection>) {
  return (
    <Suspense fallback={null}>
      <LaterPricing {...props} />
    </Suspense>
  );
}
