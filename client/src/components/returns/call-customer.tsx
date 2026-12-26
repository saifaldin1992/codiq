import { Phone } from "lucide-react";
import { t } from "@/i18n";

/** Before he decides: the customer's number, one press away. */
export function CallCustomer({ phone }: { phone: string | null }) {
  if (!phone) return null;
  return (
    <a
      href={`tel:${phone}`}
      data-testid="return-call"
      className="inline-flex min-h-11 items-center gap-1.5 text-xs font-bold text-codiq-accent"
    >
      <Phone className="h-4 w-4" aria-hidden="true" />
      {t("returns.call")} <bdi dir="ltr">{phone}</bdi>
    </a>
  );
}
