/**
 * codiq P27-7 — one-click guest entry, the link the owner sends to a prospect:
 * https://<demo-host>/demo
 *
 * Posts to the demo-only endpoint and follows the server's redirect into the
 * seeded merchant dashboard. It holds no credentials and grants nothing by
 * itself: the session is minted server-side and only when CODIQ_DEMO_MODE is on
 * (the route is not even registered otherwise, which is why a non-demo host
 * lands on the "not a demo environment" state below).
 */
import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { TriangleAlert } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { useDemoMode } from "@/components/DemoBanner";
import { LoadingLine } from "@/components/ui/loading-line";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function DemoEntryPage() {
  const [, navigate] = useLocation();
  const demo = useDemoMode();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (demo !== true || started.current) return;
    started.current = true;
    fetch("/api/public/demo-login", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: "{}",
    })
      .then(async (response) => {
        const payload = await response.json().catch(() => null);
        if (!response.ok) throw new Error(payload?.error?.message ?? "تعذّر بدء الجولة التجريبية.");
        navigate(payload.redirectTo);
      })
      .catch((cause) =>
        setError(cause instanceof Error ? cause.message : "تعذّر بدء الجولة التجريبية.")
      );
  }, [demo, navigate]);

  const notDemo = demo === false;
  return (
    <main className="grid min-h-screen place-items-center bg-codiq-canvas p-5">
      <Card look="xl" className="w-full max-w-md text-center">
        <BrandMark className="mx-auto h-12 w-12 rounded-2xl shadow-[0_8px_18px_rgba(30,111,219,0.22)]" />
        <h1 className="mt-4 text-2xl font-bold text-codiq-text">
          الجولة التجريبية في Codiq
        </h1>
        {notDemo || error ? (
          <>
            <p className="mt-3 flex items-center justify-center gap-2 text-sm leading-6 text-codiq-danger">
              <TriangleAlert className="h-4 w-4 shrink-0" strokeWidth={1.9} />
              {notDemo ? "هذه ليست بيئة النسخة التجريبية." : error}
            </p>
            <Button type="button" onClick={() => navigate("/")} className="mt-6 w-full rounded-xl">
              العودة إلى الصفحة الرئيسية
            </Button>
          </>
        ) : (
          <LoadingLine className="mt-3 text-center leading-6">
            جارٍ تجهيز متجرك التجريبي…
          </LoadingLine>
        )}
      </Card>
    </main>
  );
}
