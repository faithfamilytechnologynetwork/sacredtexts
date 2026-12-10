# lessons-critical.md — Always-On Engineering Wisdom (HOT tier)

## Critical lessons (consult before deciding)
- Check for existing work (PRs, git history) before building from scratch.
- "It compiled" / "tests pass" is not "it works" — verify the real user path before calling it done.
- When stuck (2 failed hypotheses or ~30 min), get an outside perspective instead of guessing.
- Derive a data format from the **real reference data**, not its docs (ported lesson, multibench): e.g. `catholic_text_json` encyclicals have `paragraph: null` — only visible in the data.
- **Mocking the provider seam hides live-only failures** (ported, multibench): keep a budgeted live smoke in the loop; the first smoke here (2026-10-10) already caught the benchmark's target failure mode working end-to-end.
- **Multi-app porch tests-check**: `porch.checks` is global — use the per-builder dispatcher `.codev/checks/test.sh` (registry: pipelines→uv pytest, apps/viewer and apps/api→pnpm vitest; `review/` maps to the pipelines lane, and `apps/api` also runs the viewer lane). A path read by two lanes must map to both. Keep it.
- **apps/viewer gotchas** — HeroUI v3 is provider-less (don't add a v2-era provider); the client-side GitHub data layer it was seeded from (now removed) was unauthenticated (60/hr per IP) — if ever re-added, SHA-pin the tree, fetch via `raw`, serve stale + banner on 403 (`apps/viewer/README.multibrowser.md`).
- **A context-free Arabic orthography fold is provably insufficient** — the Uthmani↔Imla'i equivalence must be position-aware (optional long-ā at each dagger-alif/`ىٰ`) and hand-verified at scoring granularity, and it belongs in a **scoring-only** normaliser (`score_normalize`/`fold_aware_contains`), never in shared `normalize()`, to avoid question-set/generator drift (Spec 52; `test_orthography_rebaseline.py`).
- Gemini's per-phase impl/review consult can't see the worktree → per-phase consult is `["codex","claude"]` (set in `.codev/config.json`).
- **Never re-run `collect`/`score`/`generate` over committed run evidence** — write to a fresh `runs/<id>/`. Collect resume-skips every cell (zero calls) and a keyless score overwrites the committed panel/usage proof with nulls. **Exception: a deliberate scoring-contract change** rebaselines committed `scores.jsonl` on purpose — do it once, panel/usage fed back verbatim, witnessed by a projection-SHA oracle + a pre-registered flip/refused set (`test_contains_reference_rebaseline.py`); surface the moved numbers to the architect first.
- **Shared-machine load rule (owner, 2026-12-10)**: builders hold heavy work (full test runs, builds) while the Mac's 1-min load (`uptime` / `afx machine`) is above 30; resume when under. Light work carries on.
- **`porch rollback <id> plan` replays the OLD plan's iterations** (counter not reset) → a re-scoped plan can reach implement with **no fresh consult**. Run a manual `consult` over the re-scoped plan and fold it before implementing. porch's implement loop also **force-advances** at `max_iterations` (3) with the last rebuttal as disposition — verify that's what happened, don't assume a clean pass.

## Map of lessons-learned.md (consult when…)
- **Scoring & evaluation** — designing/changing a scoring contract or interpreting scores.
- **Live runs & providers** — running a panel, picking model slugs, debugging empty/failed cells.
- **Evidence & copyright** — committing run evidence or reasoning about the audit.
- **Process / SPIR** — consult dispositions, deriving formats from real data.
