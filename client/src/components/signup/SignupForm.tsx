import type { ComponentProps } from "react";
import { LegalConsentNote } from "@/components/legal/LegalLinks";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { fieldLook, TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { PasswordInput } from "@/components/ui/password-input";
import { PasswordStrengthMeter } from "@/components/ui/password-strength-meter";
import { t } from "@/i18n";
import type { Field } from "./checks";
import { FormBox } from "./FormBox";
import { LinkBox } from "./LinkBox";
import type { useSignup } from "./use-signup";

type Signup = ReturnType<typeof useSignup>;
type Boxed = Exclude<Field, "storeSlug" | "password">;

const HOW: Record<Boxed, ComponentProps<"input">> = {
  storeName: { autoComplete: "organization", maxLength: 120 },
  ownerName: { autoComplete: "name", maxLength: 120 },
  phone: { autoComplete: "tel", inputMode: "tel", dir: "ltr", placeholder: "0770 000 0000" },
  email: { autoComplete: "email", type: "email", dir: "ltr", placeholder: "name@example.com" },
};
const TEST_ID: Record<Boxed, string> = {
  storeName: "signup-store-name",
  ownerName: "signup-owner-name",
  phone: "signup-phone",
  email: "signup-email",
};

function Box({ signup, name, hint }: { signup: Signup; name: Boxed; hint?: string }) {
  return (
    <FormBox
      label={t(`signup.${name}`)}
      hint={hint}
      problem={signup.problems[name]}
      testId={TEST_ID[name]}
      field={(wired) => (
        <TextField
          {...HOW[name]}
          {...wired}
          name={name}
          data-testid={TEST_ID[name]}
          value={signup.typed[name]}
          onChange={(event) => signup.type(name, event.target.value)}
        />
      )}
    />
  );
}

function PasswordBox({ signup }: { signup: Signup }) {
  const { password } = signup.typed;
  return (
    <div className="space-y-1.5">
      <FormBox
        label={t("signup.password")}
        hint={password ? undefined : t("signup.hint.password")}
        problem={signup.problems.password}
        testId="signup-password"
        field={({ className, ...wired }) => (
          <PasswordInput
            {...wired}
            name="password"
            data-testid="signup-password"
            autoComplete="new-password"
            className={fieldLook("md", className)}
            value={password}
            onChange={(event) => signup.type("password", event.target.value)}
          />
        )}
      />
      {password ? <PasswordStrengthMeter value={password} hideChecksUntilTyping /> : null}
    </div>
  );
}

/** ق-501 — six boxes and one button: his store, his link, and how he signs in. */
export function SignupForm({ signup }: { signup: Signup }) {
  return (
    <Card
      as="form"
      ref={signup.form}
      noValidate
      data-testid="signup-form"
      onSubmit={(event: React.FormEvent) => {
        event.preventDefault();
        void signup.send();
      }}
    >
      <Notice tone="danger" className="mb-4" testId="signup-error">
        {signup.notice}
      </Notice>
      <div className="grid gap-4 sm:grid-cols-2">
        <Box signup={signup} name="storeName" />
        <LinkBox link={signup.link} problem={signup.problems.storeSlug} />
        <Box signup={signup} name="ownerName" />
        <Box signup={signup} name="phone" hint={t("signup.hint.phone")} />
        <Box signup={signup} name="email" />
        <PasswordBox signup={signup} />
      </div>
      <Button
        size="lg"
        data-testid="signup-submit"
        disabled={signup.busy}
        aria-busy={signup.busy}
        className="mt-5 mb-3 w-full"
      >
        {t("signup.submit")}
      </Button>
      <LegalConsentNote merchantLead={t("signup.consent")} />
    </Card>
  );
}
