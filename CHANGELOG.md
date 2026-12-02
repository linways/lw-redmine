# Changelog

All notable changes to **lwr** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.4.1] — 2026-12-03

### Changed

- **`issue rework` title carries the source issue's id**: `#support #127953 Sprint123 (Nov30 - Dec05) <source title>`.

## [0.4.0] — 2026-12-02

### Added

- **`issue rework <id>`** — rework on an older-sprint issue goes on a copy in the current sprint (time counts toward the
  sprint of the issue's target version): Redmine's Copy linked "Copied from" the source, attachments copied, titled
  `#support SprintNNN (dates) <source title>`, Support tracker, you as assignee and Developer, estimate cleared. An
  earlier copy already in that sprint is reused. `--spent/--activity/--note` log time on it, `--close` closes it.
  Same rules as `lwcyl issue rework` (which still calls `lwr` for the copy).

## [0.3.0] — 2026-12-02

### Added

- **`issue adhoc`** — your per-sprint "Adhoc" issue (Support tracker, `Adhoc SprintNNN (dates) - Meetings, Support, …`) for
  time that has no issue of its own: finds yours for the current sprint (the open sprint whose name-dates contain
  today), creates it when missing, and with `--spent 1h --note "QA meeting"` logs time on it. Shares its find/create
  rules with `lwcyl issue adhoc`.
- **`issue create --copy-from <id>`** (with `--link-copy`, `--copy-attachments`, `--copy-subtasks`) — Redmine's own
  "Copy", so the new issue is linked "Copied from" the source (shows in both Related sections), without needing the
  "manage relations" permission. Fields given on the command line override the copied ones.
- **`issue create --fixed-version-id <n>`** — target version (sprint) at create time.

### Changed

- **Current sprint uses Redmine's due date.** Redmine stores a sprint's end date (`due_date`, with the year); the start
  exists only in the name. With a due date the range is exact, so an old open sprint with the same day/month (last
  year's "Dec1 - Dec6") can no longer be picked; without one the previous name-only rule still applies. The Adhoc issue
  title now carries the sprint's dates, since two sprints can share a number.

### Fixed

- **Piped output was cut at 65,536 bytes.** `process.exit()` right after a large write dropped what the pipe had not
  taken yet, so a long issue (many journals) reached scripts and agents as unterminated JSON. Exit now waits for
  stdout to drain; exit codes are unchanged.

## [0.2.0] — 2026-10-14

### Added

- **`--spent <duration>` on `issue status` / `issue edit` / `issue resolve`** —
  logs time on the issue in the same call instead of a follow-up `time log`
  (`--activity` picks the activity). Validated before the PUT, posted after it;
  returned as `data.timeEntry`. Refused up front when the issue would end in a
  closed status.
- **`issue view` detects the college DB** from the description
  (`Database and CHT Instance -> test_ccm1013`, `db: …`) and prints
  `db : test_ccm1013 @ V4-server84`. The server is resolved through the
  optional `lwdb` CLI (3s timeout, first matching server wins); without it
  only the name is shown. JSON: `data.detected_db = { name, server | null }`.
- **`lwr route <text…>` (EXPERIMENTAL)** — suggests which lwr command fulfils a
  natural-language request via TypeSafe's Jev model (needs `$JEV_API`).
  Suggest-only, never executes; sends only the request text + command catalog.
  New error codes `JEV_KEY_MISSING`, `JEV_REQUEST_FAILED`.
- **`docs/muse-connector-AGENTS.md`** — raw-Redmine agent guide for a Muse
  custom connector, with `scripts/check-redmine-connector.mjs` (read-only) to
  verify it against the live instance.

- **`$LWR_API_KEY_COMMAND` auth backend** — a command that prints the API key on
  stdout, run once per invocation and never persisted. Covers every secret
  broker (1Password, `pass`, Vault, Muse/Jarvis authd surrogates) without
  per-vendor code, and makes `lwr` usable on hosts where no static key can be
  planted. Slots between `$LWR_API_KEY` and the keychain. New error code
  `AUTH_KEY_COMMAND_FAILED`; 10s timeout keeps the never-hang contract.
- **Muse skill host** — `install.mjs` now mirrors the skill bundle into
  `~/workspace/skills/lw-redmine` when that directory exists.
- **`MUSE.md`** — agent guide for Muse hosts, whose one rule is that the agent
  must never obtain the user's API key itself (no browser, no chat, no file);
  the only path is a Secure Vault connector plus the `$LWR_API_KEY_COMMAND`
  broker. Mirrored to `~/.lwr/skill/MUSE.md` alongside the canonical SKILL.md,
  referenced from SKILL.md's auth section and the README, and printed by
  `install.mjs` when Muse is the detected host — a doc only guides if it gets
  opened, and installer stdout is the one place an agent reliably reads.

### Changed

- **`issue show`** is an alias for `issue view`.
- **Parse errors print one line** (`error: … (add --help for usage)`, plus a
  did-you-mean) instead of dumping the full help.
- **`issue view` journal is readable** — custom fields show their names instead
  of `cf.79`, and known ids show names: `status_id: 2 (Development in Progress)
  → 39 (Development Completed)`, `Developer: - → 278 (Deepak PS)`. Pretty
  output only; JSON is unchanged.
- **`keytar` is an optional dependency.** Its native build fails on restricted
  machines (no toolchain, no libsecret, non-root npm prefix) and used to abort
  the whole install, even though the file fallback would have worked. Install
  now retries with `--ignore-scripts` and warns instead of dying. Ships with an ambient
  `src/keytar.d.ts` so `tsc` still resolves the lazy import when the package
  is absent — otherwise the build fails with TS2307 on exactly those machines.
- **`npm link` failure no longer aborts the install.** It falls back to a
  `~/.local/bin/lwr` wrapper — agents can't `sudo`, and a good build shouldn't
  be discarded over a link step.
- **`lwr doctor`** reports the real key source (`flag` / `env` / `command` /
  `keychain` / `file`) instead of guessing `keychain or file`, and skips the
  keychain check entirely on a broker-managed install.
- **`lwr auth login`** stores nothing when `$LWR_API_KEY_COMMAND` is set — it
  builds the profile and reports `storage: none`. Previously it would have
  written a short-lived surrogate to the keychain or `auth.json`.

## [0.1.0] — 2026-05-24

Initial public release.

### Added

- **JSON envelope contract** (`schema: lwr/v1`) — every command returns a stable
  `{ ok, data, error, meta }` shape with typed `error.code` strings and distinct
  exit codes (see `src/constants/exit-codes.ts`).
- **Agent introspection** — `lwr commands --json` enumerates every leaf verb with
  safety, idempotency, and network annotations.
- **Bundled Claude Code skill** — `SKILL.md` + `recipes/` ship with the package
  and install into `~/.claude/skills/lw-redmine/` via `lwr install-skill`.
- **MCP transport** — `lwr serve --mcp` exposes the CLI surface as an MCP server.
- **Single-active-issue mutex** — discovery, reconciliation, and auto-pause keep
  Redmine status as the source of truth for what you're working on.
- **Discovery cache** — 60-second in-process cache + skip-refresh fast path when
  local pointer is already represented in discovery results.
- **Backup + retention** — `lwr backup create|list|prune`, `lwr restore`,
  `lwr issue prune` for bounded disk footprint.
- **Zero-setup onboarding** — `lwr auth login` auto-builds the profile (whoami +
  custom-field catalog + role detection) on first run.
- **Feedback + preferences** — `lwr feedback log` for incident capture,
  `lwr prefs add` for cross-agent shared rules.
- **Memory module** — Hindsight-inspired retain/recall for cross-session context.
- **Daily rollover handover** — `lwr issue handover` resolves overnight gaps in
  active-issue continuity.

### Security

- Path-traversal hardening for attachments (`safeAttachmentBasename`).
- Allow-list URL validation against the configured Redmine base
  (`assertAllowedRedmineUrl`).
- Untrusted-content wrappers for issue bodies and comments (`wrapUntrusted`).
- Scrubbed environment forwarding for spawned subprocesses (`scrubbedEnv`).

[Unreleased]: https://github.com/linways/lw-redmine/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/linways/lw-redmine/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/linways/lw-redmine/releases/tag/v0.1.0
