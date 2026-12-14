/**
 * Ideas study ع-13 — the landing page's own words: the merchants' testimonials the owner
 * publishes, and the platform's live numbers (null until each is worth saying).
 */
import { useEffect, useState } from "react";
import { dashboardApi } from "@/lib/dashboard-api";

type Testimonial = { id: string; authorName: string; storeName: string; quote: string };
export type OwnerTestimonial = Testimonial & { isPublished: boolean; sortOrder: number };
export type TestimonialInput = Omit<OwnerTestimonial, "id">;
type Landing = {
  testimonials: Testimonial[];
  numbers: { stores: number | null; deliveredOrders: number | null };
};

/** The visitor's read: nothing on failure — the page then simply leaves both sections out. */
export function useLanding() {
  const [landing, setLanding] = useState<Landing | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/public/landing", { credentials: "same-origin" })
      .then((answer) => (answer.ok ? answer.json() : null))
      .then((body: Landing | null) => live && setLanding(body))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  return landing;
}

const base = "/api/platform/testimonials";

export const fetchTestimonials = () =>
  dashboardApi<{ testimonials: OwnerTestimonial[]; max: number }>(base);

export function saveTestimonial(input: TestimonialInput, id?: string) {
  return id
    ? dashboardApi(`${base}/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: JSON.stringify(input),
      })
    : dashboardApi(base, { method: "POST", body: JSON.stringify(input) });
}

export const deleteTestimonial = (id: string) =>
  dashboardApi<null>(`${base}/${encodeURIComponent(id)}`, { method: "DELETE" });
