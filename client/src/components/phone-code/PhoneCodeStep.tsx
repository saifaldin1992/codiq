/**
 * ق-515 — «أكّد رقمك»: he picks how the code reaches him, types it, and his order goes. The store's
 * checkout, the product page's own form and the market open the same step; each says where its
 * code is asked for. A number no message can reach is not held up: the order goes as it is.
 */
import "@/i18n/for-phone-code"; // first: its words
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";
import { displayPhone } from "@/lib/contact-links";
import { num } from "@/lib/locale";

type Channel = "whatsapp" | "sms";
export type Sent = { step: "code" | "channel" | "none"; resendAfterSeconds: number };
export type CodeDoor = {
  send: (phone: string, channel: Channel) => Promise<Sent>;
  verify: (phone: string, code: string) => Promise<unknown>;
};
export type StepProps = {
  phone: string;
  /** Only for a number typed here: an account's own number is not changed at the checkout. */
  onPhone?: (phone: string) => void;
  /** The number is confirmed, or cannot be: the order may go. */
  onReady: () => Promise<unknown>;
  onClose: () => void;
  /** True when what follows is the order itself; false when the number alone is confirmed. */
  ordering?: boolean;
  doneWords?: "phoneCode.done" | "phoneCode.doneMarket";
};

type Stage =
  | { at: "ask"; noWhatsapp: boolean }
  | { at: "type"; channel: Channel }
  | { at: "going"; confirmed: boolean };

const OTHER = { whatsapp: "sms", sms: "whatsapp" } as const;
const ASK: Stage = { at: "ask", noWhatsapp: false };

/** Seconds until another code may be asked for, counted down on screen. */
function useCountdown() {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (left <= 0) return undefined;
    const tick = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(tick);
  }, [left]);
  return [left, setLeft] as const;
}

function useCodeStep(door: CodeDoor, { phone, onReady }: StepProps) {
  const [stage, setStage] = useState<Stage>(ASK);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [wait, setWait] = useCountdown();

  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    try {
      await work();
    } catch (error) {
      setFailure((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  /** Still open after the order went: it was refused again, and he starts over. */
  async function go(confirmed: boolean) {
    setStage({ at: "going", confirmed });
    await onReady();
    setStage(ASK);
  }
  const send = (channel: Channel) =>
    run(async () => {
      const { step, resendAfterSeconds } = await door.send(phone.trim(), channel);
      if (step === "none") return go(false);
      if (step === "channel") return setStage({ at: "ask", noWhatsapp: true });
      setWait(resendAfterSeconds);
      setStage({ at: "type", channel });
    });
  const verify = (code: string) =>
    run(async () => {
      await door.verify(phone.trim(), code);
      await go(true);
    });
  const change = () => {
    setFailure(null);
    setStage(ASK);
  };
  return { stage, busy, failure, setFailure, wait, send, verify, change };
}
type Step = ReturnType<typeof useCodeStep>;

function Ask({ step, phone, onPhone, ordering }: StepProps & { step: Step }) {
  const noWhatsapp = step.stage.at === "ask" && step.stage.noWhatsapp;
  const locked = step.busy || !phone.trim();
  return (
    <div className="space-y-4">
      <label className="block text-right">
        <span className="mb-1 block text-xs font-bold text-codiq-text-muted">
          {t("phoneCode.phone")}
        </span>
        <TextField
          type="tel"
          dir="ltr"
          autoComplete="tel"
          data-testid="phone-code-phone"
          value={onPhone ? phone : displayPhone(phone)}
          readOnly={!onPhone}
          onChange={(event) => onPhone?.(event.target.value)}
        />
      </label>
      {noWhatsapp ? <Notice tone="warning">{t("phoneCode.noWhatsapp")}</Notice> : null}
      <Notice tone="danger" testId="phone-code-error">
        {step.failure}
      </Notice>
      {noWhatsapp ? null : <SendButton step={step} channel="whatsapp" main locked={locked} />}
      <SendButton step={step} channel="sms" main={noWhatsapp} locked={locked} />
      {ordering ? (
        <p className="text-center text-xs text-codiq-text-muted">{t("phoneCode.kept")}</p>
      ) : null}
    </div>
  );
}

type SendProps = { step: Step; channel: Channel; main?: boolean; locked: boolean };

function SendButton({ step, channel, main, locked }: SendProps) {
  return (
    <Button
      type="button"
      variant={main ? "default" : "outline"}
      className="h-12 w-full font-bold"
      data-testid={`phone-code-send-${channel}`}
      disabled={locked}
      onClick={() => void step.send(channel)}
    >
      {t(`phoneCode.send.${channel}`)}
    </Button>
  );
}

function Type({ step, phone, onPhone, ordering, channel }: StepProps & TypeProps) {
  const [code, setCode] = useState("");
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation(); // React's tree has the order's own form above it
    if (code.match(/[0-9\u0660-\u0669\u06f0-\u06f9]/g)?.length === 6) void step.verify(code);
    else step.setFailure(t("phoneCode.sixDigits"));
  }
  return (
    <form className="space-y-4" onSubmit={onSubmit} noValidate>
      <p className="text-sm leading-6 text-codiq-text-secondary">
        {t(`phoneCode.sent.${channel}`)}{" "}
        <bdi dir="ltr" className="font-bold">
          {displayPhone(phone)}
        </bdi>{" "}
        {onPhone ? (
          <Button type="button" variant="text" size="sm" onClick={step.change}>
            {t("phoneCode.change")}
          </Button>
        ) : null}
      </p>
      <label className="block text-right">
        <span className="mb-1 block text-xs font-bold text-codiq-text-muted">
          {t("phoneCode.digits")}
        </span>
        <TextField
          autoFocus
          dir="ltr"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={12}
          className="text-center text-lg font-black tracking-[0.4em]"
          data-testid="phone-code-digits"
          aria-invalid={Boolean(step.failure)}
          value={code}
          onChange={(event) => setCode(event.target.value)}
        />
      </label>
      <Notice tone="danger" testId="phone-code-error">
        {step.failure}
      </Notice>
      <Button
        type="submit"
        data-testid="phone-code-confirm"
        disabled={step.busy}
        className="h-12 w-full font-black"
      >
        {t(ordering ? "phoneCode.confirm" : "phoneCode.confirmOnly")}
      </Button>
      <Again step={step} channel={channel} />
    </form>
  );
}
type TypeProps = { step: Step; channel: Channel };

/** The other way is open at once; the same one again only after its wait. */
function Again({ step, channel }: TypeProps) {
  return (
    <div className="space-y-2">
      <p className="text-center text-xs text-codiq-text-muted" data-testid="phone-code-wait">
        {step.wait > 0 ? t("phoneCode.wait", { seconds: num(step.wait) }) : t("phoneCode.again")}
      </p>
      {step.wait > 0 ? null : <SendButton step={step} channel={channel} locked={step.busy} />}
      <SendButton step={step} channel={OTHER[channel]} locked={step.busy} />
    </div>
  );
}

function Going({ confirmed, props }: { confirmed: boolean; props: StepProps }) {
  return (
    <div className="space-y-3" data-testid="phone-code-going">
      {confirmed ? <Notice tone="success">{t(props.doneWords ?? "phoneCode.done")}</Notice> : null}
      {props.ordering ? (
        <p role="status" className="text-center text-sm text-codiq-text-muted">
          {t("phoneCode.sending")}
        </p>
      ) : null}
    </div>
  );
}

export function PhoneCodeStep({ door, ...props }: StepProps & { door: CodeDoor }) {
  const step = useCodeStep(door, props);
  const { stage, busy } = step;
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && props.onClose()}>
      <DialogContent data-testid="phone-code">
        <DialogHeader className="text-right sm:text-right">
          <DialogTitle className="leading-7">
            {t(stage.at === "type" ? "phoneCode.type" : "phoneCode.title")}
          </DialogTitle>
          <DialogDescription className={stage.at === "ask" ? "leading-6" : "sr-only"}>
            {t("phoneCode.lead")}
          </DialogDescription>
        </DialogHeader>
        {stage.at === "ask" ? <Ask step={step} {...props} /> : null}
        {stage.at === "type" ? <Type step={step} channel={stage.channel} {...props} /> : null}
        {stage.at === "going" ? <Going confirmed={stage.confirmed} props={props} /> : null}
      </DialogContent>
    </Dialog>
  );
}
