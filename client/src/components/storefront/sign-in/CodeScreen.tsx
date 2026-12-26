/** «اكتب الرمز»: the page does not say whether the number or the address is known here. */
import { useState } from "react";
import { CodeField, sixDigits } from "@/components/code-field";
import { Form, Problem, SignInField, SubmitButton } from "@/components/sign-in-parts";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import type { Channel } from "@/lib/customer-sign-in";
import { num } from "@/lib/locale";
import type { SignInState } from "./use-sign-in";

const CHANNELS: Channel[] = ["whatsapp", "sms"];

/** Another code, after its wait: by either way to his number, or to the same address. */
function Again({ state }: { state: SignInState }) {
  const { by, busy, wait, screen, send } = state;
  if (wait > 0)
    return (
      <p className="text-center text-xs text-codiq-text-muted">
        {t("phoneCode.wait", { seconds: num(wait) })}
      </p>
    );
  return (
    <div className="space-y-2">
      <p className="text-center text-xs text-codiq-text-muted">{t("phoneCode.again")}</p>
      {(by === "phone" ? CHANNELS : CHANNELS.slice(0, 1)).map((channel) => (
        <Button
          key={channel}
          size="lg"
          type="button"
          variant="outline"
          className="w-full"
          data-testid={`sign-in-again-${channel}`}
          disabled={busy}
          onClick={() => void send(channel, screen)}
        >
          {t(by === "phone" ? `phoneCode.send.${channel}` : "signIn.code.byEmail")}
        </Button>
      ))}
    </div>
  );
}

export function CodeScreen({ state }: { state: SignInState }) {
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const { by, to, screen, busy, failure } = state;
  const forgot = screen === "forgot";
  return (
    <Form onSubmit={() => void state.enter(code, password)}>
      <h1 className="text-2xl font-black text-codiq-text">{t("signIn.code.title")}</h1>
      <p className="text-sm leading-6 text-codiq-text-secondary">
        {t(`signIn.code.${by}`)}{" "}
        <bdi dir="ltr" className="font-bold">
          {to}
        </bdi>{" "}
        <Button type="button" variant="text" size="sm" onClick={() => void state.back()}>
          {t("signIn.code.change")}
        </Button>
      </p>
      <CodeField
        label={t("signIn.code.digits")}
        value={code}
        onChange={setCode}
        testId="sign-in-code"
      />
      {forgot ? (
        <SignInField
          label={t("signIn.code.newPassword")}
          value={password}
          onChange={setPassword}
          kind="new-password"
          testId="sign-in-new-password"
        />
      ) : null}
      <Problem text={failure} testId="sign-in-error" />
      <SubmitButton
        busy={busy}
        ready={sixDigits(code) && (!forgot || password.length > 0)}
        testId="sign-in-enter"
      >
        {t("signIn.enter")}
      </SubmitButton>
      <Again state={state} />
      {by === "email" ? (
        <p className="text-center text-xs text-codiq-text-muted">{t("signIn.code.noEmail")}</p>
      ) : null}
    </Form>
  );
}
