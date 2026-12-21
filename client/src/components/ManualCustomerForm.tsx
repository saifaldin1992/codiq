import { useState } from "react";
import { Input } from "@/components/ui/input";
import { ManualFormFooter, type FormNotice } from "@/components/manual-form-footer";
import { t } from "@/i18n";

export function ManualCustomerForm({ storeSlug }: { storeSlug?: string }) {
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<FormNotice>(null);
  if (!storeSlug)
    return (
      <p className="rounded-2xl bg-codiq-warning-soft p-4 text-sm leading-6 text-codiq-warning">
        اختر متجرًا من «متاجري» لإضافة زبون إليه؛ فالزبون يُضاف إلى متجر بعينه.
      </p>
    );

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setPending(true);
    setNotice(null);
    try {
      const response = await fetch(
        `/api/merchant/stores/${encodeURIComponent(storeSlug!)}/customers/manual`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            fullName: form.get("fullName"),
            email: form.get("email"),
            phone: form.get("phone"),
          }),
        }
      );
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.code ?? "CREATE_CUSTOMER_FAILED");
      setNotice({
        tone: "success",
        text: `تم ربط الزبون «${payload.customer.fullName}» بالمتجر الحالي فقط — ويصير الحساب حسابه حين يسجّل بنفس الرقم.`,
      });
      formElement.reset();
    } catch (error) {
      setNotice({
        tone: "error",
        text: `تعذر الإنشاء: ${error instanceof Error ? error.message : "UNKNOWN_ERROR"}`,
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" aria-label="نموذج إضافة عميل يدويًا">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1.5 text-sm font-semibold text-codiq-text-secondary">
          <span>اسم العميل</span>
          <Input required name="fullName" minLength={2} placeholder="الاسم الكامل" />
        </label>
        <label className="space-y-1.5 text-sm font-semibold text-codiq-text-secondary">
          <span>الهاتف</span>
          <Input required name="phone" minLength={5} inputMode="tel" placeholder="07xxxxxxxxx" />
        </label>
      </div>
      {/* ق-212: optional, like the storefront's own registration — most COD shoppers have no email,
         and inventing one per customer collides on its second use. */}
      <label className="block space-y-1.5 text-sm font-semibold text-codiq-text-secondary">
        <span>
          البريد الإلكتروني{" "}
          <span className="font-normal text-codiq-text-muted">(اختياري)</span>
        </span>
        <Input name="email" type="email" autoComplete="off" placeholder="customer@example.com" />
      </label>
      <p className="rounded-2xl bg-codiq-canvas px-4 py-3 text-xs leading-6 text-codiq-text-secondary">
        يُضاف الزبون إلى المتجر المفتوح الآن، بحسابك أنت.
      </p>
      <ManualFormFooter
        notice={notice}
        pending={pending}
        label={t("manualForms.addCustomer")}
        busyLabel={t("manualForms.addingCustomer")}
      />
    </form>
  );
}
