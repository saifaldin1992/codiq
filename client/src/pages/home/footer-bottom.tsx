import { LegalLinks } from "@/components/legal/LegalLinks";

/** The landing footer's last row: the legal pages and the copyright line. */
export function FooterBottom({ copyrightYears }: { copyrightYears: string }) {
  return (
    <div className="mt-7 flex flex-col items-center gap-3 border-t border-[var(--codiq-neutral-soft)] pt-5 text-xs text-[var(--codiq-text-secondary)]">
      <LegalLinks className="justify-center" />
      <p className="text-center">
        جميع الحقوق محفوظة © <span dir="ltr">{copyrightYears}</span> Codiq
      </p>
    </div>
  );
}
