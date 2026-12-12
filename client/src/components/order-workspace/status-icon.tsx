/**
 * Ideas study ع-1 — an icon for each order status beside its colour, so a status reads at a glance
 * (and to a reader who does not tell the colours apart). The labels and colours stay in shared.
 */
import {
  Ban,
  CircleCheck,
  CircleDashed,
  Cog,
  PackageOpen,
  Truck,
  Undo2,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import type { OrderStatus } from "./shared";

const ICONS: Record<OrderStatus, LucideIcon> = {
  new: CircleDashed,
  processing: Cog,
  preparation: PackageOpen,
  out_for_delivery: Truck,
  completed: CircleCheck,
  cancelled: XCircle,
  rejected: Ban,
  returned: Undo2,
};

export function StatusIcon({ status }: { status: OrderStatus }) {
  const Icon = ICONS[status];
  return Icon ? <Icon aria-hidden className="h-3 w-3 shrink-0" /> : null;
}
