/** One look for a top-level row in any dashboard's side menu, active or not. */
const ROW =
  "rounded-2xl px-3.5 py-3 text-right text-sm font-semibold transition-all duration-200";

export function menuRowClass(active: boolean): string {
  const tone = active
    ? "bg-codiq-accent text-codiq-on-fill"
    : "text-codiq-text-secondary hover:bg-codiq-canvas";
  return `${ROW} ${tone}`;
}
