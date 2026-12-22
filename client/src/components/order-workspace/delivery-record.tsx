/** Ideas study ج-12 — the shopper's record at this store's door; informational, blocks nothing. */
import { type DeliveryRecord, deliveryRecordChip } from "@/lib/delivery-record";
import { Badge } from "@/components/ui/badge";

const TONES = {
  danger: "bg-codiq-danger-soft text-codiq-danger-on-soft",
  success: "bg-codiq-success-soft text-codiq-success",
  neutral: "bg-codiq-neutral-soft text-codiq-text-secondary",
};

export function DeliveryRecordChip({ record }: { record?: DeliveryRecord | null }) {
  const chip = deliveryRecordChip(record);
  if (!chip) return null;
  return (
    <Badge
      data-testid="delivery-record"
      data-tone={chip.tone}
      title={chip.title}
      className={TONES[chip.tone]}
    >
      {chip.text}
    </Badge>
  );
}
