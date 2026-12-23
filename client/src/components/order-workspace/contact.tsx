/** ق-473 — what the customer said when the store asked about the order: its types and its badge. */
import type { ContactMark } from "@shared/orders/contact-marks";
import { Badge } from "@/components/ui/badge";
import { t } from "@/i18n";

/** The list's row: `none` before anybody asked, `null` for an order that waits for no word. */
export type RowMark = ContactMark | "none" | null;
export type ContactEntry = {
  id: string;
  mark: ContactMark;
  actorKind: string;
  createdAt: string;
};
/** The order's page: whether it still waits for a word, and its record, oldest first. */
export type Contact = { waits: boolean; marks: ContactEntry[] };

const TONE = {
  none: "warning",
  no_answer: "warning",
  postponed: "neutral",
  confirmed: "success",
} as const;

export function ContactBadge({ mark }: { mark: RowMark | undefined }) {
  if (!mark) return null;
  return (
    <Badge tone={TONE[mark]} data-testid={`order-contact-${mark}`}>
      {t(`orderContact.mark.${mark}`)}
    </Badge>
  );
}

/** How many times in a row the last answer came: «لم يردّ · ٣ مرات» says to try another way. */
export function lastInARow(marks: ContactEntry[]) {
  const last = marks[marks.length - 1]?.mark;
  let count = 0;
  while (count < marks.length && marks[marks.length - 1 - count].mark === last) count += 1;
  return count;
}
