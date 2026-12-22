/**
 * The service desk around a thread, modelled on Samsung's: the status and the usual wait at the
 * top, «إنهاء المحادثة», the unread-mail switch and blocking; and once closed, the two closing
 * questions — «هل حُلّت مشكلتك؟» and a score from one to five.
 */
import { useState } from "react";
import { Ban, BellOff, Bell, CheckCircle2, Star } from "lucide-react";
import { STATUS_LABELS, type Conversation, type RatingInput, type ThreadSide } from "./types";
import { LOCALE } from "@/lib/locale";
import { TextAreaField } from "@/components/ui/field";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Button } from "@/components/ui/button";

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
        className="text-xs text-codiq-text-muted"
        data-testid="message-blocked-by-other"
      >
        الطرف الآخر أوقف هذه المحادثة.
      </span>
    );
  return (
    <Button
      variant="text"
      type="button"
      onClick={() => onToggle(!blocked)}
      className="text-codiq-text-secondary"
      data-testid="message-block-toggle"
    >
      <Ban className="h-3.5 w-3.5" /> {blocked ? "إلغاء الحظر" : "حظر"}
    </Button>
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
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-codiq-text-secondary">
        <span data-testid="message-status">{STATUS_LABELS[conversation.status]}</span>
        <div className="flex flex-wrap items-center gap-3">
          {closed ? null : (
            <Button
              variant="text"
              type="button"
              onClick={onClose}
              className="text-codiq-text-secondary"
              data-testid="message-close"
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> إنهاء المحادثة
            </Button>
          )}
          <Button
            variant="text"
            type="button"
            onClick={() => onMute(!conversation.muted)}
            className="text-codiq-text-secondary"
            data-testid="message-mute-toggle"
          >
            {conversation.muted ? (
              <Bell className="h-3.5 w-3.5" />
            ) : (
              <BellOff className="h-3.5 w-3.5" />
            )}
            {conversation.muted ? "شغّل تنبيه البريد" : "أوقف تنبيه البريد"}
          </Button>
          <BlockButton conversation={conversation} onToggle={onBlock} />
        </div>
      </div>
      {side !== "store" && conversation.typicalReply && !closed ? (
        <p
          className="text-[11px] text-codiq-text-muted"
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
            className={`h-6 w-6 ${score <= value ? "fill-codiq-warning text-codiq-warning" : "text-codiq-text-muted"}`}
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
  const submit = async () => {
    if (resolved === null || !score) return;
    setBusy(true);
    await onRate({ score, resolved, ...(comment.trim() ? { comment: comment.trim() } : {}) });
    setBusy(false);
  };
  return (
    <Card look="sm line" className="space-y-3" data-testid="message-rating-form">
      <p className="text-sm font-black text-codiq-text">هل حُلّت مشكلتك؟</p>
      <div className="flex gap-2">
        <Chip on={resolved === true} onClick={() => setResolved(true)}>
          نعم
        </Chip>
        <Chip on={resolved === false} onClick={() => setResolved(false)}>
          لا
        </Chip>
      </div>
      <p className="text-sm font-black text-codiq-text">كيف تقيّم الخدمة؟</p>
      <Stars value={score} onPick={setScore} />
      <TextAreaField
        value={comment}
        onChange={(event) => setComment(event.target.value)}
        maxLength={500}
        rows={2}
        placeholder="ملاحظة للمتجر (اختياريّ)"
        aria-label="ملاحظة"
        className="resize-none"
      />
      <Button
        size="xs"
        type="button"
        disabled={busy || resolved === null || !score}
        onClick={() => void submit()}
        data-testid="message-rating-submit"
      >
        أرسل التقييم
      </Button>
    </Card>
  );
}

/** Under a closed conversation: what happens next, and the rating once given. */
export function ClosedNote({ conversation }: { conversation: Conversation }) {
  const { rating } = conversation;
  return (
    <p
      className="rounded-2xl bg-codiq-surface-sunken px-3 py-2 text-xs text-codiq-text-secondary"
      data-testid="message-closed-note"
    >
      انتهت هذه المحادثة. اكتب رسالة جديدة لتفتحها من جديد.
      {rating
        ? ` قُيّمت بـ ${rating.score.toLocaleString(LOCALE)} من ٥ — ${rating.resolved ? "حُلّت" : "لم تُحلّ"}.`
        : ""}
    </p>
  );
}
