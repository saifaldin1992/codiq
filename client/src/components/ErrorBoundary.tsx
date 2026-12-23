/**
 * ق-349 — the screen a crashed page falls to. It speaks the product's language, says the data is
 * safe, and offers a reload and a way home. The error's stack goes to the console only: it names
 * our files and lines, which a shopper or a merchant must never be shown.
 */
import { t } from "@/i18n";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode, Suspense } from "react";
import { useLocation } from "wouter";
import { reportCrash } from "@/lib/crash-report";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RouteLoading } from "@/components/ui/skeleton";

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
    reportCrash(error, "app");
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
          <Button
            size="sm"
            type="button"
            onClick={() => window.location.reload()}
          >
            <RotateCcw size={16} aria-hidden />
            {t("crash.reload")}
          </Button>
          <a href="/" className="text-sm font-semibold text-codiq-accent underline">
            {t("crash.home")}
          </a>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;

interface PageProps {
  children: ReactNode;
  /** The section the content sits in; without it the content is rendered with no wrapper. */
  className?: string;
  /** Where the visitor is. Moving elsewhere clears the error, so the menu really is a way out. */
  at: string;
}

/**
 * ق-354 — one page crashing takes only that page down. The shell around it (menu, header,
 * navigation) stays, the page's place says what happened, and the next navigation tries again.
 * The app-wide boundary above stays as the last resort for a crash in the shell itself.
 */
export class PageBoundaryCore extends Component<PageProps, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
    reportCrash(error, "page");
  }

  componentDidUpdate(previous: PageProps) {
    if (this.state.hasError && previous.at !== this.props.at) this.setState({ hasError: false });
  }

  render() {
    const body = this.state.hasError ? (
      <Card
        look="xl"
        role="alert"
        className="mx-auto flex max-w-md flex-col items-center gap-3 text-center"
      >
        <AlertTriangle size={36} className="text-codiq-danger" aria-hidden />
        <h2 className="text-lg font-bold text-codiq-text">{t("crash.pageTitle")}</h2>
        <p className="text-sm text-codiq-text-muted">{t("crash.pageBody")}</p>
        <Button
          size="sm"
          type="button"
          onClick={() => this.setState({ hasError: false })}
        >
          <RotateCcw size={16} aria-hidden />
          {t("crash.retry")}
        </Button>
      </Card>
    ) : (
      // G-20: a screen whose code is still coming holds its own place, under the shell.
      <Suspense fallback={<RouteLoading />}>{this.props.children}</Suspense>
    );
    return this.props.className ? <section className={this.props.className}>{body}</section> : body;
  }
}

/** The page boundary, told where the visitor is by the router. */
export function PageBoundary(props: Omit<PageProps, "at">) {
  const [at] = useLocation();
  return <PageBoundaryCore at={at} {...props} />;
}
