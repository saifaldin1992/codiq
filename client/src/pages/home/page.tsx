/**
 * The landing page — page. Split verbatim from Home.tsx (review batch 8, ت-٢);
 * Home.tsx re-exports what it always exported.
 */
import { useLocation } from "wouter";
import { useState, useCallback, useEffect, useMemo } from "react";
import {
  type PlatformContact,
  PLATFORM_CONTACT_FALLBACK,
  fetchPlatformContact,
  formatContactPhone,
  whatsappLink,
} from "@/lib/platform-contact";
import {
  useScrolledPast,
  useMediaQuery,
  usePrefersReducedMotion,
  useInViewport,
  useReveal,
  scrollBehaviour,
  describeFetchFailure,
} from "@/lib/landing-motion";
import { toast } from "sonner";
import { StorefrontPanel, PermissionsPanel } from "@/components/landing/PanelDiagram";
import { OrderRail } from "@/components/landing/OrderRail";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/landing/Reveal";
import { LayoutGrid, ArrowLeft, Check, Banknote, TriangleAlert, X } from "lucide-react";
import { DeviceShowcase } from "@/components/landing/DeviceShowcase";
import {
  type PublicPlan,
  type LoadState,
  STORY_BEATS,
  STOREFRONT_CAPABILITIES,
  PILLARS,
  PERCENT_SIGN,
  TRUST_FACTS,
  UPCOMING_PAYMENTS,
  STEPS,
  STEP_NUMERALS,
} from "./content";
import { CapabilityMarquee, StatCounter } from "./showcase";
import { PricingSection } from "./pricing";
import { SignupForm } from "./signup";

export default function Home() {
  const [, navigate] = useLocation();
  const [plans, setPlans] = useState<PublicPlan[]>([]);
  const [plansState, setPlansState] = useState<LoadState>("loading");
  const [selectedPlan, setSelectedPlan] = useState<PublicPlan | null>(null);
  // Cheap session probe: 200 → a logged-in merchant (upgrade CTA), 401 → visitor (signup CTA).
  const [merchantSession, setMerchantSession] = useState<{ planCode: string } | null>(null);
  /**
   * PC-1 — the footer's contact details, owner-editable since 2026-09-04.
   *
   * It starts at the COMPILED-IN values, never at null and never at a spinner:
   * the request below is a reconciliation, not a dependency, so nothing about
   * first paint waits on it (ق-137). A visitor on a bad connection reads a real
   * email and a real phone immediately, and if `/api/public/contact` never
   * answers he never learns that anything was meant to happen.
   */
  const [contact, setContact] = useState<PlatformContact>(PLATFORM_CONTACT_FALLBACK);
  const [ctaBusy, setCtaBusy] = useState(false);
  const navElevated = useScrolledPast(6);
  // The nav's own «ابدأ مجاناً» appears only after the hero's CTA pair has
  // scrolled away — before that it would duplicate a button already on screen.
  const navCtaShown = useScrolledPast(480);
  // ONE DeviceShowcase instance, chosen at mount (ق-137) — never two mounts
  // with one hidden by CSS. The same query picks the product-story structure:
  // the sticky theater needs a wide viewport AND motion; everyone else gets
  // the three plain stacked rows, which are the finished state of the theater.
  const wide = useMediaQuery("(min-width: 1024px)");
  const reducedMotion = usePrefersReducedMotion();
  const theater = wide && !reducedMotion;
  const heroDevices = useInViewport<HTMLDivElement>();
  // Three one-shot beat reveals drive both the text entrances and the stage:
  // the deepest revealed beat is the active panel. One-shot is the page's
  // existing reveal grammar — scrolling back up keeps the last panel, which is
  // calmer than re-animating in reverse.
  const beat1 = useReveal<HTMLDivElement>();
  const beat2 = useReveal<HTMLDivElement>();
  const beat3 = useReveal<HTMLDivElement>();
  const activeStage = beat3.revealed ? 2 : beat2.revealed ? 1 : 0;
  const beats = [beat1, beat2, beat3];
  const howRail = useReveal<HTMLDivElement>();

  /**
   * The plans request now REPORTS its failures. It used to end in
   * `.catch(() => undefined)`, so an unreachable `/api/public/plans` left the
   * pricing grid spinning «جارٍ تحميل الخطط…» forever and the trust band showing
   * «—%», with nothing on screen to retry.
   */
  const loadPlans = useCallback(async () => {
    setPlansState("loading");
    try {
      const response = await fetch("/api/public/plans");
      if (!response.ok) throw new Error(`plans request failed (${response.status})`);
      const body = await response.json();
      setPlans(body.plans ?? []);
      setPlansState("ready");
    } catch {
      setPlans([]);
      setPlansState("failed");
    }
  }, []);

  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  useEffect(() => {
    // The session probe stays silent on purpose: a visitor is the expected case,
    // and a failed probe simply means «render the signup CTA» — nothing to report.
    fetch("/api/merchant/subscription", { credentials: "same-origin" })
      .then(async (response) => {
        if (!response.ok) return;
        const body = await response.json().catch(() => null);
        if (body?.plan?.code) setMerchantSession({ planCode: body.plan.code });
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    // Silent for the same reason the probe above is: the page already holds a
    // correct answer, so there is nothing here to report to a visitor.
    void fetchPlatformContact().then((published) => {
      if (published) setContact(published);
    });
  }, []);

  /** Lowest published commission, straight from the plans payload — never hard-coded. */
  const lowestCommission = useMemo(
    () => (plans.length === 0 ? null : Math.min(...plans.map((plan) => plan.commissionPercent))),
    [plans]
  );

  /**
   * The plan the server really assigns at registration (`DEFAULT_PLAN_CODE`,
   * flagged `isDefault` by the plans API) — not `plans[0]`, which only guessed
   * from sort order and would mislabel the signup CTA the moment the owner
   * re-ordered the grid.
   */
  const defaultPlan = useMemo(() => plans.find((plan) => plan.isDefault) ?? null, [plans]);

  function scrollToSection(id: string) {
    // `behavior` is resolved at click time from the live media query: passing
    // "smooth" here would override the CSS reduced-motion opt-out entirely.
    document.getElementById(id)?.scrollIntoView({ behavior: scrollBehaviour() });
  }

  function choosePlanAsVisitor(plan: PublicPlan) {
    setSelectedPlan(plan);
    scrollToSection("signup");
  }

  async function requestUpgradeAsMerchant(plan: PublicPlan) {
    setCtaBusy(true);
    try {
      const response = await fetch("/api/merchant/subscription/upgrade-request", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ planCode: plan.code }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error?.message ?? `فشل الطلب (${response.status})`);
      toast.success("أُرسل طلبك وسيراجعه فريق المنصة.");
    } catch (error) {
      toast.error(describeFetchFailure(error));
    } finally {
      setCtaBusy(false);
    }
  }

  // Owner rule: the start year is fixed at 2025, the end is the client clock — never a typed-in year.
  const startYear = 2025;
  const currentYear = new Date().getFullYear();
  const copyrightYears = currentYear > startYear ? `${startYear}–${currentYear}` : `${startYear}`;

  /** One story beat's text block — shared by the theater and the stacked layout. */
  const beatText = (index: number) => (
    <div
      ref={beats[index].ref}
      data-revealed={beats[index].revealed ? "true" : "false"}
      className="cq-reveal"
    >
      <p
        className="text-xs font-bold tracking-[0.16em] text-[var(--codiq-accent)]"
        dir="ltr"
        style={{ textAlign: "start" }}
      >
        {STORY_BEATS[index].eyebrow}
      </p>
      <h3 className="mt-3 text-[1.55rem] font-bold leading-[1.4] tracking-[-0.03em] text-[#15233E] sm:text-[1.9rem]">
        {STORY_BEATS[index].title}
      </h3>
      <p className="mt-4 text-[15px] leading-8 text-[var(--codiq-text-secondary)]">
        {STORY_BEATS[index].text}
      </p>
      {index === 0 ? (
        <ul className="mt-6 flex flex-wrap gap-2">
          {STOREFRONT_CAPABILITIES.map((capability) => (
            <li
              key={capability}
              className="rounded-full border border-[var(--codiq-accent-soft)] bg-[var(--codiq-surface)] px-3 py-1.5 text-[12.5px] font-semibold text-[#4E5D78]"
            >
              {capability}
            </li>
          ))}
        </ul>
      ) : null}
      {index === 2 ? <CapabilityMarquee /> : null}
    </div>
  );

  /** One story beat's vector panel — `active` rides the beat's own reveal. */
  const beatPanel = (index: number) => {
    if (index === 0) return <StorefrontPanel active={beats[0].revealed} />;
    if (index === 1) {
      return (
        <div className="rounded-[28px] border border-[var(--codiq-neutral-soft)] bg-[var(--codiq-surface)] p-7 shadow-[0_14px_40px_rgba(31,55,98,0.05)]">
          <OrderRail active={beats[1].revealed} />
        </div>
      );
    }
    return <PermissionsPanel active={beats[2].revealed} />;
  };

  return (
    // No `overflow-x: hidden` here on purpose: it would turn this element into a
    // scrollport and quietly break BOTH sticky surfaces — the nav and the
    // product-story stage. Sections clip their own bleed.
    <div dir="rtl" className="min-h-screen bg-[var(--codiq-canvas)] font-sans text-[#17233A]">
      {/* 1 ------------------------------------------------------------ sticky nav */}
      <header
        className={`cq-nav sticky top-0 z-40 border-b bg-white/85 backdrop-blur-xl ${navElevated ? "border-[var(--codiq-border-strong)] shadow-[0_10px_30px_rgba(28,52,96,0.07)]" : "border-transparent"}`}
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-3 py-2.5 sm:px-5 sm:py-4">
          {/* Owner correction (2026-09-01, amending ق-138): the lockup reads in
              LATIN order like the Pinterest reference — mark on the LEFT, word
              to its right — even inside this RTL page, hence dir="ltr". And the
              wordmark is «Codiq»: capital C, lowercase rest (supersedes the old
              all-caps rule for the lockup; prose and <title> are untouched). */}
          <div dir="ltr" className="flex shrink-0 items-center gap-2.5">
            <BrandMark className="h-8 w-8 rounded-xl sm:h-10 sm:w-10" />
            {/* The wordmark steps aside below `sm`; the mark itself never leaves. */}
            <p className="hidden text-lg font-bold tracking-[-0.04em] text-[#15233E] sm:block sm:text-xl">
              Codiq
            </p>
          </div>
          {/*
            Four destinations need ~298px of intrinsic width, but a 320px phone
            leaves only ~240px in this row — and the old fix (a horizontal
            scroller with `scrollbar-width: none`) pushed «لوحة المنصة» outside
            the container with NO visible affordance to reach it. 360px handsets
            are the most common in Iraq, so nothing here may depend on a hidden
            scroll. The row wraps instead: below `sm` it becomes a second full
            line, so every target keeps its accessible name and its own tap area
            at 320px, and nothing is ever clipped.
          */}
          <nav
            aria-label="روابط المنصة"
            className="flex w-full flex-wrap items-center justify-end gap-x-0.5 gap-y-1 text-sm font-semibold sm:w-auto sm:flex-nowrap sm:gap-2"
          >
            <a
              href="#pricing"
              onClick={(event) => {
                event.preventDefault();
                scrollToSection("pricing");
              }}
              className="shrink-0 rounded-xl px-1.5 py-2 text-[12px] text-[var(--codiq-text-secondary)] transition hover:bg-[var(--codiq-canvas)] hover:text-[var(--codiq-accent)] sm:px-3 sm:text-sm"
            >
              الأسعار
            </a>
            <Button
              variant="ghost"
              onClick={() => navigate("/merchant/login")}
              className="h-9 shrink-0 rounded-xl px-1.5 text-[12px] text-[var(--codiq-text-secondary)] sm:h-10 sm:px-3 sm:text-sm"
            >
              دخول التاجر
            </Button>
            {/* Explicit white fill: measured on the page's own #F4F7FB the brand
                blue lands at 4.49:1 — one hundredth under AA. On white it is
                4.83:1, and a solid outline button reads better in the bar anyway. */}
            <Button
              onClick={() => navigate("/platform/login")}
              variant="outline"
              className="cq-cta--ghost h-9 shrink-0 rounded-xl border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-1.5 text-[12px] text-[var(--codiq-accent)] sm:h-10 sm:px-3 sm:text-sm"
            >
              لوحة المنصة
            </Button>
            {/* The late CTA (Shopify pattern): «ابدأ مجاناً» stays reachable from
                anywhere once the hero's own pair has scrolled away. Hidden below
                `sm` — the wrapped two-line bar has no room for a fourth target. */}
            <Button
              onClick={() => scrollToSection("signup")}
              data-shown={navCtaShown ? "true" : "false"}
              aria-hidden={navCtaShown ? undefined : "true"}
              tabIndex={navCtaShown ? undefined : -1}
              className="cq-nav-cta cq-cta hidden h-9 shrink-0 rounded-xl bg-[var(--codiq-accent)] px-3 text-[12px] font-bold text-white hover:bg-[var(--codiq-accent-hover)] sm:inline-flex sm:h-10 sm:text-sm"
            >
              ابدأ مجاناً
            </Button>
          </nav>
        </div>
      </header>

      {/* 2 ------------------------------------------- hero: one idea, product beneath */}
      <section className="relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -top-40 h-[560px] bg-[radial-gradient(62%_60%_at_50%_0%,rgba(30,111,219,0.11),rgba(30,111,219,0))]"
        />
        <div className="relative mx-auto max-w-6xl px-5 pb-16 pt-10 text-center lg:pb-20 lg:pt-16">
          <Reveal>
            <p className="inline-flex items-center gap-2 rounded-full border border-[#DCE8FA] bg-[var(--codiq-accent-soft)] px-4 py-1.5 text-xs font-bold text-[var(--codiq-accent-hover)]">
              <LayoutGrid className="h-3.5 w-3.5" /> منصة عراقية لبناء المتاجر الإلكترونية
            </p>
          </Reveal>
          <Reveal delay={90}>
            <h1 className="mx-auto mt-5 max-w-3xl text-[2.05rem] font-bold leading-[1.32] tracking-[-0.035em] text-[#15233E] sm:text-[3.4rem] sm:leading-[1.18]">
              أطلق متجرك الإلكتروني في العراق{" "}
              <span className="whitespace-nowrap text-[var(--codiq-accent)]">خلال دقائق</span>
            </h1>
          </Reveal>
          <Reveal delay={170}>
            <p className="mx-auto mt-5 max-w-2xl text-[15px] leading-8 text-[var(--codiq-text-secondary)] sm:text-[17px] sm:leading-9">
              كل ما تحتاجه لتبيع في العراق — من رفع أول منتج حتى تحصيل ثمنه — في منصة واحدة
              بالعربية: متاجر متعددة، فريق بصلاحيات دقيقة، إشعارات موثوقة، ومالية شفافة بسجل غير
              قابل للتلاعب.
            </p>
          </Reveal>
          <Reveal delay={250}>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Button
                onClick={() => scrollToSection("signup")}
                className="cq-cta rounded-2xl bg-[var(--codiq-accent)] px-8 py-6 text-base font-bold text-white hover:bg-[var(--codiq-accent-hover)]"
              >
                ابدأ مجاناً <ArrowLeft className="mr-2 h-5 w-5" />
              </Button>
              <Button
                variant="outline"
                onClick={() => scrollToSection("pricing")}
                className="cq-cta--ghost rounded-2xl border-[var(--codiq-border-strong)] bg-[var(--codiq-surface)] px-8 py-6 text-base font-bold text-[#33435D]"
              >
                شاهد الأسعار
              </Button>
            </div>
          </Reveal>
          <Reveal delay={320}>
            <p className="mt-6 text-[13px] font-semibold leading-7 text-[#63718A]">
              بلا بطاقة ائتمان · واجهة عربية كاملة RTL · الدفع عند الاستلام جاهز من أول يوم
            </p>
          </Reveal>
          {/* The product, HUGE, as the hero's only imagery — Apple's product-page
              grammar. ONE instance; `frames` follows the live media query instead
              of mounting a hidden duplicate. `data-cq-onscreen` parks the device
              float + screen-cycle keyframes once the hero scrolls away. */}
          <Reveal delay={380} className="mx-auto mt-12 w-full max-w-[920px]">
            <div ref={heroDevices.ref} data-cq-onscreen={heroDevices.visible ? "true" : "false"}>
              <DeviceShowcase frames={wide ? 2 : 4} className="h-auto w-full" />
            </div>
          </Reveal>
        </div>
      </section>

      {/* 3 --------------------------- product-story: one sticky stage, three beats */}
      <section
        id="product"
        className="border-y border-[var(--codiq-border)] bg-[var(--codiq-surface)]"
      >
        <div className="mx-auto max-w-6xl px-5 py-20 lg:py-28">
          <Reveal className="mx-auto max-w-2xl text-center">
            <h2 className="text-[1.8rem] font-bold tracking-[-0.03em] text-[#15233E] sm:text-[2.5rem]">
              متجر أمام زبونك. لوحة تحكم خلفه.
            </h2>
            <p className="mt-4 text-[15px] leading-8 text-[var(--codiq-text-secondary)]">
              وبينهما دورة حياة طلب واحدة يفرضها الخادم على الجميع — لا استثناءات ولا حالات مخفية.
            </p>
          </Reveal>

          {theater ? (
            /* The Apple pattern, CSS-only: the stage holds the viewport with
               `position: sticky` while the three beats scroll past; each beat's
               reveal flips `data-stage` and the panels cross-fade. No pinning
               library, no scroll math, logical properties throughout — the grid
               mirrors correctly in RTL (text column = inline start = right). */
            <div className="mt-16 grid grid-cols-2 items-start gap-16">
              <div className="flex flex-col gap-[36vh] pb-[16vh] pt-[4vh]">
                {STORY_BEATS.map((beat, index) => (
                  <div key={beat.title} className="max-w-[440px]">
                    {beatText(index)}
                  </div>
                ))}
              </div>
              <div className="sticky self-start" style={{ insetBlockStart: "96px" }}>
                <div className="cq-stage" data-stage={activeStage}>
                  <div className="cq-stage__panel cq-stage__panel--0">{beatPanel(0)}</div>
                  <div className="cq-stage__panel cq-stage__panel--1">{beatPanel(1)}</div>
                  <div className="cq-stage__panel cq-stage__panel--2">{beatPanel(2)}</div>
                </div>
              </div>
            </div>
          ) : (
            /* Below lg AND under reduced motion: the finished state — three
               plain stacked rows, each panel static beside its text. */
            <div className="mt-14 space-y-16">
              {STORY_BEATS.map((beat, index) => (
                <div key={beat.title} className="grid items-center gap-8 lg:grid-cols-2 lg:gap-14">
                  <div>{beatText(index)}</div>
                  <div>{beatPanel(index)}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 4 --------------------------------------- pillars: a ruled type ledger */}
      <section className="mx-auto max-w-4xl px-5 pt-20 lg:pt-28">
        <Reveal className="mx-auto max-w-2xl text-center">
          <h2 className="text-[1.8rem] font-bold tracking-[-0.03em] text-[#15233E] sm:text-[2.5rem]">
            يفرضها الخادم. لا الواجهة.
          </h2>
          <p className="mt-4 text-[15px] leading-8 text-[var(--codiq-text-secondary)]">
            أربع ركائز تعمل تحت كل شاشة تراها في اللوحة.
          </p>
        </Reveal>
        <div className="mt-12">
          {PILLARS.map((pillar, index) => (
            <Reveal key={pillar.title} delay={index * 80}>
              <div
                className={`grid gap-2 py-7 sm:grid-cols-[220px_1fr] sm:gap-10 ${index > 0 ? "border-t border-[var(--codiq-border)]" : ""}`}
              >
                <p className="text-[1.15rem] font-bold leading-7 tracking-[-0.02em] text-[#15233E]">
                  {pillar.title}
                </p>
                <p className="text-[15px] leading-8 text-[var(--codiq-text-secondary)]">
                  {pillar.text}
                </p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* 5 ---------------- proof band: real numbers + payment honesty, one card */}
      <section className="mx-auto max-w-6xl px-5 pt-20 lg:pt-28">
        <div className="grid gap-12 rounded-[32px] border border-[var(--codiq-border)] bg-[var(--codiq-surface)] px-7 py-10 shadow-[0_16px_44px_rgba(31,55,98,0.05)] lg:grid-cols-[1.1fr_0.9fr] lg:gap-14 lg:px-12 lg:py-14">
          <div>
            <Reveal>
              <h2 className="text-[1.6rem] font-bold tracking-[-0.03em] text-[#15233E] sm:text-[2.1rem]">
                أرقام من داخل المنصة، لا من إعلان.
              </h2>
            </Reveal>
            <div className="mt-9 grid grid-cols-2 gap-x-6 gap-y-8">
              {/* Tamyiz again, by hand because these three counts are compile-time
                  constants rather than payload values: 18 and 11 take مفرد منصوب
                  («محافظةً», «صلاحيةً») and 8 takes جمع قلة («حالات»). */}
              <StatCounter
                delay={0}
                value={18}
                label="محافظةً عراقيةً مهيأةً لأسعار التوصيل في كل متجر جديد"
              />
              <StatCounter
                delay={90}
                value={8}
                label="حالات في دورة حياة الطلب بانتقالات يفرضها الخادم"
              />
              <StatCounter
                delay={180}
                value={11}
                label="صلاحيةً دقيقةً تُمنح أو تُمنع لكل موظف على حدة"
              />
              <StatCounter
                delay={270}
                value={lowestCommission}
                suffix={PERCENT_SIGN}
                decimals={lowestCommission !== null && !Number.isInteger(lowestCommission) ? 1 : 0}
                label="أقل عمولة معلنة على الطلبات المكتملة — تُقرأ الآن من خطط المنصة"
              />
            </div>
            <ul className="mt-9 grid gap-3 border-t border-[var(--codiq-neutral-soft)] pt-7">
              {TRUST_FACTS.slice(0, 2).map((fact, index) => (
                <Reveal
                  as="li"
                  key={fact}
                  delay={index * 80}
                  className="flex items-start gap-2.5 text-[13.5px] leading-7 text-[#4E5D78]"
                >
                  <span className="mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[var(--codiq-accent-soft)] text-[var(--codiq-accent)]">
                    <Check size={12} strokeWidth={3} />
                  </span>
                  {fact}
                </Reveal>
              ))}
            </ul>
          </div>

          <div className="space-y-7">
            <div>
              <p className="mb-3 text-[13px] font-bold text-[#3C6B52]">متاح الآن في كل متجر</p>
              <div className="cq-pay cq-pay--live rounded-[20px] border border-[#CDE7D9] bg-[#F3FBF6] p-4">
                <div className="flex items-center gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[var(--codiq-surface)] text-[var(--codiq-success)]">
                    <Banknote className="h-5 w-5" />
                  </span>
                  <p className="min-w-0 flex-1 text-[15px] font-bold text-[#1C4532]">
                    الدفع عند الاستلام
                  </p>
                  <span className="shrink-0 rounded-full bg-[var(--codiq-success)] px-3 py-1 text-[11px] font-bold text-white">
                    متاح الآن
                  </span>
                </div>
                <p className="mt-2.5 text-[12.5px] leading-6 text-[#3E6B54] sm:ps-14">
                  مفعّل في متجرك منذ لحظة إنشائه، بأسعار توصيل تضبطها لكل محافظة.
                </p>
              </div>
            </div>

            <div>
              <p className="mb-3 text-[13px] font-bold text-[#63718A]">قيد العمل — لم يُفعّل بعد</p>
              {/* Neutral typographic chips, not brand logos: CODIQ holds no
                  brand-asset licence, and none of these is live yet. */}
              <ul className="grid gap-2.5">
                {UPCOMING_PAYMENTS.map((method, index) => (
                  <Reveal as="li" key={method.name} delay={index * 80}>
                    <div className="cq-pay flex h-full items-center gap-2.5 rounded-2xl border border-dashed border-[var(--codiq-border-strong)] bg-[var(--codiq-surface-sunken)] px-3.5 py-3">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[var(--codiq-neutral-soft)] text-[#79889F]">
                        <method.icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 text-[13px] font-bold text-[var(--codiq-text-secondary)]">
                        {method.name}
                      </span>
                      <span className="ms-auto shrink-0 rounded-full bg-[var(--codiq-neutral-soft)] px-2 py-0.5 text-[10px] font-bold text-[#5C6B85]">
                        قريباً
                      </span>
                    </div>
                  </Reveal>
                ))}
              </ul>
              {/*
                The disclaimer, not a footnote.

                «قيد العمل» above is what qualifies the chips; this sentence is
                what qualifies the promise — no gateway agreement is signed. It
                keeps its own bordered card, its alert icon, 13.5px type at
                8.41:1, so the qualification is read as easily as the claim it
                qualifies. Same testid, same legal wording, always on screen
                whenever the chips are.
              */}
              <p
                data-testid="payments-disclaimer"
                className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#EBD9B4] bg-[#FFFBF0] px-4 py-3.5 text-[13.5px] font-semibold leading-7 text-[#3F4E67]"
              >
                <TriangleAlert
                  aria-hidden="true"
                  className="mt-1 h-4 w-4 shrink-0 text-[#8A6620]"
                />
                <span>
                  الدفع الإلكتروني — كي كارد، زين كاش، والمحافظ العراقية — ضمن خطة تطوير المنصة و
                  <strong className="font-bold">لم تُوقَّع اتفاقياته بعد</strong>، فلا تظهر هذه
                  الخيارات لزبائنك اليوم.
                </span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 6 --------------------------------------------- how: a typographic rail */}
      <section id="how" className="mx-auto max-w-6xl px-5 pt-20 lg:pt-28">
        <Reveal className="mx-auto max-w-2xl text-center">
          <h2 className="text-[1.8rem] font-bold tracking-[-0.03em] text-[#15233E] sm:text-[2.5rem]">
            من التسجيل إلى أول طلب. جلسة واحدة.
          </h2>
          <p className="mt-4 text-[15px] leading-8 text-[var(--codiq-text-secondary)]">
            كل خطوة منها شاشة موجودة اليوم في المنصة.
          </p>
        </Reveal>
        <div
          ref={howRail.ref}
          data-revealed={howRail.revealed ? "true" : "false"}
          className="cq-steprail mt-12"
        >
          {/* The connecting rule draws in from the start side (right, in RTL) —
              compositor-only scaleX, painted full under reduced motion. */}
          <div
            aria-hidden="true"
            className="cq-steprail__rule hidden h-0.5 rounded-full bg-[var(--codiq-border-strong)] lg:block"
          />
          <div className="mt-10 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, index) => (
              <Reveal key={step.title} delay={index * 100}>
                <div>
                  <p
                    className="text-[3.2rem] font-bold leading-none tracking-[-0.03em] text-[var(--codiq-text-muted)] opacity-40"
                    dir="ltr"
                    style={{ textAlign: "start" }}
                  >
                    {STEP_NUMERALS[index]}
                  </p>
                  <p className="mt-4 text-[15px] font-bold text-[#20304C]">{step.title}</p>
                  <p className="mt-2 text-[13px] leading-7 text-[var(--codiq-text-secondary)]">
                    {step.text}
                  </p>
                  {index === STEPS.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => scrollToSection("signup")}
                      className="mt-3 inline-flex items-center gap-1.5 text-[14px] font-bold text-[var(--codiq-accent-hover)] transition hover:text-[var(--codiq-accent)]"
                    >
                      ابدأ الآن <ArrowLeft className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* 7 ---------------------------------------------------------------- pricing */}
      <PricingSection
        plans={plans}
        plansState={plansState}
        onRetryPlans={() => void loadPlans()}
        merchantSession={merchantSession}
        ctaBusy={ctaBusy}
        onChoose={choosePlanAsVisitor}
        onUpgrade={(plan) => void requestUpgradeAsMerchant(plan)}
      />

      {/* 8 ------------------------------------------------ closing CTA + registration */}
      <section id="signup" className="relative mt-20 overflow-hidden lg:mt-28">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_80%_at_50%_0%,rgba(30,111,219,0.16),rgba(30,111,219,0))]"
        />
        <div className="relative mx-auto max-w-3xl px-5 py-20">
          <Reveal className="text-center">
            <h2 className="text-[1.9rem] font-bold leading-[1.35] tracking-[-0.035em] text-[#15233E] sm:text-[2.6rem]">
              ابدأ تجارتك اليوم.
            </h2>
            <p className="mx-auto mt-4 max-w-lg text-[15px] leading-8 text-[var(--codiq-text-secondary)]">
              أنشئ حسابك ومتجرك الأول في خطوة واحدة — تبدأ على الخطة المجانية وتستطيع الترقية متى
              شئت.
            </p>
          </Reveal>
          <Reveal delay={100} className="mt-10">
            <div className="rounded-[28px] border border-[var(--codiq-border)] bg-[var(--codiq-surface)] p-8 shadow-[0_26px_64px_rgba(31,55,98,0.10)] sm:p-10">
              <h3 className="text-xl font-bold tracking-[-0.03em] text-[#15233E]">
                سجّل تاجراً جديداً
              </h3>
              {selectedPlan ? (
                <p
                  data-testid="selected-plan-chip"
                  className="mt-4 inline-flex items-center gap-2 rounded-full bg-[var(--codiq-accent-soft)] px-4 py-1.5 text-xs font-bold text-[var(--codiq-accent-hover)]"
                >
                  الخطة المختارة: {selectedPlan.name}
                  {/* The glyph stays 14px, but the hit area is 24×24 with a
                      negative margin so the chip does not grow around it — a 16px
                      target is unusable with a thumb. */}
                  <button
                    type="button"
                    onClick={() => setSelectedPlan(null)}
                    aria-label="إلغاء اختيار الخطة"
                    className="-my-1 -ms-1 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[var(--codiq-accent-hover)]/80 transition hover:bg-white/70 hover:text-[var(--codiq-accent-hover)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </p>
              ) : null}
              <div className="mt-6">
                <SignupForm defaultPlan={defaultPlan} selectedPlan={selectedPlan} />
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* 9 ----------------------------------------------------------------- footer */}
      <footer className="border-t border-[var(--codiq-border)] bg-[var(--codiq-surface)]">
        <div className="mx-auto max-w-6xl px-5 py-9">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div dir="ltr" className="flex items-center gap-2.5">
              <BrandMark className="h-8 w-8 rounded-lg" />
              <p className="text-sm font-bold tracking-[-0.03em] text-[var(--codiq-text)]">Codiq</p>
              <p
                className="text-xs font-semibold leading-6 text-[var(--codiq-text-secondary)]"
                dir="rtl"
              >
                منصة المتاجر الإلكترونية في العراق
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#63718A]">
              {/* PC-1: the three contact links are the owner's to change from his
                  dashboard («حسابي ومعلومات التواصل»), not a pull request. */}
              <a
                className="transition hover:text-[var(--codiq-accent)]"
                href={`mailto:${contact.email}`}
                dir="ltr"
                data-testid="footer-contact-email"
              >
                {contact.email}
              </a>
              <a
                className="transition hover:text-[var(--codiq-accent)]"
                href={`tel:${contact.phone}`}
                dir="ltr"
                data-testid="footer-contact-phone"
              >
                {formatContactPhone(contact.phone)}
              </a>
              <a
                className="transition hover:text-[var(--codiq-accent)]"
                href={whatsappLink(contact.whatsapp)}
                target="_blank"
                rel="noreferrer"
                data-testid="footer-contact-whatsapp"
              >
                واتساب
              </a>
              {/* The staff door left this page entirely (owner decision,
                  2026-09-01, completing P27-18): a staff member is APPOINTED by
                  his merchant and arrives by the invitation link the team screen
                  now hands out — the public page's audience is the prospective
                  merchant. The /staff/login route itself stays alive; deleting
                  the link was only safe once StoreTeamManager started giving the
                  merchant that link to send. */}
            </div>
          </div>
          <p className="mt-7 border-t border-[var(--codiq-neutral-soft)] pt-5 text-center text-xs text-[#63718A]">
            جميع الحقوق محفوظة © <span dir="ltr">{copyrightYears}</span> Codiq
          </p>
        </div>
      </footer>
    </div>
  );
}
