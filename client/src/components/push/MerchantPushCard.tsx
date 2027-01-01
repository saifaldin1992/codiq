/**
 * ق-566 — «إشعار الطلب الجديد»: the merchant's switch for the device he is holding. On an iPhone
 * that is still in the browser it is the steps to put Codiq on the home screen, since the phone
 * takes notifications only from there. Nothing is drawn while the server has push off.
 *
 * On his home it is a reminder (`reminder`): gone once he said yes here, or pressed «لاحقاً».
 */
import "@/i18n/for-merchant-push"; // first: its words
import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";
import { MERCHANT_PUSH, needsHomeScreen } from "@/lib/merchant-push";
import { pushSupported, serverPushKey } from "@/lib/push";
import { usePush } from "./use-push";

const LATER = "codiq.merchant.push.later";
const STEPS = ["merchantPush.step1", "merchantPush.step2", "merchantPush.step3"] as const;

export function MerchantPushCard({ reminder = false }: { reminder?: boolean }) {
  const push = usePush(MERCHANT_PUSH);
  const wait = useIphoneWait();
  const [asked] = useState(() => localStorage.getItem(LATER) === null);
  const [later, setLater] = useState(false);
  const on = push.state?.subscribed === true;
  if (reminder && (!asked || later || (on && !push.message))) return null;
  if (!push.ready && !wait) return null;
  const putOff = () => {
    localStorage.setItem(LATER, "1");
    setLater(true);
  };
  return (
    <Card as="section" data-testid="merchant-push">
      <h2 className="flex items-center gap-2 font-bold text-codiq-text">
        <BellRing className="h-4 w-4 text-codiq-accent" />
        {t("merchantPush.title")}
      </h2>
      <p className="mt-1 text-sm leading-6 text-codiq-text-muted">{t("merchantPush.hint")}</p>
      {wait === "steps" ? <HomeScreenSteps /> : null}
      {wait === "old" ? <p className="mt-3 text-sm">{t("merchantPush.oldPhone")}</p> : null}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {push.ready ? (
          <Button
            type="button"
            size="sm"
            disabled={push.busy}
            variant={on ? "outline" : "default"}
            onClick={() => void (on ? push.off() : push.on(false))}
            data-testid="merchant-push-switch"
          >
            {t(on ? "merchantPush.off" : "merchantPush.on")}
          </Button>
        ) : null}
        {reminder && !on ? (
          <Button type="button" size="sm" variant="ghost" onClick={putOff}>
            {t("merchantPush.later")}
          </Button>
        ) : null}
      </div>
      <p role="status" className="mt-2 text-xs font-bold text-codiq-text empty:hidden">
        {push.message}
      </p>
    </Card>
  );
}

/** Why an iPhone cannot say yes yet: it needs the home screen, or a newer system. */
function useIphoneWait() {
  const [wait, setWait] = useState<"steps" | "old" | null>(null);
  useEffect(() => {
    if (pushSupported()) return;
    const why = needsHomeScreen() ? "steps" : "standalone" in navigator ? "old" : null;
    if (why) void serverPushKey().then((key) => key && setWait(why));
  }, []);
  return wait;
}

function HomeScreenSteps() {
  return (
    <div className="mt-3 text-sm leading-7 text-codiq-text" data-testid="merchant-push-iphone">
      <p className="font-bold">{t("merchantPush.iphone")}</p>
      <ol className="list-decimal ps-5">
        {STEPS.map((step) => (
          <li key={step}>{t(step)}</li>
        ))}
      </ol>
    </div>
  );
}
