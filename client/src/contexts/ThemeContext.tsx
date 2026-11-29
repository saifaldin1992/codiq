import React, { useEffect } from "react";

/**
 * The dashboards are light. This was a template's switchable-theme provider — a context, a
 * stored preference and a toggle — that nothing ever switched on (`App` passed no `switchable`)
 * and nothing ever read (`useTheme` had no caller). Review batch 13 kept the one thing it did:
 * the page carries no `dark` class.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    document.documentElement.classList.remove("dark");
  }, []);
  return <>{children}</>;
}
