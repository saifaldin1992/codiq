/**
 * The platform's «page not found». ق-372: it was in English on Tailwind's own palette, the one
 * page a lost visitor meets first; now Arabic from the catalogue, on the theme's roles, in the
 * same shape as the market's own (`market/pages/MarketNotFoundPage.tsx`).
 */
import { Link } from "wouter";
import { Compass, Home } from "lucide-react";
import { t } from "@/i18n";

const WORDS = {
  page: { title: "notFound.title", body: "notFound.body", testId: "not-found" },
  store: { title: "notFound.store", body: "notFound.storeBody", testId: "store-not-found" },
} as const;

export default function NotFound() {
  return <Missing words={WORDS.page} />;
}

/** ق-380 — a store link that leads nowhere: no shop to draw around it. */
export function StoreNotFound() {
  return <Missing words={WORDS.store} />;
}

function Missing({ words }: { words: (typeof WORDS)[keyof typeof WORDS] }) {
  return (
    <main
      data-testid={words.testId}
      className="grid min-h-screen place-items-center bg-codiq-canvas px-4 py-10"
    >
      <div className="w-full max-w-md rounded-[28px] border border-codiq-border bg-codiq-surface p-8 text-center shadow-sm">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-codiq-accent-soft text-codiq-accent-on-soft">
          <Compass className="h-7 w-7" aria-hidden="true" />
        </span>
        <p className="mt-5 text-4xl font-black tabular-nums text-codiq-text">404</p>
        <h1 className="mt-2 text-xl font-bold text-codiq-text">{t(words.title)}</h1>
        <p className="mt-3 text-sm leading-7 text-codiq-text-muted">{t(words.body)}</p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-codiq-accent px-5 py-2.5 text-sm font-bold text-codiq-on-fill hover:bg-codiq-accent-hover"
        >
          <Home className="h-4 w-4" aria-hidden="true" />
          {t("notFound.home")}
        </Link>
      </div>
    </main>
  );
}
