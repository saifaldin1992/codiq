/**
 * ق-477 — a customer wrote while the dashboard is open: a line over the page says it, wherever the
 * merchant is, and leads to his messages. It leaves once he opens them, closes it, or a colleague
 * has read them. Conversations that waited before he came are the menu's dot, not news.
 */
import { MessageCircle, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { ATTENTION_PATHS, type AttentionCounts } from "@/lib/store-attention";

const STORE = /^\/merchant\/stores\/[^/]+/;

function useArrived(waiting: number | undefined) {
  const [location] = useLocation();
  const store = location.match(STORE)?.[0] ?? "";
  const reading = location.endsWith("/orders/messages");
  const seen = useRef<{ store: string; waiting?: number }>({ store });
  const [arrived, setArrived] = useState(false);
  useEffect(() => {
    if (waiting === undefined) return; // not read yet, or offline for a moment
    const before = seen.current.store === store ? seen.current.waiting : undefined;
    seen.current = { store, waiting };
    if (!waiting || reading || before === undefined) setArrived(false);
    else if (waiting > before) setArrived(true);
  }, [store, waiting, reading]);
  return { arrived, dismiss: () => setArrived(false) };
}

export function MessageArrived(props: {
  counts: AttentionCounts | null;
  go: (path: string) => void;
}) {
  const { arrived, dismiss } = useArrived(props.counts?.messages);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-3 z-40 px-4">
      {arrived ? (
        <div
          data-testid="message-arrived"
          className="pointer-events-auto mx-auto flex w-fit max-w-full items-center gap-1 rounded-full border border-codiq-border bg-codiq-surface p-1.5 shadow-lg"
        >
          <Button type="button" size="sm" onClick={() => props.go(ATTENTION_PATHS.messages)}>
            <MessageCircle className="h-4 w-4" />
            {t("shell.message.arrived")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t("shell.message.dismiss")}
            onClick={dismiss}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      ) : null}
    </div>
  );
}
