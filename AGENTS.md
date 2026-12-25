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
- **Production action required before saving college Razorpay keys:** Add a strong random `ENCRYPTION_KEY` to `/var/www/hostelos/backend/.env` on Azure, back it up safely (losing it requires re-entering college Razorpay secrets), and run `pm2 restart hostel-backend --update-env`. Remind the user when touching payments, deployment, or production setup until confirmed done.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

When the user types `/graphify`, use the installed graphify skill or instructions before doing anything else.

Rules:
- When graphify-out/graph.json exists, use the graph before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. For a precise structural lookup, run a terse `file:line` command — `graphify def NAME`, `graphify callers NAME` / `graphify callees NAME` (add `--depth 3` for callers of callers), `graphify chain FROM TO`, `graphify importers FILE`, `graphify tests NAME`, or `graphify outline FILE`; `callers` already cross-checks with rg, so do not grep again to confirm. Use `graphify query "<question>"` for a broad question about how a feature spans files. Read raw files only for the lines these commands point to. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- Dirty graphify-out/ files are expected after hooks or incremental updates; dirty graph files are not a reason to skip graphify. Only skip graphify if the task is about stale or incorrect graph output, or the user explicitly says not to use it.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
