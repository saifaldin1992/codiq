/**
 * ق-417 — the page a «change my email» link opens. Without a session, outside every shell, like the
 * reset page. Confirmed by a press, not on load: a mail scanner that opens links must not agree on
 * anybody's behalf.
 */
import { useState } from "react";
import { Link } from "wouter";
import { MailCheck } from "lucide-react";
import { Button, buttonLook } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { dashboardApi } from "@/lib/dashboard-api";
import { errorText, say } from "@/lib/protection";

type Answer =
  { state: "waiting"; waitingFor: "current" | "new" } | { state: "done"; email: string };

const outcome = (answer: Answer) =>
  answer.state === "done"
    ? say("done", answer.email)
    : say(answer.waitingFor === "new" ? "waitingNew" : "waitingCurrent");

export default function ConfirmEmailChange() {
  const [token] = useState(() => new URLSearchParams(window.location.search).get("token"));
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [failure, setFailure] = useState<string | null>(token ? null : say("dead"));

  async function confirm() {
    setBusy(true);
    setFailure(null);
    try {
      const url = "/api/auth/email-change/confirm";
      setAnswer(
        await dashboardApi<Answer>(url, { method: "POST", body: JSON.stringify({ token }) })
      );
    } catch (error) {
      setFailure(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-codiq-canvas p-5">
      <Card look="xl" className="w-full max-w-md space-y-4 text-center">
        <MailCheck className="mx-auto h-10 w-10 text-codiq-accent" aria-hidden="true" />
        <h1 className="text-2xl font-bold text-codiq-text">{say("title")}</h1>
        {failure ? (
          <Notice tone="danger" testId="email-change-failed">
            {failure}
          </Notice>
        ) : null}
        {answer ? (
          <Notice tone="success" testId={`email-change-${answer.state}`}>
            {outcome(answer)}
          </Notice>
        ) : null}
        {token && !answer ? (
          <>
            <p className="text-sm leading-7 text-codiq-text-muted">{say("explain")}</p>
            <Button
              type="button"
              size="lg"
              className="w-full"
              disabled={busy}
              onClick={() => void confirm()}
              data-testid="email-change-confirm"
            >
              {say("confirm")}
            </Button>
          </>
        ) : (
          <Link href="/" className={buttonLook({ variant: "text" })}>
            {say("home")}
          </Link>
        )}
      </Card>
    </main>
  );
}
