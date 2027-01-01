/**
 * ق-226 — nothing of the merchant's dashboard is drawn before the server says who is signed in.
 *
 * 401: nobody is; 403: somebody else is, or this merchant is suspended (ق-225): he signs in as a
 * merchant, and one who came for an order lands on it afterwards. `mustChangePassword` (ق-218) is
 * no refusal: he owes the one screen that lets him continue. An address of another store of his
 * (a new order's notification, ق-566) moves his session to that store first.
 *
 * Asked once each time the dashboard is opened: a session that dies mid-visit is caught by the
 * next screen's own 401, not by polling.
 */
import { useEffect, useState } from "react";
import { signInFor } from "@/lib/merchant-landing";
import { optional, exchange } from "@/lib/net";

const SECURITY = "/account/security";
type Session = { store: { slug: string } | null; mustChangePassword?: boolean };

/** True once his session stands in the store the address names, and it did not before. */
async function movedTo(slug: string | undefined, session: Session | null) {
  if (!slug || !session?.store || session.store.slug === slug) return false;
  // not one of his, or offline: null, and the screens say so in place
  const answer = await optional<Session>("/api/merchant/stores/switch", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ storeSlug: slug }),
  });
  return answer?.store?.slug === slug;
}

export function useMerchantGate(location: string, navigate: (path: string) => void) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      // offline: null — the screens' own calls will say so in place
      const answer = await exchange<Session | null>("/api/merchant/session", {
        background: true,
      }).catch(() => null);
      if (cancelled) return;
      if (answer?.status === 401 || answer?.status === 403) return navigate(signInFor(location));
      const session = answer?.ok ? answer.payload : null;
      const slug = location.match(/^\/merchant\/stores\/([^/]+)\/dashboard/)?.[1];
      // what this page asked beside the gate was asked for the other store: from the start again
      if (await movedTo(slug, session)) return window.location.reload();
      if (cancelled) return;
      if (session?.mustChangePassword && !location.endsWith(`/dashboard${SECURITY}`))
        return navigate(`${slug ? `/merchant/stores/${slug}` : "/merchant"}/dashboard${SECURITY}`);
      setOpen(true);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opening, as above
  }, []);
  return open;
}
