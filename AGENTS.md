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
- Review comments, from another agent or anyone else, are claims to check, not instructions. Verify each one against
  the code, say whether you agree and why, and argue against any that overengineers, such as a guard or a defensive
  copy for a caller, contract or misuse the code doesn't have.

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
- Add only fonts and assets under open licenses (SIL OFL, Apache-2.0, MIT, or the Bitstream Vera license DejaVu
  uses). Never add proprietary fonts. Each font folder holds the font's license.
- Code from another project keeps its license and copyright in its header, says that it was changed, and is listed
  in NOTICE.
- The editor is licensed under the AGPL-3.0 and under a commercial license. Outside contributions (pull requests and
  patches) are not merged until a contributor license agreement (CLA) is in place, so the editor can keep both.

## Decisions

- Prefer the smallest solution that fully meets the requirement. Small is not partial: required behavior,
  accessibility, error handling and cleanup are not left for later without the user's decision.
- Build cleanly and modularly, with proper separation of concerns. Never bolt a feature on: if it doesn't fit naturally
  and a refactor would build it cleanly, stop and say so before you start.
- Base classes define behavior shared by their subclasses. Subclass-specific behavior and options belong in the
  subclass.
- Nothing for hypothetical future use: no abstraction, option, setting, fallback path or model field without a current
  consumer and a concrete correctness, performance or maintenance benefit. Extract an abstraction only when current code
  shows real duplication or a real replacement boundary.
- Before building a non-trivial moving part, explain why it is needed and why simpler existing mechanisms are not
  enough.
- Remove superseded code and stale documentation in the same change. Keep no compatibility or migration paths for
  unreleased states. Browser and web API fallbacks stay.
- Before 1.0.0, a minor release may change the API without a migration path. A document saved with any released
  version must keep opening.
- No third-party runtime dependencies without discussion.

## The engine, the interface and hosts

- The engine (everything in `src/` outside `src/react/`) knows nothing of any interface. It never imports from
  `src/react/`, and nothing in it is written for one particular host.
- The interface (`src/react/`) is built on the engine. Its controls read and change the document through
  `EditorSession` and its hooks, which hosts use for controls of their own.
- `DocumentEditor` is the ready-made layout, and it stays simple: the title bar, the menus, the toolbar, the side panel
  with the layout, the paper and the page thumbnails, and the status bar. A host that needs more builds its own layout
  from the parts `src/react/index.ts` exports, and no layout depends on another. Never add a panel or an option to
  `DocumentEditor` for one host.
- A control that a host's layout can reuse lives in `src/react/` and is exported, so a fix reaches every layout.
- The toolbar folds its less used controls into menus below the width all its controls need on one row, written in
  `WIDE_ONLY` and `NARROW_ONLY` in `src/react/toolbar.tsx`. A control added to the toolbar or a change to a control's
  width changes that width: measure it again and update both, and the toolbar tests in `e2e/editing.spec.ts` check it.
- What a host needs from the engine, such as headings for an outline, anchors for comments or data for checks, is
  added as a general feature any host can use, with its specs, interface tests where it has an interface, and
  documentation in `docs/INTEGRATION.md`.
- Hosts use only what `src/index.ts` and `src/react/index.ts` export. When a host needs something more, add it to that
  API and document it, so no host has to reach into the internals.

## Performance

- Work per user action, frame or update grows with what changed or what is in view, never with the size of the
  document. Measure a change that can make it cost more, before and after.
- Keep the entire selection in the native field so assistive technology reads exactly what an edit replaces.
  The browser's work on that selection is an exception. In Chromium with 200 copies of the syllabus selected,
  scrolling took 13.4 ms per frame against 2.2 ms without the native selection. See docs/ARCHITECTURE.md.
- Trace the render and update path before changing it. Keep state and subscriptions narrow, and use one shared timer or
  observer, not one per item.
- Memoize to keep an identity that matters or to remove a measured cost, not by habit. Verifying performance work covers
  the scope of re-rendering, subscription cleanup and steady-state behavior, not only output values.

## Verification and reporting

- Match the checks to the change. Run lint, type checking, tests and `git diff --check` for logic changes. Use broader
  checks for shared code and hot paths. Documentation-only edits need a review of content and
  whitespace, not the suite.
- Re-run the affected checks after any logic change since the last passing run.
- Say exactly which checks ran and what they prove.
- When a check fails, run it against the code before the change to tell a regression from an old failure.
- Raise every problem you or the user find, whatever its cause: a failing or flaky check, a warning or console error, or
  broken or surprising behavior, in the code, the tests, the tooling or a dependency. Never set one aside as
  pre-existing, unrelated, third-party or outside the current change. Report it with what you know and a proposed fix,
  and keep reporting it until it is fixed or the user decides how to track it.

## Build and test

Update this section whenever the commands change.

- Node 24 (`.nvmrc`). `npm ci` installs the dependencies.
- `npm test` runs every spec in Vitest browser mode through Playwright, headless. It uses the installed Google
  Chrome locally. With `CI` set, it runs each spec in Chromium, Firefox and WebKit. Install all three with
  `npx playwright install chromium firefox webkit`. `npm run test:watch` reruns the specs on change.
  Specs in `spec/release/` run with `DEBUG` off and without the shared setup. See `docs/TESTING.md`.
- `npm run dev`: Vite serves the example site (`example/`) at http://localhost:5173, on the showcase, a tour of what
  the editor renders. `?doc=syllabus` opens the short syllabus that the interface tests and benchmarks use instead.
  `?copies=N` repeats the document N times (up to 1000), `?layout=flow` opens it as one continuous sheet and
  `?paper=A4` sets the paper.
- `npm run lint` runs Oxlint with the type-aware checks in `.oxlintrc.json`.
- `npm run typecheck` checks the editor, example, specs and interface tests with `tsc`.
- `npm run build` runs `tsc`, then Vite builds the library into `dist/editor.js` and `dist/react.js`. The build runs
  `npm run build:types` to write declarations in `dist/types` and check both entry points in `spec/package/`.
  The Tailwind CLI compiles the interface's styles into `dist/ui.css`. `npm run build:site` builds the example site
  into `example/dist`. `npm run preview:site` serves it.
- `npm run test:e2e` runs Playwright Test on the example site built and served on port 15110. It uses Chrome
  locally and Chromium on CI. The input tests also run in Firefox and WebKit. For a local run, install both
  with `npx playwright install firefox webkit`.
- `npm run bench` runs the benchmarks in `bench/` on a build served on a free port. `--url` compares sites
  and `--layout flow` opens the flow layout.
- Baseline: 1,056 specs in 61 files and 378 interface runs for 264 tests. The scrolling tests run again in a
  1076×700 window. `npm run test:coverage` reports engine coverage. The interface tests cover `src/react/`.
- `.github/workflows/ci.yml` runs lint, the typecheck, the specs, the build and the interface tests on each push to
  `main`, every pull request and every release.
- Use the **Release** action on `main` for patch, minor and major releases. It verifies the first local publication,
  publishes subsequent versions through npm trusted publishing and runs **Pages** from the tagged commit.
  **Pages** can also run on its own. See [Releasing](docs/RELEASING.md).
- Something new the editor renders, such as a text style or a kind of node, goes into the showcase
  (`example/showcase_document.ts`), whose interface tests open it on every paper size and in the flow layout.
- A change to how the editor lays out, edits, selects or scrolls also gets an interface test, and a change that can
  cost more per keystroke, selection or layout gets `npm run bench -- --url` numbers before and after.
- The architecture, the document format, integration and testing are documented in `docs/`. Keep them current with
  the code.

## Code style

- New code is TypeScript with `strict` on, in plain ES modules with relative imports.
- 2-space indent, 4-space continuation, single quotes, a maximum line length of 120 (Google JavaScript style).
- Files are snake_case.
- Every file starts with a short JSDoc `@fileoverview` explaining what the module provides and why it exists.
  Mention how to use it if that isn't obvious. Add the overview when you edit a file that lacks one.
  Don't add `@author` tags. Git history records who wrote what.
- Use `import type` for imports used only for types. A runtime import from a low-level module to a higher-level one
  can close a cycle. A class that `extends` across the cycle can fail at load time with
  "Cannot access X before initialization".
- Use `private` and `readonly`.
- Always brace `if`, `else`, `for`, `while` and `do` bodies, even a lone `return;`. `else if` chains are fine.
- TypeScript modules: imports, types, constants, the exported API (the primary export first), then private helpers.
  Classes: static fields, instance fields, the constructor, then public, protected and private methods. Reading order
  and dependency correctness win over mechanical sorting: don't alphabetize when the order says something.
- Match the surrounding code's naming and comment style.
- The interface (`src/react/`) is styled with Tailwind CSS v4: utilities with the `iu:` prefix, and no reset, so it
  never touches a host's styles. Class strings that several components share live in `src/react/classes.ts`; states
  come from React Aria's `data-*` attributes; colors are the `--itulau-ui-*` variables mapped in
  `src/styles/ui.css`. The document's own styles (`src/styles/editor.css` and its parts) stay plain CSS: they pin
  how text is set, and the interface's theme never changes a document's colors.

## Comments and documentation

- Every method, including private and static methods, has a short JSDoc description of what it does or why it exists.
  One sentence is usually enough. Add a missing description when you edit a method.
- Add detail only to explain non-obvious intent, invariants, constraints, tradeoffs, browser workarounds or API
  contracts. Don't narrate control flow or restate names and types.
- Comments say only what the code is and what it does now. No plans, future use or work to come ("planned", "will",
  "later", "for now", "kept for"), and no features that don't exist: a comment describes implemented behavior.
- No history in comments ("previously", "no longer", "legacy", "moved from"): history lives in `git log`. `@deprecated`
  and `@todo` take a short reason.
- Code does not name its callers: no comment says "used by X" or "same as Y".
- In a cleanup, judge each comment against the current code. Move documentation with the code it describes, remove only
  what is verified obsolete, wrong or redundant, and say in the report what was removed or moved.
- Documents (the README and `docs/`) describe what exists and mark plans as plans. Research notes, handoffs and plans
  stay out of the repository unless the user approves them.

## Text people read

Write every word that people read the way a person would say it. That covers messages, errors and labels.

- Use short sentences and plain words. When a second thought follows, start a new sentence. Never join two sentences
  with a semicolon or an em dash.
- Tell the reader what they can do or what happened, in their terms.
- Call a thing by one name, and use it everywhere.
