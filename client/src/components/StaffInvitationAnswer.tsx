/**
 * A store's invitation, answered on the staff sign-in page (ق-228's residual).
 *
 * The server asks only AFTER the employee's own password matched, and the
 * answer is sent with that same password — so it is the employee, never the
 * merchant who invited him, who decides. «قبول» signs him in to the store;
 * «رفض» removes the invitation and signs nobody in.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";

export type PendingInvitation = {
  storeName: string;
  endpoint: string;
  body: Record<string, unknown>;
};

/** The store a staff invitation mail links to (`/staff/login?store=<slug>`). */
export function storeFromLink(): string {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("store") ?? "";
}

/** The answer, sent with his own password. The redirect on accept; null on decline. */
async function sendAnswer(
  invitation: PendingInvitation,
  decision: "accept" | "decline"
): Promise<string | null> {
  const response = await fetch(invitation.endpoint, {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...invitation.body, invitation: decision }),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error?.message ?? "تعذّر إرسال ردّك.");
  return payload?.declined ? null : String(payload?.redirectTo ?? "");
}

export function StaffInvitationAnswer({
  invitation,
  onSignedIn,
}: {
  invitation: PendingInvitation;
  onSignedIn: (redirectTo: string) => void;
}) {
  const [pending, setPending] = useState(false);
  const [outcome, setOutcome] = useState<string | null>(null);

  async function answer(decision: "accept" | "decline") {
    setPending(true);
    setOutcome(null);
    try {
      const redirectTo = await sendAnswer(invitation, decision);
      if (redirectTo) onSignedIn(redirectTo);
      else setOutcome(`رفضت الدعوة. لم تُضف إلى فريق «${invitation.storeName}».`);
    } catch (cause) {
      setOutcome(cause instanceof Error ? cause.message : "تعذّر إرسال ردّك. أعد المحاولة.");
    } finally {
      setPending(false);
    }
  }

  if (outcome)
    return (
      <p
        role="status"
        data-testid="login-invitation-outcome"
        className="mt-4 rounded-2xl bg-[var(--codiq-neutral-soft)] px-4 py-3 text-sm font-semibold"
      >
        {outcome}
      </p>
    );
  return (
    <div
      data-testid="login-invitation"
      className="mt-4 rounded-2xl bg-[var(--codiq-neutral-soft)] px-4 py-3 text-sm leading-6"
    >
      <p className="font-bold">دعاك «{invitation.storeName}» للانضمام إلى فريقه.</p>
      <p className="mt-1 text-[var(--codiq-text-muted)]">
        لن تُضاف إلا إذا قبلت. إن لم تكن تعرف هذا المتجر فارفض الدعوة.
      </p>
      <AnswerButtons pending={pending} onAnswer={(decision) => void answer(decision)} />
    </div>
  );
}

function AnswerButtons({
  pending,
  onAnswer,
}: {
  pending: boolean;
  onAnswer: (decision: "accept" | "decline") => void;
}) {
  return (
    <div className="mt-3 flex gap-2">
      <Button
        type="button"
        disabled={pending}
        data-testid="login-invitation-accept"
        onClick={() => onAnswer("accept")}
        className="h-10 flex-1 rounded-xl bg-[var(--codiq-accent)] text-white"
      >
        قبول الدعوة
      </Button>
      <Button
        type="button"
        variant="outline"
        disabled={pending}
        data-testid="login-invitation-decline"
        onClick={() => onAnswer("decline")}
        className="h-10 flex-1 rounded-xl"
      >
        رفض
      </Button>
    </div>
  );
}
