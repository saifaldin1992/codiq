/**
 * ق-519 — what the sign-in page knows: his number or his email, a code or a password, and the
 * screen that waits for the code. «نسيت كلمة المرور» is the code with a new password beside it.
 */
import { useEffect, useState } from "react";
import { useStorefront } from "@/components/StorefrontProvider";
import { useSubmit } from "@/components/sign-in-parts";
import { useCountdown } from "@/hooks/useCountdown";
import { t } from "@/i18n";
import { signInApi, type By, type Channel } from "@/lib/customer-sign-in";
import { StorefrontApiError, type Cart } from "@/lib/storefront-api";

type Ways = Record<By, boolean>;
/** `code`: waiting for it. `forgot`: the same, and he chooses a new password with it. */
type Screen = "form" | "code" | "forgot";

/** The ways a code can be sent; `null` until known. Not known is «none»: the password stays. */
function useWays(slug: string) {
  const [ways, setWays] = useState<Ways | null>(null);
  useEffect(() => {
    let live = true;
    signInApi
      .ways(slug)
      .then(({ codes }) => codes)
      .catch(() => ({ phone: false, email: false }))
      .then((codes) => live && setWays(codes));
    return () => {
      live = false;
    };
  }, [slug]);
  return ways;
}

const byCodeOnly = (error: unknown) =>
  error instanceof StorefrontApiError &&
  error.code === "EMAIL_NOT_CONFIRMED" &&
  error.details?.byCode === true;

export function useSignIn(onDone: () => void) {
  const { slug, setCart, setNotice, refreshAll } = useStorefront();
  const ways = useWays(slug);
  const [by, setBy] = useState<By>("phone");
  const [typed, setTyped] = useState({ phone: "", email: "" });
  const [password, setPassword] = useState("");
  const [usesPassword, setUsesPassword] = useState(false);
  const [screen, setScreen] = useState<Screen>("form");
  const [wait, setWait] = useCountdown();
  const { busy, failure, run } = useSubmit();
  const to = typed[by].trim();

  async function done({ cart, passwordEnded }: { cart: Cart; passwordEnded?: boolean }) {
    setCart(cart);
    await refreshAll();
    setNotice(t(passwordEnded ? "signIn.passwordEnded" : "signIn.done"));
    onDone();
  }
  async function ask(channel: Channel, next: Screen) {
    const { resendAfterSeconds } = await signInApi.sendCode(slug, by, to, channel);
    setWait(resendAfterSeconds);
    setScreen(next);
  }
  return {
    ...{ ways, by, to, typed, password, screen, wait, busy, failure },
    byCode: Boolean(ways?.[by]) && !usesPassword,
    setPassword,
    setUsesPassword,
    setBy,
    type: (value: string) => setTyped({ ...typed, [by]: value }),
    back: () => run(async () => setScreen("form")),
    send: (channel: Channel, next: Screen) => run(() => ask(channel, next)),
    enter: (code: string, newPassword: string) =>
      run(async () => {
        const known = usesPassword && password ? { password } : {};
        const chosen = screen === "forgot" ? { newPassword } : known;
        await done(await signInApi.enter(slug, by, to, { code, ...chosen }));
      }),
    withPassword: () =>
      run(async () => {
        try {
          await done(await signInApi.password(slug, by, to, password));
        } catch (error) {
          // Right, and by an address no code has confirmed yet: the code follows.
          if (!byCodeOnly(error)) throw error;
          await ask("whatsapp", "code");
        }
      }),
  };
}
export type SignInState = ReturnType<typeof useSignIn>;
