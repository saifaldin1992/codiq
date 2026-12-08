/**
 * One conversation, for either side: messages oldest to newest, older ones on request, new ones
 * asked for every fifteen seconds while the page is in view (spec §٥), the composer, delete for
 * what this side wrote, and block. Every request goes through the `api` the screen hands in.
 */
import { useState } from "react";
import { CircleAlert, LoaderCircle, Send, Trash2 } from "lucide-react";
import { MessageCardView } from "./MessageCards";
import { ClosedNote, DeskBar, RatingForm } from "./ThreadDesk";
import { EscalationLine, ReportButton } from "./ThreadSafety";
import { errorText, useThread } from "./useThread";
import {
  AUTHOR_LABELS,
  type Conversation,
  type Message,
  type RatingInput,
  type ReportInput,
  type ThreadApi,
  type ThreadSide,
} from "./types";

function Bubble({
  message,
  side,
  onAction,
  onDelete,
  onReport,
}: {
  message: Message;
  side: ThreadSide;
  onAction?: (action: string) => void;
  onDelete: () => void;
  onReport: (input: ReportInput) => Promise<void>;
}) {
  const human = message.authorKind !== "assistant" && message.authorKind !== "support";
  return (
    <li
      className={`flex flex-col gap-1 ${message.mine ? "items-start" : "items-end"}`}
      data-testid={`message-${message.authorKind}`}
    >
      <span className="text-[10px] font-bold text-[var(--codiq-text-muted)]">
        {AUTHOR_LABELS[message.authorKind]}
      </span>
      {message.deleted ? (
        <p className="rounded-2xl bg-[var(--codiq-surface-sunken)] px-3 py-2 text-xs italic text-[var(--codiq-text-muted)]">
          حُذفت هذه الرسالة
        </p>
      ) : (
        <p
          className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3 py-2 text-sm ${message.mine ? "bg-[var(--codiq-accent)] text-[var(--codiq-surface)]" : "bg-[var(--codiq-surface)] text-[var(--codiq-text)]"}`}
        >
          {message.body}
        </p>
      )}
      {message.card && !message.deleted ? (
        <MessageCardView card={message.card} side={side} onAction={onAction} />
      ) : null}
      {message.mine && message.kind === "text" && !message.deleted ? (
        <button
          type="button"
          onClick={onDelete}
          className="flex items-center gap-1 text-[10px] text-[var(--codiq-text-muted)]"
          data-testid="message-delete"
        >
          <Trash2 className="h-3 w-3" /> حذف
        </button>
      ) : null}
      {!message.mine && human && message.kind === "text" && !message.deleted ? (
        <ReportButton onReport={onReport} />
      ) : null}
    </li>
  );
}

export type SavedReply = { id: string; title: string; body: string };

function Composer({
  disabled,
  onSend,
  savedReplies,
}: {
  disabled: boolean;
  onSend: (body: string) => Promise<boolean>;
  savedReplies?: SavedReply[];
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    if (await onSend(text.trim())) setText("");
    setBusy(false);
  };
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      {savedReplies?.length ? (
        <select
          value=""
          onChange={(event) => {
            const picked = savedReplies.find((reply) => reply.id === event.target.value);
            if (picked) setText(picked.body);
          }}
          aria-label="ردّ جاهز"
          className="w-full rounded-xl border border-[var(--codiq-border)] bg-[var(--codiq-surface)] px-2 py-1.5 text-xs"
          data-testid="message-saved-reply"
        >
          <option value="">ردّ جاهز…</option>
          {savedReplies.map((reply) => (
            <option key={reply.id} value={reply.id}>
              {reply.title}
            </option>
          ))}
        </select>
      ) : null}
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        disabled={disabled}
        maxLength={2000}
        rows={2}
        placeholder={disabled ? "المحادثة محظورة" : "اكتب رسالتك…"}
        aria-label="رسالتك"
        className="min-w-0 flex-1 resize-none rounded-2xl border border-[var(--codiq-border)] bg-[var(--codiq-surface)] px-3 py-2 text-sm text-[var(--codiq-text)]"
        data-testid="message-input"
      />
      <button
        type="submit"
        disabled={disabled || busy || !text.trim()}
        aria-label="أرسل"
        className="rounded-full bg-[var(--codiq-accent)] p-3 text-[var(--codiq-surface)] disabled:opacity-50"
        data-testid="message-send"
      >
        {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
      </button>
    </form>
  );
}

/** Report and escalate (ر-ب): a failure shows on the thread, and the caller's form stays open. */
function useSafetyActions(api: ThreadApi, state: ReturnType<typeof useThread>) {
  const report = (id: string, input: ReportInput) =>
    api.report(id, input).then(
      () => state.setFailure(null),
      (error) => {
        state.setFailure(errorText(error));
        throw error;
      }
    );
  // Raising writes a note into the thread: read what came after the last message.
  const escalate = (reason: string) =>
    api.escalate(reason).then(
      (result) => {
        state.setConversation(result.conversation);
        state.setFailure(null);
        const after = state.lastId();
        return api
          .load(after ? `?after=${encodeURIComponent(after)}` : "")
          .then((page) => state.merge(page.messages));
      },
      (error) => {
        state.setFailure(errorText(error));
        throw error;
      }
    );
  return { report, escalate };
}

/** Sending, deleting, blocking and the desk's actions, each reporting its failure on the thread. */
function useThreadActions(api: ThreadApi, state: ReturnType<typeof useThread>) {
  const send = async (input: { body?: string; action?: string }) => {
    try {
      state.merge((await api.send(input)).messages);
      state.setFailure(null);
      return true;
    } catch (error) {
      state.setFailure(errorText(error));
      return false;
    }
  };
  const remove = (id: string) =>
    void api
      .remove(id)
      .then(() =>
        state.setMessages((current) =>
          current.map((m) => (m.id === id ? { ...m, deleted: true, body: "", card: null } : m))
        )
      )
      .catch((error) => state.setFailure(errorText(error)));
  const settle = (work: Promise<{ conversation: Conversation }>) =>
    work
      .then((result) => state.setConversation(result.conversation))
      .catch((error) => state.setFailure(errorText(error)));
  const block = (on: boolean) => void settle(api.block(on));
  // Closing writes the rating card into the thread: read what came after the last message.
  const close = () =>
    void settle(api.close()).then(() => {
      const after = state.lastId();
      return api
        .load(after ? `?after=${encodeURIComponent(after)}` : "")
        .then((page) => state.merge(page.messages));
    });
  const rate = (input: RatingInput) => (api.rate ? settle(api.rate(input)) : Promise.resolve());
  const mute = (muted: boolean) =>
    void api
      .mute(muted)
      .then(() => state.setConversation((current) => (current ? { ...current, muted } : current)))
      .catch((error) => state.setFailure(errorText(error)));
  return { send, remove, block, close, rate, mute };
}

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
  const safety = useSafetyActions(api, state);
  if (!conversation)
    return failure ? <Failure text={failure} /> : <LoaderCircle className="mx-auto animate-spin" />;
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
      <EscalationLine conversation={conversation} onEscalate={safety.escalate} />
      {state.olderCursor ? (
        <button
          type="button"
          onClick={() => void state.loadOlder()}
          className="w-full text-xs font-bold text-[var(--codiq-accent)]"
        >
          رسائل أقدم
        </button>
      ) : null}
      <ol className="space-y-3">
        {messages.map((message) => (
          <Bubble
            key={message.id}
            message={message}
            side={side}
            onAction={onAction}
            onDelete={() => actions.remove(message.id)}
            onReport={(input) => safety.report(message.id, input)}
          />
        ))}
      </ol>
      {closed ? <ClosedNote conversation={conversation} /> : null}
      {closed && buyer && !conversation.rating && api.rate ? (
        <RatingForm onRate={actions.rate} />
      ) : null}
      <Failure text={failure} />
      <Composer
        disabled={Boolean(conversation.blocked)}
        onSend={(body) => actions.send({ body })}
        savedReplies={savedReplies}
      />
    </section>
  );
}

export function Failure({ text }: { text: string | null }) {
  return text ? (
    <p
      className="flex items-center gap-2 rounded-2xl bg-[var(--codiq-danger-soft)] px-3 py-2 text-xs font-semibold text-[var(--codiq-danger)]"
      data-testid="message-error"
    >
      <CircleAlert className="h-4 w-4 shrink-0" /> {text}
    </p>
  ) : null;
}
