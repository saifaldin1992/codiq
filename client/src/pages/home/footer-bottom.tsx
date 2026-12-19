import { LegalLinks } from "@/components/legal/LegalLinks";
import { t } from "@/i18n";
import { APP_VERSION, copyrightYear } from "@/lib/app-version";

/**
 * The landing footer's last row: the legal pages, the copyright line and the platform's version.
 * ق-312: this year only, in Baghdad, and the version as built — neither is ever typed in.
 */
export function FooterBottom() {
  return (
    <div className="mt-7 flex flex-col items-center gap-3 border-t border-codiq-neutral-soft pt-5 text-xs text-codiq-text-secondary">
      <div className="flex flex-wrap items-center justify-center gap-x-4">
        <LegalLinks className="justify-center" />
        <a href="/status" className="font-semibold underline-offset-2 hover:underline">
          {t("status.link")}
        </a>
      </div>
      <p className="text-center" data-testid="landing-copyright">
        جميع الحقوق محفوظة © <span dir="ltr">{copyrightYear()}</span> Codiq ·{" "}
        <span dir="ltr" data-testid="landing-version">
          {APP_VERSION}
        </span>
      </p>
    </div>
  );
}
