## Malimo Platform Specification

Before implementing or modifying any feature related to authentication, storage, Supabase, database, synchronization, SMS, website integration, admin functionality, or account lifecycle:

1. Read `MALIMO_PLATFORM_SPEC.md` in the repository root.
2. Follow its architecture and product requirements.
3. If older project instructions conflict with the new platform specification, follow the newer platform requirements for product behavior and data architecture, without removing the existing Expo-specific rules.
4. Never perform destructive database operations or enable production account deletion without my explicit approval.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
