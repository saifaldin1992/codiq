import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

/**
 * المرحلة 21-ج (ق-283) — day or night. The night colours are derived from the day palette
 * (tools/night-palette.mjs → theme-night.css) and switched on by the `dark` class on <html>.
 *
 * The choice is the viewer's: «نهاري», «ليلي» or «حسب الجهاز» (prefers-color-scheme), kept in
 * this browser. Until the last hand-written colours are converted the default is the day
 * palette; «حسب الجهاز» is one tap away.
 */
export type ThemeChoice = "light" | "dark" | "system";
const KEY = "codiq.theme";
const DARK = "(prefers-color-scheme: dark)";

function stored(): ThemeChoice {
  try {
    const value = localStorage.getItem(KEY);
    return value === "dark" || value === "system" ? value : "light";
  } catch {
    return "light";
  }
}

const deviceIsDark = () => typeof matchMedia === "function" && matchMedia(DARK).matches;

const ThemeContext = createContext<{
  choice: ThemeChoice;
  dark: boolean;
  choose: (choice: ThemeChoice) => void;
}>({ choice: "light", dark: false, choose: () => undefined });

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [choice, setChoice] = useState<ThemeChoice>(stored);
  const [device, setDevice] = useState(deviceIsDark);
  useEffect(() => {
    if (typeof matchMedia !== "function") return;
    const query = matchMedia(DARK);
    const follow = () => setDevice(query.matches);
    query.addEventListener("change", follow);
    return () => query.removeEventListener("change", follow);
  }, []);
  const dark = choice === "dark" || (choice === "system" && device);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);
  const choose = useCallback((next: ThemeChoice) => {
    setChoice(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* private window: the choice lasts this visit */
    }
  }, []);
  return <ThemeContext.Provider value={{ choice, dark, choose }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
