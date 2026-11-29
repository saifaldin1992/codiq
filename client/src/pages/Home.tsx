/**
 * codiq — the public marketing landing page. Live pricing from the public plans
 * API and real merchant self-registration (approval-mode aware); session-aware
 * pricing CTA (visitor → preselected signup, merchant → upgrade request).
 *
 * v2 redesign (owner brief 2026-09-01): Apple-grade calm — one idea per
 * viewport, oversized Rubik, vast whitespace, the product as the only imagery —
 * executed under FOUR standing rules:
 *   1. Vector only. Every graphic is inline SVG; no raster asset anywhere, and
 *      perf-budget.guard.mjs FAILS the build on any raster reference (ق-137).
 *   2. Fast open (ق-137): «/» ships only this page's code (App.tsx lazy-loads
 *      every other surface), the hero renders with no fetch in its path, and
 *      the entry gzip budget in perf-budget.json may only fall.
 *   3. No payment/checkout promises — the signed-agreements disclaimer keeps
 *      its testid, wording and full legibility inside the proof band.
 *   4. Honest content only: no invented merchant counts; the trust figures are
 *      verifiable product facts and the lowest commission is read live from
 *      /api/public/plans.
 *
 * The page is 9 blocks (was 13): nav → hero → product-story (one sticky stage,
 * three beats) → pillars ledger → proof band (trust + payments merged) → how
 * rail → pricing → signup → footer. The FAQ, the value band, the 8-card grid
 * and HeroMotif died in the redesign — an EDITORIAL cut, flagged to the owner at
 * review. Faq.tsx and HeroMotif.tsx were deleted in review batch 13 (nothing
 * imported them); `git show a7044d9:client/src/components/landing/Faq.tsx` restores one.
 *
 * Motion is hand-rolled on IntersectionObserver/rAF — no animation dependency
 * enters the bundle — and every effect resolves to its finished state under the
 * scoped `prefers-reduced-motion: reduce` block in index.css.
 */
/**
 * The landing page — split by job into ./home/*.tsx (review batch 8, ت-٢).
 * This file re-exports exactly what it exported before, so no importer changes.
 */
export { default } from "./home/page";
