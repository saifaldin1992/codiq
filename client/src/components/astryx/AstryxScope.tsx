/**
 * The one door into Astryx (Meta's open-source React design system, @astryxdesign/core) for a
 * Codiq screen. Wrap the part of a screen built from Astryx components in it:
 *
 *   <AstryxScope> … <Card> … </Card> … </AstryxScope>
 *
 * It brings the components' stylesheet, the neutral theme, Codiq's colour mapping
 * (astryx-codiq.css), the platform's day/night choice, and wouter for every Astryx link — so
 * an Astryx `Link` or `ClickableCard` navigates inside the app instead of reloading it.
 *
 * Import it only from a screen that is itself loaded lazily: astryx.css is large (~340 KB,
 * ~45 KB gzipped), and a lazy screen keeps it out of every page that does not use it — above
 * all out of the landing page, whose budget pnpm perf:guard holds.
 */
import "@astryxdesign/core/astryx.css";
import "@astryxdesign/theme-neutral/theme.css";
import "./astryx-codiq.css";
import type { ComponentProps, ReactNode } from "react";
import { Link } from "wouter";
import { LinkProvider } from "@astryxdesign/core/Link";
import { Theme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";
import { useTheme } from "@/contexts/ThemeContext";

/** In-app paths go through the router; wa.me, tel: and mailto: stay ordinary anchors. */
function AppLink({ href = "", ...rest }: ComponentProps<"a">) {
  return href.startsWith("/") ? <Link href={href} {...rest} /> : <a href={href} {...rest} />;
}

export function AstryxScope({ children }: { children: ReactNode }) {
  const { dark } = useTheme();
  return (
    <Theme theme={neutralTheme} mode={dark ? "dark" : "light"}>
      <LinkProvider component={AppLink}>{children}</LinkProvider>
    </Theme>
  );
}
