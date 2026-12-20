/**
 * ق-349 — the screen a crashed page falls to. It speaks the product's language, says the data is
 * safe, and offers a reload and a way home. The error's stack goes to the console only: it names
 * our files and lines, which a shopper or a merchant must never be shown.
 */
import { t } from "@/i18n";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div
        role="alert"
        className="flex min-h-screen items-center justify-center bg-codiq-canvas p-8"
      >
        <div className="flex w-full max-w-md flex-col items-center gap-4 text-center">
          <AlertTriangle size={44} className="text-codiq-danger" aria-hidden />
          <h1 className="text-xl font-bold text-codiq-text">{t("crash.title")}</h1>
          <p className="text-sm text-codiq-text-muted">{t("crash.body")}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="flex items-center gap-2 rounded-xl bg-codiq-accent px-4 py-2 text-codiq-surface"
          >
            <RotateCcw size={16} aria-hidden />
            {t("crash.reload")}
          </button>
          <a href="/" className="text-sm font-semibold text-codiq-accent underline">
            {t("crash.home")}
          </a>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
