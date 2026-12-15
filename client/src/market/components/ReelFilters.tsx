/**
 * Ideas study S-7 — chips over the reel feed: «عروض» (the product is discounted, as its card
 * shows) and a rating floor. Each chip toggles its own query parameter in the URL, so a filtered
 * feed can be shared and the back button undoes it; the two ratings are one choice.
 */
import { useLocation, useSearch } from "wouter";
import { t } from "@/i18n";
import type { MessageKey } from "@/i18n/ar";

const CHIPS: Array<{ key: "discount" | "rating"; value: string; label: MessageKey }> = [
  { key: "discount", value: "any", label: "reels.filter.offers" },
  { key: "rating", value: "3", label: "reels.filter.rating3" },
  { key: "rating", value: "excellent", label: "reels.filter.excellent" },
];

/** The filter parameters of the current URL, ready for the API. */
export function reelFilterParams(params: URLSearchParams) {
  const discount = params.get("discount") === "any" ? "any" : null;
  const rating = ["3", "excellent"].includes(params.get("rating") ?? "")
    ? params.get("rating")
    : null;
  return { discount, rating };
}

export function ReelFilters() {
  const [, navigate] = useLocation();
  const params = new URLSearchParams(useSearch());
  const chosen = reelFilterParams(params);
  function toggle(key: "discount" | "rating", value: string) {
    const next = new URLSearchParams(params);
    if (chosen[key] === value) next.delete(key);
    else next.set(key, value);
    navigate(`/reels${next.toString() ? `?${next.toString()}` : ""}`);
  }
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={t("reels.filter.label")}>
      {CHIPS.map((chip) => {
        const on = chosen[chip.key] === chip.value;
        return (
          <button
            key={`${chip.key}-${chip.value}`}
            type="button"
            aria-pressed={on}
            onClick={() => toggle(chip.key, chip.value)}
            data-testid={`reels-filter-${chip.key}-${chip.value}`}
            className={`rounded-full border px-3 py-1 text-xs font-bold ${
              on
                ? "border-codiq-accent bg-codiq-accent text-codiq-surface"
                : "border-codiq-border bg-codiq-surface text-codiq-text-secondary"
            }`}
          >
            {t(chip.label)}
          </button>
        );
      })}
    </div>
  );
}
