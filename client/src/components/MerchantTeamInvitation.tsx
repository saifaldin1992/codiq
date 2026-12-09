/**
 * ق-282 (owner, أ) — inviting someone who already works on the platform to the merchant's own
 * team: the owner's confirmation, and the line that says the invitation is still waiting.
 */
import { Button } from "@/components/ui/button";
import type { Member } from "./MerchantTeamPanel";
import { LOCALE } from "@/lib/locale";

const until = new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "long" });

/** Sent once the owner confirmed he means that person; the server mails him the invitation. */
export async function invite(email: string, roleCode: Member["roleCode"]) {
  const response = await fetch("/api/merchant/team", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, roleCode, inviteExisting: true }),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error?.message ?? "تعذّر إرسال الدعوة.");
}

const inviteText = (email: string) =>
  [
    `«${email}» لموظّفٍ مسجّل على المنصّة.`,
    "إن كان هو الشخص الذي تقصده فسنرسل له دعوة بالبريد،",
    "يقبلها بتسجيل دخوله بكلمة مروره هو خلال سبعة أيّام.",
    "لن يتغيّر شيءٌ في حسابه، ولن ينضمّ إلى فريقك إلا إذا قبل بنفسه.",
  ].join(" ");

/** ق-228/ق-282: the question the server's refusal asks, put to the owner in his words. */
export function InviteExisting(props: { email: string; onSend: () => void; onCancel: () => void }) {
  return (
    <div
      data-testid="merchant-team-invite-confirm"
      className="space-y-3 rounded-2xl bg-codiq-accent-soft p-4 text-sm leading-7 sm:col-span-2"
    >
      <p className="text-codiq-text">{inviteText(props.email)}</p>
      <div className="flex gap-2">
        <Button type="button" data-testid="merchant-team-invite" onClick={props.onSend}>
          أرسل الدعوة
        </Button>
        <Button type="button" variant="outline" onClick={props.onCancel}>
          إلغاء
        </Button>
      </div>
    </div>
  );
}

export function InvitationLine({ member }: { member: Member }) {
  if (!member.invitationPending) return null;
  const text = member.invitationExpired
    ? "انتهت مدّة الدعوة دون ردّ — أعد إرسالها إن أردت."
    : `دُعي بالبريد، وينتظر قبوله حتّى ${until.format(new Date(member.invitationExpiresAt ?? ""))}.`;
  return (
    <p
      data-testid="merchant-team-invitation"
      className="text-xs font-semibold text-codiq-warning"
    >
      {text}
    </p>
  );
}
