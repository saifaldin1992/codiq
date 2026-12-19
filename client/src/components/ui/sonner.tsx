import { useEffect } from "react";
import { useTheme } from "@/contexts/ThemeContext";
import { Toaster as Sonner, type ToasterProps } from "sonner";

/** `onMounted` (ق-314): told once sonner's own effects have run — it is listening by then. */
const Toaster = ({ onMounted, ...props }: ToasterProps & { onMounted?: () => void }) => {
  const { dark } = useTheme();
  useEffect(() => onMounted?.(), [onMounted]);

  return (
    <Sonner
      theme={dark ? "dark" : "light"}
      className="toaster group"
      // ق-285: confirmations drop in at the top, where a phone thumb is not covering them.
      // Direction comes from <html dir>, which sonner reads itself.
      position="top-center"
      duration={3000}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
        } as React.CSSProperties
      }
      {...props}
    />
  );
};

export { Toaster };
