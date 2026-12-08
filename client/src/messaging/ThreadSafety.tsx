/**
 * The safety lane, modelled on Samsung's escalation path: either side can report a message from
 * the other side to Codiq's moderators, or raise the whole conversation to Codiq's support, which
 * then answers in the same thread.
 */
import { useState } from "react";
import { Flag, LifeBuoy } from "lucide-react";
import type { Conversation, ReportInput } from "./types";

const REASONS: { value: ReportInput["reason"]; label: string }[] = [
  { value: "abuse", label: "إساءة أو تهديد" },
  { value: "spam", label: "رسائل مزعجة" },
  { value: "fraud", label: "احتيال" },
  { value: "other", label: "سبب آخر" },
];
const field =
  "w-full rounded-xl border border-[var(--codiq-border)] bg-[var(--codiq-surface)] px-2 py-1.5 text-xs";
const small = "flex items-center gap-1 text-[10px] text-[var(--codiq-text-muted)]";

/** The reason and an optional note; a failure stays on the thread and the form stays open. */
function ReportForm({
  onReport,
  onDone,
  onCancel,
}: {
  onReport: (input: ReportInput) => Promise<void>;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState<ReportInput["reason"]>("abuse");
  const [note, setNote] = useState("");
  return (
    <form
      className="w-full max-w-xs space-y-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        void onReport({ reason, note: note.trim() || undefined }).then(onDone, () => undefined);
      }}
      data-testid="message-report-form"
    >
      <select
        value={reason}
        onChange={(event) => setReason(event.target.value as ReportInput["reason"])}
        aria-label="سبب البلاغ"
        className={field}
        data-testid="message-report-reason"
      >
        {REASONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <input
        value={note}
        onChange={(event) => setNote(event.target.value)}
        maxLength={500}
        placeholder="ملاحظة (اختياريّ)"
        aria-label="ملاحظة البلاغ"
        className={field}
      />
      <div className="flex gap-3 text-xs font-bold">
        <button type="submit" className="text-[var(--codiq-danger)]">
          أرسل البلاغ
        </button>
        <button type="button" onClick={onCancel}>
          تراجع
        </button>
      </div>
    </form>
  );
}

export function ReportButton({ onReport }: { onReport: (input: ReportInput) => Promise<void> }) {
  const [state, setState] = useState<"idle" | "open" | "done">("idle");
  if (state === "done")
    return (
      <span className={small} data-testid="message-reported">
        وصل بلاغك إلى فريق Codiq.
      </span>
    );
  if (state === "open")
    return (
      <ReportForm
        onReport={onReport}
        onDone={() => setState("done")}
        onCancel={() => setState("idle")}
      />
    );
  return (
    <button
      type="button"
      onClick={() => setState("open")}
      className={small}
      data-testid="message-report"
    >
      <Flag className="h-3 w-3" /> إبلاغ
    </button>
  );
}

/** «اطلب دعم Codiq» while not raised; the state line once it is. */
export function EscalationLine({
  conversation,
  onEscalate,
}: {
  conversation: Conversation;
  onEscalate: (reason: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const escalation = conversation.escalation;
  if (escalation && !escalation.resolvedAt)
    return (
      <p
        className="text-[11px] font-bold text-[var(--codiq-accent)]"
        data-testid="message-escalated"
      >
        المحادثة لدى دعم Codiq — سيردّ الفريق هنا.
      </p>
    );
  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-1 text-xs font-bold text-[var(--codiq-text-secondary)]"
        data-testid="message-escalate"
      >
        <LifeBuoy className="h-3.5 w-3.5" /> اطلب دعم Codiq
      </button>
    );
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (reason.trim())
          void onEscalate(reason.trim()).then(
            () => setOpen(false),
            () => undefined
          );
      }}
    >
      <input
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        maxLength={500}
        placeholder="لماذا تحتاج دعم Codiq؟"
        aria-label="سبب طلب الدعم"
        className={`${field} min-w-0 flex-1`}
        data-testid="message-escalate-reason"
      />
      <button type="submit" className="text-xs font-bold text-[var(--codiq-accent)]">
        ارفع المحادثة
      </button>
    </form>
  );
}
