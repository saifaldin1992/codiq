/**
 * ق-349 — when a page crashes, the screen it falls to is in Arabic, shows no stack trace (it names
 * our files and lines) and offers a way home. It used to say «An unexpected error occurred» and
 * print the whole stack to the shopper.
 */
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

globalThis.React = React; // the client's JSX is compiled in classic mode here
const { default: ErrorBoundary } = await import("../../client/src/components/ErrorBoundary.tsx");

const boom = new Error("secret-detail");
boom.stack = "Error: secret-detail\n    at Checkout (/src/pages/Checkout.tsx:42:7)";

const boundary = new ErrorBoundary({ children: null });
boundary.state = { ...boundary.state, ...ErrorBoundary.getDerivedStateFromError(boom) };
const html = renderToStaticMarkup(boundary.render());

assert.ok(!html.includes("Checkout.tsx"), "the stack trace is not shown");
assert.ok(!html.includes("secret-detail"), "the error message is not shown");
assert.ok(!/[A-Za-z]{3,} [A-Za-z]{3,}/.test(html.replace(/<[^>]*>/g, " ")), "no English words");
assert.match(html, /[\u0600-\u06FF]{3,}/, "the screen speaks Arabic");
assert.match(html, /href="\/"/, "there is a way home");
assert.match(html, /role="alert"/, "a screen reader announces it");
console.log("error-boundary.unit: the crash screen is Arabic, hides the stack, links home");
