/**
 * ق-505 — «خصوصيتك وحذف بياناتك»: what the store keeps about a shopper and why, and how he has
 * it deleted. Signed in, he deletes it himself at once; with no account he asks by an order's
 * number and its phone, and the store answers. A wrong pair is one neutral sentence.
 */
import { useState, type FormEvent } from "react";
import { Link } from "wouter";
import { ShieldCheck } from "lucide-react";
import { useStorefront } from "@/components/StorefrontProvider";
import { DeleteStoreAccount } from "@/components/storefront/DeleteStoreAccount";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { arStorePrivacy as words } from "@/i18n/ar-store-privacy";
import { legalPath } from "@/lib/legal-pages";
import { askErasure } from "@/lib/order-lookup-api";
import { errorMessage, StorefrontApiError } from "@/lib/storefront-api";

const card = "rounded-[22px] bg-[var(--storefront-surface)] p-5 shadow-sm";
const muted = "text-sm leading-7 text-[var(--storefront-muted)]";
const accent = "bg-[var(--storefront-accent)] hover:bg-[var(--storefront-accent-hover)]";
const KEPT = [words.contact, words.address, words.location, words.orders];

export default function StorefrontPrivacyPage() {
  const { slug, config, customer } = useStorefront();
  const kept = [...KEPT, ...(config?.pixels?.ordersToMeta ? [words.ads] : []), words.never];
  return (
    <section className="mx-auto max-w-2xl space-y-4" data-testid="store-privacy">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-black text-[var(--storefront-text)]">
          <ShieldCheck className="h-6 w-6" /> {words.title}
        </h1>
        <p className={`mt-2 ${muted}`}>{words.lead.replace("{store}", config?.name ?? slug)}</p>
      </header>
      <div className={card}>
        <h2 className="font-black text-[var(--storefront-text)]">{words.keeps}</h2>
        <ul className={`mt-2 list-disc space-y-1 pr-5 ${muted}`}>
          {kept.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <Link
          href={legalPath("privacy")}
          className="mt-3 inline-block text-sm font-bold text-[var(--storefront-accent)]"
        >
          {words.policy}
        </Link>
      </div>
      {customer ? <DeleteStoreAccount /> : <AskErasure slug={slug} />}
    </section>
  );
}

function useAsk(slug: string) {
  const [orderNumber, setOrderNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!orderNumber.trim() || !phone.trim()) return setFailure(words.fill);
    setBusy(true);
    setFailure(null);
    try {
      await askErasure(slug, orderNumber.trim(), phone.trim());
      setSent(true);
    } catch (error) {
      const miss = error instanceof StorefrontApiError && error.status === 404;
      setFailure(miss ? words.miss : errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return { orderNumber, setOrderNumber, phone, setPhone, busy, sent, failure, submit };
}

/** The form he sent was taller than its answer: the page is brought back to it. */
const intoSight = (answer: HTMLElement | null) => answer?.scrollIntoView({ block: "center" });

function AskErasure({ slug }: { slug: string }) {
  const ask = useAsk(slug);
  const back = encodeURIComponent(`/store/${slug}/privacy`);
  if (ask.sent)
    return (
      <div ref={intoSight}>
        <Notice tone="success" testId="erasure-sent">
          {words.sent}
        </Notice>
      </div>
    );
  return (
    <form className={`${card} space-y-4`} onSubmit={(event) => void ask.submit(event)} noValidate>
      <div>
        <h2 className="font-black text-[var(--storefront-text)]">{words.ask}</h2>
        <p className={`mt-1 ${muted}`}>{words.askHint}</p>
      </div>
      <Notice tone="danger">{ask.failure}</Notice>
      <label className="block space-y-1.5 text-sm font-bold">
        {words.order}
        <Input
          data-testid="erasure-order"
          value={ask.orderNumber}
          onChange={(event) => ask.setOrderNumber(event.target.value)}
          className="h-12 rounded-xl"
        />
      </label>
      <label className="block space-y-1.5 text-sm font-bold">
        {words.phone}
        <Input
          data-testid="erasure-phone"
          inputMode="tel"
          autoComplete="tel"
          value={ask.phone}
          onChange={(event) => ask.setPhone(event.target.value)}
          className="h-12 rounded-xl text-right"
          placeholder="07XXXXXXXXX"
        />
      </label>
      <Button
        type="submit"
        disabled={ask.busy}
        data-testid="erasure-send"
        className={`h-12 w-full font-black ${accent}`}
      >
        {ask.busy ? words.sending : words.send}
      </Button>
      <p className={muted}>
        {words.hasAccount}{" "}
        <Link
          href={`/store/${slug}/account/login?returnTo=${back}`}
          className="font-bold text-[var(--storefront-accent)]"
        >
          {words.signIn}
        </Link>
      </p>
    </form>
  );
}
