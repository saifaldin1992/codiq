/**
 * The request as the container receives it.
 *
 * The app decides «was this https?» from X-Forwarded-Proto (`trust proxy` 1), and refuses or
 * redirects anything that was not (https-only.ts). Behind Railway one proxy set that header; here
 * the Worker is the hop the app sees, so the Worker states the scheme the visitor used — from the
 * URL the edge handed it — instead of leaving the answer to whatever header arrived. Without it,
 * every page would redirect to itself, forever (ق-252).
 */
export function forContainer(request: Request): Request {
  const forwarded = new Request(request);
  forwarded.headers.set("x-forwarded-proto", new URL(request.url).protocol.replace(":", ""));
  return forwarded;
}
