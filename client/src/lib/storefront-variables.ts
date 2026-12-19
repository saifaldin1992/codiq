import type { CSSProperties } from "react";

/**
 * The storefront speaks the platform's tokens — the owner's instruction is
 * Codiq's identity with the reference's arrangement. Aliased once here so
 * every storefront component can keep saying `--storefront-*`.
 */
export const storefrontVariables = {
  "--storefront-canvas": "var(--codiq-canvas)",
  "--storefront-surface": "var(--codiq-surface)",
  "--storefront-text": "var(--codiq-text)",
  "--storefront-muted": "var(--codiq-text-muted)",
  "--storefront-accent": "var(--codiq-accent)",
  "--storefront-accent-hover": "var(--codiq-accent-hover)",
  "--storefront-accent-soft": "var(--codiq-accent-soft)",
  "--storefront-accent-strong": "var(--codiq-accent-strong)",
  "--storefront-border": "var(--codiq-border)",
} as CSSProperties;
