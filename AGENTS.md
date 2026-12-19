# Agent instructions

Coding agents (GitHub Copilot agent mode and others) start here.

1. Follow `.github/copilot-instructions.md`: repository rules, checks, code conventions, design and writing rules.
2. Read `docs/handoff.md` before any task: what the app does today, what changed last, what has never run against a real system, and the traps.
3. Check `docs/mvp-plan.md` before starting a feature.

Before every commit, run `pnpm -s typecheck` and `pnpm -s test`. `./scripts/ci.sh` is the full check.
