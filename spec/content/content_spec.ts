// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Specs for src/content/content.ts: the text of a line, its text
 * and node styles, words, character sizes and HTML.
 */
import {APPLICABLE_AREA} from '../../src/style/node/base_node_style.ts';
import {BaseNodeStyle} from '../../src/style/node/base_node_style.ts';
import {Content} from '../../src/content/content.ts';
import {Line} from '../../src/content/line.ts';
import {FontWidthCalculator} from '../../src/fonts/font_width_calculator.ts';
import {FontsManager} from '../../src/fonts/fonts_manager.ts';
import {type NodeContentModel, NodeStylesModel, TextAlign} from '../../src/typedefs.ts';
import {NodeStyle} from '../../src/style/node/node_style.ts';
import {TextStyle} from '../../src/style/text/text_style.ts';
import {env} from '../../src/env.ts';
import {clone, equals} from '../../src/utils/object.ts';
import {convertStringToDom, expectFontSize} from '../helpers.ts';

describe('Content', () => {
  beforeAll(() => FontsManager.getInstance().preloadFonts({Custom: {'Atkinson Hyperlegible Next': ['n4']}}));

  describe('variation selectors', () => {
    it('drops them and moves the style ranges to match', () => {
      const text = 'a\u2764\uFE0Fb\u263A\uFE0Ec';
      const content = new Content(text, {
        'font': [{'variation': 'Liberation Sans:n4', 'size': 12, 'offsets': [{'start': 0, 'end': 7}]}],
        'underline': [{'offsets': [{'start': 1, 'end': 3}]}, {'offsets': [{'start': 2, 'end': 3}]}],
      });

      expect(content.getText()).toBe('a\u2764b\u263Ac');
      expect(content.getTextStyles()['font']![0]['offsets']).toEqual([{'start': 0, 'end': 5}]);
      // A range over a selector alone goes.
      expect(content.getTextStyles()['underline']).toEqual([{'offsets': [{'start': 1, 'end': 2}]}]);
    });
  });

  describe('getTextIndexForOffset', () => {
    it('counts each surrogate pair as one character', () => {
      const content = new Content('𐐀Lorem 𝌆i psum dolor𝌆sitamet.', {});
      expect(content.getTextIndexForOffset(1)).toBe(2);
      expect(content.getTextIndexForOffset(8)).toBe(10);
    });

    it('returns the UTF-16 length at or past the end', () => {
      const content = new Content('a𐐀b', {});
      expect(content.getTextIndexForOffset(3)).toBe(4);
      expect(content.getTextIndexForOffset(10)).toBe(4);
    });
  });

  describe('graphemes', () => {
    it('wraps a decomposed letter exactly where the precomposed letter fits', () => {
      /** A single word in the same font and size for width comparisons. */
      function word(text: string) {
        return new Content(text, {
          font: [{variation: 'Liberation Sans:n4', size: 24, offsets: [{start: 0, end: text.length}]}],
        });
      }
      const width = word('ї').getOffsetWidth(0);
      const decomposed = word('і\u0308в');
      expect(decomposed.getOffsetWidth(0, 2)).toBeCloseTo(width, 4);
      expect(decomposed.fragmentText(width + 0.1).map((line) => line.getText())).toEqual(['і\u0308', 'в']);
    });

    it('measures a subscript as a smaller run and keeps its surrounding line height', () => {
      const font = [{variation: 'Liberation Sans:n4', size: 24, offsets: [{start: 0, end: 2}]}];
      const script = new Content('і\u0308', {font, subscript: [{offsets: [{start: 0, end: 2}]}]});
      const plain = new Content('ї', {
        font: [{variation: 'Liberation Sans:n4', size: 24, offsets: [{start: 0, end: 1}]}],
      });
      expect(script.getOffsetWidth(0)).toBeCloseTo(plain.getOffsetWidth(0) * 0.583, 4);
      expect(script.getHeight()).toBe(plain.getHeight());
    });

    it.each([
      ['a decomposed ї', 'Roboto:n4', 'Киі\u0308в'],
      ['a narrow space', 'Liberation Mono:n4', '100\u202f000'],
      ['an emoji joined from two BMP characters', 'Liberation Mono:n4', '⛹\u200d♂'],
      ['an emoji whose box can collapse', 'Liberation Sans:n4', '🍏'],
      ['a flag with tags', 'Liberation Sans:n4', '🏴\u{e0067}\u{e0062}\u{e0065}\u{e006e}\u{e0067}\u{e007f}'],
      ['a flag and a skin tone', 'Liberation Sans:n4', '🇺🇦👍🏻'],
      ['a missing mark before two supported marks', 'Roboto:n4', 'x\u0302\u0323\u0301'],
      ['a second mark missing from the font', 'Roboto:n4', 'і\u0308\u0308'],
      ['a mark without a base', 'Liberation Sans:n4', '\u0308'],
      ['a hyphen missing from the font', 'Atkinson Hyperlegible Next:n4', 'well\u2010being'],
      ['a nonbreaking hyphen missing from the font', 'Atkinson Hyperlegible Next:n4', 'well\u2011being'],
      ['letters built from separate marks', 'Atkinson Hyperlegible Next:n4', 'Tōkyō, ĉu ŝi'],
      ['a composed letter with another mark', 'Roboto:n4', 'lǘ'],
      ['a missing mark before a supported one', 'Atkinson Hyperlegible Next:n4', 'o\u031b\u0301'],
      ['a pair with kerning disabled', 'Liberation Sans:n4', 'ToTo'],
    ])('keeps the displayed width and original text of %s', (_, variation, text) => {
      const font = [{variation, size: 12, offsets: [{start: 0, end: [...text].length}]}];
      const content = new Content(text, {font});
      const line = new Line(content);
      line.render(document.body);
      try {
        const run = line.getContentRootElement()!.firstElementChild!;
        expect(Math.abs(run.getBoundingClientRect().width - content.getOffsetWidth(0))).toBeLessThan(1);
        const copy = document.createElement('div');
        copy.innerHTML = content.toHtmlString();
        expect(copy.textContent).toBe(text);
        expect(content.toModel().text).toBe(text);
        expect(content.toModel().styles.font).toEqual(font);
      } finally {
        line.dispose();
      }
    });

    it.each([
      ['Roboto:n4', 'Vie\u0323\u0302t mo\u0323\u0302t'],
      ['Roboto:n4', 'Ο\u0314\u0301'],
      ['DejaVu Sans Mono:n4', 'α\u0313\u0342'],
    ])('draws the whole letter in %s without a fallback box for %s', (variation, text) => {
      const make = (value: string) => new Content(value, {
        font: [{variation, size: 12, offsets: [{start: 0, end: [...value].length}]}],
      });
      const content = make(text);
      const line = new Line(content);
      line.render(document.body);
      try {
        const run = line.getContentRootElement()!.firstElementChild!;
        expect(run.querySelector('.itulau-missing-glyph')).toBeNull();
        expect(run.textContent.normalize('NFC')).toBe(text.normalize('NFC'));
        expect(content.getOffsetWidth(0)).toBeCloseTo(make(text.normalize('NFC')).getOffsetWidth(0));
        expect(Math.abs(run.getBoundingClientRect().width - content.getOffsetWidth(0))).toBeLessThan(1);
        expect(content.toHtmlString()).toContain(text);
      } finally {
        line.dispose();
      }
    });

    it('absorbs one mark into the letter when the font lacks the next mark', () => {
      const text = 'і\u0308\u0308';
      const content = new Content(text, {
        font: [{variation: 'Roboto:n4', size: 12, offsets: [{start: 0, end: 3}]}],
      });
      const html = document.createElement('div');
      html.innerHTML = content.toHtmlString(true);
      expect(html.textContent).toBe('ї\u0308');
      expect(html.querySelectorAll('.itulau-missing-glyph')).toHaveLength(1);
      expect(content.toHtmlString()).toContain(text);
    });

    it('keeps the Unicode hyphen when the font has its own glyph', () => {
      const text = 'well\u2010being';
      const content = new Content(text, {
        font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: text.length}]}],
      });
      const line = convertStringToDom(content.toHtmlString(true));
      expect(line.textContent).toBe(text);
    });

    it('keeps the document font in copied HTML and adds the missing-glyph font only on screen', () => {
      const font = [{variation: 'Liberation Serif:i7', size: 12, offsets: [{start: 0, end: 4}]}];
      const content = new Content('Book', {font});
      const display = content.toHtmlString(true);
      expect(display).toContain("font-family:'Liberation Serif', 'Adobe NotDef'");
      expect(display).toContain('font-style:italic');
      expect(display).toContain('font-weight:700');
      const copy = content.toHtmlString();
      expect(copy).toContain("font-family:'Liberation Serif'");
      expect(copy).not.toContain('Adobe NotDef');
      expect(copy).toContain('font-style:italic');
      expect(copy).toContain('font-weight:700');
      expect(content.toModel().styles.font).toEqual(font);
    });

    it.each(['underline', 'strikethrough'])('keeps %s across a missing space and glyph', (style) => {
      const text = '10\u202f000 🌞';
      const offsets = [{start: 0, end: [...text].length}];
      const line = new Line(new Content(text, {
        font: [{variation: 'Liberation Mono:n4', size: 12, offsets}],
        [style]: [{offsets}],
      }));
      line.render(document.body);
      try {
        const run = line.getContentRootElement()!.firstElementChild!;
        const decoration = style === 'underline' ? 'underline' : 'line-through';
        for (const selector of ['.itulau-missing-glyph', '.itulau-missing-space']) {
          const element = run.querySelector(selector)!;
          expect(getComputedStyle(element).textDecorationLine).toBe(decoration);
          expect(getComputedStyle(element).fontSize).not.toBe('0px');
        }
        expect(run.querySelector('.itulau-missing-space')!.textContent).toMatch(/^ +$/);
        expect(getComputedStyle(run.querySelector('.itulau-missing-glyph')!).textDecorationSkipInk).toBe('none');
      } finally {
        line.dispose();
      }
    });

    it('reuses the paragraph measurements when creating a line', () => {
      const text = 'One paragraph that breaks into two lines';
      const content = new Content(text, {
        font: [{variation: 'Roboto:n4', size: 12, offsets: [{start: 0, end: text.length}]}],
      });
      const [first] = content.fragmentText(150);
      const measure = vi.spyOn(FontWidthCalculator.getInstance(), 'measure');
      const line = new Line(first);
      try {
        expect(line.getContent().getHeight()).toBe(first.getHeight());
        expect(measure).not.toHaveBeenCalled();
      } finally {
        line.dispose();
      }
    });

    it('gives a mark without a base its own line even if its width is zero', () => {
      const content = new Content('\u0301', {
        font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: 1}]}],
      });
      expect(content.fragmentText(200).map((line) => line.getText())).toEqual(['\u0301']);
    });

    it('uses the midpoint of a flag even when its two code points have different styles', () => {
      const content = new Content('🇺🇦', {
        font: [
          {variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: 1}]},
          {variation: 'Liberation Sans:n4', size: 16, offsets: [{start: 1, end: 2}]},
        ],
      });
      const width = content.getOffsetWidth(0);
      expect(content.getLineLayout().hit(width * 0.4).offset).toBe(0);
      expect(content.getLineLayout().hit(width * 0.6).offset).toBe(2);
    });

    it('wraps between whole flags, even when one flag exceeds the line width', () => {
      const content = new Content('🇺🇦🇨🇦', {
        font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: 4}]}],
      });
      const width = content.getOffsetWidth(0, 2);
      for (const limit of [width * 1.6, width * 0.4]) {
        expect(content.fragmentText(limit).map((line) => line.getText())).toEqual(['🇺🇦', '🇨🇦']);
      }
    });

    it('counts the final space of a split word once when fitting the next word', () => {
      const content = new Content('xxxx z', {
        font: [{variation: 'Liberation Mono:n4', size: 12, offsets: [{start: 0, end: 6}]}],
      });
      const lines = content.fragmentText(3.5 * content.getOffsetWidth(0, 1));
      expect(lines.map((line) => line.getText())).toEqual(['xxx', 'x z']);
    });

    it('keeps a combining mark with the space it follows at a word break', () => {
      const content = new Content('a \u0301bb', {
        font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: 5}]}],
      });
      const lines = content.fragmentText(content.getOffsetWidth(0) - 1);
      expect(lines.map((line) => line.getText())).toEqual(['a \u0301', 'bb']);
    });
  });

  describe('getHeight', () => {
    const font = (size: number, start: number, end: number) =>
        ({'variation': 'Liberation Sans:n4', 'size': size, 'offsets': [{start, end}]});

    it('fits the tallest ascent and deepest descent even when they come from different fonts', () => {
      const content = new Content('Ag', {font: [
        font(12, 0, 1),
        {variation: 'Liberation Mono:n4', size: 12, offsets: [{start: 1, end: 2}]},
      ]});
      const line = new Line(content);
      line.render(document.body);
      try {
        // Each font takes 19 pixels alone. Together they need 14.75 above the baseline and 4.80 below.
        expect(content.getHeight()).toBe(20);
        expect(line.getElement()!.getBoundingClientRect().height).toBe(20);
        expect((convertStringToDom(content.toHtmlString()).firstElementChild as HTMLElement).style.height).toBe('');
      } finally {
        line.dispose();
      }
    });

    it.each(['Atkinson Hyperlegible Next', 'Liberation Serif'])('fills the line across weights of %s', (family) => {
      const run = (weight: string, start: number, end: number) =>
          ({variation: `${family}:${weight}`, size: 12, offsets: [{start, end}]});
      const line = new Line(new Content('a bold word', {font: [run('n4', 0, 2), run('n7', 2, 6), run('n4', 6, 11)]}));
      line.render(document.body);
      try {
        const box = line.getElement()!.getBoundingClientRect();
        for (const element of line.getContentRootElement()!.children) {
          const runBox = element.getBoundingClientRect();
          expect(runBox.top).toBeCloseTo(box.top, 1);
          expect(runBox.bottom).toBeCloseTo(box.bottom, 1);
        }
      } finally {
        line.dispose();
      }
    });

    it('uses the default font metrics for an empty line', () => {
      const content = new Content('', {}, undefined, {font: {variation: 'Atkinson Hyperlegible Next:n4', size: 12}});
      expect(content.getHeight()).toBe(21);
    });

    it.each(['a🌞', '🌞a'])('fits the fallback glyph in the run for %s', (text) => {
      const content = new Content(text, {
        font: [{variation: 'Liberation Mono:n4', size: 48, offsets: [{start: 0, end: 2}]}],
      });
      const line = new Line(content);
      line.render(document.body);
      try {
        // Adobe NotDef reaches higher than Liberation Mono, which reaches farther below the baseline.
        expect(content.getHeight()).toBe(76);
        const run = line.getContentRootElement()!.firstElementChild!;
        expect(Math.abs(run.getBoundingClientRect().height - content.getHeight())).toBeLessThan(1);
      } finally {
        line.dispose();
      }
    });

    it('leaves out the spaces after the last visible character, which collapse when the line renders', () => {
      const withBigSpace = new Content('ab ', {'font': [font(12, 0, 2), font(30, 2, 3)]});
      const plain = new Content('ab', {'font': [font(12, 0, 2)]});

      expect(withBigSpace.getHeight()).toBe(plain.getHeight());
    });

    it.each([
      ['a trailing tab', 'a\t'],
      ['a trailing tab after a surrogate pair', '𐐀\t'],
      ['a tab between trailing spaces', 'a \t '],
      ['a trailing nonbreaking space', 'a\u00a0'],
      ['a trailing em space', 'a\u2003'],
      ['only two spaces in different sizes', '  '],
    ])('matches the rendered height of a line with %s', (_, text) => {
      const content = new Content(text, {font: [font(12, 0, 1), font(30, 1, [...text].length)]});
      const line = new Line(content);
      line.render(document.body);
      try {
        expect(content.getHeight()).toBe(line.getElement()!.getBoundingClientRect().height);
      } finally {
        line.dispose();
      }
    });

    it('keeps the font height of a line made of spaces', () => {
      const spaces = new Content('  ', {'font': [font(30, 0, 2)]});
      const small = new Content('  ', {'font': [font(12, 0, 2)]});

      expect(spaces.getHeight()).toBeGreaterThan(small.getHeight());
    });

    it('includes a taller letter inserted at the end', () => {
      const content = new Content('ab', {font: [font(12, 0, 2)]});
      const tall = new Content('X', {font: [font(30, 0, 1)]});

      content.insertContentAt(tall, 2);

      expect(content.getHeight()).toBe(tall.getHeight());
    });

    it('measures only the text left after a cut', () => {
      const content = new Content('abc', {font: [font(12, 0, 1), font(30, 1, 3)]});
      const remaining = new Content('a', {font: [font(12, 0, 1)]});

      content.cut(1);

      expect(content.getHeight()).toBe(remaining.getHeight());
    });

    it('ignores a tall space that becomes a trailing space after a removal', () => {
      const content = new Content('a b ', {font: [font(12, 0, 1), font(30, 1, 4)]});
      const plain = new Content('a', {font: [font(12, 0, 1)]});

      content.removeAt(2, 3);

      expect(content.getHeight()).toBe(plain.getHeight());
    });
  });

  describe('long text', () => {
    it('inserts text longer than the call stack allows arguments', () => {
      const font = (length: number) => ({'font': [{'variation': 'Liberation Sans:n4', 'size': 12,
        'offsets': [{'start': 0, 'end': length}]}]});
      const long = 'x'.repeat(200000);
      const content = new Content('ab', font(2));

      content.insertContentAt(new Content(long, font(long.length)), 1);

      expect(content.getLength()).toBe(200002);
      expect(content.getText().slice(0, 3)).toBe('axx');
      expect(content.getText().slice(-2)).toBe('xb');
    });
  });

  describe('test getTextCodePoints(...) method', () => {
    it('should return text code points', () => {
      let utf16LineContent = '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet.';
      let styles = {
        font: [{
          variation: 'Liberation Sans:n4',
          size: '14',
          offsets: [{start: 0, end: 30}]
        }]
      };
      let content = new Content(utf16LineContent, styles);
      let expectedCodePoints = [66560, 76, 111, 114, 101, 109, 32, 119558, 105,
        112, 115, 117, 109, 32, 100, 111, 108, 111, 114, 32, 119558, 115, 105,
        116, 32, 97, 109, 101, 116, 46];

      expect(content.getText()).toEqual(utf16LineContent);
      expect(content.getTextCodePoints()).toEqual(expectedCodePoints);
    });

    it('should update code points after text update', () => {
      let utf16LineContent = '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet.';
      let styles = {
        font: [{
          variation: 'Liberation Sans:n4',
          size: '14',
          offsets: [{start: 0, end: 30}]
        }]
      };
      let content = new Content(utf16LineContent, styles);
      let expectedTextCodePoints = [66560, 76, 111, 114, 101, 109, 32, 119558,
        105, 112, 115, 117, 109, 32, 100, 111, 108, 111, 114, 32, 119558, 115,
        105, 116, 32, 97, 109, 101, 116, 46];

      let textToInsert = '𐐀.𝌆.\t';
      let stylesToInsert = {
        font: [{
          variation: 'Liberation Sans:n1',
          size: '12',
          offsets: [{start: 0, end: 5}]
        }]
      };
      let contentToInsert = new Content(textToInsert, stylesToInsert);
      let textCodePointsToInsert = [66560, 46, 119558, 46, 9];

      expect(content.getText()).toEqual(utf16LineContent);
      expect(content.getTextCodePoints()).toEqual(expectedTextCodePoints);
      expect(contentToInsert.getTextCodePoints()).toEqual(textCodePointsToInsert);

      content.insertContentAt(contentToInsert, 8);
      let expectedCodePointsResult = [66560, 76, 111, 114, 101, 109, 32, 119558,
        66560, 46, 119558, 46, 9, 105, 112, 115, 117, 109, 32, 100, 111, 108,
        111, 114, 32, 119558, 115, 105, 116, 32, 97, 109, 101, 116, 46];
      let expectedTextResult = '𐐀Lorem 𝌆𐐀.𝌆.\tipsum dolor 𝌆sit amet.';

      expect(content.getText()).toEqual(expectedTextResult);
      expect(content.getTextCodePoints()).toEqual(expectedCodePointsResult);
    });
  });

  describe('getTextAlign', () => {
    it('should set text align', () => {
      const text = '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet.';
      const contentStyles = {
        font: [{
          variation: 'Liberation Sans:n4',
          size: '14',
          offsets: [{start: 0, end: 30}]
        }]
      };
      const nodeStyles = new NodeStylesModel();
      nodeStyles.textAlign = TextAlign.CENTER;

      const content = new Content(text, contentStyles, nodeStyles);
      content.setNodeStyle(NodeStyle.TEXT_ALIGN, TextAlign.RIGHT);

      expect(content.getTextAlign()).toEqual(TextAlign.RIGHT);
    });
  });

  describe('test getNodeStylesMap method', () => {
    it('should return node styles map', () => {
      const text = '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet.';
      const contentStyles = {
        font: [{
          variation: 'Liberation Sans:n4',
          size: '14',
          offsets: [{start: 0, end: 30}]
        }]
      };
      const nodeStyles = new NodeStylesModel();
      nodeStyles.textAlign = TextAlign.CENTER;

      const content = new Content(text, contentStyles, nodeStyles);
      const expectedResult = {justifyContent: 'center'};
      const result =
          BaseNodeStyle.getStylesheetsMapFor(env['nodeStyles'], content.getNodeStyles(), APPLICABLE_AREA.CONTENT);
      expect(result).toEqual(expectedResult);
    });
  });

  describe('test set/get node styles', () => {
    it('should set and get a node style', () => {
      const text = '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet.';
      const contentStyles = {
        font: [{
          variation: 'Liberation Sans:n4',
          size: '14',
          offsets: [{start: 0, end: 30}]
        }]
      };
      const content = new Content(text, contentStyles);
      content.setNodeStyle(NodeStyle.TEXT_ALIGN, TextAlign.CENTER);

      expect(content.getTextAlign()).toEqual(TextAlign.CENTER);
    });
  });

  describe('test getTextAt(...) method', () => {
    it('should extract a section of a line content', () => {
      let utf16LineContent = '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet.';
      let styles = {
        font: [{
          variation: 'Liberation Sans:n4',
          size: '14',
          offsets: [{start: 0, end: 30}]
        }]
      };
      let content = new Content(utf16LineContent, styles);

      expect(content.getTextAt(1, 13)).toEqual('Lorem 𝌆ipsum');
      expect(content.getTextAt(14)).toEqual('dolor 𝌆sit amet.');
      expect(content.getTextAt(-5)).toEqual('amet.');
      expect(content.getTextAt(8, -11)).toEqual('ipsum dolor');
      expect(content.getTextAt(0, 6)).toEqual('𐐀Lorem');
      expect(content.getTextAt(0, 1)).toEqual('𐐀');
      expect(content.getTextAt(7, 8)).toEqual('𝌆');
      expect(content.getTextAt(30)).toEqual('');
      expect(content.getTextAt(-130, -128)).toEqual('');
      expect(content.getTextAt(0, 0)).toEqual('');
    });
  });

  describe('test .getWords(...) method', () => {
    it('should return list of words', () => {
      const utf16LineContent = '𐐀Lorem \t𝌆ipsum dolor 𝌆sit amet. \t';
      const styles = {
        font: [{
          variation: 'liberation sans:n4',
          size: '14',
          offsets: [{start: 0, end: 33}]
        }]
      };
      const content = new Content(utf16LineContent, styles);
      const expectedWordsList =
          ['𐐀Lorem \t', '𝌆ipsum ', 'dolor ', '𝌆sit ', 'amet. \t'];

      expect(content.getWords()).toEqual(expectedWordsList);
    });

    it('should return empty list', () => {
      const content = new Content('', {});

      expect(content.getWords()).toEqual([]);
    });

    it('should return words for utf8/utf16 text correctly', () => {
      const text = "Unicode characters: 😀😃😄😁😍😚😜😎😋😛🐭➔➜➝➤➫➬➭ ➼➽ ⇧⇪⬆ "
          + "↑ ↵↲↪ ⟳↻ ⥁ ✪✫✧ ✱✲✾ ✕✖✗✘ ❍❏ ❡❦ €$¥₽ ⱴⱳ ®©℗™℠ª№ ×∝∀∌⊆≱≯≷ ‹›«»"
          + " ☀☼☽☾ ☁☂☔☃ ★☆ ☇☈ ♠♣♥♤♧♧ ♚♛♜♝♞♟ ♔♕♖ ☕✌ ☻☹☺⚨⚩ ⚢⚣⚤ ✚✛"
          + "✜✙ ♰♱ ⚗⚙⚘ ☭⚒☧⚛ ☤⚚⚖ 🂭🂮🂱🂲🂳🂴🂽🂾🃂 🀱🀰🀳🀼🀽🁂🁊🁒🁔🁖 🁫🁣🁢🁲🁹🁸🁼🂄 ¿?⸘¡! “"
          + "”\"′";
      const styles = {
        font: [{
          "variation": "DejaVu Sans:n4",
          "size": "14",
          "offsets": [
            {
              "start": 0,
              "end": 214
            }
          ]
        }]
      };
      const content = new Content(text, styles);
      const words = content.getWords();

      words.forEach((word) => {
        expect(word).toBeTypeOf('string');
        expect(word).not.toHaveLength(0);
      });
    });
  });

  describe('test .addTextStyle(...) method', () => {
    it('should apply text formatting for whole line content', () => {
      const contentText = '𐐀Lorem 𝌆i psum dolor𝌆sitamet. Lorem ipsum dolor sit amet, consectetur adipiscing elit.';
      const styles = {
        font: [{
          variation: 'liberation sans:n4',
          size: '14',
          offsets: [{start: 0, end: 86}]
        }]
      };
      const content = new Content(contentText, styles);

      content.addTextStyle(TextStyle.BACKGROUND_COLOR, {'color': '#CCCCCC'});
      const contentResult1 =
          new Content(contentText,
              {
                font: [{
                  variation: 'liberation sans:n4',
                  size: '14',
                  offsets: [{start: 0, end: 86}]
                }],
                backgroundColor: [{
                  color: '#CCCCCC',
                  offsets: [{start: 0, end: 86}]
                }]
              });
      const htmlResult =
          `<span class="itulau-line-content" style="justify-content: flex-start;">` +
            `<span style="font-family:'liberation sans';font-size:18.666666666666668px;` +
                `font-weight:400;font-style:normal;background-color:#CCCCCC">` +
              `𐐀Lorem 𝌆i psum dolor𝌆sitamet. Lorem ipsum dolor sit amet, consectetur adipiscing elit.` +
            `</span>` +
          `</span>`;
      expect(content.toModel()).toEqual(contentResult1.toModel());
      expect(content.toHtmlString()).toEqual(htmlResult);

      content.addTextStyle(TextStyle.STRIKETHROUGH, {});
      let contentResult2 = new Content(contentText,
          {
            font: [{
              variation: 'liberation sans:n4',
              size: '14',
              offsets: [{start: 0, end: 86}]
            }],
            backgroundColor: [{
              color: '#CCCCCC',
              offsets: [{start: 0, end: 86}]
            }],
            strikethrough: [{
              offsets: [{start: 0, end: 86}]
            }]
          }, {}
      );
      const htmlResult2 =
          `<span class="itulau-line-content" style="justify-content: flex-start;">` +
            `<span style="font-family:'liberation sans';font-size:18.666666666666668px;` +
                `font-weight:400;font-style:normal;background-color:#CCCCCC;text-decoration:line-through;` +
                `text-decoration-thickness:7%">` +
              `𐐀Lorem 𝌆i psum dolor𝌆sitamet. Lorem ipsum dolor sit amet, consectetur adipiscing elit.` +
            `</span>` +
          `</span>`;
      expect(content.toModel()).toEqual(contentResult2.toModel());
      expect(content.toHtmlString()).toEqual(htmlResult2);
    });

    it('should apply text formatting for some range of line content', () => {
      // TODO: Split into one spec per case.
      const initialLineContent = '𐐀Lorem 𝌆i psum dolor𝌆sitamet. Lorem ipsum dolor sit amet, consectetur adipiscing '
          + 'elit.';
      const styles = {
        font: [{
          variation: 'liberation sans:n4',
          size: '14',
          offsets: [{start: 0, end: 86}]
        }]
      };
      const initialContent = new Content(initialLineContent, styles);

      initialContent.addTextStyle(TextStyle.BACKGROUND_COLOR, {'color': '#455E6B'}, 0, 30);
      const contentResult1 =
          new Content(initialLineContent,
              {
                font: [{
                  variation: 'liberation sans:n4',
                  size: '14',
                  offsets: [{start: 0, end: 86}]
                }],
                backgroundColor: [{
                  color: '#455E6B',
                  offsets: [{start: 0, end: 30}]
                }]
              });
      const htmlResult1 =
          `<span class="itulau-line-content" style="justify-content: flex-start;">` +
            `<span style="font-family:'liberation sans';font-size:18.666666666666668px;` +
                `font-weight:400;font-style:normal;background-color:#455E6B">` +
            `𐐀Lorem 𝌆i psum dolor𝌆sitamet. ` +
            `</span>` +
            `<span style="font-family:'liberation sans';font-size:18.666666666666668px;` +
                `font-weight:400;font-style:normal">Lorem ipsum dolor sit amet, consectetur adipiscing elit.</span>` +
          `</span>`;
      expect(initialContent.toModel()).toEqual(contentResult1.toModel());
      expect(initialContent.getText()).toEqual(initialLineContent);
      expect(initialContent.toHtmlString()).toEqual(htmlResult1);

      // Add additional style for the same offsets.
      initialContent.addTextStyle(TextStyle.STRIKETHROUGH, {}, 0, 30);
      let contentResult2 =
          new Content(initialLineContent,
              {
                font: [{
                  variation: 'liberation sans:n4',
                  size: '14',
                  offsets: [{start: 0, end: 86}]
                }],
                backgroundColor: [{
                  color: '#455E6B',
                  offsets: [{start: 0, end: 30}]
                }],
                strikethrough: [{
                  offsets: [{start: 0, end: 30}]
                }]
              });
      let htmlResult2 =
          `<span class="itulau-line-content" style="justify-content: flex-start;">` +
            `<span style="font-family:'liberation sans';font-size:18.666666666666668px;` +
                `font-weight:400;font-style:normal;background-color:#455E6B;text-decoration:line-through;` +
                `text-decoration-thickness:7%">` +
              `𐐀Lorem 𝌆i psum dolor𝌆sitamet. ` +
            `</span>` +
            `<span style="font-family:'liberation sans';font-size:18.666666666666668px;` +
                `font-weight:400;font-style:normal">` +
              `Lorem ipsum dolor sit amet, consectetur adipiscing elit.` +
            `</span>` +
          `</span>`;
      expect(initialContent.toModel()).toEqual(contentResult2.toModel());
      expect(initialContent.getText()).toEqual(initialLineContent);
      expect(initialContent.toHtmlString()).toEqual(htmlResult2);

      let fontStyleConfig = {
        'variation': 'liberation serif:n4',
        'size': '14'
      };
      initialContent.addTextStyle(TextStyle.FONT, fontStyleConfig, 7, 14);
      let contentResult3 =
          new Content(initialLineContent,
              {
                font: [
                  {
                    variation: 'liberation sans:n4',
                    size: '14',
                    offsets: [{start: 0, end: 7}, {start: 14, end: 86}]
                  },
                  {
                    variation: 'liberation serif:n4',
                    size: '14',
                    offsets: [{start: 7, end: 14}]
                  }
                ],
                backgroundColor: [
                  {
                    color: '#455E6B',
                    offsets: [{start: 0, end: 30}]
                  }
                ],
                strikethrough: [
                  {
                    offsets: [{start: 0, end: 30}]
                  }
                ]
              });
      let htmlResult3 =
          `<span class="itulau-line-content" style="justify-content: flex-start;">` +
            `<span style="font-family:'liberation sans';font-size:18.666666666666668px;` +
                `font-weight:400;font-style:normal;background-color:#455E6B;text-decoration:line-through;` +
                `text-decoration-thickness:7%">𐐀Lorem </span>` +
            `<span style="font-family:'liberation serif';font-size:18.666666666666668px;` +
                `font-weight:400;font-style:normal;background-color:#455E6B;text-decoration:line-through;` +
                `text-decoration-thickness:7%">𝌆i psum</span>` +
            `<span style="font-family:'liberation sans';font-size:18.666666666666668px;` +
                `font-weight:400;font-style:normal;background-color:#455E6B;text-decoration:line-through;` +
                `text-decoration-thickness:7%"> dolor𝌆sitamet. </span>` +
            `<span style="font-family:'liberation sans';font-size:18.666666666666668px;` +
                `font-weight:400;font-style:normal">Lorem ipsum dolor sit amet, consectetur adipiscing elit.</span>` +
          `</span>`;

      expect(initialContent.toModel()).toEqual(contentResult3.toModel());
      expect(initialContent.getText()).toEqual(initialLineContent);
      expect(initialContent.toHtmlString()).toEqual(htmlResult3);

      initialContent.addTextStyle(TextStyle.STRIKETHROUGH, {}, 49, 60);
      let contentResult4 =
          new Content(initialLineContent,
              {
                font: [
                  {
                    variation: 'liberation sans:n4',
                    size: '14',
                    offsets: [{start: 0, end: 7}, {start: 14, end: 86}]
                  },
                  {
                    variation: 'liberation serif:n4',
                    size: '14',
                    offsets: [{start: 7, end: 14}]
                  }
                ],
                backgroundColor: [{
                  color: '#455E6B',
                  offsets: [{start: 0, end: 30}]
                }],
                strikethrough: [{
                  offsets: [{start: 0, end: 30}, {start: 49, end: 60}]
                }],
              });
      let htmlResult4 =
          `<span class="itulau-line-content" style="justify-content: flex-start;">` +
            `<span style="font-family:'liberation sans';font-size:18.666666666666668px;` +
                `font-weight:400;font-style:normal;background-color:#455E6B;text-decoration:line-through;` +
                `text-decoration-thickness:7%">𐐀Lorem </span>` +
            `<span style="font-family:'liberation serif';font-size:18.666666666666668px;` +
                `font-weight:400;font-style:normal;background-color:#455E6B;text-decoration:line-through;` +
                `text-decoration-thickness:7%">𝌆i psum</span>` +
            `<span style="font-family:'liberation sans';font-size:18.666666666666668px;` +
                `font-weight:400;font-style:normal;background-color:#455E6B;text-decoration:line-through;` +
                `text-decoration-thickness:7%"> dolor𝌆sitamet. </span>` +
            `<span style="font-family:'liberation sans';font-size:18.666666666666668px;` +
                `font-weight:400;font-style:normal">Lorem ipsum dolor s</span>` +
            `<span style="font-family:'liberation sans';font-size:18.666666666666668px;` +
                `font-weight:400;font-style:normal;text-decoration:line-through;text-decoration-thickness:7%">it ` +
                `amet, co</span>` +
            `<span style="font-family:'liberation sans';font-size:18.666666666666668px;` +
                `font-weight:400;font-style:normal">nsectetur adipiscing elit.</span>` +
          `</span>`;
      expect(initialContent.toModel()).toEqual(contentResult4.toModel());
      expect(initialContent.getText()).toEqual(initialLineContent);
      expect(initialContent.toHtmlString()).toEqual(htmlResult4);
    });

    it('should not have several "font" styles for the same offset', () => {
      let text = '𐐀Lorem \t𝌆i psum dolor𝌆sitamet. \t';
      let content =
          new Content(text, {
            font: [{
              variation: 'liberation sans:n4',
              size: '14',
              offsets: [{start: 15, end: 32}]
            }]
          }, {});
      let serifFontConfig = {
        variation: 'liberation serif:n7',
        size: '14'
      };
      let expectedContent = new Content(text, {
        font: [{
          variation: 'liberation sans:n4',
          size: '14',
          offsets: [{start: 20, end: 32}]
        },
          {
            variation: 'liberation serif:n7',
            size: '14',
            offsets: [{start: 10, end: 20}]
          }]
      });

      content.addTextStyle(TextStyle.FONT, serifFontConfig, 10, 20);
      expect(content.toModel()).toEqual(expectedContent.toModel());
    });

    it('should replace one style configuration to other', () => {
      let text = '𐐀Lorem \t𝌆i psum dolor𝌆sitamet. \t';
      let content =
          new Content(text, {
            font: [{
              variation: 'liberation sans:n4',
              size: '14',
              offsets: [{start: 15, end: 32}]
            }]
          });
      let serifFontConfig = {
        variation: 'liberation serif:n7',
        size: '12'
      };
      let expectedContent =
          new Content(text, {
            font: [{
              variation: 'liberation serif:n7',
              size: '12',
              offsets: [{start: 0, end: 32}]
            }]
          }, {});

      content.addTextStyle(TextStyle.FONT, serifFontConfig, 0, 32);
      expect(content.toModel()).toEqual(expectedContent.toModel());
    });

    it('should apply text formatting using negative offsets', () => {
      const text = '𐐀Lorem 𝌆i psum dolor𝌆sitamet. Lorem ipsum dolor sit amet, consectetur adipiscing elit.';
      const content = new Content(text, {
        font: [{
          variation: 'liberation sans:n4',
          size: '14',
          offsets: [{start: 0, end: 86}]
        }]
      });

      content.addTextStyle(TextStyle.BACKGROUND_COLOR, {'color': '#CCCCCC'}, -5, -1);

      const expectedStyles = {
        font: [{
          variation: 'liberation sans:n4',
          size: '14',
          offsets: [{start: 0, end: 86}]
        }],
        backgroundColor: [{
          color: '#CCCCCC',
          offsets: [{start: 81, end: 85}]
        }]
      };
      const expectedContent = new Content(text, expectedStyles);

      const dom = convertStringToDom(content.toHtmlString());
      const spans = dom.querySelectorAll('span');

      expect(content.toModel()).toEqual(expectedContent.toModel());
      expect(spans.length).toEqual(4);
      expect(spans[0].style.justifyContent).toEqual('flex-start');
      expect(spans[2].style.backgroundColor).toEqual('rgb(204, 204, 204)');
      expect(spans[2].textContent).toEqual('elit');
    });

    it('should not apply text formatting due to incorrect offsets', () => {
      const text = '𐐀Lorem \t𝌆ipsum dolor 𝌆sit amet. \t';
      const styles = {
        font: [{
          variation: 'liberation sans:n4',
          size: '14',
          offsets: [{start: 0, end: 33}]
        }]
      };
      const content = new Content(text, styles);
      const expectedContent = Content.createFromContent(content);

      content.addTextStyle(TextStyle.BACKGROUND_COLOR, {'color': '#CCCCCC'}, 35);
      expect(content.toModel()).toEqual(expectedContent.toModel());

      content.addTextStyle(TextStyle.BACKGROUND_COLOR, {'color': '#CCCCCC'}, -100);
      expect(content.toModel()).toEqual(expectedContent.toModel());

      content.addTextStyle(TextStyle.BACKGROUND_COLOR, {'color': '#CCCCCC'}, 5, 3);
      expect(content.toModel()).toEqual(expectedContent.toModel());
    });

    it('should apply already existing style to the same offset', () => {
      let text = "Lorem 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsum elit. " +
          "Duis sem ƒ∂𐐀Lorem 𝌆ipsum µ≤ ååßß ∂∂ƒƒ©©˙˙∆?∆.˚ibus mi. Nulla " +
          "ut 𐐀Lorem \t𝌆i psum dolor𝌆sitamet. \tLorem ipsum dolor orci " +
          "posuere, tincidunt dolor in, rutrum sapien. Maecenas augue mi, " +
          "auctor 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumm vita. " +
          "varius nisl. Duis\tfeugiat quis nisl ac tristique. Nunc a luct" +
          "us lectus. 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumtor. " +
          "Donec tellus augue, eleifend nec diam eget, porttitor auctor f" +
          "elis. Phasellus sit amet purus eget metus egestas molestie. Al" +
          "iquam vita. ყველა საქმე ძნელია, თუ გაკეთება გეზარებაო. sante.L" +
          "orem 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsum elit. Duis" +
          " sem ƒ∂𐐀Lorem 𝌆ipsum µ≤ ååßß ∂∂ƒƒ©©˙˙∆?∆.˚ibus mi. Nulla ut 𐐀" +
          "Lorem \t𝌆i psum dolor𝌆sitamet. \tLorem ipsum dolor orci posue" +
          "re, tincidunt dolor in, rutrum sapien. Maecenas augue mi, auct" +
          "or 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumm vita. variu" +
          "s nisl. Duis\tfeugiat quis nisl ac tristique. Nunc a luctus le" +
          "ctus. 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumtor. Donec" +
          " tellus augue, eleifend nec diam eget, porttitor auctor felis." +
          " Phasellus sit amet purus eget metus egestas molestie. Aliquam" +
          " vita. turpis ultricies, congue orci at, convallis ante.";

      let styles = {
        'backgroundColor': [
          {
            'color': '#F4CCCC',
            'offsets': [
              {
                'start': 28,
                'end': 56
              },
              {
                'start': 632,
                'end': 660
              }
            ]
          }
        ],
        'strikethrough': [
          {
            'offsets': [
              {
                'start': 610,
                'end': 615
              },
              {
                'start': 6,
                'end': 11
              },
              {
                'start': 40,
                'end': 75
              },
              {
                'start': 644,
                'end': 679
              }
            ]
          }
        ],
        'font': [
          {
            'variation': 'Liberation Sans:i7',
            'size': '8',
            'offsets': [
              {
                'start': 0,
                'end': 150
              }
            ]
          },
          {
            'variation': 'Liberation Sans:i4',
            'size': '8',
            'offsets': [
              {
                'start': 604,
                'end': 754
              }
            ]
          },
          {
            'variation': 'Roboto:n3',
            'size': '10',
            'offsets': [
              {
                'start': 150,
                'end': 250
              },
              {
                'start': 754,
                'end': 854
              },
              {
                'start': 1207,
                'end': 1208
              }
            ]
          },
          {
            'variation': 'Liberation Mono:i7',
            'size': '17',
            'offsets': [
              {
                'start': 250,
                'end': 604
              }
            ]
          },
          {
            'variation': 'Liberation Mono:i4',
            'size': '14.5',
            'offsets': [
              {
                'start': 854,
                'end': 1207
              }
            ]
          }
        ]
      };

      let content = new Content(text, styles, {});
      let initialInlineStyles = clone(content.getTextStyles());

      content.addTextStyle(TextStyle.FONT, {'size': '8', 'variation': 'Liberation Sans:i4'}, 604, 754);

      let isEquals = equals(initialInlineStyles, content.getTextStyles());
      expect(isEquals).toBeTruthy();
    });

    it('should apply new font styles and clean old in the offset', () => {
      let text = 'Duis feugiat quis nisl ac tristique.';
      let styles = {
        'font': [
          {
            'variation': 'Liberation Sans:i7',
            'size': '8',
            'offsets': [
              {
                'start': 0,
                'end': 36
              }
            ]
          },
        ]
      };
      let expectedResult = {
        'font': [
          {
            'size': '12',
            'variation': 'Roboto:n1',
            'offsets': [
              {
                'start': 0,
                'end': 18
              }
            ]
          },
          {
            'size': '18',
            'variation': 'Roboto:i9',
            'offsets': [
              {
                'start': 18,
                'end': 36
              }
            ]
          }
        ]
      };
      let content = new Content(text, styles, {});

      content.addTextStyle(TextStyle.FONT, {'size': '12', 'variation': 'Roboto:n1'}, 0, 18);
      content.addTextStyle(TextStyle.FONT, {'size': '18', 'variation': 'Roboto:i9'}, 18, 36);

      expect(content.getTextStyles()).toEqual(expectedResult);
    });
  });

  describe('test .clearStyles(...) method', () => {
    it('should clear styles in specific offset', () => {
      const text = 'New lorem ipsum dolor. 𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆' +
          'ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆?∆.˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"i psum dolor𝌆sitamet. ' +
          'Lorem ipsum dolor sit amet, consectetur adipiscing elit.';
      const content =
          new Content(text, {
            backgroundColor: [
              {
                color: '#3C3C3C',
                offsets: [
                  {start: 23, end: 35},
                  {start: 50, end: 80},
                  {start: 83, end: 161}
                ]
              }
            ],
            font: [
              {
                variation: 'liberation sans:n4',
                size: '14',
                offsets: [
                  {start: 107, end: 112}
                ]
              },
              {
                variation: 'liberation sans:n7',
                size: '14',
                offsets: [
                  {start: 0, end: 10},
                  {start: 20, end: 107}
                ]
              },
              {
                variation: 'liberation serif:i4',
                size: '12',
                offsets: [
                  {start: 40, end: 50}
                ]
              }
            ],
            strikethrough: [
              {
                offsets: [
                  {start: 30, end: 100}
                ]
              }
            ]
          });
      const expectedContent =
          new Content(text, {
            backgroundColor: [
              {
                color: '#3C3C3C',
                offsets: [
                  {start: 23, end: 30},
                  {start: 100, end: 161}
                ]
              }
            ],
            font: [
              {
                variation: 'liberation sans:n4',
                size: '14',
                offsets: [
                  {start: 107, end: 112}
                ]
              },
              {
                variation: 'liberation sans:n7',
                size: '14',
                offsets: [
                  {start: 0, end: 10},
                  {start: 20, end: 30},
                  {start: 100, end: 107}
                ]
              }
            ]
          });

      content.clearTextStyles(30, 100);
      expect(content.toModel()).toEqual(expectedContent.toModel());
    });

    it('should clear all styles of text', () => {
      const textContent = 'New lorem ipsum dolor. 𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆' +
          'ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆?∆.˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"i psum dolor𝌆sitamet. ' +
          'Lorem ipsum dolor sit amet, consectetur adipiscing elit.';
      const content = new Content(textContent, {
        backgroundColor: [
          {
            color: '#3C3C3C',
            offsets: [
              {start: 23, end: 35},
              {start: 50, end: 80},
              {start: 83, end: 161}
            ]
          }
        ],
        font: [
          {
            variation: 'liberation sans:n4',
            size: '14',
            offsets: [
              {start: 107, end: 112}
            ]
          },
          {
            variation: 'liberation sans:n7',
            size: '14',
            offsets: [
              {start: 0, end: 10},
              {start: 20, end: 107}
            ]
          },
          {
            variation: 'liberation serif:i4',
            size: '12',
            offsets: [
              {start: 40, end: 50}
            ]
          }
        ],
        strikethrough: [
          {
            offsets: [{start: 30, end: 100}]
          }
        ]
      });
      const expectedContent = new Content(textContent, {});

      content.clearTextStyles();

      expect(content.toModel()).toEqual(expectedContent.toModel());
    });

    it('should clear style configuration for specific style only', () => {
      let textContent = 'New lorem ipsum dolor. 𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆' +
          'ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆?∆.˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"i psum dolor𝌆sitamet. ' +
          'Lorem ipsum dolor sit amet, consectetur adipiscing elit.';
      let content = new Content(textContent, {
        backgroundColor: [
          {
            color: '#3C3C3C',
            offsets: [
              {start: 23, end: 35},
              {start: 50, end: 80},
              {start: 83, end: 161}
            ]
          }
        ],
        font: [
          {
            variation: 'liberation sans:n4',
            size: '14',
            offsets: [
              {start: 107, end: 112}
            ]
          },
          {
            variation: 'liberation sans:n7',
            size: '14',
            offsets: [
              {start: 0, end: 10},
              {start: 20, end: 107}
            ]
          },
          {
            variation: 'liberation serif:i4',
            size: '12',
            offsets: [{start: 40, end: 50}]
          }
        ],
        strikethrough: [
          {
            offsets: [{start: 30, end: 100}]
          }
        ]
      });
      let expectedContent = new Content(textContent, {
        backgroundColor: [
          {
            color: '#3C3C3C',
            offsets: [
              {start: 23, end: 35},
              {start: 50, end: 80},
              {start: 83, end: 161}
            ]
          }
        ],
        font: [
          {
            variation: 'liberation sans:n4',
            size: '14',
            offsets: [
              {start: 107, end: 112}
            ]
          },
          {
            variation: 'liberation sans:n7',
            size: '14',
            offsets: [
              {start: 0, end: 10},
              {start: 20, end: 30},
              {start: 100, end: 107}
            ]
          }
        ],
        strikethrough: [
          {
            offsets: [
              {start: 30, end: 100}
            ]
          }
        ]
      });

      content.clearTextStyles(30, 100, TextStyle.FONT);

      expect(content.toModel()).toEqual(expectedContent.toModel());
    });
  });

  describe('test .appendText(...) method', () => {
    it('should append text to the end of the content', () => {
      const text = '𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆?∆.˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†'
          + 'ƒ"i psum dolor𝌆sitamet. Lorem ipsum dolor sit amet, consectetur '
          + 'adipiscing elit.';
      const content = new Content(text, {
        backgroundColor: [
          {
            color: '#3C3C3C',
            offsets: [
              {start: 23, end: 31},
              {start: 83, end: 138}
            ]
          }
        ],
        font: [
          {
            variation: 'liberation sans:n4',
            size: '14',
            offsets: [
              {start: 84, end: 138}
            ]
          },
          {
            variation: 'liberation serif:n7',
            size: '14',
            offsets: [
              {start: 0, end: 84}
            ]
          }
        ],
        strikethrough: [
          {
            offsets: [
              {start: 65, end: 82},
              {start: 32, end: 49},
              {start: 61, end: 64}
            ]
          }
        ]
      });
      const textToAppend = '.:THE END:.';
      const contentToInsert =
          new Content(textToAppend, {
            backgroundColor: [{
              color: '#CCCCCC',
              offsets: [{start: 0, end: 11}]
            }],
            font: [
              {
                variation: 'Roboto:i7',
                size: '11',
                offsets: [
                  {start: 0, end: 11}
                ]
              }
            ],
          });

      content.appendText(contentToInsert);

      const dom = convertStringToDom(content.toHtmlString());
      const spans = dom.querySelectorAll('span');

      expect(content.getText()).toEqual(text + textToAppend);
      expect(spans[0].textContent).toEqual(text + textToAppend);
      expect(spans.length).toEqual(13);

      expect(spans[1].style.fontFamily).toContain('liberation serif');
      expect(spans[1].style.fontWeight).toEqual('700');
      expect(spans[1].style.fontStyle).toEqual('normal');
      expectFontSize(spans[1], 14);

      expect(spans[2].style.backgroundColor).toEqual('rgb(60, 60, 60)');
      expect(spans[2].style.fontFamily).toContain('liberation serif');
      expect(spans[2].style.fontWeight).toEqual('700');
      expect(spans[2].style.fontStyle).toEqual('normal');
      expectFontSize(spans[2], 14);

      expect(spans[6].style.fontFamily).toContain('liberation serif');
      expect(spans[6].style.fontWeight).toEqual('700');
      expect(spans[6].style.fontStyle).toEqual('normal');
      expect(spans[6].style.textDecoration).toEqual('line-through 7%');
      expectFontSize(spans[6], 14);

      expect(spans[11].style.fontFamily).toContain('liberation sans');
      expect(spans[11].style.fontWeight).toEqual('400');
      expect(spans[11].style.fontStyle).toEqual('normal');
      expectFontSize(spans[11], 14);

      expect(spans[12].style.fontFamily).toContain('Roboto');
      expect(spans[12].style.fontWeight).toEqual('700');
      expect(spans[12].style.fontStyle).toEqual('italic');
      expectFontSize(spans[12], 11);
    });
  });

  describe('test .insertTextAt(...) method', () => {
    it('should add text at the beginning of the content', () => {
      const textContent = '𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆?∆.˚…¬eƒ∂ƒπ´´'
          + '˙ß∂©ƒ†ƒ"i psum dolor𝌆sitamet. Lorem ipsum dolor sit amet, consec'
          + 'tetur adipiscing elit.';
      const resultTextContent = 'New lorem ipsum dolor. 𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆ips'
          + 'umµ≤ååßß∂∂ƒƒ©©˙˙∆?∆.˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"i psum dolor𝌆sitamet. Lorem'
          + ' ipsum dolor sit amet, consectetur adipiscing elit.';
      const initialContent =
          new Content(textContent, {
            backgroundColor: [
              {
                color: '#3C3C3C',
                offsets: [
                  {start: 0, end: 8},
                  {start: 60, end: 138}
                ]
              }
            ],
            font: [
              {
                variation: 'liberation sans:n4',
                size: '14',
                offsets: [
                  {start: 84, end: 138}
                ]
              },
              {
                variation: 'liberation serif:n7',
                size: '14',
                offsets: [
                  {start: 0, end: 84}
                ]
              }
            ],
            strikethrough: [
              {
                offsets: [
                  {start: 42, end: 59},
                  {start: 9, end: 26},
                  {start: 38, end: 41}
                ]
              }
            ]
          });
      const textToInsert = 'New lorem ipsum dolor. ';
      const stylesToInsert = {
        font: [{
          variation: 'Roboto:n4',
          size: '10',
          offsets: [
            {start: 0, end: 23}
          ]
        }]
      };
      const contentToInsert =
          new Content(textToInsert, stylesToInsert);

      initialContent.insertContentAt(contentToInsert, 0);

      const dom = convertStringToDom(initialContent.toHtmlString());
      const spans = dom.querySelectorAll('span');

      expect(initialContent.getText()).toEqual(resultTextContent);
      expect(spans.length).toEqual(12);
      expect(spans[1].style.fontFamily).toContain('Roboto');
      expect(spans[1].style.fontWeight).toEqual('400');
      expect(spans[1].style.fontStyle).toEqual('normal');
      expectFontSize(spans[1], 10);

      expect(spans[2].style.fontFamily).toContain('liberation serif');
      expect(spans[2].style.fontWeight).toEqual('700');
      expect(spans[2].style.fontStyle).toEqual('normal');
      expect(spans[2].style.backgroundColor).toContain('rgb(60, 60, 60)');
      expectFontSize(spans[2], 14);

      expect(spans[3].style.fontFamily).toContain('liberation serif');
      expect(spans[3].style.fontWeight).toEqual('700');
      expect(spans[3].style.fontStyle).toEqual('normal');
      expectFontSize(spans[3], 14);

      expect(spans[4].style.fontFamily).toContain('liberation serif');
      expect(spans[4].style.fontWeight).toEqual('700');
      expect(spans[4].style.fontStyle).toEqual('normal');
      expect(spans[4].style.textDecoration).toEqual('line-through 7%');
      expectFontSize(spans[4], 14);

      expect(spans[5].style.fontFamily).toContain('liberation serif');
      expect(spans[5].style.fontWeight).toEqual('700');
      expect(spans[5].style.fontStyle).toEqual('normal');
      expectFontSize(spans[5], 14);

      expect(spans[6].style.fontFamily).toContain('liberation serif');
      expect(spans[6].style.fontWeight).toEqual('700');
      expect(spans[6].style.fontStyle).toEqual('normal');
      expect(spans[6].style.textDecoration).toEqual('line-through 7%');
      expectFontSize(spans[6], 14);

      expect(spans[7].style.fontFamily).toContain('liberation serif');
      expect(spans[7].style.fontWeight).toEqual('700');
      expect(spans[7].style.fontStyle).toEqual('normal');
      expectFontSize(spans[7], 14);

      expect(spans[8].style.fontFamily).toContain('liberation serif');
      expect(spans[8].style.fontWeight).toEqual('700');
      expect(spans[8].style.fontStyle).toEqual('normal');
      expect(spans[8].style.textDecoration).toEqual('line-through 7%');
      expectFontSize(spans[8], 14);

      expect(spans[9].style.fontFamily).toContain('liberation serif');
      expect(spans[9].style.fontWeight).toEqual('700');
      expect(spans[9].style.fontStyle).toEqual('normal');
      expectFontSize(spans[9], 14);

      expect(spans[10].style.fontFamily).toContain('liberation serif');
      expect(spans[10].style.fontWeight).toEqual('700');
      expect(spans[10].style.fontStyle).toEqual('normal');
      expect(spans[10].style.backgroundColor).toContain('rgb(60, 60, 60)');
      expectFontSize(spans[10], 14);

      expect(spans[11].style.fontFamily).toContain('liberation sans');
      expect(spans[11].style.fontWeight).toEqual('400');
      expect(spans[11].style.fontStyle).toEqual('normal');
      expect(spans[11].style.backgroundColor).toContain('rgb(60, 60, 60)');
      expectFontSize(spans[11], 14);
    });

    it('should insert text with new text style', () => {
      const initialTextContent = '𐐀Lorem 𝌆i psum dolor𝌆sitamet. Lorem ipsum '
          + 'dolor sit amet, consectetur adipiscing elit.';
      const initialContent =
          new Content(initialTextContent, {
            backgroundColor: [{
              color: '#3C3C3C',
              offsets: [{start: 0, end: 86}]
            }],
            font: [{
              variation: 'liberation sans:n4',
              size: '14',
              offsets: [{start: 32, end: 37}]
            }]
          });
      const textToInsert = '"ƒ∂𐐀Lorem 𝌆ipsumµ≤˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"';
      const contentToInsert =
          new Content(textToInsert, {
            strikethrough: [{
              offsets: [{start: 1, end: 35}]
            }]
          });
      const expectedContent = '𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"i '
          + 'psum dolor𝌆sitamet. Lorem ipsum dolor sit amet, consectetur adipi'
          + 'scing elit.';
      const expectedTextStyles = {
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [
            {start: 0, end: 8},
            {start: 44, end: 122}
          ]
        }],
        font: [{
          variation: 'liberation sans:n4',
          size: '14',
          offsets: [{start: 68, end: 73}]
        }],
        strikethrough: [{
          offsets: [{start: 9, end: 43}]
        }]
      };

      initialContent.insertContentAt(contentToInsert, 8);

      const dom = convertStringToDom(initialContent.toHtmlString());
      const spans = dom.querySelectorAll('span');

      expect(initialContent.getText()).toEqual(expectedContent);
      expect(initialContent.getTextStyles()).toEqual(expectedTextStyles);

      expect(spans.length).toEqual(6);
      expect(spans[1].style.backgroundColor).toEqual('rgb(60, 60, 60)');
      expect(spans[1].textContent).toEqual('𐐀Lorem 𝌆');

      expect(spans[2].style.textDecoration).toEqual('line-through 7%');
      expect(spans[2].textContent).toEqual(
          'ƒ∂𐐀Lorem 𝌆ipsumµ≤˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ');

      expect(spans[3].style.backgroundColor).toEqual('rgb(60, 60, 60)');
      expect(spans[3].textContent).toEqual('i psum dolor𝌆sitamet. Lo');

      expect(spans[4].style.backgroundColor).toEqual('rgb(60, 60, 60)');
      expect(spans[4].style.fontFamily).toContain('liberation sans');
      expect(spans[4].style.fontWeight).toEqual('400');
      expect(spans[4].style.fontStyle).toEqual('normal');
      expect(spans[4].textContent).toEqual('rem i');
      expectFontSize(spans[4], 14);

      expect(spans[5].style.backgroundColor).toEqual('rgb(60, 60, 60)');
      expect(spans[5].textContent).toEqual(
          'psum dolor sit amet, consectetur adipiscing elit.');
    });

    it('should insert text with several different styles', () => {
      const contentText = '𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"i psum '
          + 'dolor𝌆sitamet. Lorem ipsum dolor sit amet, consectetur adipiscing'
          + ' elit.';
      const textStringToInsert = 'ååßß∂∂ƒƒ©©˙˙∆∆.';
      const resultTextContent = '𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆∆.˚'
          + '…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"i psum dolor𝌆sitamet. Lorem ipsum dolor sit '
          + 'amet, consectetur adipiscing elit.';
      const content =
          new Content(contentText, {
            backgroundColor: [{
              color: '#3C3C3C',
              offsets: [
                {start: 0, end: 8},
                {start: 44, end: 122}
              ]
            }],
            font: [{
              variation: 'liberation sans:n4',
              size: '14',
              offsets: [{start: 68, end: 73}]
            }],
            strikethrough: [{
              offsets: [{start: 9, end: 43}]
            }]
          });
      const contentToInsert =
          new Content(textStringToInsert, {
            font: [{
              variation: 'liberation sans:n7',
              size: '14',
              offsets: [
                {start: 2, end: 4},
                {start: 6, end: 8},
                {start: 12, end: 14}
              ]
            }],
            strikethrough: [{
              offsets: [{start: 12, end: 14}]
            }]
          });
      const expectedContentStyles = {
        backgroundColor: [
          {
            color: '#3C3C3C',
            offsets: [
              {start: 0, end: 8},
              {start: 59, end: 137}
            ]
          }
        ],
        font: [
          {
            variation: 'liberation sans:n4',
            size: '14',
            offsets: [
              {start: 83, end: 88}
            ]
          },
          {
            variation: 'liberation sans:n7',
            size: '14',
            offsets: [
              {start: 32, end: 34},
              {start: 28, end: 30},
              {start: 38, end: 40}
            ]
          }
        ],
        strikethrough: [
          {
            offsets: [
              {start: 41, end: 58},
              {start: 9, end: 26},
              {start: 38, end: 40}
            ]
          }
        ]
      };
      const resultMarkup =
          `<span class="itulau-line-content" style="justify-content: flex-start;">` +
            `<span style="background-color:#3C3C3C">𐐀Lorem 𝌆</span>` +
            `"<span style="text-decoration:line-through;text-decoration-thickness:7%">ƒ∂𐐀Lorem 𝌆ipsumµ≤</span>` +
            `åå<span style="font-family:'liberation sans';font-size:18.666666666666668px;` +
                `font-weight:700;font-style:normal">ßß</span>` +
            `∂∂<span style="font-family:'liberation sans';font-size:18.666666666666668px;` +
                `font-weight:700;font-style:normal">ƒƒ</span>` +
            `©©˙˙<span style="font-family:'liberation sans';font-size:18.666666666666668px;` +
                `font-weight:700;font-style:normal;text-decoration:line-through;text-decoration-thickness:7%">` +
                `∆∆</span>` +
            `.<span style="text-decoration:line-through;text-decoration-thickness:7%">˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ</span>` +
            `"<span style="background-color:#3C3C3C">i psum dolor𝌆sitamet. Lo</span>` +
            `<span style="background-color:#3C3C3C;font-family:'liberation sans';` +
                `font-size:18.666666666666668px;font-weight:400;font-style:normal">rem i</span>` +
            `<span style="background-color:#3C3C3C">psum dolor sit amet, consectetur adipiscing elit.</span>` +
          `</span>`;

      content.insertContentAt(contentToInsert, 26);

      expect(content.getText()).toEqual(resultTextContent);
      expect(content.getTextStyles()).toEqual(expectedContentStyles);
      expect(content.toHtmlString()).toEqual(resultMarkup);
    });
  });

  describe('test .cut(...) method', () => {
    it('keeps the default styles independent when splitting empty content', () => {
      const font = {variation: 'Liberation Sans:n4', size: 12};
      const first = new Content('', {}, undefined, {font});
      const second = first.cut(0);

      second.addTextStyle(TextStyle.UNDERLINE, {});

      expect(second.getDefaultStyles()).toEqual({font, underline: {}});
      expect(first.getDefaultStyles()).toEqual({font});
    });

    it('cuts from the start when a negative offset reaches past it', () => {
      const content = new Content('abc', {});
      const cut = content.cut(-4, 2);

      expect(cut.getText()).toBe('ab');
      expect(content.getText()).toBe('c');
      expect(content.getLength()).toBe(1);
    });

    it.each(['abc', 'a𐐀c'])('cuts to the end of "%s" when the end offset is past it', (text) => {
      const content = new Content(text, {});
      const cut = content.cut(1, 4);

      expect(cut.getText()).toBe(text.slice(1));
      expect(cut.getLength()).toBe(2);
      expect(content.getText()).toBe('a');
      expect(content.getLength()).toBe(1);
    });

    it('should cut out all text', () => {
      const text = '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet.';
      const content =
          new Content(text, {
            backgroundColor: [{
              color: '#CCCCCC',
              offsets: [{start: 0, end: 30}]
            }]
          });
      const cuttedContent = content.cut(0);
      const expectedCuttedContent =
          new Content(text, {
            backgroundColor: [{
              color: '#CCCCCC',
              offsets: [{start: 0, end: 30}]
            }]
          });
      const expectedDefaultStyles = {
        backgroundColor: {
          color: '#CCCCCC'
        }
      };
      const expectedContent =
          new Content('', {}, null, expectedDefaultStyles);

      expect(cuttedContent.toModel()).toEqual(expectedCuttedContent.toModel());
      expect(content.getText()).toEqual('');
      expect(content.toModel()).toEqual(expectedContent.toModel());
      expect(content.getTextCodePoints()).toEqual([]);
    });

    it('should cut 0-length content from the end of text', () => {
      let utf16LineContent = '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet.';
      let content =
          new Content(utf16LineContent, {
            backgroundColor: [{
              color: '#CCCCCC',
              offsets: [{start: 0, end: 30}]
            }]
          });

      let cuttedContent = content.cut(content.getLength());
      let expectedCuttedContent =
          new Content('', {}, null, {
            backgroundColor: {
              color: '#CCCCCC'
            }
          });

      expect(cuttedContent.toModel()).toEqual(expectedCuttedContent.toModel());
    });

    it('should cut out content from index 17 to end', () => {
      let text = '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet.';
      let styles = {
        font: [{
          variation: 'liberation sans:n4',
          size: '14',
          offsets: [{start: 0, end: 30}]
        }],
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 30}]
        }],
        strikethrough: [{
          offsets: [
            {start: 10, end: 25}]
        }],
      };
      let content = new Content(text, styles);
      let cuttedTextResult = 'or 𝌆sit amet.';
      let cuttedTextStyles = {
        font: [{
          variation: 'liberation sans:n4',
          size: '14',
          offsets: [{start: 0, end: 13}]
        }],
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 13}]
        }],
        strikethrough: [{
          offsets: [{start: 0, end: 8}]
        }]
      };
      let expectedCuttedContent = new Content(cuttedTextResult, cuttedTextStyles);
      let cuttedContent = content.cut(17);
      let cuttedCodePoints = [111, 114, 32, 119558, 115, 105, 116, 32, 97, 109, 101, 116, 46];
      let textContentResult = '𐐀Lorem 𝌆ipsum dol';
      let textStylesResult = {
        font: [{
          variation: 'liberation sans:n4',
          size: '14',
          offsets: [{start: 0, end: 17}]
        }],
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 17}]
        }],
        strikethrough: [{
          offsets: [{start: 10, end: 17}]
        }]
      };
      let expectedContent = new Content(textContentResult, textStylesResult, {});
      let resultHtml =
          `<span class="itulau-line-content" style="justify-content: flex-start;">` +
            `<span style="font-family:'liberation sans';font-size:18.666666666666668px;` +
                `font-weight:400;font-style:normal;background-color:#3C3C3C">𐐀Lorem 𝌆ip</span>` +
            `<span style="font-family:'liberation sans';font-size:18.666666666666668px;` +
                `font-weight:400;font-style:normal;background-color:#3C3C3C;text-decoration:line-through;` +
                `text-decoration-thickness:7%">sum dol</span>` +
          `</span>`;
      let expectedCodePoints = [66560, 76, 111, 114, 101, 109, 32, 119558, 105, 112, 115, 117, 109, 32, 100, 111, 108];

      expect(cuttedContent.toModel()).toEqual(expectedCuttedContent.toModel());
      expect(cuttedContent.getTextCodePoints()).toEqual(cuttedCodePoints);
      expect(content.toModel()).toEqual(expectedContent.toModel());
      expect(content.getText()).toEqual(textContentResult);
      expect(content.getTextCodePoints()).toEqual(expectedCodePoints);
      expect(content.toHtmlString()).toEqual(resultHtml);
    });

    it('cut out content from 7 till 17 index', () => {
      let utf16LineContent = '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet.';
      let textStyles = {
        font: [{
          variation: 'Liberation Sans:n4',
          size: '14',
          offsets: [{start: 0, end: 30}]
        }],
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 30}]
        }],
        strikethrough: [{
          offsets: [{start: 10, end: 25}]
        }],
      };
      let content = new Content(utf16LineContent, textStyles);
      let cuttedTextResult = '𝌆ipsum dol';
      let cuttedTextStyles = {
        font: [{
          variation: 'Liberation Sans:n4',
          size: '14',
          offsets: [{start: 0, end: 10}]
        }],
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 10}]
        }],
        strikethrough: [{
          offsets: [{start: 3, end: 10}]
        }]
      };
      let expectedCuttedContent = new Content(cuttedTextResult, cuttedTextStyles);
      let cuttedContent = content.cut(7, 17);
      let cuttedCodePoints =
          [119558, 105, 112, 115, 117, 109, 32, 100, 111, 108];
      let textContentResult = '𐐀Lorem or 𝌆sit amet.';
      let resultTextCodePoints = [66560, 76, 111, 114, 101, 109, 32, 111, 114,
        32, 119558, 115, 105, 116, 32, 97, 109, 101, 116, 46];
      const textStylesResult = {
        font: [{
          variation: 'Liberation Sans:n4',
          size: '14',
          offsets: [{start: 0, end: 20}]
        }],
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 20}]
        }],
        strikethrough: [{
          offsets: [{start: 7, end: 15}]
        }]
      };
      const expectedContent = new Content(textContentResult, textStylesResult);
      const resultHtml =
          `<span class="itulau-line-content" style="justify-content: flex-start;">` +
            `<span style="font-family:'Liberation Sans';font-size:18.666666666666668px;` +
                `font-weight:400;font-style:normal;background-color:#3C3C3C">𐐀Lorem </span>` +
            `<span style="font-family:'Liberation Sans';font-size:18.666666666666668px;` +
                `font-weight:400;font-style:normal;background-color:#3C3C3C;text-decoration:line-through;` +
                `text-decoration-thickness:7%">or 𝌆sit </span>` +
            `<span style="font-family:'Liberation Sans';font-size:18.666666666666668px;` +
                `font-weight:400;font-style:normal;background-color:#3C3C3C">amet.</span>` +
          `</span>`;

      expect(cuttedContent.toModel()).toEqual(expectedCuttedContent.toModel());
      expect(cuttedContent.getTextCodePoints()).toEqual(cuttedCodePoints);
      expect(content.toModel()).toEqual(expectedContent.toModel());
      expect(content.getText()).toEqual(textContentResult);
      expect(content.getTextCodePoints()).toEqual(resultTextCodePoints);
      expect(content.toHtmlString()).toEqual(resultHtml);
    });

    it('cut out content from 10 till 25 index. Use negative index.', () => {
      let utf16LineContent = '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet.';
      let textStyles = {
        font: [{
          variation: 'Liberation Sans:n4',
          size: '14',
          offsets: [{start: 0, end: 30}]
        }],
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 30}]
        }],
        strikethrough: [{
          offsets: [{start: 10, end: 25}]
        }],
      };
      let content = new Content(utf16LineContent, textStyles);

      let cuttedTextResult = 'sum dolor 𝌆sit ';
      let cuttedTextStyles = {
        font: [{
          variation: 'Liberation Sans:n4',
          size: '14',
          offsets: [{start: 0, end: 15}]
        }],
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 15}]
        }],
        strikethrough: [{
          offsets: [{start: 0, end: 15}]
        }]
      };
      let expectedCuttedContent = new Content(cuttedTextResult, cuttedTextStyles);
      let cuttedContent = content.cut(10, -5);

      let textContentResult = '𐐀Lorem 𝌆ipamet.';
      let textStylesResult = {
        font: [{
          variation: 'Liberation Sans:n4',
          size: '14',
          offsets: [{start: 0, end: 15}]
        }],
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 15}]
        }]
      };
      let expectedResult = new Content(textContentResult, textStylesResult);
      let resultHtml =
          `<span class="itulau-line-content" style="justify-content: flex-start;">` +
            `<span style="font-family:'Liberation Sans';font-size:18.666666666666668px;` +
                `font-weight:400;font-style:normal;background-color:#3C3C3C">𐐀Lorem 𝌆ipamet.</span>` +
          `</span>`;

      expect(cuttedContent.toModel()).toEqual(expectedCuttedContent.toModel());
      expect(content.toModel()).toEqual(expectedResult.toModel());
      expect(content.getText()).toEqual(textContentResult);
      expect(content.toHtmlString()).toEqual(resultHtml);
    });

    it('cut out content from 5 till 28 index.', () => {
      const utf16LineContent = '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet.';
      const textStyles = {
        font: [{
          variation: 'Liberation Sans:n4',
          size: '14',
          offsets: [{start: 0, end: 30}]
        }],
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 30}]
        }],
        strikethrough: [{
          offsets: [{start: 10, end: 25}]
        }],
      };
      const cuttedTextResult = 'm 𝌆ipsum dolor 𝌆sit ame';
      const cuttedTextStyles = {
        font: [{
          variation: 'Liberation Sans:n4',
          size: '14',
          offsets: [{start: 0, end: 23}]
        }],
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 23}]
        }],
        strikethrough: [{
          offsets: [{start: 5, end: 20}]
        }]
      };
      const textContentResult = '𐐀Loret.';
      const textStylesResult = {
        font: [{
          variation: 'Liberation Sans:n4',
          size: '14',
          offsets: [{start: 0, end: 7}]
        }],
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 7}]
        }]
      };
      const content = new Content(utf16LineContent, textStyles);
      const expectedCuttedContent = new Content(cuttedTextResult, cuttedTextStyles);
      const cuttedContent = content.cut(5, 28);
      const expectedContent = new Content(textContentResult, textStylesResult);
      const dom = convertStringToDom(content.toHtmlString());
      const spans = dom.querySelectorAll('span');

      expect(cuttedContent.toModel()).toEqual(expectedCuttedContent.toModel());
      expect(content.toModel()).toEqual(expectedContent.toModel());
      expect(content.getText()).toEqual(textContentResult);
      expect(spans.length).toEqual(2);
      expect(spans[1].style.backgroundColor).toEqual('rgb(60, 60, 60)');
      expect(spans[1].textContent).toEqual(textContentResult);
    });

    it('cut out content from 12 till 22 index.', () => {
      const utf16LineContent = '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet.';
      const cuttedTextResult = 'm dolor 𝌆s';
      const textContentResult = '𐐀Lorem 𝌆ipsuit amet.';
      const textStyles = {
        font: [{
          variation: 'Liberation Sans:n4',
          size: '14',
          offsets: [{start: 0, end: 30}]
        }],
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 30}]
        }],
        strikethrough: [{
          offsets: [{start: 10, end: 25}]
        }],
      };
      const cuttedTextStyles = {
        font: [{
          variation: 'Liberation Sans:n4',
          size: '14',
          offsets: [{start: 0, end: 10}]
        }],
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 10}]
        }],
        strikethrough: [{
          offsets: [{start: 0, end: 10}]
        }]
      };
      const textStylesResult = {
        font: [{
          variation: 'Liberation Sans:n4',
          size: '14',
          offsets: [{start: 0, end: 20}]
        }],
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 20}]
        }],
        strikethrough: [{
          offsets: [{start: 10, end: 15}]
        }]
      };
      const content = new Content(utf16LineContent, textStyles);
      const expectedCuttedContent = new Content(cuttedTextResult, cuttedTextStyles);
      const expectedContentResult = new Content(textContentResult, textStylesResult);
      const cuttedContent = content.cut(12, 22);

      const dom = convertStringToDom(content.toHtmlString());
      const spans = dom.querySelectorAll('span');

      expect(spans.length).toEqual(4);
      expect(content.getText()).toEqual(textContentResult);
      expect(spans[0].textContent).toEqual(textContentResult);
      expect(spans[1].style.backgroundColor).toEqual('rgb(60, 60, 60)');
      expect(spans[2].style.backgroundColor).toEqual('rgb(60, 60, 60)');
      expect(spans[2].style.textDecoration).toEqual('line-through 7%');
      expect(spans[3].style.backgroundColor).toEqual('rgb(60, 60, 60)');
      expect(cuttedContent.toModel()).toEqual(expectedCuttedContent.toModel());
      expect(content.toModel()).toEqual(expectedContentResult.toModel());
    });

    it('should cut out two last words', () => {
      let utf16LineContent = '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet.';
      let expectedLineContent = '𐐀Lorem 𝌆ipsum dolor ';
      let content = new Content(utf16LineContent, {});
      let cuttedContent = content.cut(-10);
      let resultText = '𝌆sit amet.';
      let resultCodePoints = [119558, 115, 105, 116, 32, 97, 109, 101, 116, 46];

      expect(cuttedContent.getText()).toEqual(resultText);
      expect(cuttedContent.getTextCodePoints()).toEqual(resultCodePoints);
      expect(content.getText()).toEqual(expectedLineContent);
    });

    it('should cut out last symbol', () => {
      let utf16LineContent = '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet.';
      let expectedLineContent = '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet';
      let content = new Content(utf16LineContent, {});
      let cuttedContent = content.cut(-1);

      expect(cuttedContent.getText()).toEqual('.');
      expect(cuttedContent.getTextCodePoints()).toEqual([46]);
      expect(content.getText()).toEqual(expectedLineContent);
    });

    it('should cut out `dolor` word', () => {
      let utf16LineContent = '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet.';
      let expectedLineContent = '𐐀Lorem 𝌆ipsum  𝌆sit amet.';
      let content = new Content(utf16LineContent, {});
      let cuttedContent = content.cut(14, -11);

      expect(cuttedContent.getText()).toEqual('dolor');
      expect(content.getText()).toEqual(expectedLineContent);
    });

    it('should cut out single symbol', () => {
      let utf16LineContent = '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet.';
      let expectedLineContent1 = '𐐀Lorem ipsum dolor 𝌆sit amet.';
      let expectedLineContent2 = '𐐀Lorem psum dolor 𝌆sit amet.';
      let content = new Content(utf16LineContent, {});
      let cuttedContent = content.cut(7, 8);

      expect(cuttedContent.getText()).toEqual('𝌆');
      expect(content.getText()).toEqual(expectedLineContent1);

      cuttedContent = content.cut(7, 8);
      expect(cuttedContent.getText()).toEqual('i');
      expect(content.getText()).toEqual(expectedLineContent2);
    });

    it('should cut all configurations in the offset', () => {
      let textContent = 'New lorem ipsum dolor. 𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆' +
          'ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆?∆.˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"i psum dolor𝌆sitamet. ' +
          'Lorem ipsum dolor sit amet, consectetur adipiscing elit.';
      let textContentResult = 'New lorem ipsum dolor. 𐐀Lorem met. ' +
          'Lorem ipsum dolor sit amet, consectetur adipiscing elit.';
      let cuttedText = '𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆?∆.˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†' +
          'ƒ"i psum dolor𝌆sita';
      let content =
          new Content(textContent, {
            backgroundColor: [
              {
                color: '#3C3C3C',
                offsets: [
                  {start: 23, end: 35},
                  {start: 50, end: 80},
                  {start: 83, end: 161}
                ]
              }
            ],
            font: [
              {
                variation: 'liberation sans:n4',
                size: '14',
                offsets: [
                  {start: 107, end: 112}
                ]
              },
              {
                variation: 'liberation sans:n7',
                size: '14',
                offsets: [
                  {start: 0, end: 10},
                  {start: 20, end: 107}
                ]
              },
              {
                variation: 'liberation serif:i4',
                size: '12',
                offsets: [
                  {start: 40, end: 50}
                ]
              }
            ],
            strikethrough: [
              {
                offsets: [{start: 30, end: 100}]
              }
            ]
          });
      let resultContent =
          new Content(textContentResult, {
            backgroundColor: [
              {
                color: '#3C3C3C',
                offsets: [
                  {start: 23, end: 91}
                ]
              }
            ],
            font: [
              {
                variation: 'liberation sans:n4',
                size: '14',
                offsets: [
                  {start: 37, end: 42}
                ]
              },
              {
                variation: 'liberation sans:n7',
                size: '14',
                offsets: [
                  {start: 0, end: 10},
                  {start: 20, end: 37}
                ]
              }
            ]
          });
      let cuttedContentResult =
          new Content(cuttedText, {
            backgroundColor: [
              {
                color: '#3C3C3C',
                offsets: [
                  {start: 0, end: 5},
                  {start: 20, end: 50},
                  {start: 53, end: 70}
                ]
              }
            ],
            font: [
              {
                variation: 'liberation sans:n7',
                size: '14',
                offsets: [
                  {start: 0, end: 70}
                ]
              },
              {
                variation: 'liberation serif:i4',
                size: '12',
                offsets: [
                  {start: 10, end: 20}
                ]
              }
            ],
            strikethrough: [
              {
                offsets: [{start: 0, end: 70}
                ]
              }
            ]
          });
      let cuttedContent = content.cut(30, 100);

      expect(content.toModel()).toEqual(resultContent.toModel());
      expect(cuttedContent.toModel()).toEqual(cuttedContentResult.toModel());
    });

    it('should merge offsets', () => {
      let text = '𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆∆.˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ'
          + '"i psum dolor𝌆sitamet. Lorem ipsum dolor sit amet, consectetur '
          + 'adipiscing elit.';
      let content = new Content(text, {
            backgroundColor: [
              {
                color: '#3C3C3C',
                offsets: [
                  {start: 0, end: 8},
                  {start: 28, end: 40},
                  {start: 59, end: 137}
                ]
              }
            ],
            font: [
              {
                variation: 'liberation sans:i4',
                size: '11',
                offsets: [
                  {start: 0, end: 28},
                  {start: 40, end: 137}
                ]
              },
              {
                variation: 'liberation serif:n7',
                size: '14',
                offsets: [
                  {start: 28, end: 40}
                ]
              }
            ],
            strikethrough: [
              {
                offsets: [
                  {start: 41, end: 58},
                  {start: 9, end: 26},
                  {start: 38, end: 40}
                ]
              }
            ]
          });
      let expectedCuttedText = '𝌆ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆∆';
      let expectedCuttedStyles = {
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 10, end: 22}]
        }],
        font: [
          {
            variation: 'liberation sans:i4',
            size: '11',
            offsets: [{start: 0, end: 10}]
          },
          {
            variation: 'liberation serif:n7',
            size: '14',
            offsets: [{start: 10, end: 22}]
          }
        ],
        strikethrough: [{
          offsets: [
            {start: 0, end: 8},
            {start: 20, end: 22}
          ]
        }]
      };
      let expectedCuttedContent =
          new Content(expectedCuttedText, expectedCuttedStyles);
      let expectedTextResult = '𐐀Lorem 𝌆"ƒ∂𐐀Lorem .˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ'
          + '"i psum dolor𝌆sitamet. Lorem ipsum dolor sit amet, consectetur '
          + 'adipiscing elit.';
      let expectedStylesResult = {
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [
            {start: 0, end: 8},
            {start: 37, end: 115}
          ]
        }],
        font: [{
          variation: 'liberation sans:i4',
          size: '11',
          offsets: [{start: 0, end: 115}]
        }],
        strikethrough: [{
          offsets: [
            {start: 19, end: 36},
            {start: 9, end: 18}
          ]
        }]
      };
      let expectedContent = new Content(expectedTextResult, expectedStylesResult);
      let cuttedTextResult = content.cut(18, 40);

      expect(cuttedTextResult.toModel()).toEqual(expectedCuttedContent.toModel());
      expect(content.toModel()).toEqual(expectedContent.toModel());
    });

    it('should merge the ranges of a style that a cut joins', () => {
      const content = new Content('abcdefghijklmnopqrstuvwxyz0123', {
        backgroundColor: [{
          color: '#F4CCCC',
          offsets: [{start: 0, end: 5}, {start: 10, end: 15}, {start: 20, end: 25}]
        }],
        font: [{
          variation: 'Liberation Sans:n4',
          size: '12',
          offsets: [{start: 0, end: 30}]
        }]
      });

      const cutContent = content.cut(5, 10);

      expect(cutContent.getText()).toEqual('fghij');
      expect(cutContent.toModel().styles).toEqual({
        font: [{variation: 'Liberation Sans:n4', size: '12', offsets: [{start: 0, end: 5}]}]
      });
      expect(content.getText()).toEqual('abcdeklmnopqrstuvwxyz0123');
      expect(content.toModel().styles).toEqual({
        backgroundColor: [{color: '#F4CCCC', offsets: [{start: 15, end: 20}, {start: 0, end: 10}]}],
        font: [{variation: 'Liberation Sans:n4', size: '12', offsets: [{start: 0, end: 25}]}]
      });
    });
  });

  describe('test .removeAt(...) method', () => {
    it('keeps the text and its styles when the range ends before the start of the text', () => {
      const content = new Content('abc', {underline: [{offsets: [{start: 1, end: 3}]}]});

      content.removeAt(0, -4);

      expect(content.getText()).toBe('abc');
      expect(content.getTextStyles().underline![0].offsets).toEqual([{start: 1, end: 3}]);
    });

    it('should remove all content', () => {
      const text = '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet.';
      const styles = {
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 30}]
        }],
        strikethrough: [{
          offsets: [
            {start: 10, end: 25}]
        }],
      };
      const content = new Content(text, styles);
      const expectedDefaultStyles = {backgroundColor: {color: '#3C3C3C'}};
      const expectedContent = new Content('', {}, null, expectedDefaultStyles);
      content.removeAt(0);

      expect(content.toModel()).toEqual(expectedContent.toModel());
      expect(content.getText()).toEqual('');
      expect(content.getTextCodePoints()).toEqual([]);
    });

    it('should remove content from index 14 to end', () => {
      let utf16LineContent = '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet.';
      let textStyles = {
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 30}]
        }],
        strikethrough: [{
          offsets: [
            {start: 10, end: 25}]
        }],
      };
      let expectedLineContent = '𐐀Lorem 𝌆ipsum ';
      let expectedCodePoints = [66560, 76, 111, 114, 101, 109, 32, 119558, 105,
        112, 115, 117, 109, 32];
      let content = new Content(utf16LineContent, textStyles);
      let expectedContent = new Content(expectedLineContent, {
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 14}]
        }],
        strikethrough: [{
          offsets: [{start: 10, end: 14}]
        }]
      }, {});
      content.removeAt(14);

      expect(content.toModel()).toEqual(expectedContent.toModel());
      expect(content.getText()).toEqual(expectedLineContent);
      expect(content.getTextCodePoints()).toEqual(expectedCodePoints);
    });

    it('should remove content from index 1 to 8', () => {
      let utf16LineContent = '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet.';
      let textStyles = {
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 30}]
        }],
        strikethrough: [{
          offsets: [{start: 10, end: 25}]
        }],
      };
      let expectedLineContent = '𐐀ipsum dolor 𝌆sit amet.';
      let expectedCodePoints = [66560, 105, 112, 115, 117, 109, 32, 100, 111,
        108, 111, 114, 32, 119558, 115, 105, 116, 32, 97, 109, 101, 116, 46];
      let content = new Content(utf16LineContent, textStyles);
      let resultStyles = {
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 23}]
        }],
        strikethrough: [{
          offsets: [{start: 3, end: 18}]
        }]
      };
      let expectedContent = new Content(expectedLineContent, resultStyles);
      content.removeAt(1, 8);

      expect(content.toModel()).toEqual(expectedContent.toModel());
      expect(content.getText()).toEqual(expectedLineContent);
      expect(content.getTextCodePoints()).toEqual(expectedCodePoints);
    });

    it('should remove two last words', () => {
      let text = '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet.';
      let textStyles = {
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 30}]
        }],
        strikethrough: [{
          offsets: [{start: 10, end: 25}]
        }],
      };
      let expectedLineContent = '𐐀Lorem 𝌆ipsum dolor ';
      let expectedCodePoints = [66560, 76, 111, 114, 101, 109, 32, 119558, 105,
        112, 115, 117, 109, 32, 100, 111, 108, 111, 114, 32];
      let content = new Content(text, textStyles);
      let resultStyles = {
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 20}]
        }],
        strikethrough: [{
          offsets: [{start: 10, end: 20}]
        }]
      };
      let resultContent = new Content(expectedLineContent, resultStyles);
      content.removeAt(-10);

      expect(content.toModel()).toEqual(resultContent.toModel());
      expect(content.getText()).toEqual(expectedLineContent);
      expect(content.getTextCodePoints()).toEqual(expectedCodePoints);
    });

    it('should remove last symbol', () => {
      let utf16LineContent = '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet.';
      let textStyles = {
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 30}]
        }],
        strikethrough: [{
          offsets: [{start: 10, end: 25}]
        }],
      };
      let expectedLineContent = '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet';
      let expectedCodePoints = [66560, 76, 111, 114, 101, 109, 32, 119558, 105,
        112, 115, 117, 109, 32, 100, 111, 108, 111, 114, 32, 119558, 115, 105,
        116, 32, 97, 109, 101, 116];
      let content = new Content(utf16LineContent, textStyles);
      let resultStyles = {
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 29}]
        }],
        strikethrough: [{
          offsets: [{start: 10, end: 25}]
        }]
      };
      let expectedContent = new Content(expectedLineContent, resultStyles);
      content.removeAt(-1);

      expect(content.toModel()).toEqual(expectedContent.toModel());
      expect(content.getText()).toEqual(expectedLineContent);
      expect(content.getTextCodePoints()).toEqual(expectedCodePoints);
    });

    it('should remove `dolor` word', () => {
      let utf16LineContent = '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet.';
      let textStyles = {
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 30}]
        }],
        strikethrough: [{
          offsets: [{start: 10, end: 25}]
        }],
      };
      let expectedLineContent = '𐐀Lorem 𝌆ipsum  𝌆sit amet.';
      let expectedCodePoints = [66560, 76, 111, 114, 101, 109, 32, 119558, 105,
        112, 115, 117, 109, 32, 32, 119558, 115, 105, 116, 32, 97, 109, 101,
        116, 46];
      let content = new Content(utf16LineContent, textStyles);
      let resultStyles = {
        backgroundColor: [{
          color: "#3C3C3C",
          offsets: [{start: 0, end: 25}]
        }],
        strikethrough: [{
          offsets: [{start: 10, end: 20}]
        }]
      };
      let expectedContent = new Content(expectedLineContent, resultStyles);
      content.removeAt(14, -11);

      expect(content.toModel()).toEqual(expectedContent.toModel());
      expect(content.getText()).toEqual(expectedLineContent);
      expect(content.getTextCodePoints()).toEqual(expectedCodePoints);
    });

    it('should remove single symbol', () => {
      let utf16LineContent = '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet.';
      let textStyles = {
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 30}]
        }],
        strikethrough: [{
          offsets: [{start: 10, end: 25}]
        }],
      };
      let expectedTextContent1 = '𐐀Lorem ipsum dolor 𝌆sit amet.';
      let expectedCodePoints1 = [66560, 76, 111, 114, 101, 109, 32, 105, 112,
        115, 117, 109, 32, 100, 111, 108, 111, 114, 32, 119558, 115, 105, 116,
        32, 97, 109, 101, 116, 46];
      let expectedInlineStyles1 = {
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 29}]
        }],
        strikethrough: [{
          offsets: [{start: 9, end: 24}]
        }]
      };
      let expectedContent1 =
          new Content(expectedTextContent1, expectedInlineStyles1);
      let expectedLineContent2 = '𐐀Lorem psum dolor 𝌆sit amet.';
      let expectedCodePoints2 = [66560, 76, 111, 114, 101, 109, 32, 112, 115,
        117, 109, 32, 100, 111, 108, 111, 114, 32, 119558, 115, 105, 116, 32,
        97, 109, 101, 116, 46];
      let expectedInlineStyles2 = {
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 28}]
        }],
        strikethrough: [{
          offsets: [{start: 8, end: 23}]
        }]
      };
      let expectedContent2 =
          new Content(expectedLineContent2, expectedInlineStyles2);
      let initialContent = new Content(utf16LineContent, textStyles);

      initialContent.removeAt(7, 8);
      expect(initialContent.toModel()).toEqual(expectedContent1.toModel());
      expect(initialContent.getText()).toEqual(expectedTextContent1);
      expect(initialContent.getTextCodePoints()).toEqual(expectedCodePoints1);

      initialContent.removeAt(7, 8);
      expect(initialContent.toModel()).toEqual(expectedContent2.toModel());
      expect(initialContent.getText()).toEqual(expectedLineContent2);
      expect(initialContent.getTextCodePoints()).toEqual(expectedCodePoints2);
    });

    it('should remove all configurations in the offset and merge offsets',
        () => {
          let textContent = 'New lorem ipsum dolor. 𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆' +
              'ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆?∆.˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"i psum dolor𝌆s' +
              'itamet. Lorem ipsum dolor sit amet, consectetur adipiscing ' +
              'elit.';
          let textContentResult = 'New lorem ipsum dolor. 𐐀Lorem met. ' +
              'Lorem ipsum dolor sit amet, consectetur adipiscing elit.';
          let codePointsResult = [78, 101, 119, 32, 108, 111, 114, 101, 109, 32,
            105, 112, 115, 117, 109, 32, 100, 111, 108, 111, 114, 46, 32,
            66560, 76, 111, 114, 101, 109, 32, 109, 101, 116, 46, 32, 76, 111,
            114, 101, 109, 32, 105, 112, 115, 117, 109, 32, 100, 111, 108,
            111, 114, 32, 115, 105, 116, 32, 97, 109, 101, 116, 44, 32, 99,
            111, 110, 115, 101, 99, 116, 101, 116, 117, 114, 32, 97, 100, 105,
            112, 105, 115, 99, 105, 110, 103, 32, 101, 108, 105, 116, 46];
          let content =
              new Content(textContent, {
                backgroundColor: [
                  {
                    color: '#3C3C3C',
                    offsets: [
                      {start: 23, end: 35},
                      {start: 50, end: 80},
                      {start: 83, end: 161}
                    ]
                  }
                ],
                font: [
                  {
                    variation: 'liberation sans:n4',
                    size: '14',
                    offsets: [
                      {start: 107, end: 112}
                    ]
                  },
                  {
                    variation: 'liberation sans:n7',
                    size: '14',
                    offsets: [
                      {start: 0, end: 10},
                      {start: 20, end: 107}
                    ]
                  },
                  {
                    variation: 'liberation serif:i4',
                    size: '12',
                    offsets: [{start: 40, end: 50}]
                  }
                ],
                strikethrough: [
                  {
                    offsets: [{start: 30, end: 100}]
                  }
                ]
              });
          let expectedContent =
              new Content(textContentResult, {
                backgroundColor: [
                  {
                    color: '#3C3C3C',
                    offsets: [
                      {start: 23, end: 91}
                    ]
                  }
                ],
                font: [
                  {
                    variation: 'liberation sans:n4',
                    size: '14',
                    offsets: [
                      {start: 37, end: 42}
                    ]
                  },
                  {
                    variation: 'liberation sans:n7',
                    size: '14',
                    offsets: [
                      {start: 0, end: 10},
                      {start: 20, end: 37}
                    ]
                  }
                ]
              });

          content.removeAt(30, 100);
          expect(content.getTextCodePoints()).toEqual(codePointsResult);
          expect(content.toModel()).toEqual(expectedContent.toModel());
        });

    it('should merge adjacent offsets', () => {
      const text = 'Lorem 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsum elit.' +
          ' Duis sem ƒ∂𐐀Lorem 𝌆ipsum µ≤ ååßß ∂∂ƒƒ©©˙˙∆?∆.˚ibus mi. Nulla ut' +
          ' 𐐀Lorem +𝌆i psum dolor𝌆sitamet. +Lorem ipsum dolor orci posuere,' +
          ' tincidunt dolor in, rutrum sapien. Maecenas augue mi, auctor ' +
          '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumm vitae varius nisl.';
      const styles = {
        backgroundColor: [
          {
            color: '#F4CCCC',
            offsets: [
              {start: 50, end: 150},
              {start: 15, end: 45},
              {start: 200, end: 250}
            ]
          }
        ],
        strikethrough: [
          {
            offsets: [
              {start: 50, end: 200},
              {start: 0, end: 45},
              {start: 310, end: 311},
            ]
          }
        ]
      };
      const content = new Content(text, styles);
      const expectedModel: NodeContentModel = {
        text: 'Lorem 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆∆.˚'
            + 'ibus mi. Nulla ut 𐐀Lorem +𝌆i psum dolor𝌆sitamet. +Lorem ipsum do'
            + 'lor orci posuere, tincidunt dolor in, rutrum sapien. Maecenas '
            + 'augue mi, auctor 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumm '
            + 'vitae varius nisl.',
        styles: {
          backgroundColor: [
            {
              color: '#F4CCCC',
              offsets: [
                {start: 145, end: 195},
                {start: 15, end: 95}
              ]
            }
          ],
          strikethrough: [
            {
              offsets: [
                {start: 255, end: 256},
                {start: 0, end: 145}
              ]
            }
          ]
        },
        nodeStyles: {},
      };

      content.removeAt(45, 100);

      expect(content.toModel()).toEqual(expectedModel);
    });
  });

  describe('test .getContentAt(...) method', () => {
    it('copies from the start when a negative offset reaches past it', () => {
      const copy = new Content('abc', {}).getContentAt(-4, 2);

      expect(copy.getText()).toBe('ab');
      expect(copy.getLength()).toBe(2);
    });

    it.each(['abc', 'a𐐀c'])('returns empty content for a start past the end of "%s"', (text) => {
      const copy = new Content(text, {}).getContentAt(4);

      expect(copy.getText()).toBe('');
      expect(copy.getLength()).toBe(0);
    });

    it('should return content for specific offsets', () => {
      let lineContentText = '𐐀Lorem \t𝌆i psum dolor𝌆sitamet. \tLorem ipsum ' +
          'dolor sit amet, consectetur adipiscing elit.';
      let textStyles = {
        strikethrough: [{
          offsets: [{start: 7, end: 21}, {start: 30, end: 50}]
        }],
        backgroundColor: [{
          color: '#CCCCCC',
          offsets: [{start: 0, end: 50}]
        }],
        font: [{
          variation: 'liberation sans:i7',
          size: '14',
          offsets: [{start: 15, end: 40}]
        }]
      };

      let content = new Content(lineContentText, textStyles);

      let expectedContent1 = new Content(
          '𝌆i psum dolor𝌆sitamet. \tLor',
          {
            strikethrough: [{
              offsets: [{start: 0, end: 13}, {start: 22, end: 27}]
            }],
            backgroundColor: [{
              color: '#CCCCCC',
              offsets: [{start: 0, end: 27}]
            }],
            font: [{
              variation: 'liberation sans:i7',
              size: '14',
              offsets: [{start: 7, end: 27}]
            }]
          });
      let contentInOffset = content.getContentAt(8, 35);
      expect(contentInOffset.toModel()).toEqual(expectedContent1.toModel());

      let expectedContent2 = new Content('𐐀',
          {
            backgroundColor: [{
              color: '#CCCCCC',
              offsets: [{start: 0, end: 1}]
            }]
          }
      );
      contentInOffset = content.getContentAt(0, 1);
      expect(contentInOffset.toModel()).toEqual(expectedContent2.toModel());

      let expectedContent3 = new Content('', {});
      contentInOffset = content.getContentAt(10, 10);
      expect(contentInOffset.toModel()).toEqual(expectedContent3.toModel());

      contentInOffset = content.getContentAt(80, 85);
      let expectedContent4 = new Content('ng el', {});
      expect(contentInOffset.toModel()).toEqual(expectedContent4.toModel());

      contentInOffset = content.getContentAt(30);
      let expectedContent5 = new Content(' \tLorem ipsum '
          + 'dolor sit amet, consectetur adipiscing elit.',
          {
            strikethrough: [{
              offsets: [{start: 0, end: 20}]
            }],
            backgroundColor: [{
              color: '#CCCCCC',
              offsets: [{start: 0, end: 20}]
            }],
            font: [{
              variation: 'liberation sans:i7',
              size: '14',
              offsets: [{start: 0, end: 10}]
            }]
          });
      expect(contentInOffset.toModel()).toEqual(expectedContent5.toModel());

      contentInOffset = content.getContentAt(30, -6);
      let expectedContent6 = new Content(' \tLorem ipsum '
          + 'dolor sit amet, consectetur adipiscing',
          {
            strikethrough: [{
              offsets: [{start: 0, end: 20}]
            }],
            backgroundColor: [{
              color: '#CCCCCC',
              offsets: [{start: 0, end: 20}]
            }],
            font: [{
              variation: 'liberation sans:i7',
              size: '14',
              offsets: [{start: 0, end: 10}]
            }]
          });
      expect(contentInOffset.toModel()).toEqual(expectedContent6.toModel());
    });

    it('should return content for specific negative offsets', () => {
      let lineContentText = '𐐀Lorem \t𝌆i psum dolor𝌆sitamet. \tLorem ipsum ' +
          'dolor sit amet, consectetur adipiscing elit.';
      let textStyles = {
        strikethrough: [{
          offsets: [{start: 7, end: 21}, {start: 30, end: 50}]
        }],
        backgroundColor: [{
          color: '#CCCCCC',
          offsets: [{start: 0, end: 50}]
        }],
        font: [{
          variation: 'liberation sans:i7',
          size: '14',
          offsets: [{start: 15, end: 40}]
        }]
      };

      let content = new Content(lineContentText, textStyles);
      let expectedContent = new Content(
          '𝌆i psum dolor𝌆sitamet. \tLor',
          {
            strikethrough: [{
              offsets: [{start: 0, end: 13}, {start: 22, end: 27}]
            }],
            backgroundColor: [{
              color: '#CCCCCC',
              offsets: [{start: 0, end: 27}]
            }],
            font: [{
              variation: 'liberation sans:i7',
              size: '14',
              offsets: [{start: 7, end: 27}]
            }]
          });
      let contentInOffset = content.getContentAt(-80, -53);
      expect(contentInOffset.toModel()).toEqual(expectedContent.toModel());
    });
  });

  describe('test .getWordsWidthsMap(...) method', () => {
    it('should return array with width information for each word', () => {
      let lineContentText = '𐐀Lorem \t𝌆i psum dolor𝌆sitamet. \t';
      let content =
          new Content(lineContentText, {
            font: [{
              variation: 'liberation sans:n4',
              size: '14',
              offsets: [{start: 0, end: 32}]
            }]
          });
      let wordsWidthsMap = content.getWordsWidthsMap();

      expect(wordsWidthsMap.length).toEqual(4);
      expect(wordsWidthsMap[0].width).toBeGreaterThan(wordsWidthsMap[1].width);

      const lastWord = wordsWidthsMap.at(-1)!;
      expect(lastWord.endOffset).toBe(content.getLength());
      expect(lastWord.width - lastWord.widthWithoutTrailingWhitespace).toBeCloseTo(
          content.getOffsetWidth(lastWord.endOffset - 2, lastWord.endOffset));
    });

    it('should return empty list', () => {
      const defaultStyles = {
        font: {variation: 'liberation sans:n9', size: '11'},
      };
      const content = new Content('', {}, {}, defaultStyles);
      let wordsClientRect = content.getWordsWidthsMap();

      expect(wordsClientRect.length).toEqual(0);
    });
  });

  describe('test .toHtmlString(...) method', () => {
    it('should throw an exception', () => {
      let styles = {
        font: [{
          variation: 'liberation sans:n4',
          size: '14',
          offsets: [{start: 0, end: 9}]
        }],
        strikethrough: [{
          offsets: [{start: 0, end: 9}]
        }],
        fakeStyle: [{
          offsets: [{start: 0, end: 9}]
        }]
      };
      let content = new Content('Some text', styles);

      expect(function() {
        content.toHtmlString();
      }).toThrowError(
          'Text style "fakeStyle" is not defined! Please check your ' +
          'env configuration.');
    });

    it('should render content for empty content', () => {
      const defaultStyles = {
        backgroundColor: {
          color: 'transparent'
        },
        font: {
          variation: 'Liberation Sans:n9',
          size: '11'
        },
        strikethrough: null,
      };
      const content = new Content('', {}, null, defaultStyles);
      const dom = convertStringToDom(content.toHtmlString());
      const spans = dom.querySelectorAll('span');

      expect(content.getText()).toEqual('');
      expect(spans[1].textContent).toEqual('\u200B');
      expect(spans.length).toEqual(3);
      expect(spans[1].style.backgroundColor).toEqual('transparent');
      expect(spans[1].style.fontFamily.toLowerCase()).toContain('liberation sans');
      expect(spans[1].style.fontFamily).not.toContain('Adobe NotDef');
      expect(content.toHtmlString(true)).toContain('Adobe NotDef');
      expect(spans[1].style.fontWeight).toEqual('900');
      expect(spans[1].style.fontStyle).toEqual('normal');
      expect(spans[1].style.textDecoration).toEqual('');
      expectFontSize(spans[1], 11);
    });

    it('should trim the end of the html content', () => {
      const text = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '
          + 'Vestibulum euismod mauris non justo varius mattis.         ';
      const styles = {
        font: [{
          'variation': 'DejaVu Sans:n4',
          'size': '14',
          'offsets': [
            {
              'start': 0,
              'end': 116
            }
          ]
        }]
      };
      const content = new Content(text, styles);
      const dom = convertStringToDom(content.toHtmlString(true));

      expect(dom.textContent).toEqual(text.trimEnd());
    });

    it('renders the tab between letters and keeps a trailing tab as text in untrimmed HTML', () => {
      const text = 'a\tb\t\u00a0';
      const content = new Content(text, {
        font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: text.length}]}],
      });
      const line = convertStringToDom(content.toHtmlString(true));
      const untrimmed = convertStringToDom(content.toHtmlString());

      expect(line.textContent).toBe('a' + ' '.repeat(8) + 'b');
      expect(untrimmed.textContent).toBe(line.textContent + '\t\u00a0');
    });

    it.each([
      ['space', ' '],
      ['tab', '\t'],
      ['nonbreaking space', '\u00a0'],
    ])('widens only the space between words when the text ends in a space and a %s', (_, suffix) => {
      const text = 'a b ' + suffix;
      const content = new Content(text, {
        font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: text.length}]}],
      }, {textAlign: TextAlign.JUSTIFY});
      const width = content.getOffsetWidth(0);
      content.setJustifyOffset(10);

      const spaces = convertStringToDom(content.toHtmlString(true)).querySelectorAll<HTMLElement>('.itulau-space');
      expect(spaces).toHaveLength(1);
      expect(spaces[0].style.width).toBe('10px');
      expect(content.getOffsetWidth(0)).toBeCloseTo(width + 10);

      // A click at any caret position must return to that offset, even between the trailing characters.
      for (let offset = 0; offset <= content.getLength(); offset++) {
        const x = content.getOffsetWidth(0, offset);
        expect(content.getLineLayout().hit(x).offset).toBe(offset);
      }
    });

    it('should render space extenders to justify text evenly', () => {
      const text = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '
          + 'Vestibulum euismod mauris non justo varius mattis.         ';
      const textStyles = {
        font: [{
          'variation': 'DejaVu Sans:n4',
          'size': '14',
          'offsets': [
            {
              'start': 0,
              'end': 116
            }
          ]
        }]
      };
      const nodeStyles = {textAlign: 'justify' as const};
      const content = new Content(text, textStyles, nodeStyles);
      content.setJustifyOffset(10);
      const dom = convertStringToDom(content.toHtmlString(true));
      const contentChildren = dom.children[0].children[0].children;
      const spaceExtenderStyles = (contentChildren[0] as HTMLElement).style.cssText;
      const expectedStyles = 'width: 0.714286px;';

      expect(contentChildren.length).toEqual(14);
      expect(spaceExtenderStyles).toEqual(expectedStyles);
    });
  });

  describe('test .fragmentText(...) method', () => {
    it('keeps only the most recent wrapping when the paper width changes', () => {
      const text = 'different widths';
      const content = new Content(text, {
        font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: text.length}]}],
      });
      const wide = content.fragmentText(400);
      expect(content.fragmentText(400)).toBe(wide);
      expect(content.fragmentText(50).length).toBeGreaterThan(1);
      const again = content.fragmentText(400);
      expect(again).not.toBe(wide);
      expect(again.map(line => line.getText())).toEqual([text]);
    });

    it('moves a word after leading spaces to the next line when it fits there', () => {
      const text = '  abcdef';
      const content = new Content(text, {
        font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: text.length}]}],
      });
      const lines = content.fragmentText(content.getOffsetWidth(2) + 1);
      expect(lines.map((line) => line.getText())).toEqual(['  ', 'abcdef']);
    });

    it.each([
      ['no-break space', '\u00a0'],
      ['figure space', '\u2007'],
      ['narrow no-break space', '\u202f'],
    ])('keeps a date together across a %s', (_, space) => {
      const date = '12' + space + 'September';
      const text = 'on ' + date;
      const content = new Content(text, {
        font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: text.length}]}],
      });
      const lines = content.fragmentText(content.getOffsetWidth(0) - 1);
      expect(lines.map((line) => line.getText())).toEqual(['on ', date]);
    });

    it('counts a nonbreaking space at the start of a word when fitting it on a line', () => {
      const content = new Content('a \u00a0bb', {
        font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: 5}]}],
      });
      const lines = content.fragmentText(content.getOffsetWidth(0) - 1);
      expect(lines.map((line) => line.getText())).toEqual(['a ', '\u00a0bb']);
    });

    it('keeps a space and a nonbreaking space at the end on the same line as the last word', () => {
      const text = 'abc \u00a0';
      const content = new Content(text, {
        font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: text.length}]}],
      });
      const lines = content.fragmentText(content.getOffsetWidth(0, 3) + 1);
      expect(lines.map((line) => line.getText())).toEqual([text]);
      expect(content.getTrailingWhitespaceWidth()).toBeCloseTo(content.getOffsetWidth(3));
    });

    it('should split text into fragments by max width', () => {
      const text = 'Lorem0𐐀Lorem0𝌆ipsum0dolor0𝌆sit0amet.0𐐀Lorem0𝌆ipsum0elit.0'
          + 'Duis0sem0ƒ∂𐐀Lorem0𝌆ipsum0µ≤0ååßß0∂∂ƒƒ©©˙˙∆?∆.˚ibus0mi.0Nulla0ut0𐐀'
          + 'Lorem00𝌆i0psum0dolor𝌆sitamet.00Lorem0ipsum0dolor0orci0posuere,0t'
          + 'incidunt0dolor0in,0rutrum0sapien. Maecenas augue mi, auctor 𐐀Lore'
          + 'm 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumm vitae varius nisl. Duis'
          + '\tfeugiat quis nisl ac tristique. Nunc a luctus lectus. 𐐀Loremd𝌆ip'
          + 'sumddolord𝌆sitdamet.g𐐀Lorem_𝌆ipsumtor.rDonecgtellusgaugue,aeleife'
          + 'ndgnecsdiambeget,zporttitorxauctorafelis.sPhasellusdsitgametspurus'
          + 'gegetgmetusaegestasfmolestie.gAliquamavitaeaturpishultricies,acong'
          + 'uegorciaat,sconvallisaante.Lorem 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀'
          + 'Lorem 𝌆ipsum elit. Duis sem ƒ∂𐐀Lorem 𝌆ipsum µ≤ ååßß ∂∂ƒƒ©©˙˙∆?∆.˚'
          + 'ibus mi. Nulla ut 𐐀Lorem \t𝌆i psum dolor𝌆sitamet. \tLorem ipsum d'
          + 'olor orci posuere, tincidunt dolor in, rutrum sapien. Maecenas aug'
          + 'ue mi, auctor 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumm vitae'
          + ' varius nisl. Duis\tfeugiat quis nisl ac tristique. Nunc a luctus '
          + 'lectus. 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumtor. Donec '
          + 'tellus augue, eleifend nec diam eget, porttitor auctor felis. '
          + 'Phasellus sit amet purus eget metus egestas molestie. Aliquam '
          + 'vitae turpis ultricies, congue orci at, convallis ante.';
      const styles = {
        backgroundColor: [{
          color: '#F4CCCC',
          offsets: [
            {start: 28, end: 56},
            {start: 632, end: 660}
          ]
        }],
        strikethrough: [{
          offsets: [
            {start: 610, end: 615},
            {start: 6, end: 11},
            {start: 40, end: 75},
            {start: 644, end: 679}
          ]
        }],
        font: [
          {
            variation: 'liberation sans:n4',
            size: '10',
            offsets: [
              {start: 0, end: 150},
              {start: 604, end: 754}
            ]
          },
          {
            variation: 'roboto:n7',
            size: '12',
            offsets: [
              {start: 150, end: 250},
              {start: 754, end: 854},
              {start: 1207, end: 1208},
            ]
          },
          {
            variation: 'liberation serif:i7',
            size: '14',
            offsets: [
              {start: 250, end: 604},
              {start: 854, end: 1207}
            ]
          }
        ]
      };
      const content = new Content(text, styles);
      const maxWidth = 600;
      const textFragments = content.fragmentText(maxWidth);
      const reducer = (_width: number, word: {width: number}) => word.width;

      for (let i = 0; i < textFragments.length; i++) {
        const fragmentWidth =
            textFragments[i].getWordsWidthsMap().reduce(reducer, 0);
        expect(fragmentWidth).toBeLessThanOrEqual(maxWidth);
      }
    });
  });

  describe('test .getOffsetWidth(...) method', () => {
    it('should return width for first utf16 symbol', () => {
      let text = '𝌆sit amet. 𐐀Lorem 𝌆ipsum elit.';
      let styles = {
        font: [
          {
            variation: 'liberation serif:i7',
            size: '20',
            offsets: [
              {start: 0, end: 30}
            ]
          }
        ]
      };
      let content = new Content(text, styles);
      let width = content.getOffsetWidth(0, 1);

      expect(width).toBeGreaterThan(0);
    });
  });

  describe('horizontal hit testing', () => {
    it('should return text offset in specified x coordinate', () => {
      let text = '𝌆sit amet. 𐐀Lorem 𝌆ipsum elit.';
      let styles = {
        font: [
          {
            variation: 'liberation serif:i7',
            size: '20',
            offsets: [
              {start: 0, end: 30}
            ]
          }
        ]
      };
      let content = new Content(text, styles);
      let offsetFor1000ByXAxis = content.getLineLayout().hit(1000).offset;
      let offsetFor100ByXAxis = content.getLineLayout().hit(100).offset;

      expect(offsetFor1000ByXAxis).toEqual(30);
      expect(offsetFor100ByXAxis).toBeLessThan(30);
      expect(offsetFor100ByXAxis).toBeGreaterThan(0);
    });

    it('should return 0 if no content', () => {
      let content = new Content('', {});
      let offsetByXAxis = content.getLineLayout().hit(1000).offset;

      expect(offsetByXAxis).toEqual(0);
    });

    it('should throw an exception', () => {
      let text = '𝌆sit amet. 𐐀Lorem 𝌆ipsum elit.';
      let content = new Content(text, {});
      expect(() => {
        content.getLineLayout().hit(1000);
      }).toThrowError(
          '"font" text style should always be defined in the ' +
          'configuration if you need to calculate text width. "font" ' +
          'configuration should cover all text content.');
    });
  });

  describe('test .getDefaultStyles(...) method', () => {
    it('should set default styles based on first content item', () => {
      let text = '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet.';
      let styles = {
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 30}]
        }],
        font: [{
          variation: 'Liberation Serif:i4',
          size: "14",
          offsets: [{start: 0, end: 30}]
        }],
        strikethrough: [{
          offsets: [
            {start: 10, end: 25}]
        }]
      };
      let content = new Content(text, styles);
      let expectedStyles = {
        backgroundColor: {
          color: '#3C3C3C'
        },
        font: {
          variation: 'Liberation Serif:i4',
          size: "14"
        }
      };

      expect(content.getDefaultStyles()).toEqual(expectedStyles);
    });

    it('should update default styles after content update', () => {
      let text = '𐐀Lorem 𝌆ipsum dolor 𝌆sit amet.';
      let styles = {
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 10}]
        }],
        font: [{
          variation: 'Liberation Serif:i4',
          size: '14',
          offsets: [{start: 0, end: 30}]
        }],
        strikethrough: [{
          offsets: [
            {start: 10, end: 25}]
        }]
      };
      let content = new Content(text, styles);
      let expectedStyles1 = {
        backgroundColor: {
          color: '#3C3C3C'
        },
        font: {
          variation: 'Liberation Serif:i4',
          size: "14"
        }
      };
      let expectedStyles2 = {
        font: {
          variation: 'Liberation Serif:i4',
          size: '14'
        },
        strikethrough: {}
      };

      expect(content.getDefaultStyles()).toEqual(expectedStyles1);
      content.removeAt(0, 10);
      expect(content.getDefaultStyles()).toEqual(expectedStyles2);
    });
  });

  describe('test .getCharsWidthsMap() method', () => {
    it('should return widths for utf8/utf16 characters correctly', () => {
      const text = "Unicode characters: 😀😃😄😁😍😚😜😎😋😛🐭➔➜➝➤➫➬➭ ➼➽ ⇧⇪⬆ "
          + "↑ ↵↲↪ ⟳↻ ⥁ ✪✫✧ ✱✲✾ ✕✖✗✘ ❍❏ ❡❦ €$¥₽ ⱴⱳ ®©℗™℠ª№ ×∝∀∌⊆≱≯≷ ‹›«»"
          + " ☀☼☽☾ ☁☂☔☃ ★☆ ☇☈ ♠♣♥♤♧♧ ♚♛♜♝♞♟ ♔♕♖ ☕✌ ☻☹☺⚨⚩ ⚢⚣⚤ ✚✛"
          + "✜✙ ♰♱ ⚗⚙⚘ ☭⚒☧⚛ ☤⚚⚖ 🂭🂮🂱🂲🂳🂴🂽🂾🃂 🀱🀰🀳🀼🀽🁂🁊🁒🁔🁖 🁫🁣🁢🁲🁹🁸🁼🂄 ¿?⸘¡! “"
          + "”\"′";
      const styles = {
        font: [{
          "variation": "DejaVu Sans:n4",
          "size": "14",
          "offsets": [
            {
              "start": 0,
              "end": 214
            }
          ]
        }]
      };
      const content = new Content(text, styles);
      const charWidthMap = content.getCharsSizeMap();

      // All character widths must be defined.
      for (let i = 0; i < charWidthMap.length; i++) {
        expect(charWidthMap[i]).not.toBeNull();
        expect(charWidthMap[i].height).toBeGreaterThan(0);
        expect(charWidthMap[i].width).toBeGreaterThan(0);
      }
    });
  });
});
