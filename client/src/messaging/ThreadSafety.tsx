/**
 * The safety lane, modelled on Samsung's escalation path: either side can report a message from
 * the other side to Codiq's moderators, or raise the whole conversation to Codiq's support, which
 * then answers in the same thread.
 */
import { useState } from "react";
import { Flag, LifeBuoy } from "lucide-react";
import type { Conversation, ReportInput } from "./types";
import { SelectField, TextField } from "@/components/ui/field";
import { Button } from "@/components/ui/button";

const REASONS: { value: ReportInput["reason"]; label: string }[] = [
  { value: "abuse", label: "إساءة أو تهديد" },
  { value: "spam", label: "رسائل مزعجة" },
  { value: "fraud", label: "احتيال" },
  { value: "other", label: "سبب آخر" },
];
const small = "flex items-center gap-1 text-[10px] text-codiq-text-muted";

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
      <SelectField
        value={reason}
        onChange={(event) => setReason(event.target.value as ReportInput["reason"])}
        aria-label="سبب البلاغ"
        fieldSize="sm"
        data-testid="message-report-reason"
      >
        {REASONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </SelectField>
      <TextField
        value={note}
        onChange={(event) => setNote(event.target.value)}
        maxLength={500}
        placeholder="ملاحظة (اختياريّ)"
        aria-label="ملاحظة البلاغ"
        fieldSize="sm"
      />
      <div className="flex gap-3 text-xs font-bold">
        <Button variant="text" type="submit" className="min-h-11 px-2 text-codiq-danger">
          أرسل البلاغ
        </Button>
        <Button variant="text" type="button" className="min-h-11 px-2" onClick={onCancel}>
          تراجع
        </Button>
      </div>
    </form>
  );
}

export function ReportButton({ onReport }: { onReport: (input: ReportInput) => Promise<void> }) {
  const [state, setState] = useState<"idle" | "open" | "done">("idle");
  if (state === "done")
    return (
      <span className={small} data-testid="message-reported">
        وصل بلاغك إلى فريق كودك.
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
    <Button
      variant="text"
      type="button"
      onClick={() => setState("open")}
      className="min-h-11 min-w-11 px-2 text-codiq-text-muted"
      data-testid="message-report"
    >
      <Flag className="h-3 w-3" /> إبلاغ
    </Button>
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
      <p className="text-[11px] font-bold text-codiq-accent" data-testid="message-escalated">
        المحادثة لدى دعم كودك — سيردّ الفريق هنا.
      </p>
    );
  if (!open)
    return (
      <Button
        variant="text"
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-11 text-codiq-text-secondary"
        data-testid="message-escalate"
      >
        <LifeBuoy className="h-3.5 w-3.5" /> اطلب دعم كودك
      </Button>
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
      <TextField
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        maxLength={500}
        placeholder="لماذا تحتاج دعم كودك؟"
        aria-label="سبب طلب الدعم"
        fieldSize="sm"
        className="min-w-0 flex-1"
        data-testid="message-escalate-reason"
      />
      <Button variant="text" type="submit">
        ارفع المحادثة
      </Button>
    </form>
  );
}
