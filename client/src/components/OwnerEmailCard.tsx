/**
 * The owner's own sign-in address (PC-1, ق-417). He asks for the change with his password, and it
 * happens when both mailboxes have confirmed; the card shows which of them is still waited for.
 */
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AtSign, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { PasswordInput } from "@/components/ui/password-input";
import { SectionLabel } from "@/components/ui/section-label";
import { PendingEmailChange, usePendingEmailChange } from "@/components/PendingEmailChange";
import { dashboardApi } from "@/lib/dashboard-api";
import { errorText, say } from "@/lib/protection";

const LABEL = "text-sm font-semibold text-codiq-text-secondary";

function useEmailForm(onSent: () => void) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setFailure(null);
    setSent(false);
    try {
      await dashboardApi("/api/platform/security/email", {
        method: "POST",
        body: JSON.stringify({ currentPassword: password, email }),
      });
      // Cleared on success only: a mistyped address does not cost him his password again.
      setEmail("");
      setPassword("");
      setSent(true);
      onSent();
    } catch (error) {
      setFailure(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  return { email, setEmail, password, setPassword, busy, failure, sent, submit };
}

function EmailForm({ onSent }: { onSent: () => void }) {
  const form = useEmailForm(onSent);
  const { email, setEmail, password, setPassword, busy, failure, sent, submit } = form;
  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div className="space-y-1.5">
        <label htmlFor="owner-new-email" className={LABEL}>
          {say("next")}
        </label>
        <Input
          id="owner-new-email"
          data-testid="owner-new-email"
          type="email"
          autoComplete="email"
          dir="ltr"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="owner-email-password" className={LABEL}>
          {say("password")}
        </label>
        <PasswordInput
          id="owner-email-password"
          data-testid="owner-email-password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
      </div>
      {failure ? (
        <Notice tone="danger" testId="owner-email-error">
          {failure}
        </Notice>
      ) : null}
      {sent ? (
        <Notice tone="success" testId="owner-email-done">
          {say("sent")}
        </Notice>
      ) : null}
      <Button
        type="submit"
        disabled={busy || email.trim().length === 0 || password.length === 0}
        data-testid="owner-email-submit"
        className="w-full py-6 text-base font-bold sm:w-auto sm:px-10"
      >
        {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : say("send")}
      </Button>
    </form>
  );
}

export function OwnerEmailCard() {
  const [current, setCurrent] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const change = usePendingEmailChange(dashboardApi, "/api/platform/security/email-change");
  const load = useCallback(async () => {
    try {
      const url = "/api/platform/security/account";
      setCurrent((await dashboardApi<{ account: { email: string } }>(url)).account.email);
    } catch (error) {
      setFailure(errorText(error));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Card look="xl" className="max-w-[680px] space-y-6">
      <div>
        <SectionLabel icon={AtSign} className="mb-2">
          {say("ownerEyebrow")}
        </SectionLabel>
        <h2 className="mb-1 text-xl font-bold text-codiq-text">{say("ownerTitle")}</h2>
        <p className="text-sm leading-7 text-codiq-text-muted">{say("ownerIntro")}</p>
      </div>
      <div className="rounded-2xl bg-codiq-surface-sunken px-4 py-3">
        <p className="text-xs leading-6 text-codiq-text-muted">{say("current")}</p>
        <p
          className="mt-0.5 text-sm font-bold text-codiq-text"
          dir="ltr"
          data-testid="owner-current-email"
        >
          {current ?? "…"}
        </p>
      </div>
      {failure ? <Notice tone="danger">{failure}</Notice> : null}
      <PendingEmailChange {...change} />
      <EmailForm onSent={() => void change.reload()} />
    </Card>
  );
}
