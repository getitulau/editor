# Document format

A document is plain JSON. Open a `DocumentModel` with `new Editor(model)`. Call `editor.toModel()` or
`session.toModel()` to get a complete copy for saving. See [Saving a document](INTEGRATION.md#saving-a-document)
for when the copy is available. The types are defined in [`src/typedefs.ts`](../src/typedefs.ts).

```json
{
  "title": "Biology 101",
  "settings": {"type": "pages", "paperSize": "Letter", "margins": {"top": 1, "right": 1, "bottom": 1, "left": 1}},
  "content": [
    {
      "nodeType": "paragraph",
      "content": {
        "text": "Labs meet every week.",
        "nodeStyles": {"textAlign": "left"},
        "styles": {
          "font": [{"variation": "Liberation Sans:n4", "size": 12, "offsets": [{"start": 0, "end": 21}]}]
        }
      }
    }
  ]
}
```

## Document

| Field | Type | Meaning |
|---|---|---|
| `title` | string | The document's title. |
| `settings` | object | How the document is laid out; see below. |
| `content` | array of nodes | The document's top-level nodes, in reading order: paragraphs and lists. |

The saved model includes the effective paper size and all four margins. A blank document has one empty
paragraph. The selection, scroll position and undo history belong to the editing session and stay out of the file.

### Settings

| Field | Type | Meaning |
|---|---|---|
| `type` | `"pageless"` or `"pages"` | `pageless` sets the document on one continuous sheet; `pages` lays it out on pages. |
| `paperSize` | string or object, optional | A paper name or `{"width": 11, "height": 8.5}` in inches. |
| `margins` | object, optional | Page margins in inches. Each missing side (`top`, `right`, `bottom`, `left`) defaults to 1 inch. |

The paper names are `"Letter"` (8.5 × 11 in), `"Legal"` (8.5 × 14 in), `"Pocket Book"` (4.25 × 6.87 in),
`"A3"` (297 × 420 mm), `"A4"` (210 × 297 mm) and `"A5"` (148 × 210 mm). Use a custom size with the
larger dimension first for landscape. For example, a sheet 11 inches wide and 8.5 inches tall is shown
as Letter and saved with both dimensions. The unit chosen in Page setup belongs to the editing session.

Each side can be up to 22 inches. Margins must be nonnegative and leave at least 1 inch of text in each
direction. Flow keeps these settings for the return to pages. An unknown or missing paper size opens
on Letter. If the margins do not fit, the editor keeps the paper size and uses 1 inch on each side
when that fits. A custom sheet that fits neither set of margins opens on Letter.

When [changing an open document](INTEGRATION.md#changing-the-page), omitted sides keep their current
values. A change that would need a default to fit is rejected as a whole.

## Nodes

Every node has a `nodeType`.

| `nodeType` | Holds | Meaning |
|---|---|---|
| `"paragraph"` | `content` | A paragraph of text. |
| `"list"` | `childNodes` | A bulleted list. Its children are list items and nested lists. |
| `"list-item"` | `content` | One item of a list. |

A list can also have `nodeStyles`, such as its `indent` in pixels. Without an `indent`, a top-level list is at 0 and a
nested list is one indent step in, at 50, so a nested list at 0 needs `"indent": 0`.

## Content

A paragraph's or a list item's `content` is its text and the styles that apply to parts of it.

| Field | Type | Meaning |
|---|---|---|
| `text` | string | The text. Variation selectors (U+FE00 to U+FE0F) are removed when the document loads, and the offsets of its styles move to match. |
| `styles` | object | Text styles, by name; see below. Each one is a list of styled ranges. |
| `nodeStyles` | object, optional | Paragraph or list item styles. These include `direction`, `textAlign`, `indent` and `width`. |
| `defaultStyles` | object, for empty text | The text styles that new text takes while the node is empty, by name, each with one configuration and no offsets. |

Set `content.nodeStyles.direction` to `"rtl"` for right-to-left text. The default is `"ltr"` even if the
first letter is Hebrew. Each item in a list has its own direction. Store the text in reading order.

Without `textAlign` a line starts on the right for `"rtl"` and on the left for `"ltr"`. An explicit
`"left"`, `"right"` or `"center"` stays in effect when direction changes. With `"justify"`, the final
line starts on the reading side. Both `width` and `indent` are in pixels. Each indent adds 50 pixels
on the reading side. On narrow paper, the editor limits the indent, including list levels and the bullet,
to leave 50 pixels for text. The saved indent stays the same.

The editor measures every line with its font. Text that isn't empty needs `font` ranges in `styles` that cover all
of it. Empty text needs a `font` in `defaultStyles` instead, such as
`"defaultStyles": {"font": {"variation": "Liberation Sans:n4", "size": 12}}`; text that isn't empty ignores
`defaultStyles`.

### Offsets

`offsets` are ranges of characters, `{"start": 0, "end": 5}`, with `end` excluded. They count Unicode code points, not
UTF-16 units, so a character outside the Basic Multilingual Plane, such as 𐐀 or an emoji, counts as one.

One visible character (a grapheme) can take several code points. For example, the Ukrainian letter ї takes one
code point as U+0457 and two when written as і followed by U+0308. The editor preserves either spelling.
The caret steps over both forms in one move.

### Text styles

| Name | Configuration | Meaning |
|---|---|---|
| `font` | `variation`, `size` | The font and its size in points. `variation` is a font family, a colon and a variation, such as `"Liberation Sans:n4"`: `n` normal, `i` italic or `o` oblique, then the weight from `1` (100) to `9` (900). The family ends at the first colon. Any other variation, such as `"Liberation Sans:I7"` or `"Liberation Sans:n7:extra"`, or a family alone, sets the family in normal 400. |
| `color` | `color` | The text color, as a CSS color. |
| `backgroundColor` | `color` | The highlight behind the text, as a CSS color. |
| `underline` | none | Underlined text. |
| `strikethrough` | none | Struck-through text. |
| `subscript` | none | Subscript text. |
| `superscript` | none | Superscript text. |

A font `size` the editor sets saves as a number. A size loaded as a string, such as `"14"`, reads as the same number
and saves as loaded, also for text typed with it.

Every range of a style is an object with the style's configuration and its `offsets`:

```json
"color": [{"color": "#B23B16", "offsets": [{"start": 0, "end": 4}, {"start": 10, "end": 14}]}]
```

The editor also uses an `ime` style while an input method composes text. It's never saved.

## Fonts

Every family in the text or in the default styles of an empty paragraph or list item must be available
before the document opens. The editor reports missing families to the host. It bundles Adobe NotDef,
Atkinson Hyperlegible Next, DejaVu Sans, DejaVu Sans Mono,
Liberation Sans, Liberation Serif, Liberation Mono and Roboto. See [Architecture](ARCHITECTURE.md#fonts)
for how fonts load.
