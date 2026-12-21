/**
 * ق-322 — «إشعارات على هذا الهاتف»: one switch, and «والعروض أيضاً» left off until he ticks it.
 * Shown only when the server has push on and this browser can take it; nothing is asked of the
 * browser until he presses the switch.
 */
import { useEffect, useMemo, useState } from "react";
import { BellRing } from "lucide-react";
import { t } from "@/i18n";
import {
  PushDeniedError,
  pushKey,
  readPush,
  turnPushOff,
  turnPushOn,
  type PushPlace,
  type PushState,
} from "@/lib/push";
import { storefrontRequest } from "@/lib/storefront-request";

const TONES = {
  market: {
    card: "rounded-[26px] bg-codiq-surface p-4 shadow-sm",
    title: "text-codiq-text",
    icon: "text-codiq-accent",
    muted: "text-codiq-text-muted",
    button: "bg-codiq-accent text-codiq-surface",
  },
  store: {
    card: "rounded-[22px] bg-[var(--storefront-surface)] p-4 shadow-sm",
    title: "text-[var(--storefront-text)]",
    icon: "text-[var(--storefront-accent)]",
    muted: "text-[var(--storefront-muted)]",
    button: "bg-[var(--storefront-accent)] text-codiq-on-fill",
  },
} as const;

function usePush(place: PushPlace) {
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    pushKey()
      .then(async (key) => {
        if (!key) return;
        const now = await readPush(place);
        if (!live) return;
        setPublicKey(key);
        setState(now);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [place]);
  async function change(next: () => Promise<PushState>, done: string) {
    setBusy(true);
    setMessage(null);
    try {
      setState(await next());
      setMessage(done);
    } catch (error) {
      setMessage(t(error instanceof PushDeniedError ? "push.denied" : "push.failed"));
    } finally {
      setBusy(false);
    }
  }
  const on = (marketing: boolean) =>
    publicKey && change(() => turnPushOn(place, publicKey, marketing), t("push.onNow"));
  const off = () => change(() => turnPushOff(place), t("push.offNow"));
  return { ready: Boolean(publicKey && state), state, busy, message, on, off };
}

export function PushCard({ place, tone }: { place: PushPlace; tone: keyof typeof TONES }) {
  const { ready, state, busy, message, on, off } = usePush(place);
  const [marketing, setMarketing] = useState(false);
  useEffect(() => setMarketing(state?.marketing ?? false), [state]);
  if (!ready || !state) return null;
  const look = TONES[tone];
  return (
    <section className={look.card} data-testid="push-card">
      <p className={`flex items-center gap-2 font-bold ${look.title}`}>
        <BellRing className={`h-4 w-4 ${look.icon}`} />
        {t("push.title")}
      </p>
      <p className={`mt-1 text-xs ${look.muted}`}>{t("push.hint")}</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => void (state.subscribed ? off() : on(marketing))}
          className={`rounded-xl px-4 py-2 text-sm font-bold disabled:opacity-50 ${look.button}`}
          data-testid="push-switch"
        >
          {t(state.subscribed ? "push.off" : "push.on")}
        </button>
        <label className={`flex items-center gap-2 text-sm ${look.title}`}>
          <input
            type="checkbox"
            checked={marketing}
            disabled={busy}
            onChange={(event) => {
              setMarketing(event.target.checked);
              if (state.subscribed) void on(event.target.checked);
            }}
            data-testid="push-marketing"
          />
          {t("push.marketing")}
        </label>
      </div>
      {message ? (
        <p role="status" className={`mt-2 text-xs ${look.title}`} data-testid="push-message">
          {message}
        </p>
      ) : null}
    </section>
  );
}

/** One store's app: the worker is scoped to /store/<slug>/ and the customer is that store's. */
export function StorePushCard({ slug }: { slug: string }) {
  const place = useMemo<PushPlace>(() => {
    const path = `/store/${encodeURIComponent(slug)}/`;
    return { scope: path, api: `/api${path}push/subscription`, call: storefrontRequest };
  }, [slug]);
  return <PushCard place={place} tone="store" />;
}
