/** Whether a held permission set covers what a route asks: all of it, or any one of it. */
export function holdsPermissions<T>(held: Set<T>, wanted: readonly T[], mode: "every" | "some") {
  return mode === "every"
    ? wanted.every((code) => held.has(code))
    : wanted.some((code) => held.has(code));
}
