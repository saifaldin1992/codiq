import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { buttonLook } from "@/components/ui/button";
import { t } from "@/i18n";
import { optional } from "@/lib/net";
import { fetchPlatformContact, whatsappLink } from "@/lib/platform-contact";
import type { HelpOf } from "./help-of";

type Stores = { stores?: { slug: string; name: string }[] };

/** Codiq's WhatsApp, once the platform's owner has set its number, and this store's own name. */
function useCodiqLine(storeSlug: string | undefined) {
  const [number, setNumber] = useState("");
  const [store, setStore] = useState("");
  useEffect(() => {
    void fetchPlatformContact().then((contact) => setNumber(contact?.whatsapp ?? ""));
  }, []);
  useEffect(() => {
    if (!storeSlug) return setStore("");
    let left = false;
    void optional<Stores>("/api/merchant/stores").then((payload) => {
      if (!left) setStore(payload?.stores?.find(({ slug }) => slug === storeSlug)?.name ?? "");
    });
    return () => {
      left = true;
    };
  }, [storeSlug]);
  return { number, store };
}

/** «لم تجد جوابك؟»: a chat that opens knowing the store and the page. */
export function AskCodiq({ of }: { of: HelpOf }) {
  const { number, store } = useCodiqLine(of.storeSlug);
  if (!number) return null;
  const words = store
    ? t("guide.message", { store, page: of.page })
    : t("guide.messageNoStore", { page: of.page });
  return (
    <div className="mt-4 rounded-2xl bg-codiq-canvas p-4" data-testid="help-contact">
      <p className="text-sm font-bold text-codiq-text">{t("guide.contact")}</p>
      <a
        href={`${whatsappLink(number)}?text=${encodeURIComponent(words)}`}
        target="_blank"
        rel="noreferrer"
        data-testid="help-whatsapp"
        className={buttonLook({
          variant: "secondary",
          className: "mt-3 w-full bg-codiq-success text-codiq-on-fill hover:bg-codiq-success-hover",
        })}
      >
        <MessageCircle className="h-5 w-5" />
        {t("guide.whatsapp")}
      </a>
      <p className="mt-2 text-xs leading-6 text-codiq-text-muted">{t("guide.whatsappHint")}</p>
    </div>
  );
}
