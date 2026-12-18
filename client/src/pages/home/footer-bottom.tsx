import { LegalLinks } from "@/components/legal/LegalLinks";
import { APP_VERSION, copyrightYear } from "@/lib/app-version";

/**
 * The landing footer's last row: the legal pages, the copyright line and the platform's version.
 * ق-312: this year only, in Baghdad, and the version as built — neither is ever typed in.
 */
export function FooterBottom() {
  return (
    <div className="mt-7 flex flex-col items-center gap-3 border-t border-codiq-neutral-soft pt-5 text-xs text-codiq-text-secondary">
      <LegalLinks className="justify-center" />
      <p className="text-center" data-testid="landing-copyright">
        جميع الحقوق محفوظة © <span dir="ltr">{copyrightYear()}</span> Codiq ·{" "}
        <span dir="ltr" data-testid="landing-version">
          {APP_VERSION}
        </span>
      </p>
    </div>
  );
}
