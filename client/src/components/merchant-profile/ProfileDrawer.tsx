/**
 * Ideas study ع-11 — the merchant's profile drawer. The sidebar's account card shows his name
 * and business name and opens the drawer, where both are edited in place; the email and the
 * phone are shown beside a link to «الأمان», which owns them (they are sign-in identifiers).
 */
import { useEffect, useState } from "react";
import { CircleUserRound, ShieldCheck } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { t } from "@/i18n";
import { dashboardApi } from "@/lib/dashboard-api";
import { notifyDone } from "@/lib/notify";
import { EditableField } from "./EditableField";

type Profile = {
  ownerName: string | null;
  businessName: string;
  email: string;
  phone: string | null;
};

export function ProfileDrawer({ onSecurity }: { onSecurity: () => void }) {
  const { profile, failure, save } = useMerchantProfile();
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <ProfileCard profile={profile} />
      </SheetTrigger>
      <SheetContent
        // Escape inside a field cancels that edit (EditableField); it does not close the drawer.
        onEscapeKeyDown={(event) => {
          if (document.activeElement?.closest("[data-editing]")) event.preventDefault();
        }}
        side="right"
        data-testid="profile-drawer"
        className="w-[320px] p-0 sm:w-[380px]"
      >
        <SheetHeader className="border-b border-codiq-border py-4 pl-5 pr-12 text-right">
          <SheetTitle className="text-base font-black text-codiq-text">
            {t("profile.title")}
          </SheetTitle>
        </SheetHeader>
        <div className="px-5">
          {!profile ? (
            <p className="py-4 text-sm text-codiq-text-muted">{t("profile.loading")}</p>
          ) : (
            <>
              <EditableField
                name="ownerName"
                label={t("profile.ownerName")}
                value={profile.ownerName ?? ""}
                onSave={(value) => save("ownerName", value)}
              />
              <EditableField
                name="businessName"
                label={t("profile.businessName")}
                value={profile.businessName}
                onSave={(value) => save("businessName", value)}
              />
              <ProfileError text={failure} />
              <Identifiers
                profile={profile}
                onSecurity={() => {
                  setOpen(false);
                  onSecurity();
                }}
              />
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** The sidebar's account card: his name and business name, or the plain title until loaded. */
function ProfileCard({ profile, ...props }: { profile: Profile | null }) {
  return (
    <button
      type="button"
      data-testid="profile-card"
      className="flex w-full items-center gap-2.5 rounded-xl text-right hover:opacity-80"
      {...props}
    >
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-codiq-surface text-codiq-accent shadow-sm">
        <CircleUserRound className="h-5 w-5" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-xs font-bold text-codiq-text">
          {profile?.ownerName || t("profile.cardTitle")}
        </span>
        <span className="block truncate text-[11px] text-codiq-text-muted">
          {profile?.businessName || t("profile.cardHint")}
        </span>
      </span>
    </button>
  );
}

/** The sign-in identifiers, read-only here: their door is «الأمان». */
function Identifiers({ profile, onSecurity }: { profile: Profile; onSecurity: () => void }) {
  return (
    <>
      <dl className="space-y-3 py-4 text-sm">
        <div>
          <dt className="text-xs font-bold text-codiq-text-muted">{t("profile.email")}</dt>
          <dd dir="ltr" className="text-right font-bold text-codiq-text">
            {profile.email}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-bold text-codiq-text-muted">{t("profile.phone")}</dt>
          <dd dir="ltr" className="text-right font-bold text-codiq-text">
            {profile.phone ?? "—"}
          </dd>
        </div>
      </dl>
      <p className="text-xs leading-6 text-codiq-text-muted">{t("profile.identifiersHint")}</p>
      <button
        type="button"
        data-testid="profile-security"
        onClick={onSecurity}
        className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-codiq-accent hover:underline"
      >
        <ShieldCheck className="h-4 w-4" />
        {t("profile.security")}
      </button>
    </>
  );
}

/** GET and PATCH /merchant/profile; a refusal's sentence stays in `failure` until the next save. */
function useMerchantProfile() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  useEffect(() => {
    dashboardApi<{ profile: Profile }>("/api/merchant/profile")
      .then((result) => setProfile(result.profile))
      .catch(() => undefined); // the card falls back to its plain title
  }, []);
  async function save(field: "ownerName" | "businessName", value: string) {
    try {
      const result = await dashboardApi<{ profile: Profile }>("/api/merchant/profile", {
        method: "PATCH",
        body: JSON.stringify({ [field]: value }),
      });
      setProfile(result.profile);
      setFailure(null);
      notifyDone(t("profile.saved"));
      return true;
    } catch (error) {
      setFailure(error instanceof Error ? error.message : String(error));
      return false;
    }
  }
  return { profile, failure, save };
}

/** A refused save's sentence, under the fields; the saved values stay as they were. */
function ProfileError({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p
      role="alert"
      data-testid="profile-error"
      className="pt-3 text-xs font-bold text-codiq-danger"
    >
      {text}
    </p>
  );
}
