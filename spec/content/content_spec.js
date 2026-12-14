// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Specs for src/content/content.js: the text of a line, its text
 * and node styles, words, character sizes and HTML.
 */
import {APPLICABLE_AREA} from '../../src/style/node/base_node_style.ts';
import {BaseNodeStyle} from '../../src/style/node/base_node_style.ts';
import {Content} from '../../src/content/content.js';
import {FontsManager} from '../../src/fonts/fonts_manager.ts';
import {NodeContentModel, NodeStylesModel, TextAlign} from '../../src/typedefs.ts';
import {NodeStyle} from '../../src/style/node/node_style.ts';
import {TextStyle} from '../../src/style/text/text_style.ts';
import {env} from '../../src/env.ts';
import {clone, equals} from '../../src/utils/object.ts';
import {convertStringToDom, expectFontSize} from '../helpers.js';


describe('Content', () => {
  const fontsManager = FontsManager.getInstance();

  beforeAll(() => new Promise((done) => {
    fontsManager.preloadFonts(done);
  }));

  describe('variation selectors', () => {
    it('drops them and moves the style ranges to match', () => {
      const text = 'a\u2764\uFE0Fb\u263A\uFE0Ec';
      const content = new Content(text, {
        'font': [{'variation': 'Liberation Sans:n4', 'size': 12, 'offsets': [{'start': 0, 'end': 7}]}],
        'underline': [{'offsets': [{'start': 1, 'end': 3}]}, {'offsets': [{'start': 2, 'end': 3}]}],
      });

      expect(content.getText()).toBe('a\u2764b\u263Ac');
      expect(content.getTextStyles()['font'][0]['offsets']).toEqual([{'start': 0, 'end': 5}]);
      // A range over a selector alone goes.
      expect(content.getTextStyles()['underline']).toEqual([{'offsets': [{'start': 1, 'end': 2}]}]);
    });
  });

  describe('graphemes', () => {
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
      expect(content.getOffsetByX(width * 0.4)).toBe(0);
      expect(content.getOffsetByX(width * 0.6)).toBe(2);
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
    beforeAll(async () => {
      await new Promise((resolve) => FontsManager.getInstance().preloadFonts(resolve));
    });

    const font = (size, start, end) => ({'variation': 'Liberation Sans:n4', 'size': size, 'offsets': [{start, end}]});

    it('leaves out the spaces after the last visible character, which collapse when the line renders', () => {
      const withBigSpace = new Content('ab ', {'font': [font(12, 0, 2), font(30, 2, 3)]});
      const plain = new Content('ab', {'font': [font(12, 0, 2)]});

      expect(withBigSpace.getHeight()).toBe(plain.getHeight());
    });

    it('measures text of spaces alone by its spaces', () => {
      const spaces = new Content('  ', {'font': [font(30, 0, 2)]});
      const small = new Content('  ', {'font': [font(12, 0, 2)]});

      expect(spaces.getHeight()).toBeGreaterThan(small.getHeight());
    });
  });

  describe('long text', () => {
    it('inserts text longer than the call stack allows arguments', () => {
      const font = (length) => ({'font': [{'variation': 'Liberation Sans:n4', 'size': 12,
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

      let textToInsert = '𐐀.𝌆.	';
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
      let expectedTextResult = '𐐀Lorem 𝌆𐐀.𝌆.	ipsum dolor 𝌆sit amet.';

      expect(content.getText()).toEqual(expectedTextResult);
      expect(content.getTextCodePoints()).toEqual(expectedCodePointsResult);
    });
  });

  describe('test setTextAlign/getTextAlign methods', () => {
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
      content.setTextAlign(TextAlign.RIGHT);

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

      expect(content.getNodeStyle(NodeStyle.TEXT_ALIGN)).toEqual(TextAlign.CENTER);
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
      const utf16LineContent = '𐐀Lorem 	𝌆ipsum dolor 𝌆sit amet. 	';
      const styles = {
        font: [{
          variation: 'liberation sans:n4',
          size: '14',
          offsets: [{start: 0, end: 33}]
        }]
      };
      const content = new Content(utf16LineContent, styles);
      const expectedWordsList = ["𐐀Lorem", "𝌆ipsum", "dolor", "𝌆sit", "amet."];
      const expectedWordsListWithSpaces =
          ['𐐀Lorem 	', '𝌆ipsum ', 'dolor ', '𝌆sit ', 'amet. 	'];

      expect(content.getWords(true)).toEqual(expectedWordsList);
      expect(content.getWords()).toEqual(expectedWordsListWithSpaces);
    });

    it('should return empty list', () => {
      const content = new Content('', {});

      expect(content.getWords()).toEqual([]);
      expect(content.getWords(true)).toEqual([]);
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

  describe('test .getWordAt(...) method', () => {
    // TODO: Split into one spec per case.
    it('should return first|last|third word', () => {
      const getDefaultNodeStyle = () => {
        return {textAlign: TextAlign.LEFT};
      };
      let utf16LineContent = '𐐀Lorem 	𝌆ipsum dolor 𝌆sit amet. 	';
      let styles = {
        font: [{
          variation: 'liberation sans:n4',
          size: '14',
          offsets: [{start: 0, end: 33}]
        }]
      };
      let content = new Content(utf16LineContent, styles);
      let cuttedWord1 = content.getWordAt(0);
      let expectedWord1 =
          new Content('𐐀Lorem 	', {
            'font': [{
              'variation': 'liberation sans:n4',
              'size': '14',
              'offsets': [{'start': 0, 'end': 8}]
            }]
          }, getDefaultNodeStyle());
      let cuttedWord11 = content.getWordAt(0, true);
      let expectedWord11 =
          new Content('𐐀Lorem', {
            'font': [{
              'variation': 'liberation sans:n4',
              'size': '14',
              'offsets': [{'start': 0, 'end': 6}]
            }]
          }, getDefaultNodeStyle());

      expect(cuttedWord1).toEqual(expectedWord1);
      expect(cuttedWord11).toEqual(expectedWord11);

      let cuttedWord2 = content.getWordAt(-1);
      let expectedWord2 = new Content('amet. 	', {
        'font': [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{'start': 0, 'end': 7}]
        }]
      }, getDefaultNodeStyle());
      let cuttedWord22 = content.getWordAt(-1, true);
      let expectedWord22 = new Content('amet.', {
        'font': [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{'start': 0, 'end': 5}]
        }]
      }, getDefaultNodeStyle());
      expect(cuttedWord2).toEqual(expectedWord2);
      expect(cuttedWord22).toEqual(expectedWord22);

      let cuttedWord3 = content.getWordAt(2);
      let expectedWord3 = new Content('dolor ', {
        'font': [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{'start': 0, 'end': 6}]
        }]
      }, getDefaultNodeStyle());
      let cuttedWord33 = content.getWordAt(2, true);
      let expectedWord33 = new Content('dolor', {
        'font': [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{'start': 0, 'end': 5}]
        }]
      }, getDefaultNodeStyle());
      expect(cuttedWord3).toEqual(expectedWord3);
      expect(cuttedWord33).toEqual(expectedWord33);
    });

    it('should return null', () => {
      let utf16LineContent = '𐐀Lorem 	𝌆ipsum dolor 𝌆sit amet. 	';
      let styles = {
        'font': [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{'start': 0, 'end': 33}]
        }]
      };
      let content = new Content(utf16LineContent, styles);

      expect(content.getWordAt(12)).toBeNull();
      expect(content.getWordAt(12, true)).toBeNull();
    });
  });

  describe('test .cutWordAt(...) method', () => {
    // TODO: Split into one spec per case.
    it('should cut words properly', () => {
      const getDefaultNodeStyle = () => {textAlign: TextAlign.LEFT};
      let utf16LineContent = '𐐀Lorem 	𝌆ipsum dolor 𝌆sit amet. 	';
      let styles = {
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 33}]
        }],
        strikethrough: [{
          offsets: [
            {start: 10, end: 25}]
        }],
        bold: [{
          offsets: [
            {start: 0, end: 17}]
        }]
      };
      let content = new Content(utf16LineContent, styles);
      let expectedInlineStyle1 = {
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 6}]
        }],
        strikethrough: [{
          offsets: [{start: 2, end: 6}]
        }],
        bold: [{
          offsets: [{start: 0, end: 6}]
        }]
      };
      let expectedWord1 =
          new Content('𝌆ipsum', expectedInlineStyle1, getDefaultNodeStyle());
      let cuttedWord1 = content.cutWordAt(1, true);

      expect(cuttedWord1).toEqual(expectedWord1);
      expect(content.getText()).toEqual('𐐀Lorem 	 dolor 𝌆sit amet. 	');

      let expectedInlineStyle2 = {
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 9}]
        }],
        strikethrough: [{
          offsets: [{start: 8, end: 9}]
        }],
        bold: [{
          offsets: [{start: 0, end: 9}]
        }]
      };
      let expectedWord2 =
          new Content('𐐀Lorem 	 ', expectedInlineStyle2, getDefaultNodeStyle());
      let cuttedWord2 = content.cutWordAt(0);

      expect(cuttedWord2).toEqual(expectedWord2);
      expect(content.getText()).toEqual('dolor 𝌆sit amet. 	');

      let expectedInlineStyle3 = {
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 7}]
        }]
      };
      let expectedWord3 =
          new Content('amet. 	', expectedInlineStyle3, getDefaultNodeStyle());
      let cuttedWord3 = content.cutWordAt(2);

      expect(cuttedWord3).toEqual(expectedWord3);
      expect(content.getText()).toEqual('dolor 𝌆sit ');

      let expectedInlineStyle4 = {
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 5}]
        }],
        strikethrough: [{
          offsets: [{start: 0, end: 4}]
        }]
      };
      let expectedWord4 =
          new Content('𝌆sit ', expectedInlineStyle4, getDefaultNodeStyle());
      let cuttedWord4 = content.cutWordAt(-1);

      expect(cuttedWord4).toEqual(expectedWord4);
      expect(content.getText()).toEqual('dolor ');
    });

    it('should return null', () => {
      let utf16LineContent = '𐐀Lorem 	𝌆ipsum dolor 𝌆sit amet. 	';
      let content = new Content(utf16LineContent, {});
      let cuttedWord = content.cutWordAt(10, true);

      expect(cuttedWord).toBeNull();
      expect(content.getText()).toEqual(utf16LineContent);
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
            `<span style="font-family:'liberation sans', 'Adobe NotDef';font-size:18.666662000000002px;` +
                `font-weight:400;font-style:normal;background-color:#CCCCCC">` +
              `𐐀Lorem 𝌆i psum dolor𝌆sitamet. Lorem ipsum dolor sit amet, consectetur adipiscing elit.` +
            `</span>` +
          `</span>`;
      expect(content.toJSON()).toEqual(contentResult1.toJSON());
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
            `<span style="font-family:'liberation sans', 'Adobe NotDef';font-size:18.666662000000002px;` +
                `font-weight:400;font-style:normal;background-color:#CCCCCC;text-decoration:line-through;` +
                `text-decoration-thickness:7%">` +
              `𐐀Lorem 𝌆i psum dolor𝌆sitamet. Lorem ipsum dolor sit amet, consectetur adipiscing elit.` +
            `</span>` +
          `</span>`;
      expect(content.toJSON()).toEqual(contentResult2.toJSON());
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
            `<span style="font-family:'liberation sans', 'Adobe NotDef';font-size:18.666662000000002px;` +
                `font-weight:400;font-style:normal;background-color:#455E6B">` +
            `𐐀Lorem 𝌆i psum dolor𝌆sitamet. ` +
            `</span>` +
            `<span style="font-family:'liberation sans', 'Adobe NotDef';font-size:18.666662000000002px;` +
                `font-weight:400;font-style:normal">Lorem ipsum dolor sit amet, consectetur adipiscing elit.</span>` +
          `</span>`;
      expect(initialContent.toJSON()).toEqual(contentResult1.toJSON());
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
            `<span style="font-family:'liberation sans', 'Adobe NotDef';font-size:18.666662000000002px;` +
                `font-weight:400;font-style:normal;background-color:#455E6B;text-decoration:line-through;` +
                `text-decoration-thickness:7%">` +
              `𐐀Lorem 𝌆i psum dolor𝌆sitamet. ` +
            `</span>` +
            `<span style="font-family:'liberation sans', 'Adobe NotDef';font-size:18.666662000000002px;` +
                `font-weight:400;font-style:normal">` +
              `Lorem ipsum dolor sit amet, consectetur adipiscing elit.` +
            `</span>` +
          `</span>`;
      expect(initialContent.toJSON()).toEqual(contentResult2.toJSON());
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
            `<span style="font-family:'liberation sans', 'Adobe NotDef';font-size:18.666662000000002px;` +
                `font-weight:400;font-style:normal;background-color:#455E6B;text-decoration:line-through;` +
                `text-decoration-thickness:7%">𐐀Lorem </span>` +
            `<span style="font-family:'liberation serif', 'Adobe NotDef';font-size:18.666662000000002px;` +
                `font-weight:400;font-style:normal;background-color:#455E6B;text-decoration:line-through;` +
                `text-decoration-thickness:7%">𝌆i psum</span>` +
            `<span style="font-family:'liberation sans', 'Adobe NotDef';font-size:18.666662000000002px;` +
                `font-weight:400;font-style:normal;background-color:#455E6B;text-decoration:line-through;` +
                `text-decoration-thickness:7%"> dolor𝌆sitamet. </span>` +
            `<span style="font-family:'liberation sans', 'Adobe NotDef';font-size:18.666662000000002px;` +
                `font-weight:400;font-style:normal">Lorem ipsum dolor sit amet, consectetur adipiscing elit.</span>` +
          `</span>`;

      expect(initialContent.toJSON()).toEqual(contentResult3.toJSON());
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
            `<span style="font-family:'liberation sans', 'Adobe NotDef';font-size:18.666662000000002px;` +
                `font-weight:400;font-style:normal;background-color:#455E6B;text-decoration:line-through;` +
                `text-decoration-thickness:7%">𐐀Lorem </span>` +
            `<span style="font-family:'liberation serif', 'Adobe NotDef';font-size:18.666662000000002px;` +
                `font-weight:400;font-style:normal;background-color:#455E6B;text-decoration:line-through;` +
                `text-decoration-thickness:7%">𝌆i psum</span>` +
            `<span style="font-family:'liberation sans', 'Adobe NotDef';font-size:18.666662000000002px;` +
                `font-weight:400;font-style:normal;background-color:#455E6B;text-decoration:line-through;` +
                `text-decoration-thickness:7%"> dolor𝌆sitamet. </span>` +
            `<span style="font-family:'liberation sans', 'Adobe NotDef';font-size:18.666662000000002px;` +
                `font-weight:400;font-style:normal">Lorem ipsum dolor s</span>` +
            `<span style="font-family:'liberation sans', 'Adobe NotDef';font-size:18.666662000000002px;` +
                `font-weight:400;font-style:normal;text-decoration:line-through;text-decoration-thickness:7%">it ` +
                `amet, co</span>` +
            `<span style="font-family:'liberation sans', 'Adobe NotDef';font-size:18.666662000000002px;` +
                `font-weight:400;font-style:normal">nsectetur adipiscing elit.</span>` +
          `</span>`;
      expect(initialContent.toJSON()).toEqual(contentResult4.toJSON());
      expect(initialContent.getText()).toEqual(initialLineContent);
      expect(initialContent.toHtmlString()).toEqual(htmlResult4);
    });

    it('should not have several "font" styles for the same offset', () => {
      let text = '𐐀Lorem 	𝌆i psum dolor𝌆sitamet. 	';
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
      expect(content.toJSON()).toEqual(expectedContent.toJSON());
    });

    it('should replace one style configuration to other', () => {
      let text = '𐐀Lorem 	𝌆i psum dolor𝌆sitamet. 	';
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
      expect(content.toJSON()).toEqual(expectedContent.toJSON());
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

      expect(content.toJSON()).toEqual(expectedContent.toJSON());
      expect(spans.length).toEqual(4);
      expect(spans[0].style.justifyContent).toEqual('flex-start');
      expect(spans[2].style.backgroundColor).toEqual('rgb(204, 204, 204)');
      expect(spans[2].textContent).toEqual('elit');
    });

    it('should not apply text formatting due to incorrect offsets', () => {
      const text = '𐐀Lorem 	𝌆ipsum dolor 𝌆sit amet. 	';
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
      expect(content.toJSON()).toEqual(expectedContent.toJSON());

      content.addTextStyle(TextStyle.BACKGROUND_COLOR, {'color': '#CCCCCC'}, -100);
      expect(content.toJSON()).toEqual(expectedContent.toJSON());

      content.addTextStyle(TextStyle.BACKGROUND_COLOR, {'color': '#CCCCCC'}, 5, 3);
      expect(content.toJSON()).toEqual(expectedContent.toJSON());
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
      expect(content.toJSON()).toEqual(expectedContent.toJSON());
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

      expect(content.toJSON()).toEqual(expectedContent.toJSON());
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

      expect(content.toJSON()).toEqual(expectedContent.toJSON());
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
            `åå<span style="font-family:'liberation sans', 'Adobe NotDef';font-size:18.666662000000002px;` +
                `font-weight:700;font-style:normal">ßß</span>` +
            `∂∂<span style="font-family:'liberation sans', 'Adobe NotDef';font-size:18.666662000000002px;` +
                `font-weight:700;font-style:normal">ƒƒ</span>` +
            `©©˙˙<span style="font-family:'liberation sans', 'Adobe NotDef';font-size:18.666662000000002px;` +
                `font-weight:700;font-style:normal;text-decoration:line-through;text-decoration-thickness:7%">` +
                `∆∆</span>` +
            `.<span style="text-decoration:line-through;text-decoration-thickness:7%">˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ</span>` +
            `"<span style="background-color:#3C3C3C">i psum dolor𝌆sitamet. Lo</span>` +
            `<span style="background-color:#3C3C3C;font-family:'liberation sans', 'Adobe NotDef';` +
                `font-size:18.666662000000002px;font-weight:400;font-style:normal">rem i</span>` +
            `<span style="background-color:#3C3C3C">psum dolor sit amet, consectetur adipiscing elit.</span>` +
          `</span>`;

      content.insertContentAt(contentToInsert, 26);

      expect(content.getText()).toEqual(resultTextContent);
      expect(content.getTextStyles()).toEqual(expectedContentStyles);
      expect(content.toHtmlString()).toEqual(resultMarkup);
    });
  });

  describe('test .cut(...) method', () => {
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

      expect(cuttedContent.toJSON()).toEqual(expectedCuttedContent.toJSON());
      expect(content.getText()).toEqual('');
      expect(content.toJSON()).toEqual(expectedContent.toJSON());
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

      expect(cuttedContent.toJSON()).toEqual(expectedCuttedContent.toJSON());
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
            `<span style="font-family:'liberation sans', 'Adobe NotDef';font-size:18.666662000000002px;` +
                `font-weight:400;font-style:normal;background-color:#3C3C3C">𐐀Lorem 𝌆ip</span>` +
            `<span style="font-family:'liberation sans', 'Adobe NotDef';font-size:18.666662000000002px;` +
                `font-weight:400;font-style:normal;background-color:#3C3C3C;text-decoration:line-through;` +
                `text-decoration-thickness:7%">sum dol</span>` +
          `</span>`;
      let expectedCodePoints = [66560, 76, 111, 114, 101, 109, 32, 119558, 105, 112, 115, 117, 109, 32, 100, 111, 108];

      expect(cuttedContent.toJSON()).toEqual(expectedCuttedContent.toJSON());
      expect(cuttedContent.getTextCodePoints()).toEqual(cuttedCodePoints);
      expect(content.toJSON()).toEqual(expectedContent.toJSON());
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
            `<span style="font-family:'Liberation Sans', 'Adobe NotDef';font-size:18.666662000000002px;` +
                `font-weight:400;font-style:normal;background-color:#3C3C3C">𐐀Lorem </span>` +
            `<span style="font-family:'Liberation Sans', 'Adobe NotDef';font-size:18.666662000000002px;` +
                `font-weight:400;font-style:normal;background-color:#3C3C3C;text-decoration:line-through;` +
                `text-decoration-thickness:7%">or 𝌆sit </span>` +
            `<span style="font-family:'Liberation Sans', 'Adobe NotDef';font-size:18.666662000000002px;` +
                `font-weight:400;font-style:normal;background-color:#3C3C3C">amet.</span>` +
          `</span>`;

      expect(cuttedContent.toJSON()).toEqual(expectedCuttedContent.toJSON());
      expect(cuttedContent.getTextCodePoints()).toEqual(cuttedCodePoints);
      expect(content.toJSON()).toEqual(expectedContent.toJSON());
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
            `<span style="font-family:'Liberation Sans', 'Adobe NotDef';font-size:18.666662000000002px;` +
                `font-weight:400;font-style:normal;background-color:#3C3C3C">𐐀Lorem 𝌆ipamet.</span>` +
          `</span>`;

      expect(cuttedContent.toJSON()).toEqual(expectedCuttedContent.toJSON());
      expect(content.toJSON()).toEqual(expectedResult.toJSON());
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

      expect(cuttedContent.toJSON()).toEqual(expectedCuttedContent.toJSON());
      expect(content.toJSON()).toEqual(expectedContent.toJSON());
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
      expect(cuttedContent.toJSON()).toEqual(expectedCuttedContent.toJSON());
      expect(content.toJSON()).toEqual(expectedContentResult.toJSON());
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

      expect(content.toJSON()).toEqual(resultContent.toJSON());
      expect(cuttedContent.toJSON()).toEqual(cuttedContentResult.toJSON());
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

      expect(cuttedTextResult.toJSON()).toEqual(expectedCuttedContent.toJSON());
      expect(content.toJSON()).toEqual(expectedContent.toJSON());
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

      expect(content.toJSON()).toEqual(expectedContent.toJSON());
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

      expect(content.toJSON()).toEqual(expectedContent.toJSON());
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

      expect(content.toJSON()).toEqual(expectedContent.toJSON());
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

      expect(content.toJSON()).toEqual(resultContent.toJSON());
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

      expect(content.toJSON()).toEqual(expectedContent.toJSON());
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

      expect(content.toJSON()).toEqual(expectedContent.toJSON());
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
      expect(initialContent.toJSON()).toEqual(expectedContent1.toJSON());
      expect(initialContent.getText()).toEqual(expectedTextContent1);
      expect(initialContent.getTextCodePoints()).toEqual(expectedCodePoints1);

      initialContent.removeAt(7, 8);
      expect(initialContent.toJSON()).toEqual(expectedContent2.toJSON());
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
          expect(content.toJSON()).toEqual(expectedContent.toJSON());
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
      const expectedModel = new NodeContentModel();
      expectedModel.text = 'Lorem 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆∆.˚'
          + 'ibus mi. Nulla ut 𐐀Lorem +𝌆i psum dolor𝌆sitamet. +Lorem ipsum do'
          + 'lor orci posuere, tincidunt dolor in, rutrum sapien. Maecenas '
          + 'augue mi, auctor 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumm '
          + 'vitae varius nisl.'
      expectedModel.styles = {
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
      };
      expectedModel.nodeStyles = {};

      content.removeAt(45, 100);

      expect(content.toModel()).toEqual(expectedModel);
    });
  });

  describe('test .getContentAt(...) method', () => {
    it('should return content for specific offsets', () => {
      let lineContentText = '𐐀Lorem 	𝌆i psum dolor𝌆sitamet. 	Lorem ipsum ' +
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
          '𝌆i psum dolor𝌆sitamet. 	Lor',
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
      expect(contentInOffset.toJSON()).toEqual(expectedContent1.toJSON());

      let expectedContent2 = new Content('𐐀',
          {
            backgroundColor: [{
              color: '#CCCCCC',
              offsets: [{start: 0, end: 1}]
            }]
          }
      );
      contentInOffset = content.getContentAt(0, 1);
      expect(contentInOffset.toJSON()).toEqual(expectedContent2.toJSON());

      let expectedContent3 = new Content('', {});
      contentInOffset = content.getContentAt(10, 10);
      expect(contentInOffset.toJSON()).toEqual(expectedContent3.toJSON());

      contentInOffset = content.getContentAt(80, 85);
      let expectedContent4 = new Content('ng el', {});
      expect(contentInOffset.toJSON()).toEqual(expectedContent4.toJSON());

      contentInOffset = content.getContentAt(30);
      let expectedContent5 = new Content(' 	Lorem ipsum '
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
      expect(contentInOffset.toJSON()).toEqual(expectedContent5.toJSON());

      contentInOffset = content.getContentAt(30, -6);
      let expectedContent6 = new Content(' 	Lorem ipsum '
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
      expect(contentInOffset.toJSON()).toEqual(expectedContent6.toJSON());
    });

    it('should return content for specific negative offsets', () => {
      let lineContentText = '𐐀Lorem 	𝌆i psum dolor𝌆sitamet. 	Lorem ipsum ' +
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
          '𝌆i psum dolor𝌆sitamet. 	Lor',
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
      expect(contentInOffset.toJSON()).toEqual(expectedContent.toJSON());
    });
  });

  describe('test .getWordsWidthsMap(...) method', () => {
    it('should return array with width information for each word', () => {
      let lineContentText = '𐐀Lorem 	𝌆i psum dolor𝌆sitamet. 	';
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

      let lastWordInfo = wordsWidthsMap[wordsWidthsMap.length - 1];
      expect(lastWordInfo.charsMap[lastWordInfo.charsMap.length - 1]).toEqual(
          expect.any(Number));
    });

    it('should return array with width information for each word using '
     + 'custom separator', () => {
      const lineContentText = '𐐀Lorem 	𝌆i psum dolor𝌆sitamet. 	/./.';
      const content =
          new Content(lineContentText, {
            font: [{
              variation: 'liberation sans:n4',
              size: '14',
              offsets: [{start: 0, end: 36}]
            }]
          });
      const separator =
          /(\s+|[!"#%()*+,./:;<=>?@\[\]^`{|}~‚„…ˆ‹‘’“”•–—˜›¦§¨«¬¯±´¶·»])/;
      const wordsWidthsMap = content.getWordsWidthsMap(separator);
      const lastWordInfo = wordsWidthsMap[wordsWidthsMap.length - 1];

      expect(wordsWidthsMap.length).toEqual(13);
      expect(lastWordInfo.charsMap[lastWordInfo.charsMap.length - 1]).toBeTypeOf('number');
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
      const nodeStyles = {textAlign: 'justify'};
      const content = new Content(text, textStyles, nodeStyles);
      content.setJustifyOffset(10);
      const dom = convertStringToDom(content.toHtmlString(true));
      const contentChildren = dom.children[0].children[0].children;
      const spaceExtenderStyles = contentChildren[0].style.cssText;
      const expectedStyles = 'width: 0.714286px;';

      expect(contentChildren.length).toEqual(14);
      expect(spaceExtenderStyles).toEqual(expectedStyles);
    });
  });

  describe('test .fragmentText(...) method', () => {
    it('should split text into fragments by max width', () => {
      const text = 'Lorem0𐐀Lorem0𝌆ipsum0dolor0𝌆sit0amet.0𐐀Lorem0𝌆ipsum0elit.0'
          + 'Duis0sem0ƒ∂𐐀Lorem0𝌆ipsum0µ≤0ååßß0∂∂ƒƒ©©˙˙∆?∆.˚ibus0mi.0Nulla0ut0𐐀'
          + 'Lorem00𝌆i0psum0dolor𝌆sitamet.00Lorem0ipsum0dolor0orci0posuere,0t'
          + 'incidunt0dolor0in,0rutrum0sapien. Maecenas augue mi, auctor 𐐀Lore'
          + 'm 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumm vitae varius nisl. Duis'
          + '	feugiat quis nisl ac tristique. Nunc a luctus lectus. 𐐀Loremd𝌆ip'
          + 'sumddolord𝌆sitdamet.g𐐀Lorem_𝌆ipsumtor.rDonecgtellusgaugue,aeleife'
          + 'ndgnecsdiambeget,zporttitorxauctorafelis.sPhasellusdsitgametspurus'
          + 'gegetgmetusaegestasfmolestie.gAliquamavitaeaturpishultricies,acong'
          + 'uegorciaat,sconvallisaante.Lorem 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀'
          + 'Lorem 𝌆ipsum elit. Duis sem ƒ∂𐐀Lorem 𝌆ipsum µ≤ ååßß ∂∂ƒƒ©©˙˙∆?∆.˚'
          + 'ibus mi. Nulla ut 𐐀Lorem 	𝌆i psum dolor𝌆sitamet. 	Lorem ipsum d'
          + 'olor orci posuere, tincidunt dolor in, rutrum sapien. Maecenas aug'
          + 'ue mi, auctor 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumm vitae'
          + ' varius nisl. Duis	feugiat quis nisl ac tristique. Nunc a luctus '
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
      const reducer = (acc, curr) => curr.width;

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

  describe('test .getOffsetByXAxis(...) method', () => {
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
      let offsetFor1000ByXAxis = content.getOffsetByX(1000);
      let offsetFor100ByXAxis = content.getOffsetByX(100);

      expect(offsetFor1000ByXAxis).toEqual(30);
      expect(offsetFor100ByXAxis).toBeLessThan(30);
      expect(offsetFor100ByXAxis).toBeGreaterThan(0);
    });

    it('should return 0 if no content', () => {
      let content = new Content('', {});
      let offsetByXAxis = content.getOffsetByX(1000);

      expect(offsetByXAxis).toEqual(0);
    });

    it('should throw an exception', () => {
      let text = '𝌆sit amet. 𐐀Lorem 𝌆ipsum elit.';
      let content = new Content(text, {});
      expect(() => {
        content.getOffsetByX(1000);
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
