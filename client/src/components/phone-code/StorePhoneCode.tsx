/** ق-515 — the code step at a store's own doors. */
import { useMemo } from "react";
import { storefrontRequest } from "@/lib/storefront-api";
import { PhoneCodeStep, type CodeDoor, type Sent, type StepProps } from "./PhoneCodeStep";

function storeDoor(slug: string): CodeDoor {
  const store = encodeURIComponent(slug);
  const posted = (body: object) => ({ method: "POST", body: JSON.stringify(body) });
  return {
    send: (phone, channel) =>
      storefrontRequest<Sent>(`/api/store/${store}/phone-codes`, posted({ phone, channel })),
    verify: (phone, code) =>
      storefrontRequest(`/api/store/${store}/phone-codes/verify`, posted({ phone, code })),
  };
}

export function StorePhoneCode({ slug, ...step }: StepProps & { slug: string }) {
  const door = useMemo(() => storeDoor(slug), [slug]);
  return <PhoneCodeStep door={door} {...step} />;
}
