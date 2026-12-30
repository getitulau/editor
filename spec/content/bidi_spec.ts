// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Checks bidirectional line geometry against the glyphs the browser actually drew.
 */
import {Content} from '../../src/content/content.ts';
import {Line} from '../../src/content/line.ts';
import {ListItem} from '../../src/content/list_item.ts';
import {Paragraph} from '../../src/content/paragraph.ts';
import {NodeStyle} from '../../src/style/node/node_style.ts';
import {ParagraphDirection, TextAlign} from '../../src/typedefs.ts';

/** Returns the painted rectangle of each character in logical order, across style boundaries. */
function glyphs(line: Line): DOMRect[] {
  const walker = document.createTreeWalker(line.getContentRootElement()!, NodeFilter.SHOW_TEXT);
  const boxes: DOMRect[] = [];
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement!.closest('.itulau-space')) {
      continue;
    }
    let index = 0;
    for (const char of node.textContent!) {
      range.setStart(node, index);
      index += char.length;
      range.setEnd(node, index);
      boxes.push(range.getBoundingClientRect());
    }
  }
  return boxes;
}

/** Allows for WebKit rounding the two edges of a DOM text range out to whole pixels. */
function expectEdge(actual: number, expected: number): void {
  expect(Math.abs(actual - expected)).toBeLessThan(1.05);
}

/** Returns the visible selection rectangles from left to right. */
function highlights(line: Line): DOMRect[] {
  return [...line.getElementStrict().querySelectorAll('.itulau-selection')]
      .map(box => box.getBoundingClientRect()).filter(box => box.width > 0).sort((a, b) => a.left - b.left);
}

/** Builds a paragraph with one font and one alignment. */
function paragraph(text: string, textAlign: TextAlign = TextAlign.LEFT, family = 'DejaVu Sans'): Content {
  const font = {variation: family + ':n4', size: 24, offsets: [{start: 0, end: [...text].length}]};
  return new Content(text, {font: [font]}, {textAlign});
}

describe('Bidirectional lines', () => {
  let line: Line;

  /** Draws one line with a known width for alignment checks. */
  function draw(content: Content): void {
    line = new Line(content);
    line.render(document.body);
    (line.getElementStrict() as HTMLElement).style.width = '500px';
  }

  afterEach(() => line.dispose());

  it.each([TextAlign.LEFT, TextAlign.CENTER, TextAlign.RIGHT, TextAlign.JUSTIFY])(
      'measures RTL text, trimmed spaces and the break together with %s alignment', (align) => {
        const content = paragraph('אב abc!  ', align);
        content.setNodeStyle(NodeStyle.DIRECTION, ParagraphDirection.RTL);
        draw(content);
        const box = line.getElementStrict().getBoundingClientRect();
        const letters = glyphs(line);
        const start = letters[0].right;
        const end = letters[6].left;
        if (align === TextAlign.LEFT) {
          expectEdge(end, box.left);
        } else if (align === TextAlign.CENTER) {
          expectEdge((start + end) / 2, box.left + box.width / 2);
        } else {
          expectEdge(start, box.right);
        }
        expect(letters[3].left).toBeLessThan(letters[5].left);
        expectEdge(line.getCaretBounds(0, 0).left + box.left, start);
        expectEdge(line.getCaretBounds(7, 0).left + box.left, end);
        expect(line.hit(letters[0].left + 2 - box.left).offset).toBe(1);
        expect(line.hit(start + 20 - box.left).offset).toBe(0);
        expect(line.hit(end - 50 - box.left).offset).toBe(9);
        line.select(0, 9, true);
        expect(highlights(line)).toHaveLength(1);
        expectEdge(highlights(line)[0].right, start);
        expectEdge(highlights(line)[0].left, end - content.getTrailingWhitespaceWidth() - 10);
      });

  it('highlights only the selected letters, joining adjacent pieces without rounding', () => {
    draw(paragraph('ab אבג cd'));
    const letters = glyphs(line);
    line.select(1, 4);
    const boxes = highlights(line);
    expect(boxes).toHaveLength(2);
    expectEdge(boxes[0].left, letters[1].left);
    expectEdge(boxes[0].right, letters[2].right);
    expectEdge(boxes[1].left, letters[3].left);
    expectEdge(boxes[1].right, letters[3].right);
    line.select(1, 9, true);
    expect(highlights(line)).toHaveLength(1);
    expect(highlights(line)[0].right).toBeCloseTo(letters[8].right + 10, 0);
    line.unselect();
    expect(highlights(line)).toHaveLength(0);
  });

  it('keeps the letters in visual order across a bold middle letter and the DOM in logical order', () => {
    const text = 'ab אבג cd';
    draw(new Content(text, {font: [
      {variation: 'DejaVu Sans:n4', size: 24, offsets: [{start: 0, end: 4}, {start: 5, end: 9}]},
      {variation: 'DejaVu Sans:n7', size: 24, offsets: [{start: 4, end: 5}]},
    ]}));
    expect(line.getContentRootElement()!.textContent).toBe(text);
    const letters = glyphs(line);
    expect(letters[3].left).toBeGreaterThan(letters[4].left);
    expect(letters[4].left).toBeGreaterThan(letters[5].left);
  });

  it.each([TextAlign.LEFT, TextAlign.CENTER, TextAlign.RIGHT, TextAlign.JUSTIFY])(
      'places the caret after the preceding letter and keeps digits left to right on a %s line', (align) => {
        const content = paragraph('ab אבג 123 cd', align);
        if (align === TextAlign.JUSTIFY) {
          content.setJustifyOffset(12);
        }
        draw(content);
        const left = line.getElementStrict().getBoundingClientRect().left;
        const alef = glyphs(line)[3];
        expectEdge(line.getCaretBounds(4, 0).left + left, alef.left);
        expect(line.getCaretBounds(8, 0).left).toBeLessThan(line.getCaretBounds(9, 0).left);
        expect(line.getCaretBounds(9, 0).left).toBeLessThan(line.getCaretBounds(6, 0).left);
      });

  it('continues the underline across a widened space in justified Hebrew', () => {
    const text = 'אבג דהו';
    const offsets = [{start: 0, end: text.length}];
    const font = [{variation: 'DejaVu Sans:n4', size: 24, offsets}];
    const content = new Content(text, {font, underline: [{offsets}]}, {textAlign: TextAlign.JUSTIFY});
    content.setJustifyOffset(12);
    draw(content);
    const space = line.getElementStrict().querySelector('.itulau-space')!;
    const style = getComputedStyle(space);
    expect(style.textDecorationLine).toBe('underline');
    // Overlap the ordinary space on the right without changing the line's width.
    expect(style.marginRight).toBe('-1px');
    expect(style.paddingLeft).toBe('1px');
  });

  it.each([
    ['كتب', 1], ['كَتَبَ', 2], ['مدينة', 2], ['باب', 1], ['ك\u200cتب', 2], ['אב كتب', 4],
  ] as const)(
      'keeps the original letter widths when underlining one Arabic letter in %s', (text, start) => {
        const plain = paragraph(text);
        const content = new Content(text, {
          font: [{variation: 'DejaVu Sans:n4', size: 24, offsets: [{start: 0, end: text.length}]}],
          underline: [{offsets: [{start, end: start + 1}]}],
        });
        draw(content);
        const expected = plain.getCharsSizeMap().map(size => size.width);
        expect(content.getCharsSizeMap().map(size => size.width)).toEqual(expected);
        const letters = glyphs(line);
        const origin = line.getElementStrict().getBoundingClientRect().left;
        expectEdge(origin + line.getCaretBounds(start, 0).left, letters[start].right);
        expectEdge(origin + line.getCaretBounds(0, 0).left, letters[0].right);
        expectEdge(origin + line.getCaretBounds(text.length, 0).left, letters.at(-1)!.left);
        expect(line.getContentRootElement()!.textContent).toBe(text);
      });

  it('joins a bold middle letter without adding any characters to copied text', () => {
    const content = new Content('كتب', {font: [
      {variation: 'DejaVu Sans:n4', size: 24, offsets: [{start: 0, end: 1}, {start: 2, end: 3}]},
      {variation: 'DejaVu Sans:n7', size: 24, offsets: [{start: 1, end: 2}]},
    ]});
    const bold = new Content('كتب', {font: [
      {variation: 'DejaVu Sans:n7', size: 24, offsets: [{start: 0, end: 3}]},
    ]});
    draw(content);
    const expected = paragraph('كتب').getCharsSizeMap().map(size => size.width);
    expected[1] = bold.getOffsetWidth(1, 2);
    expect(content.getCharsSizeMap().map(size => size.width)).toEqual(expected);
    const letters = glyphs(line);
    expectEdge(letters[0].right - letters[2].left, content.getOffsetWidth(0));
    line.select(1, 2);
    expectEdge(highlights(line)[0].left, letters[1].left);
    expectEdge(highlights(line)[0].right, letters[1].right);
    const copy = document.createElement('div');
    copy.innerHTML = content.toHtmlString();
    expect(copy.textContent).toBe('كتب');
    expect(copy.querySelectorAll('span')).toHaveLength(4);
  });

  it.each(['لا', 'لأ', 'لإ', 'لآ'])('joins the two letters of %s when only lam is colored', (text) => {
    const content = new Content(text, {
      font: [{variation: 'DejaVu Sans:n4', size: 24, offsets: [{start: 0, end: 2}]}],
      color: [{color: '#990000', offsets: [{start: 0, end: 1}]}],
    });
    draw(content);
    const [lam, alef] = glyphs(line);
    expect(content.getOffsetWidth(0, 1)).toBe(paragraph('لـ').getOffsetWidth(0, 1));
    expect(content.getOffsetWidth(1, 2)).toBe(paragraph('ـ' + text[1]).getOffsetWidth(1, 2));
    expectEdge(lam.left, alef.right);
    const origin = line.getElementStrict().getBoundingClientRect().left;
    expectEdge(origin + line.getCaretBounds(1, 0).left, lam.left);
    expectEdge(lam.right - alef.left, content.getOffsetWidth(0));
  });

  it('keeps the original advances when the next font cannot draw the Arabic letter', () => {
    const content = new Content('تب', {font: [
      {variation: 'DejaVu Sans:n4', size: 24, offsets: [{start: 0, end: 1}]},
      {variation: 'Liberation Sans:n4', size: 24, offsets: [{start: 1, end: 2}]},
    ]});
    draw(content);
    expect(content.getOffsetWidth(0, 1)).toBe(paragraph('ت').getOffsetWidth(0));
    const [first, second] = glyphs(line);
    expectEdge(first.right - second.left, content.getOffsetWidth(0));
  });

  it.each(['لا', 'لأ', 'لإ', 'لآ', 'لَّا', 'سلام', 'אב سلام'])(
      'places the caret and both highlight edges inside the lam-alef of %s', (text) => {
        const content = paragraph(text);
        content.setNodeStyle(NodeStyle.DIRECTION, ParagraphDirection.RTL);
        draw(content);
        const lam = text.indexOf('ل');
        const alef = text.search(/[اأإآ]/);
        const letters = glyphs(line);
        const right = letters[lam].right;
        const left = letters[alef].left;
        const middle = (left + right) / 2;
        const origin = line.getElementStrict().getBoundingClientRect().left;
        expectEdge(origin + line.getCaretBounds(lam, 0).left, right);
        expectEdge(origin + line.getCaretBounds(alef, 0).left, middle);
        expectEdge(origin + line.getCaretBounds(alef + 1, 0).left, left);
        expect(line.hit(middle - origin - 1).offset).toBe(alef);
        expect(line.hit(middle - origin + 1).offset).toBe(alef);
        line.select(lam, alef);
        expectEdge(highlights(line)[0].left, middle);
        expectEdge(highlights(line)[0].right, right);
        line.select(alef, alef + 1);
        expectEdge(highlights(line)[0].left, left);
        expectEdge(highlights(line)[0].right, middle);
      });

  it('keeps a vowel on its letter and the emoji at a single code point offset', () => {
    draw(paragraph('א\u05B0ב🙂ג'));
    const positions = Array.from({length: 6}, (_, i) => line.getCaretBounds(i, 0).left);
    expect(positions[0]).toBeGreaterThan(positions[2]);
    expect(positions[2]).toBeGreaterThan(positions[3]);
    expect(positions[3]).toBeGreaterThan(positions[4]);
    expect(positions[4]).toBeGreaterThan(positions[5]);
    const width = positions[0] - positions[2];
    expect(line.hit(positions[0] - width / 4).offset).toBe(0);
    expect(line.hit(positions[2] + width / 4).offset).toBe(2);
    line.select(3, 4);
    expectEdge(highlights(line)[0].left, glyphs(line)[3].left);
  });

  it('shapes a vowel with its base even when the style boundary splits them', () => {
    const text = 'א\u05b0ב';
    const content = new Content(text, {font: [
      {variation: 'Liberation Sans:n4', size: 24, offsets: [{start: 0, end: 1}]},
      {variation: 'Liberation Sans:n7', size: 24, offsets: [{start: 1, end: 3}]},
    ]});
    draw(content);
    const spans = line.getContentRootElement()!.children;
    expect(spans[0].textContent).toBe('א\u05b0');
    expect(spans[1].textContent).toBe('ב');
    const copy = document.createElement('div');
    copy.innerHTML = content.toHtmlString();
    expect(copy.firstElementChild!.children[1].textContent).toBe('\u05b0ב');
    expect(content.toModel().styles.font![1].offsets).toEqual([{start: 1, end: 3}]);
  });

  it('measures mirrored parentheses independently of the same left-to-right word in WebKit', () => {
    const punctuation = ' (  '.repeat(16);
    // WebKit starts caching word widths after several layouts in the same font.
    for (let i = 0; i < 24; i++) {
      draw(paragraph('א \u200e ( b', TextAlign.LEFT, 'Roboto'));
      line.getContentRootElement()!.getBoundingClientRect();
      line.dispose();
    }
    const mixed = paragraph('א' + punctuation + 'א z', TextAlign.LEFT, 'Roboto');
    draw(mixed);
    const drawn = line.getContentRootElement()!.children[0].getBoundingClientRect().width;
    expectEdge(drawn, mixed.getOffsetWidth(0, mixed.getLength() - 2));
  });

  it('keeps the advances and the order of fallback boxes when the chosen font lacks Hebrew', () => {
    draw(paragraph('a אבג z', TextAlign.LEFT, 'Roboto'));
    const boxes = glyphs(line);
    const left = line.getElementStrict().getBoundingClientRect().left;
    expect(boxes[2].left).toBeGreaterThan(boxes[4].left);
    for (const index of [2, 3, 4]) {
      expectEdge(line.getCaretBounds(index + 1, 0).left + left, boxes[index].left);
      expect(line.hit(boxes[index].left + 2 - left).offset).toBe(index + 1);
    }
  });

  it('keeps a tab between Hebrew runs and the selected break to their right', () => {
    draw(paragraph('אב\tגד'));
    const left = line.getElementStrict().getBoundingClientRect().left;
    const tab = line.getElementStrict().querySelector('.itulau-char')!.getBoundingClientRect();
    const width = line.getContent().getOffsetWidth(0);
    expectEdge(line.getCaretBounds(0, 0).left + left, tab.left);
    expectEdge(line.getCaretBounds(5, 0).left + left, tab.right);
    line.select(4, 5, true);
    const bands = highlights(line);
    expect(bands).toHaveLength(2);
    expectEdge(bands[0].left, tab.right);
    expectEdge(bands[1].left, left + width);
    expect(bands[1].width).toBe(10);
  });

  it('keeps numerals and paired punctuation together without changing the copied HTML', () => {
    const content = paragraph('ab (אבג) 12');
    draw(content);
    const letters = glyphs(line);
    expect(letters[3].left).toBeLessThan(letters[6].left);
    expect(letters[6].left).toBeLessThan(letters[5].left);
    expect(letters[4].left).toBeLessThan(letters[7].left);
    expect(letters[9].left).toBeLessThan(letters[10].left);
    const copy = document.createElement('div');
    copy.innerHTML = content.toHtmlString();
    expect(copy.textContent).toBe(content.getText());
    expect(copy.querySelector('[dir]')).toBeNull();
  });
});

describe('Wrapping Arabic text', () => {
  it('keeps lam and alef on one line when they share a glyph wider than the line', () => {
    const content = paragraph('لَالَا');
    const width = content.getOffsetWidth(0, 3);
    expect(content.fragmentText(width * 0.75).map(line => line.getText())).toEqual(['لَا', 'لَا']);
  });

  it('allows a break between lam and alef when a non-joiner separates them', () => {
    const content = paragraph('ل\u200cا');
    const width = content.getOffsetWidth(0, 3);
    expect(content.fragmentText(width * 0.75).map(line => line.getText())).toEqual(['ل\u200c', 'ا']);
  });
});

describe('Paragraph direction across lines', () => {
  let node: Paragraph | ListItem;

  /** Gives this node a fixed text width independent of paper size and viewport. */
  function draw(leaf: Paragraph | ListItem, width: number): void {
    node = leaf;
    vi.spyOn(node, 'getWidth').mockReturnValue(width);
    node.render(document.body);
    node.renderContent();
  }

  afterEach(() => node.dispose());

  it('keeps a wrapped Arabic word joined and redraws the same line when its neighbor disappears', () => {
    const content = paragraph('كتب');
    draw(new Paragraph(content), 1);
    expect(node.getChildCount()).toBe(3);
    const middle = node.getChildAt(1)!;
    expect(middle.getContent().getText()).toBe('ت');
    expectEdge(glyphs(middle)[0].width, content.getOffsetWidth(1, 2));
    content.cut(2);
    node.renderContent(2);
    expect(node.getChildAt(1)).toBe(middle);
    expectEdge(glyphs(middle)[0].width, content.getOffsetWidth(1, 2));
  });

  it('keeps one bullet at the right edge of an Arabic word with a highlighted first letter', () => {
    const content = new Content('كتب', {
      font: [{variation: 'DejaVu Sans:n4', size: 24, offsets: [{start: 0, end: 3}]}],
      backgroundColor: [{color: '#ffcc00', offsets: [{start: 0, end: 1}]}],
    }, {direction: ParagraphDirection.RTL});
    draw(new ListItem(content), 400);
    const root = node.getChildAt(0)!.getContentRootElement()!;
    const bullets = [...root.children].filter(span => getComputedStyle(span, '::before').content === '""');
    expect(bullets).toHaveLength(1);
    const box = bullets[0].getBoundingClientRect();
    expectEdge(box.right, root.getBoundingClientRect().right);
    expectEdge(box.width, paragraph('كتب').getOffsetWidth(0, 1));
  });

  it.each([true, false])('reorders the opening bracket several lines before a new closing bracket (visible %s)',
      (visible) => {
        const prefix = 'שלום (' + 'דהו abc '.repeat(30) + 'זח';
        const content = paragraph(prefix + ' טי');
        draw(new Paragraph(content), 310);
        const first = node.getChildAt(0)!;
        expect(node.getChildCount()).toBeGreaterThan(4);
        expect(glyphs(first)[5].left).toBeLessThan(glyphs(first)[0].left);
        if (!visible) {
          node.getElementStrict().remove();
        }

        content.insertContentAt(paragraph(')'), prefix.length);
        node.renderContent(node.getChildCount() - 1);
        if (!visible) {
          document.body.appendChild(node.getElementStrict());
          node.showContent();
        }
        expect(node.getChildAt(0)).toBe(first);
        expect(glyphs(first)[5].left).toBeGreaterThan(glyphs(first)[0].left);
      });

  it('updates a wrapped number when the preceding Hebrew word changes to Latin', () => {
    const prefix = 'some words here ';
    const content = paragraph(prefix + 'אבג 12 דהו and more');
    const width = Math.max(content.getOffsetWidth(0, prefix.length + 3), paragraph(prefix + 'xyz').getOffsetWidth(0));
    draw(new Paragraph(content), width + 2);
    const second = node.getChildAt(1)!;
    expect(second.getContent().getText()).toMatch(/^12 דהו/);
    expect(glyphs(second)[0].left).toBeGreaterThan(glyphs(second)[3].left);

    content.cut(prefix.length, prefix.length + 3);
    content.insertContentAt(paragraph('xyz'), prefix.length);
    node.renderContent();
    expect(glyphs(second)[0].left).toBeLessThan(glyphs(second)[3].left);
  });

  it('resets trailing space at a soft break and updates the hyphen when the next word changes', () => {
    const prefix = 'some words אבג - ';
    const content = paragraph(prefix + 'דהו');
    draw(new Paragraph(content), content.getOffsetWidth(0, prefix.length) + 2);
    const first = node.getChildAt(0)!;
    expect(first.getContent().getText()).toBe(prefix);
    expect(first.getCaretBounds(prefix.length, 0).left).toBeCloseTo(content.getOffsetWidth(0, prefix.length));
    expect(glyphs(first)[15].left).toBeLessThan(glyphs(first)[11].left);
    content.cut(prefix.length);
    content.insertContentAt(paragraph('xhu'), prefix.length);
    node.renderContent(1);
    expect(glyphs(first)[15].left).toBeGreaterThan(glyphs(first)[11].left);
  });

  it('puts the bullet before the leftmost styled part of a Hebrew list item', () => {
    const content = new Content('אבג', {font: [
      {variation: 'DejaVu Sans:n7', size: 24, offsets: [{start: 0, end: 1}]},
      {variation: 'DejaVu Sans:n4', size: 24, offsets: [{start: 1, end: 3}]},
    ]});
    draw(new ListItem(content), 400);
    const root = node.getChildAt(0)!.getContentRootElement()!;
    const bullets = [...root.children].filter(span => getComputedStyle(span, '::before').content === '""');
    expect(bullets).toHaveLength(1);
    expectEdge(bullets[0].getBoundingClientRect().left, root.getBoundingClientRect().left);
  });
});
