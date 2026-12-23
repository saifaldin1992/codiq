/** ق-420 — «حذف حسابي» on a store's «تفضيلاتي»: the account in THIS store, and no other. */
import { useLocation } from "wouter";
import { DeleteAccount } from "@/components/DeleteAccount";
import { useStorefront } from "@/components/StorefrontProvider";
import { arDeleteAccount } from "@/i18n/ar-delete-account";
import { storefrontRequest } from "@/lib/storefront-request";

export function DeleteStoreAccount() {
  const { slug, customer, setCustomer, setNotice } = useStorefront();
  const [, navigate] = useLocation();
  const url = `/api/store/${encodeURIComponent(slug)}/account/erase`;
  return (
    <DeleteAccount
      tone="store"
      hasPassword={!customer?.isGuest}
      erase={(password) =>
        storefrontRequest(url, { method: "POST", body: JSON.stringify({ password }) })
      }
      onErased={() => {
        setCustomer(null);
        setNotice(arDeleteAccount.done);
        navigate(`/store/${slug}`);
      }}
    />
  );
}
