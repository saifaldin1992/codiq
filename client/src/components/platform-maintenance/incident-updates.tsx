/** What the platform has said about one incident so far, oldest first as the server sends it. */
import { LOCALE } from "@/lib/locale";
import { cn } from "@/lib/utils";
import type { IncidentView } from "./shared";

export function SaidSoFar({ updates }: { updates: IncidentView["updates"] }) {
  return (
    <ul
      className={cn(
        "mt-2 space-y-1 border-r-2 border-codiq-border pr-3",
        "text-xs text-codiq-text-muted"
      )}
    >
      {updates.map((update) => (
        <li key={update.id}>
          <span className="font-bold text-codiq-text-secondary">{update.statusLabel}</span> —{" "}
          {update.message}{" "}
          <span dir="ltr">
            {new Date(update.createdAt).toLocaleString(LOCALE, {
              timeZone: "Asia/Baghdad",
            })}
          </span>
        </li>
      ))}
    </ul>
  );
}
