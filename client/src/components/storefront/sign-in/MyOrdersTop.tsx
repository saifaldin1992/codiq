/**
 * ق-519 — the top of «طلباتك» once he is in: his name and the way out, his points in this store,
 * the address he has not confirmed, and a password if he wants one.
 */
import "@/i18n/for-store-sign-in"; // first: its words
import { useEffect, useState } from "react";
import { CodeField, sixDigits } from "@/components/code-field";
import { GuestPasswordCard } from "@/components/GuestPasswordCard";
import { useLeaveStore, useStorefront } from "@/components/StorefrontProvider";
import { Form, Problem, SubmitButton, useSubmit } from "@/components/sign-in-parts";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";
import { signInApi } from "@/lib/customer-sign-in";
import { num } from "@/lib/locale";
import { storefrontApi, type Customer } from "@/lib/storefront-api";

function Points({ slug }: { slug: string }) {
  const [points, setPoints] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    // Points are beside his orders, not in their way: unread, their line is not drawn.
    storefrontApi
      .loyalty(slug)
      .then((his) => live && setPoints(his.enabled || his.balance > 0 ? his.balance : null))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [slug]);
  if (points === null) return null;
  return (
    <Card className="flex items-center justify-between gap-3" data-testid="my-points">
      <span className="text-sm text-codiq-text-secondary">{t("myOrders.points")}</span>
      <strong className="text-codiq-text">{t("myOrders.count", { count: num(points) })}</strong>
    </Card>
  );
}

/** Drawn while his address is on his row and no code has confirmed it. */
function ConfirmEmail({ slug }: { slug: string }) {
  const { setNotice } = useStorefront();
  const [email, setEmail] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    signInApi
      .myEmail(slug)
      .then((his) => live && setEmail(his.canSend && !his.confirmed ? his.email : null))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [slug]);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const { busy, failure, run } = useSubmit();
  const send = () =>
    run(async () => {
      await signInApi.codeToMyEmail(slug);
      setSent(true);
    });
  const confirm = () =>
    run(async () => {
      await signInApi.confirmMyEmail(slug, code);
      setEmail(null);
      setNotice(t("myOrders.email.done"));
    });
  if (!email) return null;
  return (
    <Card data-testid="confirm-email">
      <Form onSubmit={() => void (sent ? confirm() : send())}>
        <p className="text-sm leading-6 text-codiq-text-secondary">
          {t(sent ? "myOrders.email.sent" : "myOrders.email", { email })}
        </p>
        {sent ? (
          <CodeField
            label={t("signIn.code.digits")}
            value={code}
            onChange={setCode}
            testId="confirm-email-code"
          />
        ) : null}
        <Problem text={failure} testId="confirm-email-error" />
        <SubmitButton busy={busy} ready={!sent || sixDigits(code)} testId="confirm-email-go">
          {t(sent ? "myOrders.email.confirm" : "myOrders.email.send")}
        </SubmitButton>
      </Form>
    </Card>
  );
}

export function MyOrdersTop({ customer }: { customer: Customer }) {
  const { slug } = useStorefront();
  const leave = useLeaveStore();
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-black text-codiq-text">
          {t("myOrders.hello", { name: customer.fullName.trim().split(/\s+/)[0] ?? "" })}
        </h1>
        <Button variant="text" data-testid="my-orders-leave" onClick={() => void leave()}>
          {t("myOrders.leave")}
        </Button>
      </div>
      <Points slug={slug} />
      <ConfirmEmail slug={slug} />
    </>
  );
}

export function SetPassword({ customer }: { customer: Customer }) {
  const [open, setOpen] = useState(false);
  if (!customer.isGuest) return null;
  if (open) return <GuestPasswordCard />;
  return (
    <Button
      size="lg"
      variant="outline"
      className="w-full"
      data-testid="my-orders-set-password"
      onClick={() => setOpen(true)}
    >
      {t("myOrders.setPassword")}
    </Button>
  );
}
