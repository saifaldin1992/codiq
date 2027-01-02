/**
 * ق-566 — a new order on the merchant's own phone. The worker's scope is a path with no page
 * under it, so the till keeps «/» with its own worker on /merchant/stores/<slug>/till.
 */
import { useEffect } from "react";
import { dashboardApi } from "./dashboard-api";
import { keepPush, silenceHere, turnPushOff, type PushPlace } from "./push";
import { useWebManifest } from "./web-manifest";

export const MERCHANT_PUSH: PushPlace = {
  scope: "/merchant/push/",
  api: "/api/merchant/push/subscription",
  call: (url, init) => dashboardApi(url, init),
};

/** The dashboard as an app on the home screen, and a phone that said yes stays said. */
export function useMerchantApp(signedIn: boolean) {
  useWebManifest("/merchant.webmanifest");
  useEffect(() => {
    if (signedIn) void keepPush(MERCHANT_PUSH).catch(() => undefined);
  }, [signedIn]);
}

/**
 * Before signing out: this phone stops hearing about his orders, with his session over too
 * (ق-568). It never holds him back.
 */
export const forgetThisPhone = () =>
  turnPushOff(MERCHANT_PUSH)
    .catch(() => silenceHere(MERCHANT_PUSH))
    .catch(() => undefined);

/** iPhone and iPad take notifications only for a site on the home screen; an iPad says «Mac». */
export function needsHomeScreen() {
  const { userAgent, maxTouchPoints } = navigator;
  const apple =
    /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  return apple && !window.matchMedia("(display-mode: standalone)").matches;
}
