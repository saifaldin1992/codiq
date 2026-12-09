/**
 * Phase 32 (ق-270, ق-276) — the owner's own team above his stores: a manager runs every store
 * with full store permissions; an accountant reads the finance only. The server decides every
 * request; this screen only shows and asks.
 */
import { useCallback, useEffect, useState } from "react";
import { CircleAlert, LoaderCircle, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";

type Member = {
  id: string;
  roleCode: "manager" | "accountant";
  isActive: boolean;
  email: string;
  displayName: string;
  passwordPending: boolean;
};

const EMPTY_TEAM = "لم تُضف أحداً إلى فريقك الإداريّ بعد.";
const ROLE_HINTS = {
  manager: "يعمل في كلّ متاجرك بصلاحيّات المتجر كاملة، وينتقل بينها.",
  accountant: "يقرأ تقرير الماليّة والمحفظة والتسويات فقط — لا يفتح أيّ متجر.",
} as const;

function RoleSelect(props: {
  label: string;
  value: Member["roleCode"];
  onChange: (event: { target: { value: string } }) => void;
}) {
  return (
    <select
      aria-label={props.label}
      value={props.value}
      onChange={props.onChange}
      className="h-10 rounded-xl border border-[var(--codiq-border)] bg-[var(--codiq-surface)] px-3 text-sm"
    >
      <option value="manager">مدير</option>
      <option value="accountant">محاسب</option>
    </select>
  );
}

function ErrorLine({ text }: { text: string | null }) {
  return text ? (
    <p className="flex items-center gap-2 rounded-2xl bg-[var(--codiq-danger-soft)] px-4 py-3 text-sm font-semibold text-[var(--codiq-danger)] sm:col-span-2">
      <CircleAlert className="h-4 w-4 shrink-0" /> {text}
    </p>
  ) : null;
}

async function call(path: string, init: RequestInit = {}) {
  const response = await fetch(`/api/merchant/team${path}`, {
    credentials: "same-origin",
    ...init,
    headers: init.body ? { "content-type": "application/json" } : undefined,
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error?.message ?? "تعذّر إتمام الطلب. حاول مرّة أخرى.");
  return body;
}

function AddButton({ busy }: { busy: boolean }) {
  return (
    <Button type="submit" disabled={busy} className="sm:col-span-2 sm:justify-self-start">
      {busy ? (
        <LoaderCircle className="ml-1 h-4 w-4 animate-spin" />
      ) : (
        <UserPlus className="ml-1 h-4 w-4" />
      )}
      إضافة إلى الفريق
    </Button>
  );
}

function AddMemberForm({ onAdded }: { onAdded: () => void }) {
  const [form, setForm] = useState({
    email: "",
    displayName: "",
    temporaryPassword: "",
    roleCode: "manager" as Member["roleCode"],
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await call("", { method: "POST", body: JSON.stringify(form) });
      setForm({ email: "", displayName: "", temporaryPassword: "", roleCode: form.roleCode });
      onAdded();
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={submit}
      data-testid="merchant-team-add"
      className="grid gap-3 rounded-[22px] bg-[var(--codiq-surface)] p-5 shadow-sm sm:grid-cols-2"
    >
      <Input placeholder="الاسم" value={form.displayName} onChange={set("displayName")} required />
      <Input
        type="email"
        placeholder="البريد الإلكتروني"
        value={form.email}
        onChange={set("email")}
        required
      />
      <PasswordInput
        aria-label="كلمة المرور المؤقّتة"
        placeholder="كلمة مرور مؤقّتة — يغيّرها عند أوّل دخول"
        value={form.temporaryPassword}
        onChange={set("temporaryPassword")}
        required
      />
      <RoleSelect label="الدور" value={form.roleCode} onChange={set("roleCode")} />
      <p className="text-xs leading-6 text-[var(--codiq-text-muted)] sm:col-span-2">
        {ROLE_HINTS[form.roleCode]} يدخل من صفحة دخول الموظّفين في أيّ متجر من متاجرك.
      </p>
      <ErrorLine text={error} />
      <AddButton busy={busy} />
    </form>
  );
}

function MemberRow({ member, onChanged }: { member: Member; onChanged: (error?: string) => void }) {
  const act = (path: string, init: RequestInit) =>
    call(path, init).then(
      () => onChanged(),
      (failure: Error) => onChanged(failure.message)
    );
  const patch = (body: object) =>
    act(`/${member.id}`, { method: "PATCH", body: JSON.stringify(body) });
  return (
    <li
      data-testid="merchant-team-member"
      className="flex flex-wrap items-center gap-3 rounded-2xl bg-[var(--codiq-surface)] px-4 py-3 shadow-sm"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold text-[var(--codiq-text)]">{member.displayName}</p>
        <p className="truncate text-xs text-[var(--codiq-text-muted)]">
          {member.email}
          {member.passwordPending ? " · لم يغيّر كلمة المرور المؤقّتة بعد" : ""}
          {member.isActive ? "" : " · موقوف"}
        </p>
      </div>
      <RoleSelect
        label={`دور ${member.displayName}`}
        value={member.roleCode}
        onChange={(event) => void patch({ roleCode: event.target.value })}
      />
      <Button
        variant="outline"
        size="sm"
        onClick={() => void patch({ isActive: !member.isActive })}
      >
        {member.isActive ? "إيقاف" : "إعادة تفعيل"}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        className="text-[var(--codiq-danger)]"
        onClick={() => {
          if (window.confirm(`إزالة ${member.displayName} من فريقك؟ تنتهي جلساته فوراً.`))
            void act(`/${member.id}`, { method: "DELETE" });
        }}
      >
        إزالة
      </Button>
    </li>
  );
}

export function MerchantTeamPanel() {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setMembers((await call("")).members);
    } catch (failure) {
      setError((failure as Error).message);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const changed = (failure?: string) => {
    setError(failure ?? null);
    void load();
  };
  return (
    <div className="max-w-[860px] space-y-5" dir="rtl">
      <p className="text-sm leading-7 text-[var(--codiq-text-secondary)]">
        فريقك الإداريّ يعمل فوق متاجرك كلّها. إدارة الفريق والاشتراك تبقى لك وحدك. الإيقاف وتغيير
        الدور والإزالة تسري فوراً، وكلّ عضو يشغل مقعداً من حدّ الفريق في خطّتك.
      </p>
      <AddMemberForm onAdded={() => changed()} />
      <ErrorLine text={error} />
      {members === null ? (
        <p className="flex items-center gap-2 text-sm text-[var(--codiq-text-muted)]">
          <LoaderCircle className="h-4 w-4 animate-spin" /> جارٍ التحميل…
        </p>
      ) : members.length === 0 ? (
        <p className="text-sm text-[var(--codiq-text-muted)]">{EMPTY_TEAM}</p>
      ) : (
        <ul className="space-y-2">
          {members.map((member) => (
            <MemberRow key={member.id} member={member} onChanged={changed} />
          ))}
        </ul>
      )}
    </div>
  );
}
