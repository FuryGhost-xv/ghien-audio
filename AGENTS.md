# Project conventions

## GitHub policy (owner instruction)

Only push or synchronize source to GitHub when the user explicitly requests a GitHub update. Do not automatically push per edit or at the end of a day. Keep work local between those requests. The publishing source helper also commits/pushes: do not invoke it as a workaround for this policy. Local edits, checks and previews remain authorized by the task.

## Source organization

Read docs/ARCHITECTURE.md when finding feature code. App Router entrypoints stay in app/; feature UI, domain rules and server handlers live in features/. Generic UI is in components/, browser helpers in shared/, HTTP dispatch in server/, and storage/schema in db/. Existing SQL migrations remain in drizzle/. Keep frontend imports independent of server/database modules and keep server code independent of React components; ESLint enforces these boundaries. Use feature types.ts for models shared across that boundary.

Preserve existing URLs, HTTP status/validation behavior, session/cookie/localStorage keys and D1/R2 bindings during structural changes. Do not edit already-applied migration files. Add service/repository layers when needed by actual complexity; do not scaffold empty layers.

## Validation

Run checks appropriate to the change. Significant structure/API changes use typecheck, relevant unit/integration/API tests and build. Import-boundary changes also need lint. Browser E2E uses disposable .qa/state only; it must not target production. Keep existing test/coverage/duplication/secret checks current when files move. Report the commands actually run and remaining limitations.
