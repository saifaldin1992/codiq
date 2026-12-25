/** ق-509 — the logo on the store's colour, as the server draws it (services/logo-on-colour.ts). */
import { cn } from "@/lib/utils";
import { STORE_ACCENT, storePalette } from "@shared/storefront/theme";
import type { Look } from "./look-draft";

/** Pictures keep the day's colour at night too. */
const drawnColour = (accent: string | null) =>
  (accent && storePalette(accent)?.day["--codiq-accent"]) || STORE_ACCENT;

export function LogoTile({ look, className }: { look: Look; className?: string }) {
  return (
    <span
      style={{ background: drawnColour(look.accent) }}
      className={cn(
        "grid shrink-0 place-items-center overflow-hidden",
        "font-bold text-codiq-on-fill",
        className
      )}
    >
      {look.logo ? (
        <span className="grid h-[70%] w-[70%] place-items-center rounded-[20%] bg-codiq-on-fill p-[8%]">
          <img src={look.logo} alt="" loading="eager" className="max-h-full max-w-full" />
        </span>
      ) : (
        Array.from(look.name.trim())[0]
      )}
    </span>
  );
}
