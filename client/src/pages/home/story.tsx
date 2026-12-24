/**
 * Ideas study ع-13 — the landing page's new sections, each its own component so the page keeps
 * its shape: the seller's problems beside what Codiq does about them; the live numbers and the
 * merchants' words, each shown only when real (null numbers and no published testimonial leave
 * the section out entirely); and the common questions.
 */
import { ArrowLeft, Quote } from "lucide-react";
import { Reveal } from "@/components/landing/Reveal";
import { arHomeStory } from "@/i18n/ar-home-story";
import { useLanding } from "@/lib/landing";
import { numberFormat } from "@/lib/locale";
import { type Offer, offerText } from "@/lib/offer";
import { Card } from "@/components/ui/card";

/** The sections' own table (lazy, with them); keys checked against it like t()'s. */
const t = (key: keyof typeof arHomeStory): string => arHomeStory[key];
const PROBLEMS = [1, 2, 3] as const;
const FAQ = ["card", "commission", "cod", "online", "team", "domain", "market"] as const;
const H2 = "text-[1.8rem] font-bold text-codiq-text sm:text-[2.5rem]";

export function ProblemSolution() {
  return (
    <section
      data-testid="home-problems"
      className="mx-auto max-w-5xl px-5 pb-20 pt-4 lg:pb-28 lg:pt-8"
    >
      <Reveal className="mx-auto max-w-2xl text-center">
        <h2 className={H2}>{t("home.problems.title")}</h2>
        <p className="mt-4 text-[15px] leading-8 text-codiq-text-secondary">
          {t("home.problems.intro")}
        </p>
      </Reveal>
      <div className="mt-10 grid gap-4">
        {PROBLEMS.map((n, index) => (
          <Reveal key={n} delay={index * 80}>
            <Card
              look="lg line"
              className="grid items-center gap-3 sm:grid-cols-[1fr_auto_1fr] sm:gap-5"
            >
              <p className="text-[14px] leading-7 text-codiq-text-secondary">
                <span className="mb-1 block text-[11px] font-bold text-codiq-text-muted">
                  {t("home.problems.problem")}
                </span>
                {t(`home.problems.${n}.problem`)}
              </p>
              <ArrowLeft aria-hidden className="hidden h-5 w-5 text-codiq-accent sm:block" />
              <p className="text-[14px] font-semibold leading-7 text-codiq-text">
                <span className="mb-1 block text-[11px] font-bold text-codiq-accent">
                  {t("home.problems.solution")}
                </span>
                {t(`home.problems.${n}.solution`)}
              </p>
            </Card>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function LiveNumbers({ stores, orders }: { stores: number | null; orders: number | null }) {
  const shown = [
    [stores, t("home.voices.stores")],
    [orders, t("home.voices.orders")],
  ].filter((pair): pair is [number, string] => pair[0] !== null);
  if (!shown.length) return null;
  return (
    <div data-testid="home-live-numbers" className="text-center">
      <p className="text-sm font-bold text-codiq-text-muted">{t("home.voices.numbersTitle")}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-10">
        {shown.map(([value, label]) => (
          <p key={label}>
            <span className="block text-[2.4rem] font-bold tabular-nums text-codiq-text">
              {numberFormat.format(value)}
            </span>
            <span className="text-sm text-codiq-text-secondary">{label}</span>
          </p>
        ))}
      </div>
    </div>
  );
}

/** Nothing at all until there is something real to show. */
export function MerchantVoices() {
  const landing = useLanding();
  if (!landing) return null;
  const { stores, deliveredOrders } = landing.numbers;
  if (!landing.testimonials.length && stores === null && deliveredOrders === null) return null;
  return (
    <section className="mx-auto max-w-6xl space-y-12 px-5 pt-20 lg:pt-28">
      <LiveNumbers stores={stores} orders={deliveredOrders} />
      {landing.testimonials.length ? (
        <div data-testid="home-testimonials">
          <h2 className={`${H2} text-center`}>{t("home.voices.title")}</h2>
          <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {landing.testimonials.map((row, index) => (
              <Reveal key={row.id} delay={(index % 3) * 80}>
                <figure className="h-full rounded-[22px] border border-codiq-border bg-codiq-surface p-6">
                  <Quote aria-hidden className="h-5 w-5 text-codiq-accent" />
                  <blockquote className="mt-3 text-[14px] leading-7 text-codiq-text">
                    {row.quote}
                  </blockquote>
                  <figcaption className="mt-4 text-xs font-bold text-codiq-text-secondary">
                    {row.authorName} · {row.storeName}
                  </figcaption>
                </figure>
              </Reveal>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}

/** What he pays, in the words and the numbers of today's plans (ق-501). */
function answerOf(key: (typeof FAQ)[number], offer: Offer) {
  const said = {
    card: offerText(offer, "trial", "after"),
    commission: offerText(offer, "commission") || t("home.faq.commission.onPlan"),
  };
  const answer = t(`home.faq.${key}.a`);
  return key in said ? answer.replace("{offer}", said[key as keyof typeof said]).trim() : answer;
}

export function LandingFaq({ offer }: { offer: Offer }) {
  return (
    <section data-testid="home-faq" className="mx-auto max-w-3xl px-5 pt-20 lg:pt-28">
      <h2 className={`${H2} text-center`}>{t("home.faq.title")}</h2>
      <div className="mt-10 divide-y divide-codiq-border rounded-[22px] border border-codiq-border bg-codiq-surface">
        {FAQ.map((key) => (
          <details key={key} className="group px-5 py-4">
            <summary className="cursor-pointer list-none text-[15px] font-bold text-codiq-text marker:hidden">
              {t(`home.faq.${key}.q`)}
            </summary>
            <p className="mt-3 text-[14px] leading-7 text-codiq-text-secondary">
              {answerOf(key, offer)}
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}
