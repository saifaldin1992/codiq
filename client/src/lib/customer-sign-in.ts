/** ق-519 — a store customer's sign-in by a code or his email, and confirming his address. */
import { storefrontRequest, type Cart } from "./storefront-api";

export type By = "phone" | "email";
export type Channel = "whatsapp" | "sms";
type Sent = { resendAfterSeconds: number };
type Entered = { cart: Cart; passwordEnded?: boolean };

const door = (slug: string, way: string) => `/api/store/${encodeURIComponent(slug)}/account/${way}`;
const post = <Answer>(slug: string, way: string, body: object = {}) =>
  storefrontRequest<Answer>(door(slug, way), { method: "POST", body: JSON.stringify(body) });
const who = (by: By, to: string) => (by === "phone" ? { by, phone: to } : { by, email: to });

export const signInApi = {
  /** Which ways the store can send a code now. */
  ways: (slug: string) => storefrontRequest<{ codes: Record<By, boolean> }>(door(slug, "ways")),
  sendCode: (slug: string, by: By, to: string, channel: Channel) =>
    post<Sent>(slug, "code", { ...who(by, to), ...(by === "phone" ? { channel } : {}) }),
  enter: (
    slug: string,
    by: By,
    to: string,
    typed: { code: string; password?: string; newPassword?: string }
  ) => post<Entered>(slug, "enter", { ...who(by, to), ...typed }),
  password: (slug: string, by: By, to: string, password: string) =>
    by === "phone"
      ? post<Entered>(slug, "login", { phone: to, password })
      : post<Entered>(slug, "login/email", { email: to, password }),
  myEmail: (slug: string) =>
    storefrontRequest<{ email: string | null; confirmed: boolean; canSend: boolean }>(
      door(slug, "email")
    ),
  codeToMyEmail: (slug: string) => post<Sent>(slug, "email/code"),
  confirmMyEmail: (slug: string, code: string) => post<void>(slug, "email/confirm", { code }),
};
