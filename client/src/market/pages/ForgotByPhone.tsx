/**
 * ق-518 — «نسيت كلمة المرور» by a code to the number: he asks for it, types it with a new password,
 * and is signed in. The page does not say whether the number has an account.
 */
import "@/i18n/for-market-recover"; // first: its words
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { useCountdown } from "@/hooks/useCountdown";
import { t } from "@/i18n";
import { num } from "@/lib/locale";
import { accountCall, setShopper, type Shopper } from "../market-shopper";
import { Form, Problem, SignInField, SubmitButton, useSubmit } from "./sign-in-parts";

type Channel = "whatsapp" | "sms";
type Props = { onDone?: (shopper: Shopper) => void; onBack: () => void; onEmail: () => void };
const CHANNELS: Channel[] = ["whatsapp", "sms"];
const posted = (body: object) => ({ method: "POST", body: JSON.stringify(body) });
const sixDigits = (code: string) => code.match(/[0-9\u0660-\u0669\u06f0-\u06f9]/g)?.length === 6;

function useRecovery(onDone: Props["onDone"]) {
  const [phone, setPhone] = useState("");
  const [asked, setAsked] = useState(false);
  const [wait, setWait] = useCountdown();
  const { busy, failure, run } = useSubmit();
  const send = (channel: Channel) =>
    run(async () => {
      const { resendAfterSeconds } = await accountCall<{ resendAfterSeconds: number }>(
        "/api/market/auth/recovery/code",
        posted({ phone, channel })
      );
      setWait(resendAfterSeconds);
      setAsked(true);
    });
  const save = (code: string, password: string) =>
    run(async () => {
      const { shopper } = await accountCall<{ shopper: Shopper }>(
        "/api/market/auth/recovery",
        posted({ phone, code, password })
      );
      setShopper(shopper);
      onDone?.(shopper);
    });
  return { phone, setPhone, asked, setAsked, wait, busy, failure, send, save };
}
type Recovery = ReturnType<typeof useRecovery>;

function SendButtons({ recovery, main }: { recovery: Recovery; main: boolean }) {
  const { busy, phone, send } = recovery;
  return CHANNELS.map((channel, index) => (
    <Button
      key={channel}
      size="lg"
      type="button"
      variant={main && index === 0 ? "default" : "outline"}
      className="w-full"
      data-testid={`market-recover-send-${channel}`}
      disabled={busy || phone.trim().length < 10}
      onClick={() => void send(channel)}
    >
      {t(`phoneCode.send.${channel}`)}
    </Button>
  ));
}

function NewPassword({ recovery }: { recovery: Recovery }) {
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const { phone, busy, failure, wait, save, setAsked } = recovery;
  return (
    <Form onSubmit={() => void save(code, password)}>
      <p className="text-sm leading-6 text-codiq-text-secondary">
        {t("recover.sent")}{" "}
        <bdi dir="ltr" className="font-bold">
          {phone}
        </bdi>{" "}
        <Button type="button" variant="text" size="sm" onClick={() => setAsked(false)}>
          {t("recover.change")}
        </Button>
      </p>
      <label className="block space-y-1">
        <span className="text-xs font-bold text-codiq-text-secondary">{t("recover.digits")}</span>
        <TextField
          autoFocus
          dir="ltr"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={12}
          className="text-center text-lg font-black tracking-[0.4em]"
          data-testid="market-recover-digits"
          value={code}
          onChange={(event) => setCode(event.target.value)}
        />
      </label>
      <SignInField
        label={t("recover.password")}
        value={password}
        onChange={setPassword}
        kind="new-password"
        testId="market-recover-password"
      />
      <Problem text={failure} />
      <SubmitButton
        busy={busy}
        ready={sixDigits(code) && password.length > 0}
        testId="market-recover-save"
      >
        {t("recover.save")}
      </SubmitButton>
      <p className="text-center text-xs text-codiq-text-muted">
        {wait > 0 ? t("phoneCode.wait", { seconds: num(wait) }) : t("phoneCode.again")}
      </p>
      {wait > 0 ? null : <SendButtons recovery={recovery} main={false} />}
    </Form>
  );
}

export function ForgotByPhone({ onDone, onBack, onEmail }: Props) {
  const recovery = useRecovery(onDone);
  return (
    <div className="space-y-3">
      {recovery.asked ? (
        <NewPassword recovery={recovery} />
      ) : (
        <>
          <SignInField
            label={t("recover.phone")}
            value={recovery.phone}
            onChange={recovery.setPhone}
            kind="tel"
            testId="market-recover-phone"
          />
          <Problem text={recovery.failure} />
          <SendButtons recovery={recovery} main />
        </>
      )}
      <Button
        variant="text"
        type="button"
        onClick={onEmail}
        className="w-full"
        data-testid="market-recover-by-email"
      >
        {t("recover.byEmail")}
      </Button>
      <Button variant="text" type="button" onClick={onBack} className="w-full">
        {t("recover.back")}
      </Button>
    </div>
  );
}
