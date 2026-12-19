/** Decision ق-316 — the signed-in customer's own birthday in this store. */
import { baghdadToday } from "./baghdad-time";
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

/** How far off the next birthday is, in whole days (0 = today), counted on Baghdad's calendar. */
export function daysToBirthday(birthDate: string, today = baghdadToday()) {
  const [, month, day] = birthDate.split("-").map(Number);
  const [year, thisMonth, thisDay] = today.split("-").map(Number);
  const start = Date.UTC(year, thisMonth - 1, thisDay);
  let next = Date.UTC(year, month - 1, day);
  if (next < start) next = Date.UTC(year + 1, month - 1, day);
  return Math.round((next - start) / 86_400_000);
}
