/** ق-516 — over every screen of the dashboard: the message codes are nearly spent, or are spent. */
import "@/i18n/for-message-credit-low"; // first: its words
import { TriangleAlert } from "lucide-react";
import { Link } from "wouter";
import { t } from "@/i18n";
import { useStorePage } from "@/lib/may";
import { lowWords } from "./low-words";

export function LowCreditNotice({ left, storeSlug }: { left: number; storeSlug: string }) {
  const page = useStorePage(storeSlug)("orders/message-credit");
  const { title, text } = lowWords(left);
  return (
    <div
      role="status"
      data-testid="message-credit-low"
      className="flex flex-wrap items-center gap-3 rounded-2xl bg-codiq-warning-soft px-4 py-3 text-sm text-codiq-warning"
    >
      <TriangleAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1 basis-60 leading-6">
        <b>{title}</b> {text}
      </p>
      <Link href={page} className="font-bold underline">
        {t("credit.open")}
      </Link>
    </div>
  );
}
