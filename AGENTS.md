# Project conventions

## GitHub policy (owner instruction)

The owner authorizes a weekly GitHub update on Sundays at 21:00 Vietnam time (Asia/Bangkok, UTC+7), including an explanatory code note, through the configured thread automation. Outside this schedule, only push or synchronize source to GitHub when the user explicitly requests it. Do not push per edit or daily. Keep work local between those requests. If the Sites credential points at GitHub, the publishing source helper also pushes to GitHub and this rule applies. This project uses an internal git.chatgpt-team.site source repository for Sites publication and a separate FuryGhost-xv/ghien-audio GitHub mirror. Publishing authorized website changes through the internal source repository does not update the GitHub mirror; mirror updates follow the authorized weekly schedule or an explicit user request. Local edits, checks and previews remain authorized by the task.

## Source organization

Read docs/ARCHITECTURE.md when finding feature code. App Router entrypoints stay in app/; feature UI, domain rules and server handlers live in features/. Generic UI is in components/, browser helpers in shared/, HTTP dispatch in server/, and storage/schema in db/. Existing SQL migrations remain in drizzle/. Keep frontend imports independent of server/database modules and keep server code independent of React components; ESLint enforces these boundaries. Use feature types.ts for models shared across that boundary.

Preserve existing URLs, HTTP status/validation behavior, session/cookie/localStorage keys and D1/R2 bindings during structural changes. Do not edit already-applied migration files. Add service/repository layers when needed by actual complexity; do not scaffold empty layers.

## Validation

Run checks appropriate to the change. Significant structure/API changes use typecheck, relevant unit/integration/API tests and build. Import-boundary changes also need lint. Browser E2E uses disposable .qa/state only; it must not target production. Keep existing test/coverage/duplication/secret checks current when files move. Report the commands actually run and remaining limitations.

## Simplicity and review (owner instruction, 2026-10-19)

Prefer the simplest readable implementation for the current requirement. Avoid speculative layers, dependencies, unnecessary state and compressed one-line logic. For each new feature, review the final diff and provide the user with concrete findings (or no findings), simplifications, validation and remaining limitations, with a reviewable diff or short review document. Do not claim independent review unless it was performed.

Every user-authorized GitHub update must include a saved explanatory code note in the repository. Cover changes since the previous GitHub update with actual changed code, before/after excerpts, source paths, explanations of behavior and design choices, tests and limitations. Include the note in the same GitHub update and link it for the user. A checklist alone is insufficient. This requirement does not itself authorize pushing to GitHub.
