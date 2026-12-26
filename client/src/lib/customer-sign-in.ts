/** ق-519 — a store customer's sign-in by a code or his email, and confirming his address. */
import { path, storefrontRequest, type Cart } from "./storefront-api";

export type By = "phone" | "email";
export type Channel = "whatsapp" | "sms";
type Sent = { resendAfterSeconds: number };
type Entered = { cart: Cart; passwordEnded?: boolean };

const post = <Answer>(url: string, body: object = {}) =>
  storefrontRequest<Answer>(url, { method: "POST", body: JSON.stringify(body) });
const who = (by: By, to: string) => (by === "phone" ? { by, phone: to } : { by, email: to });

export const signInApi = {
  /** Which ways the store can send a code now. */
  ways: (slug: string) =>
    storefrontRequest<{ codes: Record<By, boolean> }>(path(slug, "account", "ways")),
  sendCode: (slug: string, by: By, to: string, channel: Channel) =>
    post<Sent>(path(slug, "account", "code"), {
      ...who(by, to),
      ...(by === "phone" ? { channel } : {}),
    }),
  enter: (
    slug: string,
    by: By,
    to: string,
    typed: { code: string; password?: string; newPassword?: string }
  ) => post<Entered>(path(slug, "account", "enter"), { ...who(by, to), ...typed }),
  password: (slug: string, by: By, to: string, password: string) =>
    by === "phone"
      ? post<Entered>(path(slug, "account", "login"), { phone: to, password })
      : post<Entered>(path(slug, "account", "login", "email"), { email: to, password }),
  myEmail: (slug: string) =>
    storefrontRequest<{ email: string | null; confirmed: boolean; canSend: boolean }>(
      path(slug, "account", "email")
    ),
  codeToMyEmail: (slug: string) => post<Sent>(path(slug, "account", "email", "code")),
  confirmMyEmail: (slug: string, code: string) =>
    post<void>(path(slug, "account", "email", "confirm"), { code }),
};
