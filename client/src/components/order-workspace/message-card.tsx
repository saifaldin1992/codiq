/** ق-481: a message about this order, when its buyer has an account to read it with. */
import { t } from "@/i18n";
import { Card } from "@/components/ui/card";
import { MessageCustomerForm } from "../StoreMessagesWorkspace";
import type { Order } from "./shared";

export function MessageCard({ order, storeSlug }: { order: Order; storeSlug: string }) {
  if (!order.buyerHasAccount) return null;
  return (
    <Card as="section" look="lg soft" className="space-y-4" data-testid="order-message">
      <h3 className="text-base font-bold text-codiq-text">{t("orderPage.message")}</h3>
      <MessageCustomerForm storeSlug={storeSlug} orderId={order.id} />
    </Card>
  );
}
