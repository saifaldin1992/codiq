/**
 * ق-417 — a change of sign-in address that waits: which mailbox has confirmed, and the button that
 * drops it. The owner's «الأمان» and the shopper's «بياناتي» show the same note over their own
 * session's calls.
 */
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { errorText, say } from "@/lib/protection";

type PendingChange = {
  email: string;
  currentConfirmed: boolean;
  newConfirmed: boolean;
  expiresAt: string;
};
type Call = <T>(url: string, init?: RequestInit) => Promise<T>;

/** What waits, read when the page opens and again after `reload()`. */
export function usePendingEmailChange(call: Call, url: string) {
  const [pending, setPending] = useState<PendingChange | null>(null);
  const reload = useCallback(
    () =>
      call<{ pending: PendingChange | null }>(url)
        .then((body) => setPending(body.pending))
        .catch(() => undefined),
    [call, url]
  );
  useEffect(() => {
    void reload();
  }, [reload]);
  const cancel = () => call(url, { method: "DELETE" }).then(() => setPending(null));
  return { pending, reload, cancel };
}

export function PendingEmailChange({
  pending,
  cancel,
}: Pick<ReturnType<typeof usePendingEmailChange>, "pending" | "cancel">) {
  const [failure, setFailure] = useState<string | null>(null);
  if (!pending) return null;
  const sides = [
    { label: say("fromCurrent"), confirmed: pending.currentConfirmed },
    { label: say("fromNew"), confirmed: pending.newConfirmed },
  ];
  return (
    <Card
      look="sm line"
      role="status"
      className="space-y-2 text-sm leading-7 text-codiq-text-secondary"
      data-testid="email-change-pending"
    >
      <p>{say("pending", pending.email)}</p>
      <ul>
        {sides.map((side) => (
          <li key={side.label}>
            {side.label}: <strong>{say(side.confirmed ? "confirmed" : "notYet")}</strong>
          </li>
        ))}
      </ul>
      {failure ? (
        <p role="alert" className="text-codiq-danger">
          {failure}
        </p>
      ) : null}
      <Button
        type="button"
        variant="text"
        data-testid="email-change-cancel"
        onClick={() => void cancel().catch((error: unknown) => setFailure(errorText(error)))}
      >
        {say("cancel")}
      </Button>
    </Card>
  );
}
