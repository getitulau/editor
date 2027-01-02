# Architecture

The Itulau editor lays out and draws its own document model, lines, pages, caret and selection. A native
`contenteditable` field mirrors the selection and nearby text for keyboards, input methods and assistive
technology. Document commands apply the edits.

The engine and React interface use plain ES modules and strict TypeScript. The package exports
[`src/index.ts`](../src/index.ts) and [`src/react/index.ts`](../src/react/index.ts) with their type declarations.

## The pipeline

```
JSON model ──► nodes ──► lines ──► column ──► DOM
(document)    (content,   (measured   (pages or one
               styles)     line breaks) sheet; only the
                                         part in view)
```

1. **Model.** `Document` turns the [JSON model](DOCUMENT_FORMAT.md) into nodes (`nodeFromModel`).
2. **Nodes and content.** A leaf node (`Paragraph`, `ListItem`) holds a `Content`: its text, as Unicode code
   points, and the text styles over ranges of it. A branch node (`List`) holds other nodes.
3. **Lines.** A leaf node breaks its content into `Line`s. It wraps at whitespace except for no-break spaces
   (U+00A0), figure spaces (U+2007) and narrow no-break spaces (U+202F). A word wider than the line breaks
   between graphemes. A single grapheme wider than the line stays intact. A line renders its runs of text as
   HTML, maps offsets to x positions and back, and draws its part of the selection.
4. **Column.** `DocumentColumn` places the top-level nodes in one column, with or without pages. On pages,
   `pagination.ts` decides where each line goes.
5. **View.** Only the nodes near the view are in the DOM.

## Folders

| Folder                                         | What it holds                                                                                                                                                                                    |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/editor.ts`                                | `Editor` creates the document, handles keyboard and text input and fires `EditorEventType.READY`.                                                                                                |
| `src/document/`                                | `Document` (the nodes, the selection and the command history), `DocumentSettings` and `PaperSize`, `DocumentContent` and `DocumentColumn` for both layouts. |
| `src/layout/`                                  | `pagination.ts`: places lines on pages from their heights alone.                                                                                                                                 |
| `src/content/`                                 | The nodes (`Node`, `LeafNode`, `BranchNode`, `Paragraph`, `List`, `ListItem`), `Content`, `Line`, and characters the editor draws itself, such as tabs (`char/`).                                |
| `src/style/`                                   | Text styles (font, color, highlight, underline, strikethrough, subscript, superscript, input method) and node styles (alignment, indent, width).                                                 |
| `src/text/`                                    | The styles that new text takes at the caret.                                                                                                                                                     |
| `src/selection/`, `src/range/`, `src/caret.ts` | The selection, its ranges and offsets, the caret, the selection overlay and how the view scrolls to the selection.                                                                               |
| `src/command/`                                 | Commands, and `CommandManager`, which runs them and keeps undo and redo.                                                                                                                         |
| `src/typing/`, `src/internal_clipboard.ts`     | The native editing field, selections, input methods and the clipboard.                                                                                                                           |
| `src/fonts/`                                   | `FontsManager` loads fonts; `FontWidthCalculator` and `CharSizeProvider` measure them.                                                                                                           |
| `src/events/`, `src/ui/`                       | The event system and the `Component` base class (`createDom`, `enterDocument`, `exitDocument`).                                                                                                  |
| `src/i18n/`                                    | Code points, grapheme boundaries and bidirectional ordering.                                                                                                                                     |
| `src/utils/`                                   | Small helpers: arrays, objects, strings, the DOM, geometry, user agent.                                                                                                                          |
| `src/react/`                                   | The ready-made editor for React: `EditorSession`, which connects React to the editor, the hooks, and the components. See [Integration](INTEGRATION.md#the-react-component).                      |
| `src/styles/`                                  | The stylesheets; see [Styles](#styles).                                                                                                                                                          |
| `src/env.ts`                                   | The configuration: the text and node styles, the custom character renderers and the fonts. Change it before a document initializes.                                                              |

## Layout and pages

- **Pure pagination.** `pagination.ts` places lines on pages from their heights alone. It never touches the DOM, so
  the screen and print can share it. Line heights come from text measurement (`Content.getHeight()`).
- **One column.** `DocumentColumn` keeps the nodes in one column, with or without pages. The sheet, frame layer,
  text area and column have the same structure in both layouts. Each paragraph keeps only the lines
  for its most recent width. A line that starts a page
  gets the top margin that moves it there, over the page frames. Nodes are never split across pages, so the
  selection and the caret work as they do without pages.
- **One pass per change.** A change is laid out once it is done, so a change to every node costs one pass: from
  the first node that changed to the first line after the last one that lands where it was. Without pages, the
  nodes after the last one that changed keep their lines where they are in them and only move, so the pass moves
  them without placing their lines again.
- **Pages stack vertically.** Selection, hit testing and scrolling assume one vertical column. Side-by-side pages
  would come later, as a view over the layout.

## The virtual column

The column normally keeps the top-level nodes near the view and the ones requested for measurement in the
DOM. The others keep their components and lines outside the document. Spacers hold their place.

Removing text above the view can make VoiceOver skip ahead. On an isolated scroll in either direction, the
column adds the nodes near the new view and leaves the rest in place. The new window must overlap the loaded
text. A node requested elsewhere, such as the paragraph with the caret, doesn't count.

VoiceOver can scroll twice to reveal a line. From the third scroll event with less than 150 ms between
successive events, the column drops distant nodes as usual. A pause of at least 150 ms starts a new sequence.
Edits that lay out text, a window resize and jumps to a separate window of text use the normal set of nodes.

- Lines of a node out of the DOM keep their content but leave its HTML unbuilt until the node comes in
  (`showContent()`).
- When nodes come in or go out, the nodes that stay keep their elements where they are: an element taken out and
  put back is styled and laid out again, with all its lines.
- Code that reads the geometry of a node or its lines calls `node.requestAttach()` first: an element out of the
  document measures as zero, and lines not laid out yet stand where they were.
- Code outside the engine that reads the DOM, such as a spec, waits until a change is done
  (`await Promise.resolve()`).
- Layout keeps the first line that starts in view where it was: the column scrolls by as much as a change above
  it moved it. The browser's scroll anchoring is off for the column.

## Reading the whole document

The React reader takes a snapshot when it opens. `EditorSession.readingText()` reads the text of every paragraph
and list item from the model, including those outside the virtual column. The dialog renders paragraphs and
nested lists in reading order. Closing it releases the snapshot and returns focus to the editing selection.

## Mixed text directions

Each paragraph and list item has an explicit base direction, left to right by default. Changing it keeps
the model, clipboard, history and DOM in logical order. The typing field follows the focus paragraph.
Copied HTML and the reader put `dir` on each paragraph and list item. Copied paragraphs and lists use
`margin-left` or `margin-right` on the reading side because Word ignores `margin-inline-start` on paste.
A nested list subtracts one indent step from its margin because the nesting already supplies that step.

An unset alignment follows the reading side. The model and undo history distinguish an unset alignment
from an explicit left or right alignment. Controls show the effective alignment. Justified paragraphs
align the last line to the reading side.

- `Content` resolves direction across the whole paragraph before wrapping. It skips the resolver for ordinary
  left-to-right text. It reuses levels across formatting and wrapping and discards them when the text
  or base direction changes.
  A closing bracket can change the direction of punctuation several lines earlier. Reused lines compare
  levels as well as text and styles, including while the paragraph is outside the view.
- Each change of level or style starts a run. HarfBuzz and the browser get the same direction. A Hebrew
  vowel point takes the style of its base for shaping and drawing, even if a style boundary splits them.
  The original style ranges survive copying and saving.
- At a soft break the line resets trailing whitespace to the base level. It orders runs by reversing nested
  ranges from the highest level down to the lowest odd level, following
  [Unicode rules L1 and L2](https://www.unicode.org/reports/tr9/#Reordering_Resolved_Levels).
  CSS keeps the flex row in physical order and gives each span its resolved direction. Each item takes
  the combined indent of its enclosing lists on its own reading side. Its bullet hangs from the first
  span on that side.
- `LineLayout` stores the logical bounds, direction, left edge and width of each run. It uses the measured
  advances and grapheme boundaries to map between offsets and screen positions. One logical range can
  highlight several areas. Touching areas share one box with fractional edges.
- An offset at a direction change can have two positions. A click keeps the edge of the letter under the
  pointer. Typing or rebuilding a caret from an offset puts it after the preceding letter.
- A click or drag outside the text goes to the start on the reading side and the end on the opposite side.
  The caret stays at the outer edge even when the nearest word runs the other way. A double click selects
  the word under the pointer on either half of a letter.
- Left and Right move in screen order from the edge where the caret stands. At a shared edge they
  use the offset in the outer run, so text typed in the paragraph's own direction appears at the caret.
  A number inside a Hebrew phrase of a left-to-right paragraph keeps its own edges. Direction marks have
  no width, so crossing them takes no extra key press.
- Home goes to the start of the line and End to its end. In a right-to-left paragraph these are the
  right and left edges. On macOS, Command+Left always goes left and Command+Right always goes right.
  End stops before a wrapping space. A word can wrap with one offset shared by the two lines.
- Shift+Left and Shift+Right extend or shrink one contiguous range in document order. Each paragraph
  or item break counts as one character. Shrinking back to the anchor restores the original caret edge.
  Shift+Left extends forward from a right-to-left anchor, even into a left-to-right paragraph.
  Without Shift an arrow collapses a selection toward that side.

## Input and the selection

- A line uses the same text origin for clicks, caret positions and highlights. The origin accounts for
  alignment and excludes trailing spaces when centering or aligning right. The measured advances include tabs
  and justified spaces. The last visible character before the caret sets its height and vertical position,
  even when a click lands on the letter after it. At the start, the first character sets them.
  Empty lines and lines of whitespace use their placeholder.
- The document counts code points. The caret moves between graphemes, such as a letter with its accents or a flag
  emoji. Arrow keys, word movement, clicks and dragging respect those boundaries even across changes of style.
  A click in the first half of a grapheme goes before it. A click in the second half goes after it.
- Hold Option on macOS or Ctrl elsewhere to move by word. The caret crosses the word in the direction
  of the arrow. On Windows moving forward stops at the start of the next word. Adding Shift selects by
  word in document order. Both arrows skip spaces and punctuation between words and stop at emoji.
  A double click selects the word or separator under the pointer. These actions use `Intl.Segmenter` on
  the paragraph or list item, so a decimal such as `3.14` stays together even across a change of style.
  When a word crosses a direction boundary, its adjoining parts take one step. A direction mark stays
  in the selected text without turning a separator into a word or hiding a number.
- Delete removes the next grapheme. Backspace removes one code point, so a typist can correct a vowel mark
  without retyping the letter. Flags, keycaps, emoji with skin tones and joined emoji go in one Backspace.
- A replacement keeps the exact insertion point between removal and insertion. The two sides can briefly
  form a single grapheme, so moving the caret to its edge would put the replacement in the wrong place.
  If composition ends without inserting text, the caret goes after any grapheme formed by the deletion.
  Redo puts it there too.
- Typing or pasting across paragraphs and list items puts the replacement where the selection starts
  in document order. A list item there keeps its nesting level. The items outside the selection stay
  separate, even when a selection crosses two lists. Cancelling a composition over whole items leaves
  the first one empty.
- Clearing all the text in a single list item leaves the caret in the empty item at the same depth.
  If another item follows in the list, pressing Delete on the empty item removes only that item.
  The caret moves to the start of the next item, which keeps its depth even if it is empty too.
- Delete, Backspace, Cut and Enter treat a selection across two lists as a range in one list. Only
  the items at the ends of the selection can join. At a paragraph boundary, any remaining text
  joins the item or paragraph where the selection began.
- Enter replaces a selection with a break in the first paragraph or list item. Selecting all the text in
  one or more items and pressing Enter leaves two empty items at the first item's depth, with the caret
  in the second. With just a caret in an empty item, Enter moves it out one level or leaves the list at
  the top level.
- Formatting a selection changes the defaults of empty paragraphs and list items it touches, even in
  nested lists. Text that replaces an empty paragraph or item between two breaks inherits its styles.
  Text that replaces a single break inherits the styles at the start of the range. An empty paragraph
  or item where the selection ends takes the change, but its defaults do not affect the font reported
  for the selected text.
- `TypingHandler` places the **Document text** field beside the caret so input method windows open there.
  It keeps the field inside the view even when the caret is outside it, so the browser cannot scroll the
  page to show a changed field.
- `ParagraphField` puts each paragraph or list item in its own block with its own reading direction.
  The native selection covers exactly the text an edit replaces, including its direction and paragraph
  breaks. Each end has up to 16 nearby rows. The field adds more when a single row is left beyond the selection.
  Extending the selection reuses the text nodes between the ends. After an edit, `whenIdle()` refreshes
  the rows once the last command finishes, so a screen reader skips intermediate states.
- The browser's **Select All** command selects the whole field. When the native range covers every row,
  the editor extends it to the whole document and leaves the view in place.
- A native selection change can move the editor's caret without a keystroke. A correction can also arrive
  before that event. The field uses the changed row, the inserted text and the old row order to identify
  what the correction replaced. Native offsets count UTF-16 units. Document offsets count code points.
- A script can replace text with several lines before the editor sees the selection change. Only the rows
  the script selected in the field are replaced. If the browser sends the insertion in pieces, the editor
  collects them before inserting the paragraphs or list items in one undo step.
- The visible column stays available for reading under the pointer, including text outside the field.
  **Read document** presents the full document in reading order, including pages outside the view.
- Focus editor elements with `preventScroll`: the selection scrolls the caret into view itself.
- Navigation, Enter, deleting and pasting keep a line of space above and below the caret. A view too small
  for that shows the caret in its middle. Short scrolls are instant. A jump longer than the view scrolls its
  last part smoothly. The selection measures the scroll container each time, as the page around the editor
  can move it.
- When the paper is wider than the view, the view stays still sideways until the caret crosses an edge.
  It then scrolls immediately, leaving up to one line of space beside the caret. The drawn position sets
  which way to scroll, including on right-to-left lines and after Enter. After a change of alignment,
  direction or indent, a caret or selected text on a visible line comes back sideways without moving the
  page vertically.
- Holding a mouse selection near an edge scrolls toward it. A corner can move both axes in the same frame.
  Releasing the button stops the scroll. A click near an edge leaves the view in place, even if the pointer
  moves by a few pixels.
- Typing keeps the view still while the whole caret is visible. If the caret is clipped or out of view,
  the first letter brings it back immediately. A smooth scroll can stop short during native text input.
- Tab indents or inserts a tab. After Escape, the next Tab or Shift+Tab moves the keyboard out of the editor, so the
  keyboard is never trapped in the document.
- A command that puts a selection back, as undo and redo do, passes `SelectionScroll.RESTORE`: the view stays
  while some of the selection is in it.
- Copying puts the selected nodes on the clipboard as JSON under `application/vnd.itulau-document-slice`,
  alongside text and HTML. If the browser omits the JSON, matching HTML identifies the last local copy.
  Copied HTML names the document font without the editor's missing-glyph fallback. Paragraphs, lists
  and list items have zero top and bottom margins. Word reads spacing from each item separately.
  A copied list break separates two items even when the selection contains no letters. Plain text
  keeps the line break and HTML keeps both items. In the model, an empty item keeps the text styles
  at that end of the selection so it has a font to set its height.
  Before removing the selection, the editor checks the incoming nodes and their font ranges. A missing
  family takes the selected family. If the slice is unusable or the HTML comes from another app, the
  editor pastes plain text, one paragraph per line. With no usable text, the selection stays intact.
- Pasting several paragraphs splits the destination paragraph or list item at each pasted break.
  The last pasted line joins the text after the caret. A final newline puts that text on a new line.
  Paragraphs take the destination's direction, alignment and indent. Each part keeps its own text styles.
  The editor splits the content before attaching the new nodes so each lays out once.
- A copied list with a single item inserts the item's text. A list with several items stays a list
  between the two parts of the destination. Its items keep their directions. The paste continues in the second part.
  When a paste ends with a list and there is no text left in the destination paragraph or item,
  the caret stays at the end of the last pasted item. Pasting after the text of a list item
  uses the existing break before the next item and preserves any empty items that follow.

## Saving a document

`Editor.toModel()` reads the title, layout, paper size and margins and copies every top-level node in order.
The nodes supply their own models, including nested lists and styles. The copy is independent of the DOM,
the selection and the editing history. The editor returns `null` while closed, loading, composing text,
collecting the parts of a native insertion or executing commands.

`EditorSession.toModel()` calls the same method. `DocumentSettings.toModel()` copies all four margins and
the paper name or custom dimensions.

## Changing the page

Page setup keeps a draft until Apply. Untouched measurements stay in inches so a unit change cannot
round the document to the values shown in the fields. The session remembers the display unit. The
quick paper choices preserve the orientation and disable sheets that cannot fit the current margins.

`PageSettingsCommand` merges the supplied fields with the settings in effect when the command runs.
If they need any loading defaults to fit, the command rejects the whole change. An identical request
succeeds without changing the history. The command saves both sets of settings and both selection ends
as node indexes and offsets, so Undo and Redo restore the selection even after other edits replace nodes.

The column keeps the input, sheet and nodes mounted. It rewraps text only if the text width changes,
then places the lines again and rebuilds the visible frames even if the page count stays the same.
The line at the top anchors the view. A selection that was visible stays in view.

On the first application the selection is measured again in place. Announcing a new selection would
take focus from a host control and reset formatting chosen for the next letter. Undo and Redo restore
and announce the saved selection. All three operations send `EditorEventType.PAGE_SETTINGS_CHANGED`
after layout so the native field moves beside the caret and the session refreshes its page information.

A page change requested during composition waits until the text is committed or cancelled. Draft text has
no undo entry and its offsets can disappear, so the editor saves the selection after the draft is gone.
Undo takes back the page first, then the conversion together with the text it replaced.

## Commands and history

Every change to the document is a command. `CommandManager` runs commands one at a time, in order, and keeps the
undo and redo history. A command that runs other commands from its `execute()` queues them after itself. Get the
manager with `getCommandManager()` on the document. A command can change the selection before it enters the
history. The manager signals changes in undo and redo availability after updating both stacks.

`whenIdle()` runs every waiting callback once when the queue empties. Refreshing the native field and taking
a copy of the document can both follow the same edit. Disposing the manager cancels the callbacks.

Adjacent keystrokes share one undo entry until the inserted text ends in whitespace. The first insert saves
the paragraph or list. Each following key extends the text to redo. Typing after undo starts a new entry
and clears redo. Each committed input method composition has its own undo step. Drafts take no snapshots
and leave earlier entries untouched.

A command can be chained to the next one so that a single undo or redo covers both. When you type, paste or
press Enter over a selection, the editor chains the removal of the selected text to the command that replaces it.
An input method removes the selection when composition starts. If it commits several lines, each break
starts a paragraph or list item. One undo restores the selection. Cancelling leaves a separate undo step.
An input method can also restart conversion by taking in earlier letters. A draft that begins with those
letters at the same position can rejoin their removal while it is the latest undo entry. One undo then
restores all the letters.

## Fonts

- Opening collects the families in the text and in the default styles of empty paragraphs and list items.
  `FontsManager` loads those families, all of `env.fonts`, the default and the fallback before layout.
  It reports all missing families together. The picker starts with `Custom`.
- Registration makes a family available for layout. A host can update the open pickers and `env.fonts.Custom`
  together with `session.setFontFamilies()`. This leaves the document's formatting unchanged.
- Bundled and host families go through `registerFontFamily`. It loads each face from its file or from the bytes
  the host supplies, then adds the whole family to `document.fonts`. Opening another editor on the same page
  reuses the registrations. See [Configuring fonts](INTEGRATION.md#configuring-fonts).
- After a temporary download error, the editor retries the file once after a second unless the server
  sends `Retry-After`. A failed family releases its registration.
  The editor keeps the unopened document and its listeners. Retrying repeats the font check and restores
  the same opening path. No text is laid out until the fonts are ready.
- The editor bundles open fonts in `assets/fonts`, listed in `src/fonts/bundled_fonts.ts`. These are
  Adobe NotDef, Atkinson Hyperlegible Next, DejaVu Sans, DejaVu Sans Mono, Liberation Sans, Liberation Serif,
  Liberation Mono and Roboto.
  They are the defaults and what the specs measure with.
- The browser and HarfBuzz read the same font bytes. The browser draws the text. HarfBuzz shapes each run
  of styled text and gives the advances in font units. Both use the requested weight, normal width and no
  kerning, optical sizing or synthetic styles. When Hebrew and Arabic share a directional run, HarfBuzz
  measures each script separately so Arabic letters take their joined forms.
- Common ligatures are on only in right-to-left runs. Arabic requires every lam-alef ligature. Fonts can list
  the ones with a hamza or madda as common ligatures.
- `FontWidthCalculator` converts advances to CSS pixels at the run's point size. Each entry in the size map
  corresponds to one code point. A letter and a mark shaped into one glyph share an advance at the letter.
  The caret and line breaks use this map. A tab takes its width from the space in the same font.
- When Arabic lam and alef form one glyph, each letter takes half its width for clicks, caret movement
  and selection. A line can break before or after the glyph. Vowel marks stay with their letter.
- When a style or a forced line break splits an Arabic word, HarfBuzz checks whether the adjacent
  letters join. A hidden tatweel on each joining edge gives the letters their connected forms. Its
  width is excluded from the line. The strokes never enter the document, editing field or clipboard.
  Separately styled lam and alef take two connected forms. With one style they keep their single glyph.
- Shaping and editing are synchronous once the fonts and WebAssembly are ready. Each line reuses the
  measurements of its part of the paragraph.
- Adobe NotDef supplies missing glyphs within a loaded family.
  A displayed line isolates missing emoji and reserves the width of a missing space or mark. If a font lacks
  a separate mark, the browser and HarfBuzz use the composed letter when available. Other supported marks
  stay with the letter, ahead of any boxes. If HarfBuzz builds a letter from separate marks, the browser
  receives the spelling the font can draw. A font missing both U+2010 and U+2011 uses a plain hyphen
  for either. The document and clipboard keep the original text and family.
- HarfBuzz gives the ascent, descent and line gap for each face and weight. Half the gap goes above the
  baseline and half below it. A line takes the greatest distance on each side across all its fonts, including
  the fallback. Round their sum up to a whole CSS pixel. Trailing whitespace adds no height. For a line of
  whitespace the first character sets the height. An empty paragraph uses its default font.
- A single run fills the line. Runs that reach both edges share the rounded line height so adjacent
  highlights touch. Round other runs down to keep the caret inside the line when the baselines align.
  Copied HTML leaves line heights to the destination.

## Styles

The stylesheets are plain CSS in `src/styles/`:

| File              | What it styles                                                                                                                                |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `page.css`        | The host page's text defaults. |
| `editor.css`      | The editor root, which pins every inherited property that changes how text is set, and the theme variables. It imports the three files below. |
| `layout.css`      | The flow layout and the page layout: pages, frames and the column.                                                                            |
| `content.css`     | Lines, runs, characters the editor draws, and lists.                                                                                          |
| `interaction.css` | The caret, selection and native editing field.                                                                                                |
| `ui.css`          | The React interface around the editor, styled with Tailwind CSS: this file is Tailwind's input, which the build compiles into `dist/ui.css`.  |
| `ui-fonts.css`    | The interface uses its own Latin subsets of Atkinson Hyperlegible Next and Mono. |

- **Unlayered.** The rules are unlayered: a host that keeps its own styles in cascade layers can never override
  how the document is set.
- **Theme variables.** Colors and shadows are variables on `:root`, such as `--itulau-paper`, `--itulau-caret` and
  `--itulau-selection`. None of them changes where text goes. The interface's dark theme leaves the pages as paper,
  as they print.
- **Class names.** They start with `itulau-` and name what the element is: `itulau-editor`, `itulau-page`,
  `itulau-line`, `itulau-line-content`, `itulau-selection`. A state is a modifier, such as
  `itulau-editor--focused`.

## Performance

The editor limits work per keystroke, mouse move or scroll frame to what changed or what is in view.
The virtual column, one layout pass per change and building a line's HTML only when its node comes into
the DOM keep typing fast in long documents.

During a series of isolated scrolls, the number of loaded nodes grows with the text visited. This can also
happen when Page Down produces just one scroll event per press. Each step checks the accumulated nodes.
The first edit or continuous scroll can cost more as it releases them. Page frames stay limited to the view
and its surroundings.

The browser's work on the native selection is an exception. With all 200 copies of the syllabus selected,
scrolling in a Chromium comparison took 13.4 ms per frame with the native selection and 2.2 ms without it.
Selecting the same amount of text added 5.4 ms on a plain page and 5.8 ms in a textarea. Extending a very long
selection also costs more. Clipping the selection would let an edit delete more than a screen reader announces.

## Known limits

- In a Safari check, VoiceOver read all 40 paragraphs in order. It also stepped back without skipping
  paragraphs that loaded on the way up. Rapid steps can still cause skips if the column removes earlier text.
  After the last paragraph, VoiceOver can enter the editing field and repeat text near the caret.
  Leaving the field with VoiceOver navigation can move the view to the end of the loaded pages.
  Choose **Read document** to open the full text in reading order.
- The browser's **Find** command can match text near the caret twice, on the page and in the editing field.
- During Japanese conversion, the editor highlights the active clause in Chromium. Safari reports it after
  the input event and Firefox reports just a caret. In Firefox on macOS, extending a conversion backwards
  can move the suggestions window to a corner, including in a plain text field.
- Joining across a style boundary requires each font to cover its letter and the tatweel (U+0640).
- One editor per page: the scroll container is found by its id, `itulau-viewport`, and `setFocusToEditor` focuses
  the first `.itulau-editor` on the page.
- On Linux with full font hinting, Firefox can round glyph advances and move the text away from the caret.
  Chromium uses `text-rendering: geometricPrecision` to keep fractional advances.
- Browsers can choose glyphs from the language of the host page. HarfBuzz measures without that language.
  On a Serbian or Macedonian page, for example, italic Cyrillic in Liberation Serif can have different widths.
- Paragraphs and bulleted lists are the only nodes so far.
- The column mounts whole top-level nodes. A visible list puts all its items in the DOM, even those off screen.
  Typing can slow down in a list with thousands of items.

## Third-party code

`src/i18n/bidi/embedding_levels.ts` adapts the MIT-licensed bidi-js resolver for code point offsets.
`src/i18n/bidi/data.ts` holds the compact Unicode 18 direction and bracket tables.
See [Testing](TESTING.md#bidirectional-text) for the data and conformance checks.

Parts of `src/events/`, `src/ui/`, `src/utils/`, `src/i18n/uchar.ts` and `src/fonts/font.ts` are derived from
Closure Library and Web Font Loader, under the Apache License 2.0. Each such file says so in its header, and
[NOTICE](../NOTICE) lists them.
