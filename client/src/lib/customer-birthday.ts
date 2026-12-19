/** Decision ق-316 — the signed-in customer's own birthday in this store. */
import { storefrontRequest } from "./storefront-request";

type Birthday = { birthDate: string | null };

const url = (slug: string) => `/api/store/${encodeURIComponent(slug)}/account/birthday`;

export const birthdayApi = {
  read: (slug: string) => storefrontRequest<Birthday>(url(slug)),
  save: (slug: string, birthDate: string | null) =>
    storefrontRequest<Birthday>(url(slug), {
      method: "PUT",
      body: JSON.stringify({ birthDate }),
    }),
};

/** How far off the next birthday is, in whole days (0 = today), from `YYYY-MM-DD`. */
export function daysToBirthday(birthDate: string, now = new Date()) {
  const [, month, day] = birthDate.split("-").map(Number);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  let next = Date.UTC(now.getFullYear(), month - 1, day);
  if (next < today) next = Date.UTC(now.getFullYear() + 1, month - 1, day);
  return Math.round((next - today) / 86_400_000);
}
