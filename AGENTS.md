# Agent instructions

This file applies to every coding agent (Claude Code, Cursor and others).

1. `CLAUDE_CODE_PROMPT.md` is the source of truth for product, stack, licence and the milestone plan. Follow its working rules (section 1) and session checklist (section 14).
2. Read `PROGRESS.md` to find the next open milestone. Do only that milestone, then commit it as `mNN: <short goal>`.
3. `CLAUDE.md` holds commands, layout and code conventions.
4. Done means `pnpm lint && pnpm typecheck && pnpm test` pass.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
