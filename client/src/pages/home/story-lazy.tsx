/**
 * Ideas study ع-13 — the landing page's new sections load after the page itself: they sit below
 * the fold, and the entry chunk has a budget (perf:guard). Each renders nothing until it arrives.
 */
import { Suspense, type ComponentProps, type ComponentType } from "react";
import { lazyPage } from "@/lib/lazy-page";
import type { SignupForm as EagerSignupForm } from "./signup";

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
export const LandingFaq = later((story) => story.LandingFaq);

/**
 * The signup form is the page's last section, and with its password meter it was the largest
 * piece of the entry chunk still below the fold (س-5 tipped the budget by 14 bytes). It loads the
 * same way; the box keeps its height so the footer does not jump when it arrives.
 */
const LaterSignupForm = lazyPage(() => import("./signup").then((m) => ({ default: m.SignupForm })));

export function SignupForm(props: ComponentProps<typeof EagerSignupForm>) {
  return (
    <Suspense fallback={<div className="min-h-[28rem]" aria-busy="true" />}>
      <LaterSignupForm {...props} />
    </Suspense>
  );
}
