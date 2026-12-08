/**
 * The service desk around a thread, modelled on Samsung's: the status and the usual wait at the
 * top, «إنهاء المحادثة», the unread-mail switch and blocking; and once closed, the two closing
 * questions — «هل حُلّت مشكلتك؟» and a score from one to five.
 */
import { useState } from "react";
import { Ban, BellOff, Bell, CheckCircle2, Star } from "lucide-react";
import { STATUS_LABELS, type Conversation, type RatingInput, type ThreadSide } from "./types";

const chip = "flex items-center gap-1 text-xs font-bold text-[var(--codiq-text-secondary)]";

function BlockButton({
  conversation,
  onToggle,
}: {
  conversation: Conversation;
  onToggle: (on: boolean) => void;
}) {
  const blocked = conversation.blocked;
  if (blocked && !blocked.byMe)
    return (
      <span
        className="text-xs text-[var(--codiq-text-muted)]"
        data-testid="message-blocked-by-other"
      >
        الطرف الآخر أوقف هذه المحادثة.
      </span>
    );
  return (
    <button
      type="button"
      onClick={() => onToggle(!blocked)}
      className={chip}
      data-testid="message-block-toggle"
    >
      <Ban className="h-3.5 w-3.5" /> {blocked ? "إلغاء الحظر" : "حظر"}
    </button>
  );
}

export function DeskBar({
  conversation,
  side,
  onClose,
  onMute,
  onBlock,
}: {
  conversation: Conversation;
  side: ThreadSide;
  onClose: () => void;
  onMute: (muted: boolean) => void;
  onBlock: (on: boolean) => void;
}) {
  const closed = conversation.status === "closed";
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--codiq-text-secondary)]">
        <span data-testid="message-status">{STATUS_LABELS[conversation.status]}</span>
        <div className="flex flex-wrap items-center gap-3">
          {closed ? null : (
            <button type="button" onClick={onClose} className={chip} data-testid="message-close">
              <CheckCircle2 className="h-3.5 w-3.5" /> إنهاء المحادثة
            </button>
          )}
          <button
            type="button"
            onClick={() => onMute(!conversation.muted)}
            className={chip}
            data-testid="message-mute-toggle"
          >
            {conversation.muted ? (
              <Bell className="h-3.5 w-3.5" />
            ) : (
              <BellOff className="h-3.5 w-3.5" />
            )}
            {conversation.muted ? "شغّل تنبيه البريد" : "أوقف تنبيه البريد"}
          </button>
          <BlockButton conversation={conversation} onToggle={onBlock} />
        </div>
      </div>
      {side !== "store" && conversation.typicalReply && !closed ? (
        <p
          className="text-[11px] text-[var(--codiq-text-muted)]"
          data-testid="message-typical-reply"
        >
          يردّ هذا المتجر عادةً {conversation.typicalReply}.
        </p>
      ) : null}
    </div>
  );
}

function Stars({ value, onPick }: { value: number; onPick: (score: number) => void }) {
  return (
    <div className="flex gap-1" role="radiogroup" aria-label="التقييم من ١ إلى ٥">
      {[1, 2, 3, 4, 5].map((score) => (
        <button
          key={score}
          type="button"
          role="radio"
          aria-checked={value === score}
          aria-label={`${score} من ٥`}
          onClick={() => onPick(score)}
          data-testid={`message-rating-star-${score}`}
        >
          <Star
            className={`h-6 w-6 ${score <= value ? "fill-[var(--codiq-warning)] text-[var(--codiq-warning)]" : "text-[var(--codiq-text-muted)]"}`}
          />
        </button>
      ))}
    </div>
  );
}

/** Shown to the buyer under a closed conversation he has not rated yet. */
export function RatingForm({ onRate }: { onRate: (input: RatingInput) => Promise<void> }) {
  const [resolved, setResolved] = useState<boolean | null>(null);
  const [score, setScore] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const choice = (on: boolean) =>
    `rounded-full border px-3 py-1.5 text-xs font-bold ${resolved === on ? "border-[var(--codiq-accent)] bg-[var(--codiq-accent)] text-[var(--codiq-surface)]" : "border-[var(--codiq-border)] text-[var(--codiq-text)]"}`;
  const submit = async () => {
    if (resolved === null || !score) return;
    setBusy(true);
    await onRate({ score, resolved, ...(comment.trim() ? { comment: comment.trim() } : {}) });
    setBusy(false);
  };
  return (
    <div
      className="space-y-3 rounded-2xl border border-[var(--codiq-border)] bg-[var(--codiq-surface)] p-4"
      data-testid="message-rating-form"
    >
      <p className="text-sm font-black text-[var(--codiq-text)]">هل حُلّت مشكلتك؟</p>
      <div className="flex gap-2">
        <button type="button" className={choice(true)} onClick={() => setResolved(true)}>
          نعم
        </button>
        <button type="button" className={choice(false)} onClick={() => setResolved(false)}>
          لا
        </button>
      </div>
      <p className="text-sm font-black text-[var(--codiq-text)]">كيف تقيّم الخدمة؟</p>
      <Stars value={score} onPick={setScore} />
      <textarea
        value={comment}
        onChange={(event) => setComment(event.target.value)}
        maxLength={500}
        rows={2}
        placeholder="ملاحظة للمتجر (اختياريّ)"
        aria-label="ملاحظة"
        className="w-full resize-none rounded-xl border border-[var(--codiq-border)] bg-[var(--codiq-surface)] px-3 py-2 text-sm"
      />
      <button
        type="button"
        disabled={busy || resolved === null || !score}
        onClick={() => void submit()}
        className="rounded-full bg-[var(--codiq-accent)] px-4 py-2 text-xs font-bold text-[var(--codiq-surface)] disabled:opacity-50"
        data-testid="message-rating-submit"
      >
        أرسل التقييم
      </button>
    </div>
  );
}

/** Under a closed conversation: what happens next, and the rating once given. */
export function ClosedNote({ conversation }: { conversation: Conversation }) {
  const { rating } = conversation;
  return (
    <p
      className="rounded-2xl bg-[var(--codiq-surface-sunken)] px-3 py-2 text-xs text-[var(--codiq-text-secondary)]"
      data-testid="message-closed-note"
    >
      انتهت هذه المحادثة. اكتب رسالة جديدة لتفتحها من جديد.
      {rating
        ? ` قُيّمت بـ ${rating.score.toLocaleString("ar-IQ")} من ٥ — ${rating.resolved ? "حُلّت" : "لم تُحلّ"}.`
        : ""}
    </p>
  );
}
