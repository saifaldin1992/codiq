/** One message in a conversation: who wrote it and when, its words or its card, and its actions. */
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { arMessaging as words } from "@/i18n/ar-messaging";
import { clock } from "@/lib/locale";
import { MessageCardView } from "./MessageCards";
import { ReportButton } from "./ThreadSafety";
import { AUTHOR_LABELS, type Message, type ReportInput, type ThreadSide } from "./types";

type Props = {
  message: Message;
  side: ThreadSide;
  onAction?: (action: string) => void;
  onDelete: () => void;
  onReport: (input: ReportInput) => Promise<void>;
};

function Words({ message }: { message: Message }) {
  if (message.deleted)
    return (
      <p className="rounded-2xl bg-codiq-surface-sunken px-3 py-2 text-xs italic text-codiq-text-muted">
        {words.deleted}
      </p>
    );
  const look = message.mine
    ? "bg-codiq-accent text-codiq-on-fill"
    : "bg-codiq-surface text-codiq-text";
  return (
    <p className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3 py-2 text-sm ${look}`}>
      {message.body}
    </p>
  );
}

export function Bubble({ message, side, onAction, onDelete, onReport }: Props) {
  const human = message.authorKind !== "assistant" && message.authorKind !== "support";
  const text = message.kind === "text" && !message.deleted;
  return (
    <div
      className={`flex flex-col gap-1 ${message.mine ? "items-start" : "items-end"}`}
      data-testid={`message-${message.authorKind}`}
    >
      <span className="text-[10px] font-bold text-codiq-text-muted">
        {AUTHOR_LABELS[message.authorKind]} ·{" "}
        <time dateTime={message.createdAt}>{clock(message.createdAt)}</time>
      </span>
      <Words message={message} />
      {message.card && !message.deleted ? (
        <MessageCardView card={message.card} side={side} onAction={onAction} />
      ) : null}
      {message.mine && text ? (
        <Button
          variant="text"
          type="button"
          onClick={onDelete}
          className="min-h-11 min-w-11 px-2 text-codiq-text-muted"
          data-testid="message-delete"
        >
          <Trash2 className="h-3 w-3" /> {words.delete}
        </Button>
      ) : null}
      {!message.mine && human && text ? <ReportButton onReport={onReport} /> : null}
    </div>
  );
}
