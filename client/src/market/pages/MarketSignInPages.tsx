/**
 * The market's door: phone + PASSWORD. ق-518: where codes are sent the email is his choice and a
 * forgotten password comes back by a code (ForgotByPhone.tsx); where they are not, the address is
 * required, confirmed by a link (MarketEmailConfirm.tsx) and recovers the account.
 */
import "@/i18n/for-market-recover"; // first: its words
import { LegalConsentNote } from "@/components/legal/LegalLinks";
import { useState } from "react";
import { Phone } from "lucide-react";
import { t } from "@/i18n";
import { accountCall, setShopper, useCodesByPhone, type Shopper } from "../market-shopper";
import { ForgotByPhone } from "./ForgotByPhone";
import { Form, Problem, SubmitButton, SignInField, useSubmit } from "@/components/sign-in-parts";
import { IconTile } from "@/components/ui/icon-tile";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export { EmailConfirmBanner, MarketConfirmEmailPage } from "./MarketEmailConfirm";

type Mode = "login" | "register" | "forgot" | "forgot-email";
type FormProps = { onDone?: (shopper: Shopper) => void; go: (mode: Mode) => void };

/** Sign in or sign up: the answer is a shopper and a session cookie either way. */
function useEnter(url: string, onDone?: (shopper: Shopper) => void) {
  const { busy, failure, run } = useSubmit();
  const enter = (body: object) =>
    run(async () => {
      const result = await accountCall<{ shopper: Shopper }>(url, {
        method: "POST",
        body: JSON.stringify(body),
      });
      setShopper(result.shopper);
      onDone?.(result.shopper);
    });
  return { busy, failure, enter };
}

function LoginForm({ onDone, go }: FormProps) {
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const { busy, failure, enter } = useEnter("/api/market/auth/login", onDone);
  return (
    <Form onSubmit={() => void enter({ phone, password })}>
      <SignInField
        label="رقم الهاتف"
        value={phone}
        onChange={setPhone}
        kind="tel"
        testId="market-sign-in-phone"
      />
      <SignInField
        label="كلمة المرور"
        value={password}
        onChange={setPassword}
        kind="password"
        testId="market-sign-in-password"
      />
      <Problem text={failure} />
      <SubmitButton
        busy={busy}
        ready={phone.trim().length >= 10 && password.length > 0}
        testId="market-sign-in-submit"
      >
        دخول
      </SubmitButton>
      <Button
        variant="text"
        type="button"
        onClick={() => go("forgot")}
        className="w-full"
        data-testid="market-sign-in-forgot"
      >
        نسيت كلمة المرور
      </Button>
      <Button
        variant="outline-accent"
        type="button"
        onClick={() => go("register")}
        className="w-full"
        data-testid="market-sign-in-to-register"
      >
        حساب جديد
      </Button>
    </Form>
  );
}

const REGISTER_FIELDS = [
  ["fullName", "الاسم", "name", "market-register-name"],
  ["phone", "رقم الهاتف", "tel", "market-register-phone"],
  [
    "email",
    "البريد الإلكترونيّ — نرسل إليه رابط التأكيد، وبه تستعيد كلمة المرور",
    "email",
    "market-register-email",
  ],
  ["password", "كلمة المرور", "new-password", "market-register-password"],
] as const;

function RegisterForm({ onDone, go }: FormProps) {
  const [form, setForm] = useState({ fullName: "", phone: "", email: "", password: "" });
  const { busy, failure, enter } = useEnter("/api/market/auth/register", onDone);
  const codesByPhone = useCodesByPhone();
  const ready =
    form.fullName.trim().length >= 2 &&
    form.phone.trim().length >= 10 &&
    (codesByPhone && !form.email.trim() ? true : form.email.includes("@")) &&
    form.password.length > 0;
  return (
    <Form onSubmit={() => void enter(form)}>
      {REGISTER_FIELDS.map(([key, label, kind, testId]) => (
        <SignInField
          key={key}
          label={key === "email" && codesByPhone ? t("recover.emailOptional") : label}
          value={form[key]}
          onChange={(value) => setForm((current) => ({ ...current, [key]: value }))}
          kind={kind}
          testId={testId}
        />
      ))}
      <Problem text={failure} />
      <SubmitButton busy={busy} ready={ready} testId="market-register-submit">
        إنشاء الحساب
      </SubmitButton>
      <LegalConsentNote />
      <Button variant="text" type="button" onClick={() => go("login")} className="w-full">
        لديّ حساب — دخول
      </Button>
    </Form>
  );
}

/** By a code to the number where codes are sent, and by the mailbox where they are not. */
function ForgotForm({ onDone, go }: FormProps) {
  const codesByPhone = useCodesByPhone();
  if (!codesByPhone) return <ForgotByEmail go={go} />;
  return (
    <ForgotByPhone onDone={onDone} onBack={() => go("login")} onEmail={() => go("forgot-email")} />
  );
}

function ForgotByEmail({ go }: FormProps) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const { busy, failure, run } = useSubmit();
  const back = (
    <Button variant="text" type="button" onClick={() => go("login")} className="w-full">
      العودة إلى الدخول
    </Button>
  );
  if (sent)
    return (
      <div className="space-y-3" data-testid="market-forgot-sent">
        <p className="rounded-2xl bg-codiq-accent-soft px-3 py-3 text-sm text-codiq-text">
          إن كان هذا البريد مؤكَّداً لحساب في السوق، فقد أرسلنا إليه رابطاً لاختيار كلمة مرور جديدة.
          الرابط صالح لمدة قصيرة ولمرة واحدة.
        </p>
        {back}
      </div>
    );
  const submit = () =>
    run(async () => {
      await accountCall("/api/auth/password/reset/request", {
        method: "POST",
        body: JSON.stringify({ kind: "shopper", email }),
      });
      setSent(true);
    });
  return (
    <Form onSubmit={() => void submit()}>
      <SignInField
        label="بريدك الإلكترونيّ المؤكَّد"
        value={email}
        onChange={setEmail}
        kind="email"
        testId="market-forgot-email"
      />
      <Problem text={failure} />
      <SubmitButton busy={busy} ready={email.includes("@")} testId="market-forgot-submit">
        أرسل رابط الاستعادة
      </SubmitButton>
      {back}
    </Form>
  );
}

const LINK_BY_EMAIL: [string, string] = ["نسيت كلمة المرور", "نرسل رابط الاستعادة إلى بريدك"];
const TITLES: Record<Mode, [string, string]> = {
  login: ["تسجيل الدخول", "برقم هاتفك وكلمة المرور"],
  register: ["حساب جديد", "تؤكّد بريدك برابط قبل أول طلب"],
  forgot: LINK_BY_EMAIL,
  "forgot-email": LINK_BY_EMAIL,
};
/** What changes in them where codes are sent. */
const BY_CODE = { register: "recover.registerLead", forgot: "recover.lead" } as const;
const FORMS = {
  login: LoginForm,
  register: RegisterForm,
  forgot: ForgotForm,
  "forgot-email": ForgotByEmail,
};

export function MarketSignIn({ onDone }: { onDone?: (shopper: Shopper) => void }) {
  const [mode, setMode] = useState<Mode>("login");
  const codesByPhone = useCodesByPhone();
  const [title, usual] = TITLES[mode];
  const byCode = codesByPhone && (mode === "register" || mode === "forgot");
  const subtitle = byCode ? t(BY_CODE[mode]) : usual;
  const Shown = FORMS[mode];
  return (
    <Card as="section" look="lg soft" className="space-y-4" data-testid="market-sign-in">
      <div className="flex items-center gap-3">
        <IconTile icon={Phone} className="rounded-full" />
        <div>
          <p className="text-base font-black text-codiq-text">{title}</p>
          <p className="text-xs text-codiq-text-muted">{subtitle}</p>
        </div>
      </div>
      <Shown onDone={onDone} go={setMode} />
    </Card>
  );
}
