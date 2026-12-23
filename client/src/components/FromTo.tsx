/**
 * «من … إلى …» — a period in words. An arrow between two dates points backwards in an Arabic line,
 * so no screen writes one (ق-457).
 */
import { arSharedPieces as words } from "@/i18n/ar-shared-pieces";

export function FromTo({ from, to }: { from: string; to: string }) {
  return (
    <span>
      {words.from} <bdi>{from}</bdi> {words.to} <bdi>{to}</bdi>
    </span>
  );
}
