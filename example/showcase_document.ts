// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The example site's showcase covers every bundled font family and weight, sizes, text styles,
 * letters with marks, mixed text directions, colors, highlights, the four alignments, indents and nested lists.
 * A short story follows over several pages. Build each paragraph from runs of styled text with `paragraph()`.
 */
import {ParagraphDirection} from '../src/index.ts';
import type {ExampleDocument} from './example_document.ts';

/** A piece of text and how it differs from the paragraph's base style. */
interface Run {
  readonly text: string;
  readonly family?: string;
  /** From 1 (100) to 9 (900). */
  readonly weight?: number;
  readonly italic?: boolean;
  /** In points. */
  readonly size?: number;
  readonly color?: string;
  readonly highlight?: string;
  readonly underline?: boolean;
  readonly strikethrough?: boolean;
  readonly subscript?: boolean;
  readonly superscript?: boolean;
}

/** The font a paragraph's runs start from. */
interface Base {
  readonly family: string;
  readonly size: number;
  readonly weight?: number;
  readonly italic?: boolean;
}

interface ParagraphOptions {
  readonly direction?: ParagraphDirection;
  readonly align?: 'left' | 'center' | 'right' | 'justify';
  /** In pixels, in steps of 50. */
  readonly indent?: number;
}

interface Range {
  start: number;
  end: number;
}

const TOUR: Base = {family: 'Atkinson Hyperlegible Next', size: 12};
const TITLE: Base = {family: 'Atkinson Hyperlegible Next', size: 26, weight: 7};
const SECTION: Base = {family: 'Atkinson Hyperlegible Next', size: 16, weight: 7};
const MIXED: Base = {family: 'DejaVu Sans', size: 14};
const STORY: Base = {family: 'Liberation Serif', size: 12};

const BRICK = '#a61c00';
const NAVY = '#1c4587';
const FOREST = '#274e13';
const VIOLET = '#674ea7';
const LEMON = '#ffd966';
const MINT = '#d9ead3';
const SKY = '#c9daf8';

const SHOWCASE = [
  paragraph(TITLE, ['A tour of the Itulau editor']),
  paragraph({...TOUR, size: 13, weight: 3}, ['Everything on these pages is set by the editor itself: it measures the ' +
      'text, breaks it into lines, places the lines on pages and draws the caret and the selection. Click anywhere ' +
      'to edit, or try another paper size and the flow layout from the side panel.']),

  paragraph(SECTION, ['Text styles']),
  paragraph(TOUR, ['Text can be ', {text: 'bold', weight: 7}, ', ', {text: 'italic', italic: true}, ' or ',
    {text: 'both', weight: 7, italic: true}, ', ', {text: 'underlined', underline: true}, ' or ',
    {text: 'struck through', strikethrough: true}, '. It rises and drops for formulas and notes: water is H',
    {text: '2', subscript: true}, 'O, Einstein wrote E = mc', {text: '2', superscript: true},
    ', and a note points to its source.', {text: '1', superscript: true}]),
  paragraph(TOUR, ['Colors: ', {text: 'brick', color: BRICK}, ', ', {text: 'navy', color: NAVY}, ', ',
    {text: 'forest', color: FOREST}, ' and ', {text: 'violet', color: VIOLET}, '. Highlights: ',
    {text: 'lemon', highlight: LEMON}, ', ', {text: 'mint', highlight: MINT}, ' and ', {text: 'sky', highlight: SKY},
    '. Styles combine: ', {text: 'bold navy text on lemon, underlined', weight: 7, color: NAVY, highlight: LEMON,
      underline: true}, '.']),
  paragraph(TOUR, ['Sizes, in points: ', {text: '8', size: 8}, ' · ', {text: '10', size: 10}, ' · 12 · ',
    {text: '16', size: 16}, ' · ', {text: '20', size: 20}, ' · ', {text: '28', size: 28}, ' · ',
    {text: '36', size: 36}, '. A line is as tall as its largest text.']),

  paragraph(SECTION, ['Letters and marks']),
  paragraph(TOUR, ['Both words below spell Kyiv in Ukrainian. In the first, ', {text: 'ї', family: 'Liberation Sans'},
    ' is one character. In the second, it is ', {text: 'і', family: 'Liberation Sans'},
    ' followed by a separate mark for the dots. The arrow keys move past either letter in one step. ' +
        'Press Backspace just after it. The first word loses the whole letter. The second loses only the dots.']),
  paragraph({family: 'Liberation Sans', size: 20}, [
    {text: 'Київ', color: NAVY}, '  ·  ', {text: 'Киі\u0308в', color: FOREST},
  ]),

  paragraph(SECTION, ['Right-to-left text']),
  paragraph(TOUR, ['Drag from “Hello” halfway into the Hebrew word to see one selection in two places.']),
  paragraph({...MIXED, size: 16}, ['Hello (', {text: 'שָׁלוֹם', color: NAVY}, ') and welcome (',
    {text: 'مَرْحَبًا', color: FOREST}, ')!']),
  paragraph(MIXED, ['The lighthouse tour starts in Room\u00a012 (', {text: 'חדר\u00a012', weight: 7}, ') at 09:30.']),
  paragraph(MIXED, ['ניפגש בחדר\u00a012 בשעה ', {text: '09:30', weight: 7},
    '. משם נצא לסיור בנמל הישן ונעלה לראש המגדלור כדי לצפות בסירות החוזרות מהים.'],
    {direction: ParagraphDirection.RTL}),
  paragraph(MIXED, ['نلتقي في الغرفة\u00a012 الساعة ', {text: '09:30', weight: 7},
    '. ثم نتجول في الميناء القديم ونصعد إلى قمة ال', {text: 'منارة', weight: 7},
    ' لنشاهد القوارب العائدة ب', {text: 'سلام', color: FOREST}, ' من البحر.'],
    {direction: ParagraphDirection.RTL}),

  paragraph(TOUR, ['Each stop on the tour has its own reading direction. Notice which side the bullet is on.']),
  list([
    {nodeType: 'list-item', content: content(MIXED, ['09:30 – חדר 12'], {direction: ParagraphDirection.RTL})},
    '10:00 – The old harbor',
    {nodeType: 'list-item', content: content(MIXED, ['11:00 – المنارة'], {direction: ParagraphDirection.RTL})},
  ]),

  paragraph(SECTION, ['Fonts']),
  paragraph(TOUR, ['The editor bundles seven open font families and measures every character in the font it is ' +
      'set in. Each paragraph below is set in the family it names.']),
  paragraph(TOUR, ['Atkinson Hyperlegible Next, from the Braille Institute, keeps letters that look alike easy to ' +
      'tell apart: Il1, O0, rn and m. It has seven weights, each with an italic:']),
  paragraph(TOUR, [{text: 'ExtraLight', weight: 2}, ' ', {text: 'Light', weight: 3}, ' Regular ',
    {text: 'Medium', weight: 5}, ' ', {text: 'SemiBold', weight: 6}, ' ', {text: 'Bold', weight: 7}, ' ',
    {text: 'ExtraBold', weight: 8}]),
  paragraph({...TOUR, italic: true}, [{text: 'ExtraLight', weight: 2}, ' ', {text: 'Light', weight: 3}, ' Regular ',
    {text: 'Medium', weight: 5}, ' ', {text: 'SemiBold', weight: 6}, ' ', {text: 'Bold', weight: 7}, ' ',
    {text: 'ExtraBold', weight: 8}]),
  paragraph({family: 'Roboto', size: 12}, ['Roboto, the typeface Google made for Android, from ',
    {text: 'Thin', weight: 1}, ' to ', {text: 'Black', weight: 9}, ': ', {text: 'Thin', weight: 1}, ' ',
    {text: 'Light', weight: 3}, ' Regular ', {text: 'Medium', weight: 5}, ' ', {text: 'Bold', weight: 7}, ' ',
    {text: 'Black', weight: 9}, '.']),
  paragraph({family: 'Liberation Serif', size: 12}, ['Liberation Serif has the same character widths as Times New ' +
      'Roman, so text set in either one breaks into the same lines. ', {text: 'Italic', italic: true}, ', ',
    {text: 'bold', weight: 7}, ' and ', {text: 'bold italic', weight: 7, italic: true}, '.']),
  paragraph({family: 'Liberation Sans', size: 12}, ['Liberation Sans has the widths of Arial. ',
    {text: 'Italic', italic: true}, ', ', {text: 'bold', weight: 7}, ' and ',
    {text: 'bold italic', weight: 7, italic: true}, '.']),
  paragraph({family: 'Liberation Mono', size: 12}, ['Liberation Mono has the widths of Courier New: ' +
      'total = price * quantity;']),
  paragraph({family: 'DejaVu Sans', size: 12}, ['DejaVu Sans covers many scripts and symbols: Ελληνικά, ' +
      'Українська, ≤ ≥ ≠ ± × ÷ √ ∞, ← → ↑ ↓, € £ ¥.']),
  paragraph({family: 'DejaVu Sans Mono', size: 12}, ['DejaVu Sans Mono keeps 0 apart from O, and 1 from l ' +
      'and I: 0O 1lI.']),

  paragraph(SECTION, ['Paragraphs']),
  paragraph(TOUR, ['This paragraph is aligned left, as paragraphs are by default: each line starts at the left ' +
      'margin and ends where its last word does.']),
  paragraph(TOUR, ['This one is centered.'], {align: 'center'}),
  paragraph(TOUR, ['And this one is aligned right.'], {align: 'right'}),
  paragraph(TOUR, ['A justified paragraph spreads its words so that every line but the last reaches both margins. ' +
      'The editor widens the spaces between the words to do it, and leaves the last line as it is, so the ' +
      'paragraph ends like any other instead of with gaps stretched across the page.'], {align: 'justify'}),
  paragraph(TOUR, ['Paragraphs indent in steps, for quotations and asides. This one is indented one step.'],
      {indent: 50}),
  paragraph(TOUR, ['And this one two steps.'], {indent: 100}),

  paragraph(SECTION, ['Lists']),
  paragraph(TOUR, ['Bulleted lists nest. Press Tab at the start of an item to move it in, and Shift+Tab to move it ' +
      'back out.']),
  list([
    'Pack for the trip',
    list([
      'Clothes for four days',
      'A rain jacket',
      list(['A charger for the phone', 'An adapter for the outlets']),
    ]),
    'Book the train',
    'Water the plants before leaving',
  ]),

  paragraph(SECTION, ['Pages']),
  paragraph(TOUR, ['On pages, each line is placed whole. A line that would cross the bottom of a page moves to the ' +
      'top of the next one, and its paragraph continues there, as the story below shows. Only the part of the ' +
      'document near the view is drawn at a time, so long documents stay quick to edit.']),

  paragraph({...STORY, size: 20, weight: 7}, ['The Lighthouse Ledger'], {align: 'center'}),
  paragraph({...STORY, italic: true}, ['A short story'], {align: 'center'}),
  ...[
    'Every evening for thirty-one years, Mara Ellis climbed the hundred and twelve steps of the lighthouse at Gull ' +
        'Point, lit the lamp, and wrote one line in the ledger that sat on the shelf beside it. The line never ' +
        'changed much. The date, the weather, the ships she saw, and the time the lamp went on. Her handwriting ' +
        'grew smaller over the years, but the line kept the same shape, like a path worn into a field by the same ' +
        'feet walking it every day.',
    'The ledger was the fourth one. The first three stood on the shelf below, their spines cracked and soft, their ' +
        'pages swollen with sea air. Visitors sometimes asked to see them, and Mara let them turn the pages while ' +
        'she watched from the doorway. Most of them read a page or two, smiled at the sameness of it, and handed ' +
        'the book back. Nothing ever happens here, one of them said, as if that were a fault.',
    'Mara did not argue. She knew that the ledger was not a story of things happening. It was a record of a ' +
        'promise kept. Each line said that on this night, too, the light had been where the ships expected it to ' +
        'be. A captain three miles out did not need to know her name, or the color of the kitchen door, or that ' +
        'her knees ached on the stairs in winter. He needed the light to turn, steady and on time, so that the ' +
        'rocks under the water stayed where his chart said they were.',
    'In the autumn of her thirty-second year, a letter came from the harbor office. The lamp was to be replaced ' +
        'with an automatic one, a sealed beacon that switched itself on at dusk and reported its own faults by ' +
        'radio. The keeper’s post would end at the turn of the year. The letter thanked her for her service in a ' +
        'sentence that had clearly been written for many keepers at once.',
    'She read it twice, folded it into the back of the ledger, and climbed the stairs at the usual time. That ' +
        'night she wrote the usual line. The next night she wrote it again. The weather turned, and the ships ' +
        'thinned out as they always did in November, and the lamp went on at the usual minutes, a little earlier ' +
        'each evening as the days grew short.',
    'The engineers arrived in December with crates, cables and a gray metal cabinet the size of a wardrobe. They ' +
        'were polite and quick. One of them, a young woman with grease on her sleeve, noticed the ledgers on the ' +
        'shelf and asked what they were. Mara showed her the first page of the first book, written by a keeper ' +
        'who had died before Mara was born, in ink that had turned the brown of tea.',
    'The engineer read for a long time. Then she asked whether the new beacon would keep a record too. It keeps a ' +
        'log, she said, answering her own question, but nobody writes it. It just knows when it was on. Mara ' +
        'thought about that. A light that knew when it was on was no small thing. It was, in a way, exactly what ' +
        'the ledger had always said, without the hand that wrote it.',
    'On her last evening, Mara climbed the stairs, lit the old lamp one final time, and opened the ledger. She ' +
        'wrote the date, the weather, the two ships she could see, and the time. Then, below the line, for the ' +
        'first time in thirty-one years, she wrote a second one: The light will be here tomorrow. She closed the ' +
        'book, set it on the shelf beside the others, and went down the hundred and twelve steps in the dark, ' +
        'counting them the way she always had, so that her feet would know when the ground was near.',
  ].map((text) => paragraph(STORY, [text], {align: 'justify'})),
];

export const showcase: ExampleDocument = {title: 'A tour of the Itulau editor', content: SHOWCASE};

/** @return A paragraph of runs, each a string in the base font or a run that changes some of it. */
function paragraph(base: Base, runs: readonly (string | Run)[], options?: ParagraphOptions) {
  return {nodeType: 'paragraph', content: content(base, runs, options)};
}

/** @return A bulleted list of items, each a string in the tour's font, a styled item or a nested list. */
function list(items: readonly (string | object)[]): object {
  return {
    nodeType: 'list',
    childNodes: items.map((item) => typeof item === 'string' ?
      {nodeType: 'list-item', content: content(TOUR, [item])} : item),
  };
}

/**
 * @return A paragraph's or list item's content: the runs' text, with each style's ranges grouped by configuration.
 *     Offsets count code points, and ranges next to each other with the same configuration join into one.
 */
function content(base: Base, runs: readonly (string | Run)[], {align, direction, indent}: ParagraphOptions = {}) {
  const styles = new Map<string, Map<string, {configuration: object, offsets: Range[]}>>();
  const add = (name: string, configuration: object, start: number, end: number) => {
    const byConfiguration = styles.get(name) ?? new Map();
    styles.set(name, byConfiguration);
    const key = JSON.stringify(configuration);
    const entry = byConfiguration.get(key) ?? {configuration, offsets: []};
    byConfiguration.set(key, entry);
    const last = entry.offsets.at(-1);
    if (last && last.end === start) {
      last.end = end;
    } else {
      entry.offsets.push({start, end});
    }
  };

  let text = '';
  let start = 0;
  for (const piece of runs) {
    const run: Run = typeof piece === 'string' ? {text: piece} : piece;
    const end = start + [...run.text].length;
    add('font', font({...base, ...definedFields(run)}), start, end);
    if (run.color) {
      add('color', {color: run.color}, start, end);
    }
    if (run.highlight) {
      add('backgroundColor', {color: run.highlight}, start, end);
    }
    for (const name of ['underline', 'strikethrough', 'subscript', 'superscript'] as const) {
      if (run[name]) {
        add(name, {}, start, end);
      }
    }
    text += run.text;
    start = end;
  }

  return {
    text,
    nodeStyles: {textAlign: align, direction, indent},
    styles: Object.fromEntries([...styles].map(([name, byConfiguration]) => [name,
      [...byConfiguration.values()].map(({configuration, offsets}) => ({...configuration, offsets}))])),
    defaultStyles: {font: font(base)},
  };
}

/** @return The `font` style's configuration for a family, weight, slant and size. */
function font({family, size, weight = 4, italic = false}: Base & {weight?: number, italic?: boolean}) {
  return {variation: `${family}:${italic ? 'i' : 'n'}${weight}`, size};
}

/** @return The run's font fields that are set, so they override the base's and the rest keep it. */
function definedFields({family, size, weight, italic}: Run): Partial<Base> {
  return Object.fromEntries(Object.entries({family, size, weight, italic})
      .filter(([, value]) => value !== undefined));
}
