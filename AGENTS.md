# AGENTS.md

Rules for AI coding agents (Codex, and Claude Code through `CLAUDE.md`, which imports it), and for people, working on
this repository. Keep every agent rule here.

> **Note for human developers:** this file is written for AI assistants. For an introduction to the project, see
> [README.md](README.md).

## Working mode and evidence

- Default to read-only review and advice. Edit, delete, rename, format, install dependencies, run tests or take any
  other state-changing action only after the user explicitly asks for it.
- Do only what the user asks. A step from your own earlier plan, or a detail mentioned in a question the user answered
  about something else, is not a request: propose it and wait.
- Before acting, state the exact scope and purpose. A request for a review or an opinion does not authorize changes,
  staging or commits.
- Read the live code, tests and diffs before an architecture, root-cause or commit-readiness conclusion. Earlier
  conversation and agent reports are leads, not evidence.
- Never present an assumption as a fact. Say what is inferred or not verified, and verify it when the source is
  available.

## Workflow and git

- Commit directly to `main`. No feature branches.
- Nothing is committed without the user's review. When a change is ready, show the files, a summary and the proposed
  message, and commit only after an explicit yes for that commit. Each commit builds with no errors and passes the whole
  suite on its own: passing checks in the working tree do not prove that a staged or committed snapshot builds.
- Never push unless the user asks for that push. Every push needs its own yes, even a push of commits that already
  exist.
- No `Co-Authored-By` trailer or any other AI attribution in commit messages, pull requests or code.
- Never commit generated output: builds, test output or screenshots.
- Staged, unstaged and untracked changes are separate states. Inspect each one, and never assume the index matches the
  working tree.
- Stage only when asked, by explicit path, and show the resulting staged list. No broad `git add`, `reset`, `restore`,
  `checkout`, `stash`, cleanup or formatting commands: the tree may hold the user's own work.
- The user owns the local runtime: dev servers, browsers, processes and ports. Never start, stop, restart or reconfigure
  them unless the user asks for the current task. A check that needs a server runs its own on a free port and stops it
  after.

## This repository is public

- Everything committed here is published: code, comments, commit messages and author details.
- Never add code, documents or details from private repositories, and never add secrets, credentials, personal data or
  people's documents.
- Add only fonts and assets under open licenses (SIL OFL, Apache-2.0, MIT). Never add proprietary fonts.
- Keep the license notice of any third-party code with it.

## Decisions

- Prefer the smallest solution that fully meets the requirement. Small is not partial: required behavior,
  accessibility, error handling and cleanup are not left for later without the user's decision.
- Build cleanly and modularly, with proper separation of concerns. Never bolt a feature on: if it doesn't fit naturally
  and a refactor would build it cleanly, stop and say so before you start.
- Nothing for hypothetical future use: no abstraction, option, setting, fallback path or model field without a current
  consumer and a concrete correctness, performance or maintenance benefit. Extract an abstraction only when current code
  shows real duplication or a real replacement boundary.
- Before building a non-trivial moving part, explain why it is needed and why simpler existing mechanisms are not
  enough.
- Remove superseded code and stale documentation in the same change. Nothing has been released yet, so keep no
  compatibility or migration paths for old states. Browser and web API fallbacks are outside this rule and stay.
- No third-party runtime dependencies without discussion.

## Performance

- Work per user action, frame or update grows with what changed or what is in view, never with the size of the
  document. Measure a change that can make it cost more, before and after.
- Trace the render and update path before changing it. Keep state and subscriptions narrow, and use one shared timer or
  observer, not one per item.
- Memoize to keep an identity that matters or to remove a measured cost, not by habit. Verifying performance work covers
  the scope of re-rendering, subscription cleanup and steady-state behavior, not only output values.

## Verification and reporting

- Match the checks to the change: type checking, the tests and `git diff --check` for any logic change, and broader
  checks when a change touches shared code or a hot path. Documentation-only edits need a review of content and
  whitespace, not the suite.
- Re-run the affected checks after any logic change since the last passing run.
- Say exactly which checks ran and what they prove.
- When a check fails, run it against the code before the change to tell a regression from an old failure.
- Raise every problem you or the user find, whatever its cause: a failing or flaky check, a warning or console error, or
  broken or surprising behavior, in the code, the tests, the tooling or a dependency. Never set one aside as
  pre-existing, unrelated, third-party or outside the current change. Report it with what you know and a proposed fix,
  and keep reporting it until it is fixed or the user decides how to track it.

## Build and test

There is no source in this repository yet. When it arrives, this section lists the commands to install, run, build and
test the project. Update it whenever the commands change.

## Code style

- New code is TypeScript with `strict` on, in plain ES modules with relative imports.
- 2-space indent, 4-space continuation, single quotes, a maximum line length of 120 (Google JavaScript style).
- Files are snake_case.
- Every file starts with a JSDoc `@fileoverview` saying why the file exists, what it provides and how to start using it.
  Add one when you edit a file that lacks it; for a small file, one or two lines are enough. Don't add `@author` tags:
  git history records who wrote what.
- Imports used only for types must not be runtime imports: `import type` in TypeScript, the JSDoc `@import` tag in
  JavaScript. A runtime import from a low-level module to a higher-level one closes a cycle, and a class that `extends`
  across the cycle fails at load time with "Cannot access X before initialization".
- TypeScript code uses `private` and `readonly`. In JavaScript, private members take `@private` and a trailing
  underscore.
- Always brace `if`, `else`, `for`, `while` and `do` bodies, even a lone `return;`. `else if` chains are fine.
- TypeScript modules: imports, types, constants, the exported API (the primary export first), then private helpers.
  Classes: static fields, instance fields, the constructor, then public, protected and private methods. Reading order
  and dependency correctness win over mechanical sorting: don't alphabetize when the order says something.
- Match the surrounding code's comment density and naming.

## Comments and documentation

- Comments explain non-obvious intent, invariants, constraints, tradeoffs, browser workarounds and API contracts. They
  don't narrate control flow or restate names and types.
- No history in comments ("previously", "no longer", "legacy", "moved from"): history lives in `git log`. `@deprecated`
  and `@todo` take a short reason.
- Code does not name its callers: no comment says "used by X" or "same as Y".
- JSDoc length follows the contract, not a line limit. One line is enough for a simple helper. A public API with
  non-obvious behavior may need several paragraphs or an `@example`.
- In a cleanup, judge each comment against the current code. Move documentation with the code it describes, remove only
  what is verified obsolete, wrong or redundant, and say in the report what was removed or moved.
- Documentation describes what exists and marks plans as plans. Research notes, handoffs and plans stay out of the
  repository unless the user approves them.

## Text people read

Write every word that people read the way a person would say it. That covers messages, errors and labels.

- Use short sentences and plain words. When a second thought follows, start a new sentence. Never join two sentences
  with a semicolon or an em dash.
- Tell the reader what they can do or what happened, in their terms.
- Call a thing by one name, and use it everywhere.
