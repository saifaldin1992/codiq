/**
 * Ideas study ح-5 — the consent bar. Shown only on a store whose merchant turned ad pixels on,
 * and only until the shopper answers; until then no pixel script is loaded. Both answers are one
 * tap and weigh the same: declining is as easy as accepting.
 */
import { Cookie } from "lucide-react";
import { Button } from "@/components/ui/button";
import { arCookieConsent as t } from "@/i18n/ar-cookie-consent";
import type { PixelConsent } from "@/lib/pixel-consent";

export default function CookieConsent(props: {
  /** This store tells Meta of its orders, so he is told that too (ق-570). */
  orders: boolean;
  onAnswer: (answer: PixelConsent) => void;
}) {
  const { orders, onAnswer } = props;
  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby="cookie-consent-title"
      data-testid="cookie-consent"
      className="fixed inset-x-0 bottom-16 z-40 px-4 md:bottom-4"
    >
      <div className="mx-auto max-w-2xl rounded-2xl border border-[var(--storefront-border)] bg-[var(--storefront-surface)] p-4 shadow-lg">
        <h2
          id="cookie-consent-title"
          className="flex items-center gap-2 text-sm font-black text-[var(--storefront-text)]"
        >
          <Cookie className="h-4 w-4" aria-hidden="true" />
          {t.title}
        </h2>
        <p className="mt-1.5 text-xs leading-6 text-[var(--storefront-muted)]">
          {orders ? `${t.body} ${t.orders}` : t.body}
        </p>
        <div className="mt-3 flex gap-2">
          <Button
            type="button"
            data-testid="cookie-consent-accept"
            onClick={() => onAnswer("granted")}
            className="flex-1 bg-[var(--storefront-accent)] font-bold hover:bg-[var(--storefront-accent-hover)]"
          >
            {t.accept}
          </Button>
          <Button
            type="button"
            variant="outline"
            data-testid="cookie-consent-decline"
            onClick={() => onAnswer("denied")}
            className="flex-1 font-bold"
          >
            {t.decline}
          </Button>
        </div>
      </div>
    </div>
  );
}
