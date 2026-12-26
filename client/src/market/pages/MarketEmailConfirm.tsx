/** «أكّد بريدك»: the banner while the address is unconfirmed, and the page the link opens. */
import { useEffect, useState } from "react";
import { Link } from "wouter";
import { CircleCheck, MailCheck } from "lucide-react";
import { accountCall, loadShopper, useShopper } from "../market-shopper";
import { Problem, SubmitButton, Form } from "@/components/sign-in-parts";
import { Card } from "@/components/ui/card";
import { Button, buttonLook } from "@/components/ui/button";

/** Shown wherever buying is near, until the link is opened. */
export function EmailConfirmBanner() {
  const { shopper } = useShopper();
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [failure, setFailure] = useState<string | null>(null);
  if (!shopper?.email || shopper.emailVerified || shopper.codesByPhone) return null;
  const resend = async () => {
    setState("busy");
    setFailure(null);
    try {
      await accountCall("/api/market/me/confirm-email/resend", { method: "POST" });
      setState("sent");
    } catch (error) {
      setFailure((error as Error).message);
      setState("idle");
    }
  };
  return (
    <section
      className="space-y-2 rounded-[22px] bg-codiq-accent-soft p-4"
      data-testid="market-email-confirm-banner"
    >
      <p className="flex items-center gap-2 text-sm font-black text-codiq-text">
        <MailCheck className="h-4 w-4" /> أكّد بريدك قبل أول طلب
      </p>
      <p className="text-xs text-codiq-text-secondary">
        أرسلنا رابط التأكيد إلى{" "}
        <span dir="ltr" className="font-bold">
          {shopper.email}
        </span>
        . افتحه من بريدك، ثم عد إلى هنا.
      </p>
      <Problem text={failure} />
      <Button
        variant="text"
        type="button"
        onClick={() => void resend()}
        disabled={state !== "idle"}
        data-testid="market-email-confirm-resend"
      >
        {state === "sent" ? "أُرسل رابط جديد" : "أعد إرسال الرابط"}
      </Button>
    </section>
  );
}

function Confirmed() {
  return (
    <>
      <CircleCheck className="mx-auto h-10 w-10 text-codiq-accent" />
      <p className="text-base font-black text-codiq-text" data-testid="market-confirm-email-done">
        تمّ تأكيد بريدك — تستطيع الشراء الآن.
      </p>
      <Link href="/account" className={buttonLook({ size: "lg", className: "w-full" })}>
        إلى حسابي
      </Link>
    </>
  );
}

function DeadLink({ failure }: { failure: string | null }) {
  return (
    <>
      <Problem text={failure ?? "رابط التأكيد ناقص — افتحه كما وصلك في البريد."} />
      <Link href="/account" className={buttonLook({ variant: "text" })}>
        اطلب رابطاً جديداً من صفحة حسابك
      </Link>
    </>
  );
}

/**
 * The link from the mail. Confirmed by a press, not on load: a mail scanner that opens links must
 * not confirm an address on the shopper's behalf.
 */
export function MarketConfirmEmailPage() {
  const [token, setToken] = useState<string | null>(null);
  const [state, setState] = useState<"ready" | "busy" | "done" | "dead">("ready");
  const [failure, setFailure] = useState<string | null>(null);
  useEffect(() => {
    const fromQuery = new URLSearchParams(window.location.search).get("token");
    if (!fromQuery) setState("dead");
    setToken(fromQuery);
  }, []);
  const confirm = async () => {
    if (!token) return;
    setState("busy");
    try {
      await accountCall("/api/market/auth/confirm-email", {
        method: "POST",
        body: JSON.stringify({ token }),
      });
      setState("done");
      void loadShopper();
    } catch (error) {
      setFailure((error as Error).message);
      setState("dead");
    }
  };
  return (
    <Card
      as="section"
      look="lg soft"
      className="space-y-4 text-center"
      data-testid="market-confirm-email"
    >
      {state === "done" ? <Confirmed /> : null}
      {state === "dead" ? <DeadLink failure={failure} /> : null}
      {state === "ready" || state === "busy" ? (
        <Form onSubmit={() => void confirm()}>
          <MailCheck className="mx-auto h-10 w-10 text-codiq-accent" />
          <p className="text-base font-black text-codiq-text">تأكيد البريد الإلكترونيّ</p>
          <SubmitButton busy={state === "busy"} ready testId="market-confirm-email-submit">
            أكّد بريدي
          </SubmitButton>
        </Form>
      ) : null}
    </Card>
  );
}
