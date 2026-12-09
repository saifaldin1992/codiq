import { AccountSecurityPanel } from "@/components/AccountSecurityPanel";

/** The staff shell's «الأمان»: audit 14-ب — the merchant's password opens only this page. */
export function StaffSecurityScreen({
  mustChangePassword,
  onPasswordChanged,
}: {
  mustChangePassword: boolean;
  onPasswordChanged: () => void;
}) {
  return (
    <div className="space-y-4">
      {mustChangePassword ? (
        <p
          data-testid="staff-must-change-password"
          className="max-w-[760px] rounded-2xl bg-[var(--codiq-danger-soft)] px-5 py-4 text-sm font-semibold leading-7 text-[var(--codiq-danger)]"
        >
          كلمة المرور الحالية اختارها التاجر عند إضافتك. غيّرها هنا لتفتح بقية اللوحة — بعدها لا
          يعرفها غيرك.
        </p>
      ) : null}
      <AccountSecurityPanel view="password" onPasswordChanged={onPasswordChanged} />
    </div>
  );
}
