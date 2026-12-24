import day from "@/assets/brand/codiq-logo-arabic-small.svg?no-inline";
import dark from "@/assets/brand/codiq-logo-arabic-small-on-dark.svg?no-inline";
import { usePlatformBrand } from "@/hooks/usePlatformBrand";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";

/**
 * Codiq's logo wherever a page shows it (ق-463, ق-485): the brand guide's own files, never drawn
 * again and never typed in a font. This is the `small` file, for 28 to 55 px high, which is every
 * place that shows it; keep a quarter of its height clear around it. `onDark` is for a dark or
 * blue ground, and a themed ground takes the dark file at night by itself: both pictures are in
 * the page, and the browser fetches only the one that shows.
 *
 * ق-107: a logo the owner uploaded comes first, everywhere at once. Three places it cannot reach:
 * the tab's icon and the link preview (read before any script runs), and mail already sent.
 */
export function BrandLogo({ className, onDark }: { className?: string; onDark?: boolean }) {
  const { logo } = usePlatformBrand();
  const look = cn("h-9 w-auto max-w-full shrink-0 object-contain", className);
  if (logo)
    return (
      <img
        src={logo.url}
        alt={t("brand.name")}
        loading="eager"
        decoding="async"
        data-testid="brand-logo"
        className={cn(look, onDark && "rounded-lg bg-codiq-on-fill p-1")}
      />
    );
  return (
    <>
      {onDark ? null : <Official src={day} className={cn(look, "dark:hidden")} />}
      <Official src={dark} className={onDark ? look : cn(look, "hidden dark:block")} />
    </>
  );
}

function Official({ src, className }: { src: string; className: string }) {
  return (
    <img
      src={src}
      alt={t("brand.name")}
      width={347}
      height={96}
      loading="lazy"
      data-testid="brand-logo"
      className={className}
    />
  );
}
