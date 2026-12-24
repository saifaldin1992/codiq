/**
 * Links to the platform's legal pages. Plain anchors to absolute paths, so they work from any
 * shell — the market is a nested router, the landing page is not.
 */
import { LEGAL_PAGES, legalPath } from "@/lib/legal-pages";

type Slug = (typeof LEGAL_PAGES)[number]["slug"];

function LegalLink({ slug }: { slug: Slug }) {
  const page = LEGAL_PAGES.find((entry) => entry.slug === slug)!;
  return (
    <a
      href={legalPath(slug)}
      target="_blank"
      rel="noreferrer"
      className="font-semibold underline-offset-2 hover:underline"
      data-testid={`legal-link-${slug}`}
    >
      {page.label}
    </a>
  );
}

/** Every legal page in one row — for footers and menus. */
export function LegalLinks({ className = "" }: { className?: string }) {
  return (
    <nav className={`flex flex-wrap items-center gap-x-4 gap-y-1 ${className}`}>
      {LEGAL_PAGES.map((page) => (
        <LegalLink key={page.slug} slug={page.slug} />
      ))}
    </nav>
  );
}

/**
 * The line under a sign-up or sign-in button: what continuing means, with the texts one tap
 * away. It informs; it does not block (a checkbox would be a product decision). `merchantLead`:
 * the opening words on a merchant's form, whose own terms come first.
 */
export function LegalConsentNote({ merchantLead }: { merchantLead?: string }) {
  return (
    <p
      className="text-center text-xs leading-6 text-codiq-text-secondary"
      data-testid="legal-consent-note"
    >
      {merchantLead ?? "بالمتابعة فإنك توافق على"}{" "}
      <LegalLink slug={merchantLead ? "merchant-terms" : "terms"} />
      {merchantLead ? (
        <>
          {" "}
          و<LegalLink slug="terms" />
        </>
      ) : null}{" "}
      و<LegalLink slug="privacy" />.
    </p>
  );
}
