/**
 * ق-519 (ق-448) — «ادخل إلى طلباتك»: by his number or his email, with a code or his password.
 * While nothing sends codes, the number and its password are the whole page.
 */
import "@/i18n/for-store-sign-in"; // first: its words
import { Link } from "wouter";
import { useStorefront } from "@/components/StorefrontProvider";
import { LoadingState } from "@/components/StorefrontStates";
import { Form, Problem, SignInField, SubmitButton } from "@/components/sign-in-parts";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";
import { CodeScreen } from "./CodeScreen";
import { useSignIn, type SignInState } from "./use-sign-in";

const WAYS = ["phone", "email"] as const;
const LINK = "text-sm font-bold text-codiq-accent hover:underline";

function PhoneOrEmail({ state }: { state: SignInState }) {
  return (
    <div
      role="group"
      aria-label={t("signIn.by")}
      className="grid grid-cols-2 gap-1 rounded-2xl bg-codiq-neutral-soft p-1"
    >
      {WAYS.map((by) => (
        <Button
          key={by}
          type="button"
          variant={state.by === by ? "default" : "ghost"}
          aria-pressed={state.by === by}
          data-testid={`sign-in-by-${by}`}
          onClick={() => state.setBy(by)}
        >
          {t(`signIn.by.${by}`)}
        </Button>
      ))}
    </div>
  );
}

function Password({ state, forgotHref }: { state: SignInState; forgotHref: string }) {
  const byCode = state.ways?.[state.by];
  return (
    <>
      <SignInField
        label={t("signIn.password")}
        value={state.password}
        onChange={state.setPassword}
        kind="password"
        testId="sign-in-password"
      />
      {byCode ? (
        <Button
          type="button"
          variant="text"
          data-testid="customer-forgot-password"
          disabled={state.busy || !state.to}
          onClick={() => void state.send("whatsapp", "forgot")}
        >
          {t("signIn.forgot")}
        </Button>
      ) : (
        <Link href={forgotHref} data-testid="customer-forgot-password" className={LINK}>
          {t("signIn.forgot")}
        </Link>
      )}
    </>
  );
}

type Hrefs = { registerHref: string; forgotHref: string };

function SignInForm({ state, ...hrefs }: Hrefs & { state: SignInState }) {
  const { config } = useStorefront();
  const { by, byCode, to, password, busy } = state;
  const submit = () => (byCode ? state.send("whatsapp", "code") : state.withPassword());
  return (
    <Form onSubmit={() => void submit()}>
      <h1 className="text-2xl font-black text-codiq-text">{t("signIn.title")}</h1>
      {state.ways?.email ? <PhoneOrEmail state={state} /> : null}
      <SignInField
        key={by}
        label={t(`signIn.field.${by}`)}
        value={state.typed[by]}
        onChange={state.type}
        kind={by === "phone" ? "tel" : "email"}
        testId={`sign-in-${by}`}
      />
      {byCode ? null : <Password state={state} forgotHref={hrefs.forgotHref} />}
      <Problem text={state.failure} testId="sign-in-error" />
      <SubmitButton
        busy={busy}
        ready={to.length > 0 && (byCode || password.length > 0)}
        testId="sign-in-submit"
      >
        {t(byCode ? "signIn.sendCode" : "signIn.enter")}
      </SubmitButton>
      {state.ways?.[by] ? (
        <Button
          size="lg"
          type="button"
          variant="outline"
          className="w-full"
          data-testid="sign-in-other-way"
          onClick={() => state.setUsesPassword(byCode)}
        >
          {t(byCode ? "signIn.withPassword" : "signIn.withCode")}
        </Button>
      ) : null}
      {state.ways?.[by] && config?.guestCheckout ? (
        <p className="text-xs text-codiq-text-muted">{t("signIn.noAccountNeeded")}</p>
      ) : null}
      <p className="text-center text-sm text-codiq-text-muted">
        {t("signIn.new")}{" "}
        <Link href={hrefs.registerHref} className={LINK}>
          {t("signIn.register")}
        </Link>
      </p>
    </Form>
  );
}

export function SignIn({ onDone, ...hrefs }: Hrefs & { onDone: () => void }) {
  const state = useSignIn(onDone);
  if (!state.ways) return <LoadingState />;
  return (
    <Card as="section" look="xl" className="mx-auto max-w-md" data-testid="store-sign-in">
      {state.screen === "form" ? (
        <SignInForm state={state} {...hrefs} />
      ) : (
        <CodeScreen state={state} />
      )}
    </Card>
  );
}
