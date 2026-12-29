/** ق-322, ق-566 — one place's phone notifications on this browser: read, turned on, turned off. */
import { useEffect, useState } from "react";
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

/** `ready` once the server has push on and this browser can take it. */
export function usePush(place: PushPlace) {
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
