/**
 * ق-484 — the messages of any conversation on the screen: a box of its own that opens on the last
 * one, a line for each day, older ones on request, and «رسائل جديدة» when one comes while he
 * reads further up.
 */
import { type ReactNode, useState } from "react";
import { ArrowDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { arMessaging as words } from "@/i18n/ar-messaging";
import { day } from "@/lib/locale";
import { useThreadEnd } from "./useThreadEnd";

type Shown = { id: string; mine: boolean; createdAt: string };

export function ThreadList<M extends Shown>(props: {
  messages: M[];
  /** The older ones; null when there are none. */
  loadOlder: (() => Promise<void>) | null;
  children: (message: M) => ReactNode;
}) {
  const { messages, loadOlder } = props;
  const { box, onScroll, below, toEnd } = useThreadEnd(messages);
  const [busy, setBusy] = useState(false);
  const older = () => {
    setBusy(true);
    void loadOlder?.().finally(() => setBusy(false));
  };
  return (
    <div className="relative">
      <div
        ref={box}
        onScroll={onScroll}
        role="log"
        aria-label={words.list}
        tabIndex={0}
        className="max-h-[50dvh] overflow-y-auto overscroll-contain [overflow-anchor:none]"
        data-testid="thread-messages"
      >
        {loadOlder ? (
          <Button variant="text" type="button" disabled={busy} onClick={older} className="w-full">
            {words.older}
          </Button>
        ) : null}
        {messages.length ? null : <p className="text-sm text-codiq-text-muted">{words.empty}</p>}
        <ol className="space-y-3">
          {messages.map((message, at) => (
            <li key={message.id} className="space-y-3">
              {at === 0 || day(messages[at - 1].createdAt) !== day(message.createdAt) ? (
                <p className="text-center text-[11px] text-codiq-text-muted">
                  {day(message.createdAt)}
                </p>
              ) : null}
              {props.children(message)}
            </li>
          ))}
        </ol>
      </div>
      {below ? (
        <Button
          size="xs"
          type="button"
          onClick={toEnd}
          className="absolute inset-x-0 bottom-2 mx-auto w-fit shadow"
          data-testid="thread-new-below"
        >
          <ArrowDown className="h-3.5 w-3.5" /> {words.newBelow}
        </Button>
      ) : null}
    </div>
  );
}
