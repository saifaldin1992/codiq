/**
 * ق-228: the address already belongs to a staff member on the platform. One
 * person may work in two shops — but he decides: confirming sends him an
 * INVITATION, accepted only by him at this store's sign-in.
 */
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

/** A team row that is an invitation the employee has not accepted: it grants nothing yet. */
export function TeamInvitationBadge() {
  return (
    <p
      data-testid="team-invitation-pending"
      className="mt-1 text-[11px] font-bold text-[var(--codiq-text-secondary)]"
    >
      دعوة بانتظار قبوله — لا يدخل متجرك قبل أن يقبل.
    </p>
  );
}

export function TeamInvitePrompt({
  email,
  busy,
  onConfirm,
  onCancel,
}: {
  email: string;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div
      data-testid="team-link-existing"
      className="mt-5 rounded-2xl border border-[var(--codiq-warning-border)] bg-[var(--codiq-warning-soft)] p-4"
    >
      <p className="text-sm font-bold text-[var(--codiq-text)]">
        هذا البريد مسجَّل لموظّف على المنصّة
      </p>
      <p className="mt-1 text-sm leading-7 text-[var(--codiq-text-secondary)]">
        إن كان{" "}
        <span dir="ltr" className="font-bold">
          {email}
        </span>{" "}
        هو الشخص نفسه، ادعُه: لا يُضاف <strong>إلا إذا قبل بنفسه</strong> عند دخوله بكلمة مروره هو،
        ولن ترى شيئاً من متاجره الأخرى. وإن لم يكن هو، اطلب بريداً يخصّه.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          data-testid="team-link-confirm"
          disabled={busy}
          onClick={onConfirm}
          className="rounded-xl bg-[var(--codiq-accent)] text-white hover:bg-[var(--codiq-accent-hover)]"
        >
          {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : "نعم، أرسل له دعوة"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={busy}
          onClick={onCancel}
          className="rounded-xl text-[var(--codiq-text-secondary)]"
        >
          إلغاء
        </Button>
      </div>
    </div>
  );
}
