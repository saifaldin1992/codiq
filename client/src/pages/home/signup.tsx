/**
 * The landing page — signup. Split verbatim from Home.tsx (review batch 8, ت-٢);
 * Home.tsx re-exports what it always exported.
 */
import { LegalConsentNote } from "@/components/legal/LegalLinks";
import { useState } from "react";
import { useLocation } from "wouter";
import { useDemoMode } from "@/components/DemoBanner";
import { describeFetchFailure } from "@/lib/landing-motion";
import {
  BadgeCheck,
  ArrowLeft,
  Clock4,
  FlaskConical,
  CircleAlert,
  LoaderCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInputWithMeter } from "@/components/ui/password-input-with-meter";
import type { PublicPlan } from "./content";
import { SignupSurvey, surveyAnswers } from "./signup-survey";
import { STORE_SLUG_PATTERN } from "@shared/stores/slug";

/**
 * The public register contract stays untouched (it never accepts a plan):
 * for a non-free selected plan, the form logs the fresh merchant in through
 * the existing login endpoint and files the upgrade request automatically.
 */
export function SignupForm({
  defaultPlan,
  selectedPlan,
}: {
  defaultPlan: PublicPlan | null;
  selectedPlan: PublicPlan | null;
}) {
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [result, setResult] = useState<{
    approvalStatus: string;
    storeSlug: string;
    upgrade: "requested" | "failed" | null;
  } | null>(null);
  const [, navigate] = useLocation();
  // P27-7: in the demo environment the server refuses this registration
  // (403 DEMO_REGISTRATION_DISABLED), because an account created here is
  // destroyed by the 01:00 reseed with no way to warn its owner. Swapping the
  // form for the explanation means the visitor never fills five fields just to
  // be turned away — the server rule stands on its own, this only spares them
  // the walk into it.
  const demo = useDemoMode();

  async function requestSelectedPlanUpgrade(
    storeSlug: string,
    email: FormDataEntryValue | null,
    password: FormDataEntryValue | null
  ): Promise<"requested" | "failed"> {
    try {
      // P27-21: the merchant just registered, so the store is brand new and his
      // ONLY one — identity sign-in lands him on it. The store slug stays a
      // parameter because the upgrade request below is store-scoped.
      const login = await fetch("/api/auth/merchant/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ identifier: email, password }),
      });
      if (!login.ok) return "failed";
      const upgrade = await fetch("/api/merchant/subscription/upgrade-request", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ planCode: selectedPlan?.code }),
      });
      return upgrade.ok ? "requested" : "failed";
    } catch {
      return "failed";
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setFailure(null);
    try {
      const response = await fetch("/api/public/merchants/register", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          businessName: form.get("businessName"),
          ownerName: form.get("ownerName"),
          phone: form.get("phone"),
          storeName: form.get("storeName"),
          storeSlug: form.get("storeSlug"),
          email: form.get("email"),
          password: form.get("password"),
          ...surveyAnswers(form), // ع-14
        }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(body?.error?.message ?? body?.error?.code ?? "فشل التسجيل.");
      let upgrade: "requested" | "failed" | null = null;
      if (body.approvalStatus === "approved" && selectedPlan && selectedPlan.code !== "free") {
        upgrade = await requestSelectedPlanUpgrade(
          body.store.slug,
          form.get("email"),
          form.get("password")
        );
      }
      setResult({ approvalStatus: body.approvalStatus, storeSlug: body.store.slug, upgrade });
    } catch (error) {
      // A dropped connection is a TypeError with an English browser message; a
      // real server rejection carries its own Arabic text. `describeFetchFailure`
      // keeps «رابط المتجر مستخدم بالفعل.» and replaces "Failed to fetch".
      setFailure(describeFetchFailure(error));
    } finally {
      setPending(false);
    }
  }

  if (result) {
    return result.approvalStatus === "approved" ? (
      <div
        data-testid="signup-success"
        className="rounded-[24px] bg-codiq-success-soft p-7 text-center"
      >
        <BadgeCheck className="mx-auto h-10 w-10 text-codiq-success" />
        <p className="mt-3 text-lg font-bold text-codiq-success-hover">تم إنشاء متجرك بنجاح!</p>
        <p className="mt-2 text-sm text-codiq-success-hover">
          معرّف متجرك:{" "}
          <span className="font-bold" dir="ltr">
            {result.storeSlug}
          </span>
        </p>
        {result.upgrade === "requested" ? (
          <p
            data-testid="signup-upgrade-requested"
            className="mx-auto mt-3 max-w-sm rounded-xl bg-white/70 px-4 py-2.5 text-xs font-semibold leading-6 text-codiq-success-hover"
          >
            أُرسل طلب ترقيتك إلى خطة «{selectedPlan?.name}» وسيراجعه فريق المنصة — تبدأ على الخطة
            المجانية حتى الموافقة.
          </p>
        ) : null}
        {result.upgrade === "failed" ? (
          <p
            data-testid="signup-upgrade-failed"
            className="mx-auto mt-3 max-w-sm rounded-xl bg-codiq-warning-soft px-4 py-2.5 text-xs font-semibold leading-6 text-codiq-warning"
          >
            تعذّر إرسال طلب الترقية تلقائياً — يمكنك طلب خطة «{selectedPlan?.name}» من لوحة التاجر
            بعد الدخول.
          </p>
        ) : null}
        <Button
          onClick={() => navigate("/merchant/login")}
          className="cq-cta mt-5 rounded-xl bg-codiq-success text-codiq-on-fill hover:bg-codiq-success-hover"
        >
          ادخل إلى لوحة التاجر <ArrowLeft className="mr-2 h-4 w-4" />
        </Button>
      </div>
    ) : (
      <div
        data-testid="signup-pending"
        className="rounded-[24px] bg-codiq-warning-soft p-7 text-center"
      >
        <Clock4 className="mx-auto h-10 w-10 text-codiq-warning" />
        <p className="mt-3 text-lg font-bold text-codiq-warning">استلمنا طلبك!</p>
        <p className="mt-2 text-sm leading-6 text-codiq-warning">
          طلب تسجيلك قيد مراجعة إدارة المنصة. ستتمكن من الدخول فور الموافقة، ومعرّف متجرك المحجوز:{" "}
          <span className="font-bold" dir="ltr">
            {result.storeSlug}
          </span>
        </p>
      </div>
    );
  }

  if (demo === true) {
    return (
      <div
        data-testid="signup-demo-disabled"
        className="rounded-[24px] bg-codiq-accent-soft p-7 text-center"
      >
        <FlaskConical className="mx-auto h-10 w-10 text-codiq-accent-hover" strokeWidth={1.7} />
        <p className="mt-3 text-lg font-bold text-codiq-accent-strong">
          التسجيل معطّل في النسخة التجريبية
        </p>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-7 text-codiq-accent-hover">
          هذه نسخة للاستعراض فقط، وبياناتها تُمحى بالكامل كل ليلة — أي حساب يُنشأ هنا يختفي مع
          متجره. لإنشاء متجر حقيقي سجّل من موقع المنصّة الرسمي.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          {/* The useful action here: the guest entry that shows the whole
              dashboard on the seeded store, with nothing to lose. */}
          <Button
            variant="ghost"
            onClick={() => navigate("/demo")}
            className="rounded-xl font-bold text-codiq-accent-hover hover:bg-white/70"
          >
            جرّب اللوحة كضيف
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <SignupSurvey />
      <label className="block space-y-1.5 text-sm font-semibold text-codiq-text-secondary">
        <span>اسم النشاط التجاري</span>
        <Input data-testid="signup-business" name="businessName" required minLength={2} />
      </label>
      <label className="block space-y-1.5 text-sm font-semibold text-codiq-text-secondary">
        <span>اسم المتجر</span>
        <Input data-testid="signup-store-name" name="storeName" required minLength={2} />
      </label>
      <label className="block space-y-1.5 text-sm font-semibold text-codiq-text-secondary">
        <span>رابط المتجر (إنجليزي)</span>
        <Input
          data-testid="signup-store-slug"
          name="storeSlug"
          required
          pattern={STORE_SLUG_PATTERN.source.slice(1, -1)}
          placeholder="my-store"
          dir="ltr"
        />
      </label>
      {/* P27-12 (ق-100): the person, and the number he answers. «متجر النور» does
          not take a call about a return, and this number becomes his sign-in
          identity in P27-21 — which is why it is unique across the platform. */}
      <label className="block space-y-1.5 text-sm font-semibold text-codiq-text-secondary">
        <span>اسمك الشخصي</span>
        <Input data-testid="signup-owner-name" name="ownerName" required minLength={2} />
      </label>
      <label className="block space-y-1.5 text-sm font-semibold text-codiq-text-secondary">
        <span>رقم الهاتف</span>
        <Input
          data-testid="signup-phone"
          name="phone"
          required
          inputMode="tel"
          placeholder="07XXXXXXXXX"
          dir="ltr"
        />
      </label>
      <label className="block space-y-1.5 text-sm font-semibold text-codiq-text-secondary">
        <span>البريد الإلكتروني</span>
        <Input data-testid="signup-email" name="email" type="email" required dir="ltr" />
      </label>
      <div className="block space-y-1.5 text-sm font-semibold text-codiq-text-secondary sm:col-span-2">
        <label htmlFor="signup-password-field">كلمة المرور (8 خانات فأكثر)</label>
        <PasswordInputWithMeter
          id="signup-password-field"
          data-testid="signup-password"
          name="password"
          required
          minLength={8}
        />
      </div>
      {failure ? (
        <p
          data-testid="signup-error"
          className="flex items-center gap-2 rounded-2xl bg-codiq-danger-soft px-4 py-3 text-sm font-semibold text-codiq-danger sm:col-span-2"
        >
          <CircleAlert className="h-4 w-4" /> {failure}
        </p>
      ) : null}
      <div className="sm:col-span-2">
        <Button
          data-testid="signup-submit"
          disabled={pending}
          className="cq-cta w-full rounded-xl bg-codiq-accent py-6 text-base font-bold text-codiq-on-fill hover:bg-codiq-accent-hover"
        >
          {/* The default plan is the one `subscribeMerchantToDefaultPlan` really
              assigns (DEFAULT_PLAN_CODE), flagged `isDefault` by the plans API —
              not whichever plan happens to sort first. */}
          {/* Guillemets, matching the upgrade notices above: plan names carry
              their own article («المجانية»), so «خطة المجانية» would read wrong
              while «خطة «المجانية»» works for every name the owner may choose. */}
          {pending ? (
            <LoaderCircle className="h-4 w-4 animate-spin" />
          ) : (
            <>
              أنشئ متجرك الآن — خطة «{defaultPlan?.name ?? "المجانية"}»{" "}
              <ArrowLeft className="mr-2 h-4 w-4" />
            </>
          )}
        </Button>
        <div className="mt-3">
          <LegalConsentNote merchant />
        </div>
      </div>
    </form>
  );
}
