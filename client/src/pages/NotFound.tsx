/**
 * The platform's «page not found». ق-372: it was in English on Tailwind's own palette, the one
 * page a lost visitor meets first; now Arabic from the catalogue, on the theme's roles, in the
 * same shape as the market's own (`market/pages/MarketNotFoundPage.tsx`).
 */
import { Link } from "wouter";
import { Compass, Home } from "lucide-react";
import { t } from "@/i18n";
import { IconTile } from "@/components/ui/icon-tile";
import { Card } from "@/components/ui/card";
import { buttonLook } from "@/components/ui/button";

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
      <Card look="xl" className="w-full max-w-md text-center">
        <IconTile icon={Compass} size="lg" className="mx-auto" />
        <p className="mt-5 font-display text-4xl font-extrabold tabular-nums text-codiq-text">
          404
        </p>
        <h1 className="mt-2 text-xl font-bold text-codiq-text">{t(words.title)}</h1>
        <p className="mt-3 text-sm leading-7 text-codiq-text-muted">{t(words.body)}</p>
        <Link href="/" className={buttonLook({ className: "mt-6" })}>
          <Home className="h-4 w-4" aria-hidden="true" />
          {t("notFound.home")}
        </Link>
      </Card>
    </main>
  );
}
