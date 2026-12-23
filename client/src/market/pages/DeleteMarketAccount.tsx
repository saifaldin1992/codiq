/** ق-420 — «حذف حسابي» under «بياناتي»: the market's call, and where he lands after it. */
import { useLocation } from "wouter";
import { DeleteAccount } from "@/components/DeleteAccount";
import { arDeleteAccount } from "@/i18n/ar-delete-account";
import { notifyDone } from "@/lib/notify";
import { accountCall, setShopper } from "../market-shopper";

export function DeleteMarketAccount({ hasPassword }: { hasPassword: boolean }) {
  const [, navigate] = useLocation();
  return (
    <DeleteAccount
      tone="market"
      hasPassword={hasPassword}
      erase={(password) =>
        accountCall("/api/market/me/erase", { method: "POST", body: JSON.stringify({ password }) })
      }
      onErased={() => {
        setShopper(null);
        notifyDone(arDeleteAccount.done);
        navigate("/account");
      }}
    />
  );
}
