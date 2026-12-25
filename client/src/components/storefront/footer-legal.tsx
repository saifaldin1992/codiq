/**
 * ق-505 — the foot of a store's pages: who stands behind it (its legal name and licence number,
 * when the merchant wrote them), and the two pages a shopper reads about himself and his rights.
 */
import { Link } from "wouter";
import { t } from "@/i18n";
import { legalPath } from "@/lib/legal-pages";
import type { StorefrontConfig } from "@/lib/storefront-api";

const link = "hover:text-[var(--storefront-accent)]";

export function FooterPrivacyLinks({ slug }: { slug: string }) {
  return (
    <>
      <li>
        <Link href={`/store/${slug}/privacy`} data-testid="footer-privacy-link" className={link}>
          {t("footer.privacy")}
        </Link>
      </li>
      <li>
        <Link href={legalPath("terms")} data-testid="footer-terms-link" className={link}>
          {t("footer.terms")}
        </Link>
      </li>
    </>
  );
}

export function FooterLegal({ legal }: { legal: StorefrontConfig["legal"] }) {
  if (!legal) return null;
  return (
    <p
      data-testid="footer-legal"
      className="mx-auto flex max-w-7xl flex-wrap gap-x-5 gap-y-1 px-4 pt-4 text-xs text-[var(--storefront-muted)] sm:px-6"
    >
      {legal.name ? <span>{t("footer.legalName", { name: legal.name })}</span> : null}
      {legal.licence ? (
        <span>
          {t("footer.licence")} <bdi>{legal.licence}</bdi>
        </span>
      ) : null}
    </p>
  );
}
