import { AccountSecurityPanel } from "@/components/AccountSecurityPanel";
import { Notice } from "@/components/ui/notice";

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
        <Notice
          tone="danger"
          className="max-w-[760px] leading-7"
          testId="staff-must-change-password"
        >
          كلمة المرور الحالية اختارها التاجر عند إضافتك. غيّرها هنا لتفتح بقية اللوحة — بعدها لا
          يعرفها غيرك.
        </Notice>
      ) : null}
      <AccountSecurityPanel view="password" onPasswordChanged={onPasswordChanged} />
    </div>
  );
}
