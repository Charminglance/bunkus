# Bunkus — Codex instructions

- React/Vite frontend in frontend/src; Express/Mongoose backend in backend.
- Use targeted searches and relevant files, not whole-repository scans.
- Preserve college_id tenant isolation, role checks and student ownership.
- Reuse existing components; avoid unrelated refactors.
- Keep the sign-in campus animation looping with no pause, play, or replay button. Show a still scene when reduced motion is enabled. Preserve this during sign-in redesigns unless the user explicitly changes it.
- Run focused tests using a test-only database; build frontend for UI changes.
- Update `README.md` and `CHANGELOG.md` with every project change before calling it complete or pushing it. Keep the README's feature, setup, usage, or deployment guidance current and keep the changelog entry concise.
- Do not push or deploy without explicit approval; main triggers Azure deployment.
- Discover repository-local skills in .agents/skills and use only those relevant to the task. Load supporting references on demand.
- Keep output concise, but report errors and verification gaps.
