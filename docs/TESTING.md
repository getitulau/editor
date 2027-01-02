# Testing

The editor draws real text, so tests run in a browser. The default browser is the installed Google Chrome
locally and Playwright's Chromium on CI. The input tests also run in Firefox and WebKit. With `CI` set,
the specs run in all three browsers.

- **Specs** (`spec/`): Vitest in browser mode, through Playwright. They test the engine's parts, render nodes
  straight into the page, and read the DOM.
- **Interface tests** (`e2e/`): Playwright Test drives the example site with a real mouse and keyboard: the caret,
  selections, lists, the clipboard, formatting from the toolbar and its folded menus, and how the view scrolls with
  the caret. They also open the showcase on every paper size.
- **Benchmarks** (`bench/`): times what users do on long documents.

## Commands

Run `npm ci` with Node 24. The file watchers use prebuilt binaries. The project's npm settings disable
install scripts for `@parcel/watcher` and `fsevents`.

| Command | What it does |
|---|---|
| `npm test` | Runs every spec once, headless. |
| `npm run test:watch` | Runs the specs and reruns them on every change. |
| `npx vitest run spec/content/line_spec.ts` | Runs one spec file. |
| `npx vitest run -t "should split"` | Runs the specs whose names match. |
| `npm run lint` | Checks the editor, example, tests and build scripts with Oxlint. |
| `npm run typecheck` | Checks the editor, the example, the specs and the interface tests, including `spec/types/`. |
| `npm run build:types` | Writes declarations and checks both entry points. Runs as part of `npm run build`. |
| `npm run test:coverage` | Runs the specs and reports which lines of the engine they run: a summary in the terminal and an HTML report in `coverage/`. The interface in `src/react/` is left out; the interface tests cover it. |
| `npm run test:e2e` | Builds the example site, serves it on port 15110 and runs the interface tests. Failures leave a trace and screenshots in `e2e/output/`. |
| `npx playwright test -g "the caret"` | Runs the interface tests whose names match. `--repeat-each=3` shows a flaky one. |
| `npm run bench` | Builds the example site, serves it on a free port and times opening, typing, pressing Enter, typing until a line wraps, pasting, selecting all, formatting and scrolling on 1, 10 and 55 copies of the syllabus (`?doc=syllabus`). `-- --copies 1,500,1000 --runs 3` sets the sizes and runs, `--layout flow` opens the documents in the flow layout, and `--url name=http://...` (once or more) compares sites already running, such as a build of an earlier revision. |

Before running the interface tests locally, run `npx playwright install firefox webkit`. To run the specs
in all three browsers, run `npx playwright install chromium firefox webkit` and then `CI=1 npm test`.

## Linting

`.oxlintrc.json` lists the rules the project enforces. Oxlint checks braces, type-only imports, import cycles,
control flow, React hooks and their dependencies. It checks ARIA attribute names, values and roles, including
which attributes a role requires or supports. The engine cannot import the React interface or React Aria components.

The type-aware rules flag private fields that can be readonly, unnecessary type assertions and redundant parameter
defaults. They also catch promises that go unhandled or appear where a synchronous result is expected.

Review comments by hand. Check that each module explains its purpose and each method has a short description.

## How the specs are organized

- `spec/` mirrors `src/`: `spec/content/line_spec.ts` covers `src/content/line.ts`.
- `spec/setup.ts` runs before every spec file outside `spec/release/`. It loads `page.css` and `editor.css`
  and points `env.fonts` at the local font files.
- `spec/helpers.ts` and `spec/test_events.ts` hold shared helpers.
- `spec/fixtures/` holds node wrappers and shared models. `editing.ts` builds flow documents and styled text and
  supplies the random generator for editing tests. `command_models.ts` builds paragraphs and lists for command specs.
- `spec/types/` holds compile-time checks of the public types and of the contracts between the modules behind them,
  which `npm run typecheck` compiles and nothing runs. The line after each `@ts-expect-error` comment must not
  compile. Use `assertType<T>(value)` to check that a value fits a type. An unused variable on that line can
  satisfy `@ts-expect-error` even when the type is correct.
- `spec/package/` imports the built package by name in a separate TypeScript project. It checks the declarations
  with strict checking and without Vite or Vitest globals.
- `spec/editor_spec.ts` checks that a saved model reopens after a JSON round trip, including offscreen text and
  nested lists. It covers unfinished edits, input methods and undo. `spec/react/editor_session_spec.ts` checks
  queued page changes, validation and focus outside the editor. Page changes during composition use
  synthetic events. Check a real conversion with an input method as well.
- `e2e/pages.spec.ts` changes the layout and paper in wide and compact windows. Keyboard choices stay on the
  side panel. Pointer and View menu choices return focus to the document. Undo updates the controls.
  Dismissing a header menu, a font list or the Page size list opened by mouse returns to the same caret.
  Closing Keyboard shortcuts does too. Tab shows the focus ring on a menu button. Escape restores that
  ring when the keyboard opened the menu.
  At 320×256 the tests reach the first size by moving the pointer straight from View → Page size. They
  also check that Left and Escape return to View and that the keyboard can reach and choose the last size.
  A Hebrew browser checks that Right follows the toolbar and opens Page size. An Arabic browser checks
  that the status bar and the hidden buttons in the reader and shortcut dialogs are in English.
  The custom layout spec checks the submenu inside a host with an Arabic locale and Page setup inside a
  host's form.
- `e2e/page_setup.spec.ts` opens Page setup from the panel and the menu. It checks keyboard focus, decimal
  commas, corrections, cancellation, landscape paper, changing units and Undo. Repeat at 320×256 with a
  screen reader. Check that the four fields are grouped under Margins and that finishing a field announces
  the available text area. Enter a margin that leaves too little room. Listen for the error, press Apply
  and check that focus goes to the invalid field. Correct it and press Apply once.
- `spec/release/` runs with `DEBUG` off, as production builds do, and without the setup file.
- `spec/react/` tests what of `src/react/` the controls can't reach, such as setting a paper size the editor doesn't
  know, which no paper picker offers. Opening one is an interface test, since the URL can name any paper (`?paper=`).

Vitest runs `*_spec.ts` files. The specs use the Vitest globals `describe`, `it`, `expect` and `vi`.
The typecheck covers both the Vitest specs and the Playwright interface tests.

## Writing a spec

- The shared setup loads the document fonts and HarfBuzz before the specs run.
- Render a document into a container with the id `itulau-viewport` (`EditorRenderer.EDITOR_CONTENT_ID`), as the
  editor finds its scroll container by that id.
- After a change, wait for the layout pass before you read the DOM: `await Promise.resolve()`.
- Use the bundled fonts. Measured positions depend on the font, so expected widths and heights are only stable with
  a font every machine has. Liberation Sans has the same character widths as Arial.
- Clean up: dispose of the document and remove the container after each spec.

### Editing a selection

`spec/command/selection_edits_spec.ts` generates paragraphs, nested lists, empty items and a selection
from each fixed seed. It tries typing, pasting text, pasting a list, Delete, Backspace and Enter separately.
It checks the text on both sides and the depth of the surrounding items, including empty ones.
Enter must split the first paragraph or item at the selection and put the caret at the start of the
second part. One undo must restore the original node models and one redo must restore the edited
models, including styles.

To repeat all six operations on the same selection, run
`npx vitest run spec/command/selection_edits_spec.ts -t "seed 98"`.

### Layout after random edits

`spec/document/editing_layout_spec.ts` runs random edits from fixed seeds on documents of each paper size and in
the flow layout: typing, Enter, Backspace and Delete, removing a selection, lists, indent, font sizes, alignment,
pasting nodes, page changes, undo and redo. After every edit, each paragraph's font must cover its text,
and every line must stand
where a document freshly built from the same models puts it, in the column's placements and in the DOM. A failure
lists the edits as data; run them again with `check(settings, content, nextEdit, steps)` to find the one that broke
the layout. It caught a list that lost an item without telling the column, a changed font size that never reached
the line heights, and Backspace at the start of the document.

## Bidirectional text

`spec/i18n/bidi_order_spec.ts` checks levels and order. `spec/content/bidi_spec.ts` compares the caret
and highlights with the positions of the letters the browser draws. `spec/selection/bidi_navigation_spec.ts`
checks both the caret position and the insertion offset in mixed text, across wraps and in nested lists.
The interface tests in `e2e/editing.spec.ts` click both sides of a direction boundary, drag across it and
check clipboard order. They also move by letter and word and replace a keyboard selection.
The paragraph direction tests change direction from both toolbar layouts, drag across a centered line
and check the direction of pasted lines, nested bullets and the text in **Read document**. The command
and layout specs check selected paragraph breaks, undo, redo and reopening the saved model.

For Arabic, compare a word with the same word after coloring or underlining a middle letter. Its shape
and width should stay the same. Look at the joins even in a monospaced font, where a disconnected letter
can have the right width. If lam and alef have different styles, expect two connected forms. Check the
caret between them and copy the word to verify that the text is unchanged. In كتب, try superscript
and then subscript on the middle letter. It should keep its connected form in both positions.

After changing the resolver or its tables, run the full Unicode tests as well. Keep the files outside
the repository. From the [Unicode 18 database](https://www.unicode.org/Public/18.0.0/ucd/), download
`BidiCharacterTest.txt`, `BidiTest.txt`, `BidiBrackets.txt` and `extracted/DerivedBidiClass.txt` into
one directory, keeping the `extracted` subdirectory. Run these commands from the project root with Node 24.

```sh
node tools/update_bidi.ts /path/to/ucd
node tools/check_bidi.ts /path/to/ucd
```

The first command writes `src/i18n/bidi/data.ts`. The second checks 91,707 character cases and 770,241
class and direction combinations. For a new Unicode release, update the versions, counts and license notice.

## Fonts in the specs

The shared setup loads Liberation Sans, Serif and Mono, DejaVu Sans and Sans Mono, Roboto and Adobe NotDef.
`spec/react/font_controls_spec.ts` opens the pickers in a host layout and changes the menu while it is open.
To check that a width matches what the editor draws, render a `Line` and measure the run in its content element.

## The interface

The interface tests in `e2e/` run on the example site, built as it ships, in a 1440×900 window. The scrolling tests
run again in a 1076×700 window at twice the pixel density, with the toolbar folded into menus.
`e2e/helpers.ts` opens the site, reads the text of its paragraphs and list items, and finds the screen point of a
character to click or drag to. Its `open()` loads the syllabus (`?doc=syllabus`), whose text and layout the tests'
expectations follow. `e2e/showcase.spec.ts` opens the showcase instead, on every paper size and in the flow layout,
and checks that every line stays inside its page and its column. It also checks that Backspace removes the whole
letter ї in the first spelling of Kyiv and only the dots in the second. With a Windows user agent, it checks
that Ctrl+Right and Ctrl+Shift+Right stop at the start of the next number in the font sizes example.
The syllabus test in `e2e/pages.spec.ts` checks the heights of the first four lines and the caret against
the metrics of Atkinson Hyperlegible Next. A paste in `e2e/editing.spec.ts` checks the caret in a line
with two fonts that reach different distances below the baseline. A second checks that highlights
on consecutive lines touch even when a word is bold.
The opening tests hold a font retry to check that the page stays empty, then check the alert, status bar,
logged cause and **Try again** after a second failure. The formatting tests check that the first letter
after a font change uses the chosen family without another download. Choosing the current family,
weight or alignment returns the keyboard to the document without adding an undo step.
After Select All and Bold, the Undo and Redo buttons must work without moving the selection first.
One test splits an empty paragraph, underlines a selection starting in the second paragraph and presses Undo.
Text typed in the first paragraph must have no underline.
The list tests select from an empty bullet into the next item. After undo and redo, text typed in the
empty bullet must keep the selected bold or underline. When the two items have different sizes, the
size field must show a mixed selection and let the user give both items the same size.
With only an empty bullet between the selection ends, the toolbar must show the bullet's size,
let the user match it to the preceding text and toggle underline on and off.
Undoing Delete just before a list must restore the list without repeating any items.
A paste with two families checks that only the missing one changes and that the formatting survives
undo, redo and a switch to the flow layout. The clipboard tests also check that a paragraph missing
its font leaves the text after the caret intact and that plain text replaces a mixed-font selection
in one undo step. Multiline pastes join the last line to the rest of the paragraph or list item.
The tests check empty lines, a trailing newline and where typing resumes after redo.
A copy starting at the end of a list checks that the following heading stays bold
through paste, undo and redo. Copying just the break between two list items gives a newline in
plain text and two items in HTML. Pasting a list with text on either side into another list checks
that the surrounding text stays outside the pasted list through undo and redo.
Pasting a list between items, with or without pressing Enter first, leaves no extra bullet.
Undo restores the empty bullet created by Enter. After redo, typing resumes in the last pasted item.
After typing in a pasted list, undoing both edits and redoing the paste puts bold back on the original letters.
Typing and pasting over list items must leave the neighbouring bullets intact, including an empty bullet.
The tests cross a pasted list and paste from a heading into a list, then check undo, redo and the next keystroke.
Delete, Backspace, Cut and Enter across lists must keep the unselected bullets separate through undo and redo.
The Cut test checks the clipboard text too. A backward selection into a heading checks that Backspace
leaves the next item in the list.
Enter over one or more whole items leaves two empty bullets. After undo and redo, the next letter goes
into the second one. An empty bullet after the selection stays in place.
After Backspace or Delete clears the only item in a nested list, the bullet stays at the same depth.
After undo and redo, typing still goes into that bullet.
When two empty bullets follow each other, Delete on the first leaves the second at its own depth
and typing goes into it.
The word count test pastes Ukrainian text, punctuation, an emoji and a number, then checks the
status bar after the paste and after undo.
Tests that open the document with `open()` check for unexpected console errors.
Look at a change to the interface in the example site too: `npm run dev`.

## Native input and speech

`e2e/input.spec.ts` checks both directions of the native selection, edits, focus, corrections, undo and the
identity of surrounding text nodes. It also replays Japanese conversion events. These tests cannot tell
what a screen reader says or how a system input method handles the keys.

Start VoiceOver with Safari on macOS or NVDA on Windows. Open `?doc=syllabus&copies=12`. Record the browser,
screen reader and versions. Pause after each key and note any missing, interrupted or repeated speech.

1. On a new page, VoiceOver can move to **Skip to the document**. Press Control+Option+Space to activate
   it. Check that the caret stays at the start of **Document text** for five seconds. Also try tabbing into
   **Document text** from the preceding control. Listen for the label and first row once on each entry.
   Move by character, word, line and paragraph in both directions. Cross **Design and run**, **Schedule**
   and **Final exam**. Select across several items, type a replacement, delete, press Enter and undo.
   Compare the spoken range with the text that changed.
2. With VoiceOver navigation or NVDA browse mode, move past both ends of the field. Read continuously from
   the top in a window about 470 px tall and check that no line is skipped. Pause, step past the view and
   back, and check again. Note which lines repeat at the field, separately from the repeated copies of the syllabus.
3. Turn on reading under the pointer or NVDA mouse tracking. Without clicking, point at a wrapped line,
   a list item, a bold heading and a line you edited. Include text outside the field. Check that the caret
   stays put. Restore the original setting.
4. Dictate a sentence and use voice commands to correct a word. Check the text, caret, undo and redo.

Turn the screen reader off. In Safari and Chrome, open a fresh copy and check that the caret stays in
**Document text**. Move to **Weeks 6–10** in the first copy. Choose **Edit → Select All** from the browser
menu. Check that the view stays in place and the selection includes the first and last paragraphs. Type a
letter. Only that letter should remain. Undo and check that all 12 copies return.

For a Japanese keyboard check, put the caret after **Labs** in **Labs: 30%**. In Romaji input type
`kyouhaiitenkidesu`, press Space, Left three times and Return twice. One undo should restore the whole line
and one redo should restore the conversion. Repeat with Escape after Left and compare with a native textarea.

## Reading the whole document

`e2e/reading.spec.ts` compares the dialog with all 12 copies of the syllabus and checks nested lists in the
showcase. It opens the reader from the keyboard and checks where typing resumes after each way of closing it.

To check with a screen reader, open `?doc=syllabus&copies=12` and select a few letters backwards on page 2.
Press Escape, then Tab, and open **Read document** with Enter. Start reading at the title. Listen for the lists
and keep reading past the first **Accommodations** into the next **Biology 101**. Check that the last paragraph
ends with “arrange them.” Press Escape. Verify the scroll position and type over the original selection.
Undo, then repeat with **Back to editing**.

## Continuous integration

`.github/workflows/ci.yml` runs on Ubuntu for every push to `main`, every pull request and every
[release](RELEASING.md). It installs packages with `npm ci` and runs `npm run lint` before downloading the three
browsers. It then runs `npm run typecheck`, `npm test`, `npm run build` and `npm run test:e2e`.
When the interface tests fail, it keeps `e2e/output/` as an artifact for a week.
