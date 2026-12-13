# Repository guidance

- Never edit `apps/_archive/Cog5.html`; it is a frozen legacy reference. `frontend/` is the single active UI source of truth.
- Read `UX_RULES.md` before making any UI change.
- For interactive controls, declare `background` and `color` together in the same rule. Let horizontal filter and pill rows wrap with `flex-wrap: wrap`, and keep outer cards free of internal vertical scrollbars.
- Run `npm run check` before completing any task. This includes `scripts/check-ui.mjs` and syntax checks for JavaScript in `shared/`, `backend/src/`, and `frontend/src/`.
