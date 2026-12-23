/** What the checkout's cards share. */
export const heading = "font-black text-codiq-text";
export const card = "rounded-[26px] border border-codiq-border bg-codiq-surface p-5 sm:p-6";

/** The sign-in door, which comes back to the checkout. */
export const signInHref = (slug: string) =>
  `/store/${slug}/account/login?returnTo=${encodeURIComponent(`/store/${slug}/checkout`)}`;
