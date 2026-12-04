# AGENTS.md — idc-redentor-platform

The project rules for every agent tool live in [`CLAUDE.md`](./CLAUDE.md). Read it first; it is the
one source of truth, and this file only points there so that Antigravity, Cursor and Claude Code all
follow the same rules.

- Agent settings (tracker, QA targets, commands, risk paths): [`yoke.config.json`](./yoke.config.json).
- `.cursorrules` is kept for editor tooling that reads it, but it is superseded by `CLAUDE.md`: where
  the two disagree, `CLAUDE.md` wins.
