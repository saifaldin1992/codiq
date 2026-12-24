import type { CSSProperties } from "react";

/**
 * The storefront speaks the same roles as the platform, with the stores' own values
 * (theme-store.css, ق-482). Aliased once here so every storefront component can keep
 * saying `--storefront-*`.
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
