# The client (`client/src`)

React and wouter, built by Vite. Rules each held by a guard (`docs/GUARDS_AND_RATCHETS.md`):

- Words come from the catalogue: `t()` and `client/src/i18n/`. No Arabic in code (`pnpm i18n:guard`).
- A new word file goes into the `i18n/for-*.ts` of each surface that uses it (`pnpm words:guard`).
- A screen behind a menu is opened with `lazyScreen()`, not a plain import (`pnpm perf:guard`).
- One name per thing and no programmer's word on a screen (ق-487, `pnpm plain-words:guard`): a
  service, a feature or a plan is chosen and shown by its name, its code stays inside.
- The dashboards' menus are `client/src/config/merchant-nav.ts` and
  `client/src/config/owner-nav.ts`: a screen has one place in its menu, and what is not built is
  listed on «شنو الجاي» alone (`pnpm screens:guard`).
- Direction is set once on `<html>`; no `dir="rtl"` in components (`pnpm direction:guard`).
- Colour comes from the design tokens (`docs/DESIGN_SYSTEM.md`, `pnpm theme:guard`).
- Dates through `client/src/lib/baghdad-time.ts`, the locale through `client/src/lib/locale.ts`.
- Dashboard calls go through `client/src/lib/dashboard-api.ts`; confirmations through
  `askConfirm()`; toasts through `client/src/lib/notify.ts`.
- Every control has an accessible name (`pnpm a11y-names:guard`).
- A UI file stays under 300 non-blank lines, and a file already over cannot grow
  (`pnpm shape:guard`). Split it; do not squeeze it.
- A paged list follows `nextCursor` (`client/src/lib/paged-list.ts`).
