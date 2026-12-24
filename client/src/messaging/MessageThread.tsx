/**
 * One conversation, for either side: its messages (ThreadList), the composer, delete for what this
 * side wrote, and the desk around it. Every request goes through the `api` the screen hands in.
 */
import { LoadingSkeleton } from "@/components/ui/skeleton";
import { NotRead } from "@/components/ui/not-read";
import { Notice } from "@/components/ui/notice";
import { Bubble } from "./Bubble";
import { Composer, type SavedReply } from "./Composer";
import { ClosedNote, DeskBar, RatingForm } from "./ThreadDesk";
import { ThreadList } from "./ThreadList";
import { EscalationLine } from "./ThreadSafety";
import type { ThreadApi, ThreadSide } from "./types";
import { useThread } from "./useThread";
import { useThreadActions } from "./useThreadActions";

export function MessageThread({
  api,
  side,
  savedReplies,
}: {
  api: ThreadApi;
  side: ThreadSide;
  /** The store's ready answers, offered in its composer. */
  savedReplies?: SavedReply[];
}) {
  const state = useThread(api);
  const { conversation, messages, failure } = state;
  const actions = useThreadActions(api, state);
  if (!conversation) {
    const again = () => void state.first();
    if (failure) return <NotRead why={failure} onRetry={again} testId="message-error" />;
    return <LoadingSkeleton shape="lines" />;
  }
  const buyer = side !== "store";
  const closed = conversation.status === "closed";
  // The buttons answer while the assistant does — and a closed round reopens with it.
  const onAction =
    buyer && (conversation.assistantActive || closed) && !conversation.blocked
      ? (action: string) => void actions.send({ action })
      : undefined;
  return (
    <section className="space-y-3" data-testid="message-thread">
      <DeskBar
        conversation={conversation}
        side={side}
        onClose={actions.close}
        onMute={actions.mute}
        onBlock={actions.block}
      />
      <EscalationLine conversation={conversation} onEscalate={actions.escalate} />
      <ThreadList messages={messages} loadOlder={state.loadOlder}>
        {(message) => (
          <Bubble
            message={message}
            side={side}
            onAction={onAction}
            onDelete={() => void actions.remove(message.id)}
            onReport={(input) => actions.report(message.id, input)}
          />
        )}
      </ThreadList>
      {closed ? <ClosedNote conversation={conversation} /> : null}
      {closed && buyer && !conversation.rating && api.rate ? (
        <RatingForm onRate={actions.rate} />
      ) : null}
      <Failure text={failure} />
      <Composer
        testId="message"
        maxLength={2000}
        blocked={Boolean(conversation.blocked)}
        onSend={(body) => actions.send({ body })}
        savedReplies={savedReplies}
      />
    </section>
  );
}

export function Failure({ text }: { text: string | null }) {
  return text ? (
    <Notice tone="danger" size="sm" testId="message-error">
      {text}
    </Notice>
  ) : null;
}
