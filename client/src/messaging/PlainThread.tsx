/**
 * A plain conversation — messages and a box to write — for the channels with no assistant and
 * no cards: the platform and a store (ر-ب), and support inside an escalated conversation.
 */
import { useState } from "react";
import { LoaderCircle, Send } from "lucide-react";

export type PlainMessage = {
  id: string;
  author: string;
  mine: boolean;
  body: string;
  deleted?: boolean;
  createdAt: string;
};

const time = (iso: string) =>
  new Date(iso).toLocaleString("ar-IQ", { dateStyle: "short", timeStyle: "short" });

function PlainComposer({
  onSend,
  placeholder,
  testId,
}: {
  onSend: (body: string) => Promise<boolean>;
  placeholder: string;
  testId: string;
}) {
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!draft.trim() || busy) return;
        setBusy(true);
        void onSend(draft.trim())
          .then((sent) => sent && setDraft(""))
          .finally(() => setBusy(false));
      }}
    >
      <textarea
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        rows={2}
        maxLength={4000}
        placeholder={placeholder}
        aria-label={placeholder}
        className="w-full rounded-xl border border-[var(--codiq-border)] bg-[var(--codiq-surface)] p-2 text-sm"
        data-testid={`${testId}-input`}
      />
      <button
        type="submit"
        disabled={!draft.trim() || busy}
        aria-label="إرسال"
        className="rounded-xl bg-[var(--codiq-accent)] p-2.5 text-[var(--codiq-surface)] disabled:opacity-50"
        data-testid={`${testId}-send`}
      >
        {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
      </button>
    </form>
  );
}

export function PlainThread({
  messages,
  onSend,
  placeholder = "اكتب رسالتك",
  testId,
}: {
  messages: PlainMessage[];
  /** Absent: the thread is read-only. Resolves true once sent. */
  onSend?: (body: string) => Promise<boolean>;
  placeholder?: string;
  testId: string;
}) {
  return (
    <div className="space-y-3" data-testid={testId}>
      <ol className="max-h-[420px] space-y-2 overflow-y-auto">
        {messages.length === 0 ? (
          <li className="text-sm text-[var(--codiq-text-muted)]">لا رسائل بعد.</li>
        ) : null}
        {messages.map((message) => (
          <li
            key={message.id}
            className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${message.mine ? "ms-auto bg-[var(--codiq-accent-soft)]" : "bg-[var(--codiq-surface-sunken)]"}`}
          >
            <p className="text-[11px] font-bold text-[var(--codiq-text-secondary)]">
              {message.author} · {time(message.createdAt)}
            </p>
            <p className="whitespace-pre-wrap">
              {message.deleted ? (
                <i className="text-[var(--codiq-text-muted)]">حُذفت</i>
              ) : (
                message.body
              )}
            </p>
          </li>
        ))}
      </ol>
      {onSend ? <PlainComposer onSend={onSend} placeholder={placeholder} testId={testId} /> : null}
    </div>
  );
}
