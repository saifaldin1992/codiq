/**
 * Ideas study ع-13 — the landing page's new sections load after the page itself: they sit below
 * the fold, and the entry chunk has a budget (perf:guard). Each renders nothing until it arrives.
 */
import { lazy, Suspense, type ComponentType } from "react";

const later = (pick: (story: typeof import("./story")) => ComponentType) => {
  const Section = lazy(() => import("./story").then((story) => ({ default: pick(story) })));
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
export const LandingFaq = later((story) => story.LandingFaq);
