/**
 * One conversation, for either side: messages oldest to newest, older ones on request, new ones
 * asked for every fifteen seconds while the page is in view (spec §٥), the composer, delete for
 * what this side wrote, and block. Every request goes through the `api` the screen hands in.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Ban, CircleAlert, LoaderCircle, Send, Trash2 } from "lucide-react";
import { MessageCardView } from "./MessageCards";
import {
  AUTHOR_LABELS,
  STATUS_LABELS,
  type Conversation,
  type Message,
  type ThreadApi,
} from "./types";

const POLL_MS = 15_000;
const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "تعذّر الاتّصال. حاول مرّة أخرى.";

function useThread(api: ThreadApi) {
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [olderCursor, setOlderCursor] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const last = useRef<string | null>(null);
  const merge = useCallback((incoming: Message[]) => {
    if (!incoming.length) return;
    setMessages((current) => {
      const seen = new Set(current.map((message) => message.id));
      return [...current, ...incoming.filter((message) => !seen.has(message.id))];
    });
    last.current = incoming.at(-1)!.id;
  }, []);
  useEffect(() => {
    let live = true;
    api
      .load("")
      .then((page) => {
        if (!live) return;
        setConversation(page.conversation);
        setMessages(page.messages);
        setOlderCursor(page.nextCursor);
        last.current = page.messages.at(-1)?.id ?? null;
      })
      .catch((error) => live && setFailure(errorText(error)));
    const timer = window.setInterval(() => {
      if (document.hidden || !last.current) return;
      void api
        .load(`?after=${encodeURIComponent(last.current)}`)
        .then((page) => {
          setConversation(page.conversation);
          merge(page.messages);
        })
        .catch(() => undefined);
    }, POLL_MS);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [api, merge]);
  const loadOlder = useCallback(async () => {
    if (!olderCursor) return;
    const page = await api.load(`?cursor=${encodeURIComponent(olderCursor)}`);
    setMessages((current) => [...page.messages, ...current]);
    setOlderCursor(page.nextCursor);
  }, [api, olderCursor]);
  return {
    conversation,
    setConversation,
    messages,
    setMessages,
    merge,
    olderCursor,
    loadOlder,
    failure,
    setFailure,
  };
}

function Bubble({
  message,
  side,
  onAction,
  onDelete,
}: {
  message: Message;
  side: "shopper" | "store";
  onAction?: (action: string) => void;
  onDelete: () => void;
}) {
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
    </li>
  );
}

function Composer({
  disabled,
  onSend,
}: {
  disabled: boolean;
  onSend: (body: string) => Promise<boolean>;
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
      className="flex items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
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

function BlockBar({
  conversation,
  onToggle,
}: {
  conversation: Conversation;
  onToggle: (on: boolean) => void;
}) {
  const blocked = conversation.blocked;
  if (blocked && !blocked.byMe)
    return (
      <p className="text-xs text-[var(--codiq-text-muted)]" data-testid="message-blocked-by-other">
        الطرف الآخر أوقف هذه المحادثة.
      </p>
    );
  return (
    <button
      type="button"
      onClick={() => onToggle(!blocked)}
      className="flex items-center gap-1 text-xs font-bold text-[var(--codiq-text-secondary)]"
      data-testid="message-block-toggle"
    >
      <Ban className="h-3.5 w-3.5" /> {blocked ? "إلغاء الحظر" : "حظر"}
    </button>
  );
}

/** Sending, deleting and blocking, each reporting its failure on the thread. */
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
  const block = (on: boolean) =>
    void api
      .block(on)
      .then((result) => state.setConversation(result.conversation))
      .catch((error) => state.setFailure(errorText(error)));
  return { send, remove, block };
}

export function MessageThread({ api, side }: { api: ThreadApi; side: "shopper" | "store" }) {
  const state = useThread(api);
  const { conversation, messages, failure } = state;
  const { send, remove, block } = useThreadActions(api, state);
  if (!conversation)
    return failure ? <Failure text={failure} /> : <LoaderCircle className="mx-auto animate-spin" />;
  const onAction =
    side === "shopper" && conversation.assistantActive && !conversation.blocked
      ? (action: string) => void send({ action })
      : undefined;
  return (
    <section className="space-y-3" data-testid="message-thread">
      <div className="flex items-center justify-between text-xs text-[var(--codiq-text-secondary)]">
        <span data-testid="message-status">{STATUS_LABELS[conversation.status]}</span>
        <BlockBar conversation={conversation} onToggle={block} />
      </div>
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
            onDelete={() => remove(message.id)}
          />
        ))}
      </ol>
      <Failure text={failure} />
      <Composer disabled={Boolean(conversation.blocked)} onSend={(body) => send({ body })} />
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
