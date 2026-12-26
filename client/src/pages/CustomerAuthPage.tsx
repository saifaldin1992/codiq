import "@/i18n/for-customer-account"; // first: its words
import { FormEvent, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { LockKeyhole, UserRound } from "lucide-react";
import { FormPage } from "@/components/storefront/form-page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { PasswordStrengthMeter } from "@/components/ui/password-strength-meter";
import { SignIn } from "@/components/storefront/sign-in/SignIn";
import { useStorefront } from "@/components/StorefrontProvider";
import { t } from "@/i18n";
import { errorMessage, storefrontApi } from "@/lib/storefront-api";
import { Notice } from "@/components/ui/notice";

const PAGE = {
  kind: "حساب الزبون",
  title: "أنشئ حسابك",
  lead: "سيساعدك الحساب على إتمام الطلبات ومشاهدة سجلها في هذا المتجر.",
};

function safeReturnTo(value: string | null, slug: string) {
  const fallback = `/store/${slug}`;
  if (!value || !value.startsWith(`/store/${slug}/`) || value.includes("//")) return fallback;
  return value;
}

/** ق-519: the way in is its own page; this one opens a new account. */
export default function CustomerAuthPage() {
  const { storeSlug } = useParams<{ storeSlug: string }>();
  const [location, navigate] = useLocation();
  if (location.includes("/account/register")) return <Register />;
  const asked = new URLSearchParams(window.location.search).get("returnTo");
  const home = `/store/${storeSlug}/account`;
  const after = asked ? safeReturnTo(asked, storeSlug) : `${home}/orders`;
  return (
    <SignIn
      registerHref={`${home}/register?returnTo=${encodeURIComponent(after)}`}
      forgotHref={`${home}/forgot-password`}
      onDone={() => navigate(after)}
    />
  );
}

function Register() {
  const { storeSlug } = useParams<{ storeSlug: string }>();
  const [location, navigate] = useLocation();
  const { setCart, setCustomer, setNotice, refreshAll } = useStorefront();
  const returnTo = useMemo(
    () =>
      safeReturnTo(
        new URLSearchParams(typeof window === "undefined" ? "" : window.location.search).get(
          "returnTo"
        ),
        storeSlug
      ),
    [location, storeSlug] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const alternateHref = `/store/${storeSlug}/account/login?returnTo=${encodeURIComponent(returnTo)}`;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    if (!phone.trim() || !password) {
      setFormError("أدخل رقم الهاتف وكلمة المرور.");
      return;
    }
    if (!fullName.trim()) {
      setFormError("أدخل الاسم الكامل.");
      return;
    }
    const typedTwice = password === confirmPassword;
    if (!typedTwice) {
      setFormError("تأكيد كلمة المرور لا يطابق كلمة المرور.");
      return;
    }
    setPending(true);
    try {
      const result = await storefrontApi.register(storeSlug, {
        fullName: fullName.trim(),
        phone: phone.trim(),
        password,
        ...(email.trim() ? { email: email.trim() } : {}),
      });
      setCart(result.cart);
      setCustomer(result.account);
      await refreshAll();
      setNotice("تم إنشاء الحساب ودمج السلة الحالية بأمان.");
      navigate(returnTo);
    } catch (error) {
      setFormError(errorMessage(error));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="mx-auto max-w-xl">
      <FormPage slug={storeSlug} icon={UserRound} words={PAGE}>
        <form
          className="space-y-5 px-6 py-7 sm:px-9"
          onSubmit={(event) => void submit(event)}
          noValidate
        >
          <Notice tone="danger">{formError}</Notice>
          <div className="space-y-2">
            <label
              htmlFor="customer-full-name"
              className="text-sm font-bold text-codiq-text-secondary"
            >
              الاسم الكامل
            </label>
            <Input
              id="customer-full-name"
              autoComplete="name"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              required
              className="h-12 rounded-xl"
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="customer-phone" className="text-sm font-bold text-codiq-text-secondary">
              رقم الهاتف
            </label>
            <Input
              id="customer-phone"
              autoComplete="tel"
              inputMode="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              required
              className="h-12 rounded-xl text-right"
              placeholder="07XXXXXXXXX"
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="customer-email" className="text-sm font-bold text-codiq-text-secondary">
              {t("customerAuth.email")}{" "}
              <span className="font-normal text-codiq-text-muted">
                {t("customerAuth.optional")}
              </span>
            </label>
            <Input
              id="customer-email"
              autoComplete="email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="h-12 rounded-xl"
            />
          </div>
          <div className="space-y-2">
            <label
              htmlFor="customer-password"
              className="text-sm font-bold text-codiq-text-secondary"
            >
              كلمة المرور
            </label>
            <PasswordInput
              id="customer-password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              className="h-12 rounded-xl"
            />
            <PasswordStrengthMeter value={password} id="customer-password-strength" />
          </div>
          <div className="space-y-2">
            <label
              htmlFor="customer-confirm-password"
              className="text-sm font-bold text-codiq-text-secondary"
            >
              تأكيد كلمة المرور
            </label>
            <PasswordInput
              id="customer-confirm-password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              required
              className="h-12 rounded-xl"
            />
          </div>
          <Button
            type="submit"
            disabled={pending}
            className="h-12 w-full bg-codiq-accent text-base font-black hover:bg-codiq-accent-hover"
          >
            <LockKeyhole className="ml-2 h-4 w-4" />
            {pending ? "جارٍ التحقق…" : "إنشاء الحساب"}
          </Button>
          <p className="text-center text-sm text-codiq-text-muted">
            لديك حساب بالفعل؟{" "}
            <Link href={alternateHref} className="font-black text-codiq-accent hover:underline">
              سجّل الدخول
            </Link>
          </p>
        </form>
      </FormPage>
    </section>
  );
}
