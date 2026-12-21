/**
 * ق-374 — the outcome line: a refusal interrupts a screen reader, a success waits its turn, and
 * the icon is never read out. Run: pnpm notice:unit
 */
import assert from "node:assert/strict";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

globalThis.React = React; // the client's JSX is compiled in classic mode here
const { Notice } = await import("../../client/src/components/ui/notice.tsx");
const draw = (props) => renderToStaticMarkup(createElement(Notice, props, "تعذّر الحفظ"));

const refusal = draw({ tone: "danger", testId: "save-error", className: "mt-4" });
assert.match(refusal, /role="alert"/, "a refusal is announced at once");
assert.match(refusal, /data-testid="save-error"/);
assert.match(refusal, /mt-4/, "the caller places it");
assert.match(refusal, /<svg[^>]*aria-hidden="true"/, "the icon is decoration");
assert.match(refusal, /تعذّر الحفظ/);
for (const tone of ["success", "warning"])
  assert.match(draw({ tone }), /role="status"/, `${tone} is announced politely`);
assert.match(draw({ tone: "danger", size: "sm" }), /text-xs/);

console.log(JSON.stringify({ suite: "notice-unit", status: "passed" }));
