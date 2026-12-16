// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Specs for src/content/leaf_node.js. Nodes render through
 * LeafNodeWrapper from spec/fixtures.
 */
import {Content} from '../../src/content/content.ts';
import {DIRECTIONS, GRANULARITY} from '../../src/base.ts';
import {LeafNode} from '../../src/content/leaf_node.js';
import {LineRange} from '../../src/range/line_range.ts';
import {Line} from '../../src/content/line.js';
import {NodeRange} from '../../src/range/node_range.ts';
import {NodeStyle} from '../../src/style/node/node_style.ts';
import {Node} from '../../src/content/node.js';
import {RangeOffset} from '../../src/range/range_offset.ts';
import {SelectionOverlay} from '../../src/selection/selection_overlay.ts';
import {TextAlign} from '../../src/typedefs.ts';
import {TextStyle} from '../../src/style/text/text_style.ts';
import {LeafNodeWrapper} from '../fixtures/leaf_node_wrapper.js';
import {createElement, removeNode} from '../../src/utils/dom.ts';
import {setStyle} from '../../src/utils/style.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {platform} from '../../src/utils/user_agent.ts';
import {Rect} from '../../src/utils/math.ts';
import {convertStringToDom, expectFontSize} from '../helpers.js';


describe('LeafNode', () => {
  const fakeParentElement = createElement('div');

  beforeAll(() => {
    let documentDefaultStylesheets = {'width': '1000px'};
    setStyle(fakeParentElement, documentDefaultStylesheets);
    document.body.appendChild(fakeParentElement);
  });

  beforeEach(() => {
    vi.spyOn(LeafNode.prototype, 'getNodeType').mockReturnValue('FakeLeafNode');
  });

  afterAll(() => {
    removeNode(fakeParentElement);
  });

  it('should create a LeafNode instance', () => {
    let content = new Content('', {});
    let leafNode = new LeafNodeWrapper(content);
    leafNode.render(fakeParentElement);
    let leafNodeEl = document.querySelector('.' + LeafNode.CSS_CLASS);
    let expectedNodeClassName = Node.CSS_CLASS + ' ' + LeafNode.CSS_CLASS;

    expect(leafNodeEl).toEqual(expect.any(Element));
    expect(leafNodeEl.className).toEqual(expectedNodeClassName);

    dispose(leafNode);
  });

  it('should initialize leaf node with content', () => {
    const lineText = '𐐀Lorem 𝌆iPsum DOLOR 𝌆sit amet.';
    const styles = {
      backgroundColor: [{
        color: '#3C3C3C',
        offsets: [{start: 0, end: 10}]
      }],
      font: [{
        'variation': 'liberation sans:n4',
        'size': '14',
        offsets: [{start: 0, end: 30}]
      }]
    };
    const content = new Content(lineText, styles);
    const leafNode = new LeafNodeWrapper(content);
    leafNode.render(fakeParentElement);

    expect(leafNode.getElement().textContent).toEqual(lineText);
    expect(leafNode.getElement().childNodes[0].className).toEqual(Line.CSS_CLASS);

    dispose(leafNode);
  });

  describe('test .getWidth(...) method', () => {
    it('should return component width', () => {
      let lineText = '𐐀Lorem 𝌆iPsum DOLOR 𝌆sit amet.';
      let styles = {
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 10}]
        }],
        font: [{
          'variation': 'liberation sans:n4',
          'size': '14',
          offsets: [{start: 0, end: 30}]
        }]
      };
      let content = new Content(lineText, styles);
      let leafNode = new LeafNodeWrapper(content);
      leafNode.render(fakeParentElement);

      expect(leafNode.getWidth()).toBeGreaterThan(0);

      dispose(leafNode);
    });
  });

  describe('test .insertContentAt(...) method', () => {
    it('should insert text in the middle of the node', () => {
      const textToInsert = '𐐀Lorem 𝌆';
      const text = '𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆∆.˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ'
          + '"i psum dolor𝌆sitamet. Lorem ipsum dolor sit amet, consectetur ad'
          + 'ipiscing elit.';
      const expectedText = '𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆∆.˚…¬eƒ∂ƒπ´'
          + '´˙ß∂©ƒ†ƒ"i psum dolor𝌆sitamet.𐐀Lorem 𝌆 Lorem ipsum dolor sit amet'
          + ', consectetur adipiscing elit.';
      const styles = {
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
            'variation': 'liberation sans:n4',
            'size': '14',
            'offsets': [
              {start: 0, end: 28},
              {start: 40, end: 137}
            ]
          },
          {
            'variation': 'liberation sans:n7',
            'size': '14',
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
      };
      const stylesToInsert = {
        font: [
          {
            'variation': 'liberation sans:n7',
            'size': '14',
            offsets: [
              {start: 0, end: 8}
            ]
          }
        ]
      };
      const content = new Content(text, styles);
      const contentToInsert = new Content(textToInsert, stylesToInsert);
      const leafNode = new LeafNodeWrapper(content);

      leafNode.render(fakeParentElement);
      leafNode.insertContentAt(contentToInsert, 80);

      const dom = convertStringToDom(leafNode.getContent().toHtmlString());
      const spans = dom.querySelectorAll('span');

      expect(leafNode.getContent().getText()).toEqual(expectedText);
      expect(spans.length).toEqual(13);
      expect(spans[11].style.fontFamily).toContain('liberation sans');
      expect(spans[11].style.fontWeight).toEqual('700');
      expect(spans[11].style.fontStyle).toEqual('normal');
      expectFontSize(spans[11], 14);

      dispose(leafNode);
    });

    it('should insert text in the end of the node', () => {
      const lineText = '𐐀Lorem 𝌆iPsum DOLOR 𝌆sit amet.';
      const textToInsert = '😀';
      const expectedText = lineText + textToInsert;
      const styles = {
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 10}]
        }],
        font: [{
          'variation': 'liberation sans:n4',
          'size': '14',
          offsets: [{start: 0, end: 30}]
        }]
      };
      const textToInsertStyles = {
        font: [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{start: 0, end: 1}]
        }]
      };
      const content = new Content(lineText, styles);
      const contentToInsert = new Content(textToInsert, textToInsertStyles);
      const leafNode = new LeafNodeWrapper(content);

      leafNode.render(fakeParentElement);

      expect(leafNode.getElement().textContent).toEqual(lineText);

      leafNode.insertContentAt(contentToInsert, 30);

      expect(leafNode.getContent().getText()).toEqual(expectedText);
      expect(leafNode.getElement().textContent).toEqual(expectedText);
      expect(leafNode.getChildCount()).toEqual(1);

      const dom = convertStringToDom(leafNode.getContent().toHtmlString());
      const spans = dom.querySelectorAll('span');

      expect(spans.length).toEqual(3);
      expect(spans[1].style.fontFamily).toContain('liberation sans');
      expect(spans[1].style.fontWeight).toEqual('400');
      expect(spans[1].style.fontStyle).toEqual('normal');
      expect(spans[1].style.backgroundColor).toEqual('rgb(60, 60, 60)');
      expect(spans[1].innerText).toEqual('𐐀Lorem 𝌆iP');
      expectFontSize(spans[1], 14);

      expect(spans[2].style.fontFamily).toContain('liberation sans');
      expect(spans[2].style.fontWeight).toEqual('400');
      expect(spans[2].style.fontStyle).toEqual('normal');
      expect(spans[2].innerText).toEqual('sum DOLOR 𝌆sit amet.😀');
      expectFontSize(spans[2], 14);

      dispose(leafNode);
    });

    it('should insert space to the start of the node', () => {
      const textToInsert= ' ';
      const lineText = '𐐀Lorem 𝌆iPsum DOLOR 𝌆sit amet.';
      const styles = {
        backgroundColor: [{
          color: '#3C3C3C',
          offsets: [{start: 0, end: 10}]
        }],
        font: [{
          'variation': 'liberation sans:n4',
          'size': '14',
          offsets: [{start: 0, end: 30}]
        }]
      };
      const textToInsertStyles = {
        font: [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{start: 0, end: 1}]
        }]
      };
      const content = new Content(lineText, styles);
      const contentToInsert = new Content(textToInsert, textToInsertStyles);
      const leafNode = new LeafNodeWrapper(content);

      leafNode.render(fakeParentElement);

      leafNode.insertContentAt(contentToInsert, 0);

      expect(leafNode.getContent().getText()).toEqual(textToInsert + lineText);

      dispose(leafNode);
    });
  });

  describe('test .appendText(...) method', () => {
    it('should append text', () => {
      const text = '𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆∆.˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ'
          + '"i psum dolor𝌆sitamet. Lorem ipsum dolor sit amet, consectetur ad'
          + 'ipiscing elit.';
      const textToAppend = 'Lorem ipsum dolor sit amet, consectetur adipiscing'
          + ' elit. Integer in urna pharetra, ultrices justo quis, molestie ma'
          + 'ssa. Maecenas faucibus nunc volutpat arcu porta, sit amet dictum '
          + 'augue convallis.';
      const expectedText = text + textToAppend;
      const styles = {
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
            'variation': 'liberation sans:n4',
            'size': '14',
            'offsets': [
              {start: 0, end: 28},
              {start: 40, end: 137}
            ]
          },
          {
            'variation': 'liberation sans:n7',
            'size': '14',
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
      };
      const stylesToInsert = {
        backgroundColor: [
          {
            color: '#3C3C3C',
            offsets: [
              {start: 0, end: 196}
            ]
          }
        ],
        font: [
          {
            variation: 'liberation sans:n4',
            size: '14',
            offsets: [
              {start: 0, end: 196}
            ]
          },
        ],
      };
      const expectedStyles = {
        backgroundColor: [
          {
            color: '#3C3C3C',
            offsets: [
              {start: 0, end: 8},
              {start: 59, end: 333}
            ]
          }
        ],
        font: [
          {
            'variation': 'liberation sans:n4',
            'size': '14',
            'offsets': [
              {start: 0, end: 28},
              {start: 40, end: 333}
            ]
          },
          {
            'variation': 'liberation sans:n7',
            'size': '14',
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
      };
      const expectedContent = new Content(expectedText, expectedStyles);
      const content = new Content(text, styles);
      const contentToInsert = new Content(textToAppend, stylesToInsert);
      const leafNode = new LeafNodeWrapper(content);

      leafNode.render(fakeParentElement);
      leafNode.appendText(contentToInsert);

      expect(leafNode.getContent().getText()).toEqual(expectedText);
      expect(leafNode.getContent().toJSON()).toEqual(expectedContent.toJSON());

      dispose(leafNode);
    });

    it('should add more lines', () => {
      const text = '𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆∆.˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ'
          + '"i psum dolor𝌆sitamet. Lorem ipsum dolor sit amet, consectetur ad'
          + 'ipiscing elit.';
      const textToAppend = 'Lorem ipsum dolor sit amet, consectetur adipiscing'
          + ' elit. Integer in urna pharetra, ultrices justo quis, molestie ma'
          + 'ssa. Maecenas faucibus nunc volutpat arcu porta, sit amet dictum '
          + 'augue convallis.';
      const styles = {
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
            'variation': 'liberation sans:n4',
            'size': '14',
            'offsets': [
              {start: 0, end: 28},
              {start: 40, end: 137}
            ]
          },
          {
            'variation': 'liberation sans:n7',
            'size': '14',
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
      };
      const stylesToInsert = {
        backgroundColor: [
          {
            color: '#3C3C3C',
            offsets: [
              {start: 0, end: 196}
            ]
          }
        ],
        font: [
          {
            variation: 'liberation sans:n4',
            size: '14',
            offsets: [
              {start: 0, end: 196}
            ]
          },
        ],
      };
      const content = new Content(text, styles);
      const contentToInsert = new Content(textToAppend, stylesToInsert);
      const leafNode = new LeafNodeWrapper(content);

      leafNode.render(fakeParentElement);

      const initialLinesCount = leafNode.getChildCount();

      leafNode.appendText(contentToInsert);

      expect(leafNode.getChildCount()).toBeGreaterThan(initialLinesCount);

      dispose(leafNode);
    });
  });

  describe('test .getOffsetInfo(...) method', () => {
    it('should return node offset information', () => {
      let text = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '
          + 'Integer in urna pharetra, ultrices justo quis, molestie massa. '
          + 'Maecenas faucibus nunc volutpat arcu porta, sit amet dictum '
          + 'augue convallis. Etiam et feugiat ante. Vestibulum ante ipsum '
          + 'primis in faucibus orci luctus et ultrices posuere cubilia '
          + 'Curae; Morbi consequat viverra neque, vel varius neque '
          + 'pharetra at. Fusce eu leo nunc. Cras aliquet eros ligula, id '
          + 'mattis velit eleifend eget.';
      let style = {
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
            'variation': 'liberation sans:n4',
            'size': '14',
            'offsets': [
              {start: 0, end: 444}
            ]
          }
        ]
      };

      let content = new Content(text, style);
      let leafNode = new LeafNodeWrapper(content);
      leafNode.render(fakeParentElement);

      let offsetInfo = leafNode.getOffsetInfo(222);
      expect(offsetInfo.getNodeOffset()).toEqual(222);
      expect(offsetInfo.getLineOffset()).toBeGreaterThan(0);
      expect(offsetInfo.getLineIndex()).toBeGreaterThan(0);
      expect(offsetInfo.getLine()).toEqual(expect.any(Line));

      dispose(leafNode);
    });

    it('should return offset of the beginning of the line', () => {
      let text = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '
          + 'Integer in urna pharetra, ultrices justo quis, molestie massa. '
          + 'Maecenas faucibus nunc volutpat arcu porta, sit amet dictum '
          + 'augue convallis. Etiam et feugiat ante. Vestibulum ante ipsum '
          + 'primis in faucibus orci luctus et ultrices posuere cubilia '
          + 'Curae; Morbi consequat viverra neque, vel varius neque '
          + 'pharetra at. Fusce eu leo nunc. Cras aliquet eros ligula, id '
          + 'mattis velit eleifend eget.';
      let style = {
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
            'variation': 'liberation sans:n4',
            'size': '14',
            'offsets': [
              {start: 0, end: 444}
            ]
          }
        ]
      };

      let content = new Content(text, style);
      let leafNode = new LeafNodeWrapper(content);
      leafNode.render(fakeParentElement);

      let firstLine = /** @type {!Line} */(leafNode.getChildAt(0));
      let firstLineLength = firstLine.getContent().getLength();
      let offsetInfo = leafNode.getOffsetInfo(firstLineLength);

      expect(offsetInfo.getLineIndex()).toEqual(1);
      expect(offsetInfo.getLineOffset()).toEqual(0);

      dispose(leafNode);
    });
  });

  describe('test .getLength() method', () => {
    it('should return node content length', () => {
      let text = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '
          + 'Integer in urna pharetra, ultrices justo quis, molestie massa. '
          + 'Maecenas faucibus nunc volutpat arcu porta, sit amet dictum augue '
          + 'convallis. Etiam et feugiat ante. Vestibulum ante ipsum primis in '
          + 'faucibus orci luctus et ultrices posuere cubilia Curae; Morbi '
          + 'consequat viverra neque, vel varius neque pharetra at. Fusce eu leo '
          + 'nunc. Cras aliquet eros ligula, id mattis velit eleifend eget.';
      let content = new Content(text,
          {
            font: [
              {
                'variation': 'liberation sans:n4',
                'size': '14',
                'offsets': [
                  {start: 0, end: 444}
                ]
              }
            ]
          });

      let leafNode = new LeafNodeWrapper(content);
      leafNode.render(fakeParentElement);

      expect(leafNode.getLength()).toEqual(444);

      dispose(leafNode);
    });
  });

  describe('test .removeAt(...) method', () => {
    it('should remove node content', () => {
      let text = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '
          + 'Integer in urna pharetra, ultrices justo quis, molestie massa. '
          + 'Maecenas faucibus nunc volutpat arcu porta, sit amet dictum augue '
          + 'convallis. Etiam et feugiat ante. Vestibulum ante ipsum primis in '
          + 'faucibus orci luctus et ultrices posuere cubilia Curae; Morbi '
          + 'consequat viverra neque, vel varius neque pharetra at. Fusce eu leo '
          + 'nunc. Cras aliquet eros ligula, id mattis velit eleifend eget.';
      let content = new Content(text,
          {
            font: [
              {
                'variation': 'liberation sans:n4',
                'size': '14',
                'offsets': [
                  {start: 0, end: 444}
                ]
              }
            ]
          });

      let leafNode = new LeafNodeWrapper(content);
      leafNode.render(fakeParentElement);

      let result1 = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '
          + 'Integer in urna pharetra, ultrices justo quis, molestie massa.  '
          + 'Morbi consequat viverra neque, vel varius neque pharetra at. '
          + 'Fusce eu leo nunc. Cras aliquet eros ligula, id mattis velit '
          + 'eleifend eget.';
      let initialLinesCount = leafNode.getChildCount();
      leafNode.removeAt(120, 307);

      expect(leafNode.getContent().getText()).toEqual(result1);
      expect(leafNode.getChildCount()).toBeLessThan(initialLinesCount);

      leafNode.removeAt(0);
      expect(leafNode.getElement().textContent).toEqual('\u200B');

      dispose(leafNode);
    });

    it('should remove node content with utf-8 symbols', () => {
      let text = 'Lorem 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsum elit. ' +
          'Duis sem ƒ∂𐐀Lorem 𝌆ipsum µ≤ ååßß ∂∂ƒƒ©©˙˙∆?∆.˚ibus mi. Nulla ' +
          'ut 𐐀Lorem +𝌆i psum dolor𝌆sitamet. +Lorem ipsum dolor orci ' +
          'posuere, tincidunt dolor in, rutrum sapien. Maecenas augue mi, ' +
          'auctor 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumm vitae ' +
          'varius nisl. Duis+feugiat quis nisl ac tristique. Nunc a luct' +
          'us lectus. 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumtor. ' +
          'Donec tellus augue, eleifend nec diam eget, porttitor auctor f' +
          'elis. Phasellus sit amet purus eget metus egestas molestie. Al' +
          'iquam vitae დოკუმენტური ფილმი მიშა e orci at, convallis ante.L' +
          'orem 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsum elit. Duis' +
          ' sem ƒ∂𐐀Lorem 𝌆ipsum µ≤ ååßß ∂∂ƒƒ©©˙˙∆?∆.˚ibus mi. Nulla ut 𐐀' +
          'Lorem +𝌆i psum dolor𝌆sitamet. +Lorem ipsum dolor orci posue' +
          're, tincidunt dolor in, rutrum sapien. Maecenas augue mi, auct' +
          'or 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumm vitae variu' +
          's nisl. Duis+feugiat quis nisl ac tristique. Nunc a luctus le' +
          'ctus. 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumtor. Donec' +
          ' tellus augue, eleifend nec diam eget, porttitor auctor felis.' +
          ' Phasellus sit amet purus eget metus egestas molestie. Aliquam' +
          ' vitae turpis ultricies, congue orci at, convallis ante.';
      let styles = {
        backgroundColor: [
          {
            color: '#F4CCCC',
            offsets: [
              { start: 28, end: 56 },
              { start: 632, end: 660 }
            ]
          }
        ],
        strikethrough: [
          {
            offsets: [
              { start: 610, end: 615 },
              { start: 6, end: 11 },
              { start: 40, end: 75 },
              { start: 644, end: 679 }
            ]
          }
        ],
        font: [
          {
            variation: 'Liberation Sans:n9',
            size: '11',
            offsets: [
              { start: 0, end: 150 }
            ]
          },
          {
            variation: 'Liberation Sans:i4',
            size: '11',
            offsets: [
              { start: 604, end: 754 }
            ]
          },
          {
            variation: 'Roboto:n3',
            size: '13',
            offsets: [
              { start: 150, end: 250 },
              { start: 754, end: 854 },
              { start: 1207, end: 1208 }
            ]
          },
          {
            variation: 'Liberation Serif:i7',
            size: '23',
            offsets: [
              { start: 250, end: 604 }
            ]
          },
          {
            variation: 'Liberation Serif:i4',
            size: '20',
            offsets: [
              { start: 854, end: 1207 }
            ]
          }
        ]
      };
      let expectedText = 'Lorem 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem ' +
          '𝌆ipsum elit. Duis sem ƒ∂𐐀Lorem 𝌆ipsum µ≤ ååßß ∂∂ƒƒ©©˙˙∆?∆.˚ibus' +
          ' mi. Nulla ut 𐐀Lorem +𝌆i psum dolor𝌆sitamet. +Lorem ipsum ' +
          'dolor orci posuere, tincidunt dolor in, rutrum sapien. Maecenas ' +
          'augue mi, auctor 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumm' +
          ' vitae varius nisl. Duis+feugiat quis nisl ac tristique. Nunc ' +
          'a luctus lectus. 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumt' +
          'or. Donec tellus augue, eleifend nec diam eget, porttitor auctor f' +
          'elis. Phasellus sit amet purus eget metus egestas molestie. Al' +
          'iquam vitae  ფილმი მიშა e orci at, convallis ante.L' +
          'orem 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsum elit. Duis' +
          ' sem ƒ∂𐐀Lorem 𝌆ipsum µ≤ ååßß ∂∂ƒƒ©©˙˙∆?∆.˚ibus mi. Nulla ut 𐐀' +
          'Lorem +𝌆i psum dolor𝌆sitamet. +Lorem ipsum dolor orci posue' +
          're, tincidunt dolor in, rutrum sapien. Maecenas augue mi, auct' +
          'or 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumm vitae variu' +
          's nisl. Duis+feugiat quis nisl ac tristique. Nunc a luctus le' +
          'ctus. 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumtor. Donec' +
          ' tellus augue, eleifend nec diam eget, porttitor auctor felis.' +
          ' Phasellus sit amet purus eget metus egestas molestie. Aliquam' +
          ' vitae turpis ultricies, congue orci at, convallis ante.';
      let content = new Content(text, styles);
      let leafNode = new LeafNodeWrapper(content);

      leafNode.render(fakeParentElement);

      leafNode.removeAt(555, 566);

      expect(leafNode.getContent().getText()).toEqual(expectedText);

      let linesCountsBefore = leafNode.getChildCount();
      leafNode.removeAt(100, 600);
      let linesCountsAfter = leafNode.getChildCount();
      expect(linesCountsBefore).toBeGreaterThan(linesCountsAfter);

      dispose(leafNode);
    });
  });

  describe('test .getContent(...) method', () => {
    it('should return node content', () => {
      const text = '𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆∆.˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"'
          + 'i psum dolor𝌆sitamet. Lorem ipsum dolor sit amet, consectetur '
          + 'adipiscing elit.';
      const content = new Content(text, {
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
            'variation': 'liberation sans:n4',
            'size': '14',
            'offsets': [
              {start: 0, end: 28},
              {start: 40, end: 137}
            ]
          },
          {
            'variation': 'liberation sans:n7',
            'size': '14',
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
      const leafNode = new LeafNodeWrapper(content);

      leafNode.render(fakeParentElement);

      expect(leafNode.getContent().getText()).toEqual(text);
      expect(leafNode.getChildCount()).toBeGreaterThan(1);
      expect(leafNode.getContent().toJSON()).toEqual(content.toJSON());

      dispose(leafNode);
    });
  });

  describe('test .getContentAt(...) method', () => {
    it('should extract part of the node content', () => {
      const text = '𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆∆.˚…¬eƒ∂ƒπ´´˙ß∂©ƒ'
          + '†ƒ"i psum dolor𝌆sitamet. Lorem ipsum dolor sit amet, consectetur'
          + ' adipiscing elit.';
      const content = new Content(text, {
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
                'variation': 'liberation sans:n4',
                'size': '14',
                'offsets': [
                  {start: 0, end: 28},
                  {start: 40, end: 137}
                ]
              },
              {
                'variation': 'liberation sans:n7',
                'size': '14',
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
      const expectedText = '𝌆ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆∆';
      const expectedStyles = {
        font: [
          {
            'variation': 'liberation sans:n4',
            'size': '14',
            'offsets': [
              {start: 0, end: 10}
            ]
          },
          {
            'variation': 'liberation sans:n7',
            'size': '14',
            offsets: [
              {start: 10, end: 22}
            ]
          }
        ],
        strikethrough: [
          {
            offsets: [
              {start: 0, end: 8},
              {start: 20, end: 22}
            ]
          }
        ]
      };
      const expectedContent = new Content(expectedText, expectedStyles);
      const leafNode = new LeafNodeWrapper(content);

      leafNode.render(fakeParentElement);

      expect(leafNode.getContentAt(18, 40).toJSON()).toEqual(
          expectedContent.toJSON());

      dispose(leafNode);
    });
  });

  describe('test .cut(...) method', () => {
    it.each([
      [4, '', 'abc'],
      [-1, 'c', 'ab'],
    ])('keeps the rendered text in sync after cutting from offset %i', (start, cut, remaining) => {
      const content = new Content('abc', {
        font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: 3}]}],
      });
      const leafNode = new LeafNodeWrapper(content);
      leafNode.render(fakeParentElement);

      try {
        expect(leafNode.cut(start).getText()).toBe(cut);
        expect(content.getText()).toBe(remaining);
        expect(leafNode.getElement().textContent).toBe(remaining);
      } finally {
        dispose(leafNode);
      }
    });

    it('should cut content', () => {
      const text = '𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆∆.˚' +
          '…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"i psum dolor𝌆sitamet. Lorem ipsum dolor sit ' +
          'amet, consectetur adipiscing elit.';
      const content = new Content(text, {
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
                'variation': 'liberation sans:n4',
                'size': '14',
                'offsets': [
                  {start: 0, end: 28},
                  {start: 40, end: 137}
                ]
              },
              {
                'variation': 'liberation sans:n7',
                'size': '14',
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
      const cuttedText = '𝌆ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆∆';
      const cuttedStyles = {
        font: [
          {
            'variation': 'liberation sans:n4',
            'size': '14',
            'offsets': [
              {start: 0, end: 10}
            ]
          },
          {
            'variation': 'liberation sans:n7',
            'size': '14',
            offsets: [
              {start: 10, end: 22}
            ]
          }
        ],
        strikethrough: [
          {
            offsets: [
              {start: 0, end: 8},
              {start: 20, end: 22}
            ]
          }
        ]
      };
      const cuttedContent = new Content(cuttedText, cuttedStyles);
      const expectedTextResult = '𐐀Lorem 𝌆"ƒ∂𐐀Lorem .˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"i psum '
          + 'dolor𝌆sitamet. Lorem ipsum dolor sit amet, consectetur adipiscing '
          + 'elit.';
      const leafNode = new LeafNodeWrapper(content);

      leafNode.render(fakeParentElement);

      const result = leafNode.cut(18, 40);
      expect(result.toJSON()).toEqual(cuttedContent.toJSON());
      expect(leafNode.getContent().getText()).toEqual(expectedTextResult);

      dispose(leafNode);
    });
  });

  describe('test .select(...) method', () => {
    it('should select first char of the first line', () => {
      let text = '𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆∆.˚' +
          '…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"i psum dolor𝌆sitamet. Lorem ipsum dolor sit ' +
          'amet, consectetur adipiscing elit. 𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤å' +
          'åßß∂∂ƒƒ©©˙˙∆∆.˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"i psum dolor𝌆sitamet. Lorem ipsum' +
          ' dolor sit amet, consectetur adipiscing elit.';
      let content =
          new Content(text, {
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
                'variation': 'liberation sans:n4',
                'size': '14',
                'offsets': [
                  {start: 0, end: 28},
                  {start: 40, end: 275}
                ]
              },
              {
                'variation': 'liberation sans:n7',
                'size': '14',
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

      let leafNode = new LeafNodeWrapper(content);
      leafNode.render(fakeParentElement);

      leafNode.select(0, 1);
      let expectedContentWidth = leafNode.getContent().getOffsetWidth(0, 1);
      let selectionOverlays =
          leafNode.getElement().getElementsByClassName(SelectionOverlay.CSS_CLASS);

      let domSelectionOverlayWidth = 0;
      for (let i = 0; i < selectionOverlays.length; i++) {
        domSelectionOverlayWidth += selectionOverlays[i].offsetWidth;
      }
      expect(domSelectionOverlayWidth).toBeCloseTo(expectedContentWidth, 0);

      let firstLine = /** @type {!Line} */(leafNode.getChildAt(0));
      let expectedLineSelectionRange = new LineRange(0, 1);
      expect(firstLine.getSelectionRange()).toEqual(expectedLineSelectionRange);

      expect(leafNode.getSelectionRange()).toEqual(expect.any(NodeRange));
      leafNode.unselect();
      expect(leafNode.getSelectionRange()).toBeNull();

      dispose(leafNode);
    });

    it('should select whole node', () => {
      let text = '𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆∆.˚' +
          '…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"i psum dolor𝌆sitamet. Lorem ipsum dolor sit ' +
          'amet, consectetur adipiscing elit. 𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤å' +
          'åßß∂∂ƒƒ©©˙˙∆∆.˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"i psum dolor𝌆sitamet. Lorem ipsum' +
          ' dolor sit amet, consectetur adipiscing elit.';
      let content =
          new Content(text, {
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
                'variation': 'liberation sans:n4',
                'size': '14',
                'offsets': [
                  {start: 0, end: 28},
                  {start: 40, end: 275}
                ]
              },
              {
                'variation': 'liberation sans:n7',
                'size': '14',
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

      let leafNode = new LeafNodeWrapper(content);
      leafNode.render(fakeParentElement);

      leafNode.select();
      let expectedContentWidth = leafNode.getContent().getOffsetWidth(0);
      let selectionOverlays =
          leafNode.getElement()
              .getElementsByClassName(SelectionOverlay.CSS_CLASS);

      let domSelectionOverlayWidth = 0;
      for (let i = 0; i < selectionOverlays.length; i++) {
        domSelectionOverlayWidth += selectionOverlays[i].offsetWidth;
      }
      expect(domSelectionOverlayWidth).toBeGreaterThan(
          expectedContentWidth - 5);

      expect(leafNode.getSelectionRange()).toEqual(expect.any(NodeRange));
      leafNode.unselect();
      expect(leafNode.getSelectionRange()).toBeNull();

      dispose(leafNode);
    });

    it('should select several lines', () => {
      let text = '𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆∆.˚' +
          '…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"i psum dolor𝌆sitamet. Lorem ipsum dolor sit ' +
          'amet, consectetur adipiscing elit. 𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤å' +
          'åßß∂∂ƒƒ©©˙˙∆∆.˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"i psum dolor𝌆sitamet. Lorem ipsum' +
          ' dolor sit amet, consectetur adipiscing elit.';
      let content =
          new Content(text, {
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
                'variation': 'liberation sans:n4',
                'size': '14',
                'offsets': [
                  {start: 0, end: 28},
                  {start: 40, end: 275}
                ]
              },
              {
                'variation': 'liberation sans:n7',
                'size': '14',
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

      let leafNode = new LeafNodeWrapper(content);
      leafNode.render(fakeParentElement);

      leafNode.select(50, 170);
      let expectedContentWidth = leafNode.getContent().getOffsetWidth(50, 170);
      let selectionOverlays =
          leafNode.getElement().getElementsByClassName(SelectionOverlay.CSS_CLASS);

      let domSelectionOverlayWidth = 0;
      for (let i = 0; i < selectionOverlays.length; i++) {
        domSelectionOverlayWidth += selectionOverlays[i].offsetWidth;
      }

      expect(domSelectionOverlayWidth).toBeGreaterThan(expectedContentWidth - 5);
      expect(selectionOverlays.length).toBeGreaterThan(1);

      expect(leafNode.getSelectionRange()).toEqual(expect.any(NodeRange));
      leafNode.unselect();
      expect(leafNode.getSelectionRange()).toBeNull();

      dispose(leafNode);
    });

    it('should not select line', () => {
      let text = '𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤åå';
      let content =
          new Content(text, {
            backgroundColor: [
              {
                color: '#3C3C3C',
                offsets: [
                  {start: 0, end: 28}
                ]
              }
            ],
            font: [
              {
                'variation': 'liberation sans:n4',
                'size': '14',
                'offsets': [
                  {start: 0, end: 28}
                ]
              }
            ]
          });

      let leafNode = new LeafNodeWrapper(content);
      leafNode.render(fakeParentElement);

      leafNode.select(0, 0);

      let selectionOverlays =
          leafNode.getElement().getElementsByClassName(SelectionOverlay.CSS_CLASS);

      let domSelectionOverlayWidth = 0;
      for (let i = 0; i < selectionOverlays.length; i++) {
        domSelectionOverlayWidth += selectionOverlays[i].offsetWidth;
      }

      expect(domSelectionOverlayWidth).toEqual(0);
      dispose(leafNode);
    });
  });

  describe('test .getRangeOffsetFromPoint(...) method', () => {
    it('should return 0 offset for first line', () => {
      let text = '𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆∆.˚' +
          '…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"i psum dolor𝌆sitamet. Lorem ipsum dolor sit ' +
          'amet, consectetur adipiscing elit. 𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤å' +
          'åßß∂∂ƒƒ©©˙˙∆∆.˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"i psum dolor𝌆sitamet. Lorem ipsum' +
          ' dolor sit amet, consectetur adipiscing elit. 𐐀Lorem 𝌆"ƒ∂𐐀Lorem ' +
          '𝌆ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆∆.˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"i psum dolor𝌆sitamet. ' +
          'Lorem ipsum dolor sit amet, consectetur adipiscing elit. 𐐀Lorem ' +
          '𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆∆.˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"i psum ' +
          'dolor𝌆sitamet. Lorem ipsum dolor sit amet, consectetur ' +
          'adipiscing elit.';
      let content =
          new Content(text, {
            font: [
              {
                'variation': 'liberation sans:n4',
                'size': '22',
                'offsets': [
                  {start: 0, end: 551}
                ]
              }
            ]
          });
      let leafNode = new LeafNodeWrapper(content);
      leafNode.render(fakeParentElement);
      let rangeOffset = leafNode.getRangeOffsetFromPoint(0, 0);

      expect(leafNode.getChildCount()).toBeGreaterThan(1);
      expect(rangeOffset.getNodeOffsetInfo().getLineIndex()).toEqual(0);
      expect(rangeOffset.getNodeOffsetInfo().getLine()).toEqual(leafNode.getChildAt(0));
      expect(rangeOffset.getNodeOffsetInfo().getNodeOffset()).toEqual(0);
      expect(rangeOffset.getNodeOffsetInfo().getLineOffset()).toEqual(0);

      dispose(leafNode);
    });

    it('should return last offset of first line', () => {
      let text = '𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆∆.˚' +
          '…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"i psum dolor𝌆sitamet. Lorem ipsum dolor sit ' +
          'amet, consectetur adipiscing elit. 𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤å' +
          'åßß∂∂ƒƒ©©˙˙∆∆.˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"i psum dolor𝌆sitamet. Lorem ipsum' +
          ' dolor sit amet, consectetur adipiscing elit. 𐐀Lorem 𝌆"ƒ∂𐐀Lorem ' +
          '𝌆ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆∆.˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"i psum dolor𝌆sitamet. ' +
          'Lorem ipsum dolor sit amet, consectetur adipiscing elit. 𐐀Lorem ' +
          '𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆∆.˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"i psum ' +
          'dolor𝌆sitamet. Lorem ipsum dolor sit amet, consectetur ' +
          'adipiscing elit.';
      let content =
          new Content(text, {
            font: [
              {
                'variation': 'liberation sans:n4',
                'size': '22',
                'offsets': [
                  {start: 0, end: 551}
                ]
              }
            ]
          });
      let leafNode = new LeafNodeWrapper(content);
      leafNode.render(fakeParentElement);
      let rangeOffset = leafNode.getRangeOffsetFromPoint(2000, 1);

      expect(leafNode.getChildCount()).toBeGreaterThan(1);
      expect(rangeOffset.getNodeOffsetInfo().getLineIndex()).toEqual(0);
      expect(rangeOffset.getNodeOffsetInfo().getLine()).toEqual(leafNode.getChildAt(0));
      expect(rangeOffset.getNodeOffsetInfo().getLineOffset()).toBeGreaterThan(0);
      expect(rangeOffset.getNodeOffsetInfo().getLineOffset()).toEqual(
          rangeOffset.getNodeOffsetInfo().getNodeOffset());

      dispose(leafNode);
    });

    it('should return 0 offset of last line', () => {
      let text = '𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆∆.˚' +
          '…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"i psum dolor𝌆sitamet. Lorem ipsum dolor sit ' +
          'amet, consectetur adipiscing elit. 𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤å' +
          'åßß∂∂ƒƒ©©˙˙∆∆.˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"i psum dolor𝌆sitamet. Lorem ipsum' +
          ' dolor sit amet, consectetur adipiscing elit. 𐐀Lorem 𝌆"ƒ∂𐐀Lorem ' +
          '𝌆ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆∆.˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"i psum dolor𝌆sitamet. ' +
          'Lorem ipsum dolor sit amet, consectetur adipiscing elit. 𐐀Lorem ' +
          '𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆∆.˚…¬eƒ∂ƒπ´´˙ß∂©ƒ†ƒ"i psum ' +
          'dolor𝌆sitamet. Lorem ipsum dolor sit amet, consectetur ' +
          'adipiscing elit.';
      let content =
          new Content(text, {
            font: [
              {
                'variation': 'liberation sans:n4',
                'size': '22',
                'offsets': [
                  {start: 0, end: 551}
                ]
              }
            ]
          });
      let leafNode = new LeafNodeWrapper(content);
      leafNode.render(fakeParentElement);
      let rangeOffset = leafNode.getRangeOffsetFromPoint(0, 2000);

      expect(leafNode.getChildCount()).toBeGreaterThan(1);
      expect(rangeOffset.getNodeOffsetInfo().getLineIndex()).toEqual(
          leafNode.getChildCount() - 1);
      expect(rangeOffset.getNodeOffsetInfo().getLine()).toEqual(
          leafNode.getChildAt(leafNode.getChildCount() - 1));
      expect(rangeOffset.getNodeOffsetInfo().getLineOffset()).toEqual(0);
      expect(rangeOffset.getNodeOffsetInfo().getNodeOffset()).toBeGreaterThan(0);
      expect(rangeOffset.getNodeOffsetInfo().getNodeOffset()).not.toEqual(
          rangeOffset.getNodeOffsetInfo().getLineOffset());

      dispose(leafNode);
    });
  });

  describe('test .toJSON(...) method', () => {
    it('should return JSON representation of leaf node', () => {
      let text = '𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆∆.˚.';
      let content =
          new Content(text, {
            font: [
              {
                'variation': 'liberation sans:n4',
                'size': '22',
                'offsets': [
                  {start: 0, end: 43}
                ]
              }
            ]
          });
      let leafNode = new LeafNodeWrapper(content);
      leafNode.render(fakeParentElement);

      let result = JSON.parse(leafNode.toJSON());
      expect(result.nodeType).toEqual('FakeLeafNode');
      expect(result.content).toBeDefined();

      dispose(leafNode);
    });
  });

  describe('test .isSelectedEntirely() method', () => {
    it('should return true for fully selected node', () => {
      let text = 'Lorem 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsum elit. ' +
          'Duis sem ƒ∂𐐀Lorem 𝌆ipsum µ≤ ååßß ∂∂ƒƒ©©˙˙∆?∆.˚ibus mi. Nulla ' +
          'ut 𐐀Lorem +𝌆i psum dolor𝌆sitamet. +Lorem ipsum dolor orci ' +
          'posuere, tincidunt dolor in, rutrum sapien. Maecenas augue mi, ' +
          'auctor 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumm vitae ' +
          'varius nisl. Duis+feugiat quis nisl ac tristique. Nunc a luct' +
          'us lectus. 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumtor. ' +
          'Donec tellus augue, eleifend nec diam eget, porttitor auctor f' +
          'elis. Phasellus sit amet purus eget metus egestas molestie. Al' +
          'iquam vitae დოკუმენტური ფილმი მიშა e orci at, convallis ante.L' +
          'orem 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsum elit. Duis' +
          ' sem ƒ∂𐐀Lorem 𝌆ipsum µ≤ ååßß ∂∂ƒƒ©©˙˙∆?∆.˚ibus mi. Nulla ut 𐐀' +
          'Lorem +𝌆i psum dolor𝌆sitamet. +Lorem ipsum dolor orci posue' +
          're, tincidunt dolor in, rutrum sapien. Maecenas augue mi, auct' +
          'or 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumm vitae variu' +
          's nisl. Duis+feugiat quis nisl ac tristique. Nunc a luctus le' +
          'ctus. 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumtor. Donec' +
          ' tellus augue, eleifend nec diam eget, porttitor auctor felis.' +
          ' Phasellus sit amet purus eget metus egestas molestie. Aliquam' +
          ' vitae turpis ultricies, congue orci at, convallis ante.';
      let styles = {
        backgroundColor: [
          {
            color: '#F4CCCC',
            offsets: [
              { start: 28, end: 56 },
              { start: 632, end: 660 }
            ]
          }
        ],
        strikethrough: [
          {
            offsets: [
              { start: 610, end: 615 },
              { start: 6, end: 11 },
              { start: 40, end: 75 },
              { start: 644, end: 679 }
            ]
          }
        ],
        font: [
          {
            variation: 'Liberation Sans:n9',
            size: '11',
            offsets: [
              { start: 0, end: 150 }
            ]
          },
          {
            variation: 'Liberation Sans:i4',
            size: '11',
            offsets: [
              { start: 604, end: 754 }
            ]
          },
          {
            variation: 'Roboto:n3',
            size: '13',
            offsets: [
              { start: 150, end: 250 },
              { start: 754, end: 854 },
              { start: 1207, end: 1208 }
            ]
          },
          {
            variation: 'Liberation Serif:i7',
            size: '23',
            offsets: [
              { start: 250, end: 604 }
            ]
          },
          {
            variation: 'Liberation Serif:i4',
            size: '20',
            offsets: [
              { start: 854, end: 1207 }
            ]
          }
        ]
      };
      let content = new Content(text, styles);
      let leafNode = new LeafNodeWrapper(content);
      leafNode.render(fakeParentElement);

      leafNode.select(0, 100);
      expect(leafNode.isSelectedEntirely()).toBeFalsy();

      leafNode.select();
      expect(leafNode.isSelectedEntirely()).toBeTruthy();

      dispose(leafNode);
    });
  });

  describe('test .getRangeOffsetForOffset(...) method', () => {
    it('should return null', () => {
      let text = 'Lorem 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsum elit. ' +
          'Duis sem ƒ∂𐐀Lorem 𝌆ipsum µ≤ ååßß ∂∂ƒƒ©©˙˙∆?∆.˚ibus mi. Nulla ' +
          'ut 𐐀Lorem +𝌆i psum dolor𝌆sitamet. +Lorem ipsum dolor orci ' +
          'posuere, tincidunt dolor in, rutrum sapien. Maecenas augue mi, ' +
          'auctor 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumm vitae ' +
          'varius nisl. Duis+feugiat quis nisl ac tristique. Nunc a luct' +
          'us lectus. 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumtor. ' +
          'Donec tellus augue, eleifend nec diam eget, porttitor auctor f' +
          'elis. Phasellus sit amet purus eget metus egestas molestie. Al' +
          'iquam vitae დოკუმენტური ფილმი მიშა e orci at, convallis ante.L' +
          'orem 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsum elit. Duis' +
          ' sem ƒ∂𐐀Lorem 𝌆ipsum µ≤ ååßß ∂∂ƒƒ©©˙˙∆?∆.˚ibus mi. Nulla ut 𐐀' +
          'Lorem +𝌆i psum dolor𝌆sitamet. +Lorem ipsum dolor orci posue' +
          're, tincidunt dolor in, rutrum sapien. Maecenas augue mi, auct' +
          'or 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumm vitae variu' +
          's nisl. Duis+feugiat quis nisl ac tristique. Nunc a luctus le' +
          'ctus. 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumtor. Donec' +
          ' tellus augue, eleifend nec diam eget, porttitor auctor felis.' +
          ' Phasellus sit amet purus eget metus egestas molestie. Aliquam' +
          ' vitae turpis ultricies, congue orci at, convallis ante.';
      let styles = {
        backgroundColor: [
          {
            color: '#F4CCCC',
            offsets: [
              { start: 28, end: 56 },
              { start: 632, end: 660 }
            ]
          }
        ],
        strikethrough: [
          {
            offsets: [
              { start: 610, end: 615 },
              { start: 6, end: 11 },
              { start: 40, end: 75 },
              { start: 644, end: 679 }
            ]
          }
        ],
        font: [
          {
            variation: 'Liberation Sans:n9',
            size: '11',
            offsets: [
              { start: 0, end: 150 }
            ]
          },
          {
            variation: 'Liberation Sans:i4',
            size: '11',
            offsets: [
              { start: 604, end: 754 }
            ]
          },
          {
            variation: 'Roboto:n3',
            size: '13',
            offsets: [
              { start: 150, end: 250 },
              { start: 754, end: 854 },
              { start: 1207, end: 1208 }
            ]
          },
          {
            variation: 'Liberation Serif:i7',
            size: '23',
            offsets: [
              { start: 250, end: 604 }
            ]
          },
          {
            variation: 'Liberation Serif:i4',
            size: '20',
            offsets: [
              { start: 854, end: 1207 }
            ]
          }
        ]
      };

      let content = new Content(text, styles);
      let leafNode = new LeafNodeWrapper(content);
      leafNode.render(fakeParentElement);

      expect(leafNode.getRangeOffsetForOffset(5000)).toBeNull();

      dispose(leafNode);
    });

    it('should return offset information', () => {
      let text = 'Lorem 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsum elit. ' +
          'Duis sem ƒ∂𐐀Lorem 𝌆ipsum µ≤ ååßß ∂∂ƒƒ©©˙˙∆?∆.˚ibus mi. Nulla ' +
          'ut 𐐀Lorem +𝌆i psum dolor𝌆sitamet. +Lorem ipsum dolor orci ' +
          'posuere, tincidunt dolor in, rutrum sapien. Maecenas augue mi, ' +
          'auctor 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumm vitae ' +
          'varius nisl. Duis+feugiat quis nisl ac tristique. Nunc a luct' +
          'us lectus. 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumtor. ' +
          'Donec tellus augue, eleifend nec diam eget, porttitor auctor f' +
          'elis. Phasellus sit amet purus eget metus egestas molestie. Al' +
          'iquam vitae დოკუმენტური ფილმი მიშა e orci at, convallis ante.L' +
          'orem 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsum elit. Duis' +
          ' sem ƒ∂𐐀Lorem 𝌆ipsum µ≤ ååßß ∂∂ƒƒ©©˙˙∆?∆.˚ibus mi. Nulla ut 𐐀' +
          'Lorem +𝌆i psum dolor𝌆sitamet. +Lorem ipsum dolor orci posue' +
          're, tincidunt dolor in, rutrum sapien. Maecenas augue mi, auct' +
          'or 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumm vitae variu' +
          's nisl. Duis+feugiat quis nisl ac tristique. Nunc a luctus le' +
          'ctus. 𐐀Lorem 𝌆ipsum dolor 𝌆sit amet. 𐐀Lorem 𝌆ipsumtor. Donec' +
          ' tellus augue, eleifend nec diam eget, porttitor auctor felis.' +
          ' Phasellus sit amet purus eget metus egestas molestie. Aliquam' +
          ' vitae turpis ultricies, congue orci at, convallis ante.';
      let styles = {
        backgroundColor: [
          {
            color: '#F4CCCC',
            offsets: [
              { start: 28, end: 56 },
              { start: 632, end: 660 }
            ]
          }
        ],
        strikethrough: [
          {
            offsets: [
              { start: 610, end: 615 },
              { start: 6, end: 11 },
              { start: 40, end: 75 },
              { start: 644, end: 679 }
            ]
          }
        ],
        font: [
          {
            variation: 'Liberation Sans:n9',
            size: '11',
            offsets: [
              { start: 0, end: 150 }
            ]
          },
          {
            variation: 'Liberation Sans:i4',
            size: '11',
            offsets: [
              { start: 604, end: 754 }
            ]
          },
          {
            variation: 'Roboto:n3',
            size: '13',
            offsets: [
              { start: 150, end: 250 },
              { start: 754, end: 854 },
              { start: 1207, end: 1208 }
            ]
          },
          {
            variation: 'Liberation Serif:i7',
            size: '23',
            offsets: [
              { start: 250, end: 604 }
            ]
          },
          {
            variation: 'Liberation Serif:i4',
            size: '20',
            offsets: [
              { start: 854, end: 1207 }
            ]
          }
        ]
      };

      let content = new Content(text, styles);
      let leafNode = new LeafNodeWrapper(content);
      leafNode.render(fakeParentElement);

      let rangeOffset0 =
          /** @type {!RangeOffset} */(leafNode.getRangeOffsetForOffset(0));
      expect(rangeOffset0).toEqual(expect.any(RangeOffset));
      expect(rangeOffset0.getNode()).toEqual(expect.any(Node));
      expect(rangeOffset0.getNodeBounds()).toEqual(expect.any(Rect));
      expect(rangeOffset0.getNodeOffsetInfo().getLineOffset()).toEqual(0);
      expect(rangeOffset0.getNodeOffsetInfo().getNodeOffset()).toEqual(0);

      let rangeOffset1000 =
          /** @type {!RangeOffset} */(leafNode.getRangeOffsetForOffset(1000));
      expect(rangeOffset1000).toEqual(expect.any(RangeOffset));
      expect(rangeOffset1000.getNode()).toEqual(expect.any(Node));
      expect(rangeOffset1000.getNodeBounds()).toEqual(expect.any(Rect));
      expect(rangeOffset1000.getNodeOffsetInfo().getNodeOffset()).toEqual(1000);
      expect(rangeOffset1000.getNodeBounds().top).toBeGreaterThan(
          rangeOffset0.getNodeBounds().top);

      dispose(leafNode);
    });
  });

  describe('test .hasContent(...) method', () => {
    it('should tell whether there is content', () => {
      let text = '𐐀Lorem 𝌆"ƒ∂𐐀Lorem 𝌆ipsumµ≤ååßß∂∂ƒƒ©©˙˙∆∆.˚.';
      let content =
          new Content(text, {
            font: [
              {
                'variation': 'liberation sans:n4',
                'size': '22',
                'offsets': [
                  {start: 0, end: 43}
                ]
              }
            ]
          });
      let leafNode = new LeafNodeWrapper(content);
      leafNode.render(fakeParentElement);

      expect(leafNode.hasContent()).toBeTruthy();
      leafNode.removeAt(0);
      expect(leafNode.hasContent()).toBeFalsy();

      dispose(leafNode);
    });
  });

  describe('test .getOffsetBelow(...) method', () => {
    it('should return the position below a given offset', () => {
      let text = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. ' +
          'Integer in urna pharetra, ultrices justo quis, molestie massa. ' +
          'Maecenas faucibus nunc volutpat arcu porta, sit amet dictum augue ' +
          'convallis. Etiam et feugiat ante. Vestibulum ante ipsum primis in ' +
          'faucibus orci luctus et ultrices posuere cubilia Curae; Morbi ' +
          'consequat viverra neque, vel varius neque pharetra at. Fusce leo ' +
          'nunc. Cras aliquet eros ligula, id mattis velit eleifend eget.';
      let content = new Content(text, {
        font: [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{start: 0, end: 441}]
        }]
      });
      let leafNode = new LeafNodeWrapper(content);
      leafNode.render(fakeParentElement);

      let startOffset = /** @type {!RangeOffset} */(leafNode.getRangeOffsetForOffset(150));
      /** @type {!RangeOffset|undefined} */
      let offsetBelow = leafNode.getOffsetBelow(startOffset, startOffset.getNodeBounds().left);
      let startOffsetInfo = startOffset.getNodeOffsetInfo();
      let offsetBelowInfo = offsetBelow.getNodeOffsetInfo();

      expect(startOffsetInfo.getNodeOffset()).toBeLessThan(offsetBelowInfo.getNodeOffset());
      expect(offsetBelowInfo.getLineIndex()).toEqual(startOffsetInfo.getLineIndex() + 1);

      dispose(leafNode);
    });

    it('should return `undefined`', () => {
      let text = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. ' +
          'Integer in urna pharetra, ultrices justo quis, molestie massa. ' +
          'Maecenas faucibus nunc volutpat arcu porta, sit amet dictum augue ' +
          'convallis. Etiam et feugiat ante. Vestibulum ante ipsum primis in ' +
          'faucibus orci luctus et ultrices posuere cubilia Curae; Morbi ' +
          'consequat viverra neque, vel varius neque pharetra at. Fusce leo ' +
          'nunc. Cras aliquet eros ligula, id mattis velit eleifend eget.';
      let content = new Content(text, {
        font: [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{start: 0, end: 441}]
        }]
      });
      let leafNode = new LeafNodeWrapper(content);
      leafNode.render(fakeParentElement);

      let startOffset =
          /** @type {!RangeOffset} */(leafNode.getRangeOffsetForOffset(438));
      /** @type {!RangeOffset|undefined} */
      let offsetBelow =
          leafNode.getOffsetBelow(startOffset, startOffset.getNodeBounds().left);

      expect(offsetBelow).toBeUndefined();

      dispose(leafNode);
    });
  });

  describe('test .getOffsetAbove(...) method', () => {
    it('should return the position above a given offset', () => {
      let text = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. ' +
          'Integer in urna pharetra, ultrices justo quis, molestie massa. ' +
          'Maecenas faucibus nunc volutpat arcu porta, sit amet dictum augue ' +
          'convallis. Etiam et feugiat ante. Vestibulum ante ipsum primis in ' +
          'faucibus orci luctus et ultrices posuere cubilia Curae; Morbi ' +
          'consequat viverra neque, vel varius neque pharetra at. Fusce leo ' +
          'nunc. Cras aliquet eros ligula, id mattis velit eleifend eget.';
      let content = new Content(text, {
        font: [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{start: 0, end: 441}]
        }]
      });
      let leafNode = new LeafNodeWrapper(content);
      leafNode.render(fakeParentElement);

      let startOffset = /** @type {!RangeOffset} */(leafNode.getRangeOffsetForOffset(400));
      /** @type {!RangeOffset|undefined} */
      let offsetAbove = leafNode.getOffsetAbove(startOffset, startOffset.getNodeBounds().left);
      let startOffsetInfo = startOffset.getNodeOffsetInfo();
      let offsetAboveInfo = offsetAbove.getNodeOffsetInfo();

      expect(startOffsetInfo.getNodeOffset()).toBeGreaterThan(offsetAboveInfo.getNodeOffset());
      expect(offsetAboveInfo.getLineIndex()).toEqual(startOffsetInfo.getLineIndex() - 1);

      dispose(leafNode);
    });

    it('should return `undefined`', () => {
      let text = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. ' +
          'Integer in urna pharetra, ultrices justo quis, molestie massa. ' +
          'Maecenas faucibus nunc volutpat arcu porta, sit amet dictum augue ' +
          'convallis. Etiam et feugiat ante. Vestibulum ante ipsum primis in ' +
          'faucibus orci luctus et ultrices posuere cubilia Curae; Morbi ' +
          'consequat viverra neque, vel varius neque pharetra at. Fusce leo ' +
          'nunc. Cras aliquet eros ligula, id mattis velit eleifend eget.';
      let content = new Content(text, {
        font: [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{start: 0, end: 441}]
        }]
      });
      let leafNode = new LeafNodeWrapper(content);
      leafNode.render(fakeParentElement);

      let startOffset = /** @type {!RangeOffset} */(leafNode.getRangeOffsetForOffset(15));
      /** @type {!RangeOffset|undefined} */
      let offsetAbove = leafNode.getOffsetAbove(startOffset, startOffset.getNodeBounds().left);

      expect(offsetAbove).toBeUndefined();

      dispose(leafNode);
    });
  });

  describe('test .getTopmostOffsetByX(...) method', () => {
    it('should return topmost offset in the node by X axis', () => {
      let text = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. ' +
          'Integer in urna pharetra, ultrices justo quis, molestie massa. ' +
          'Maecenas faucibus nunc volutpat arcu porta, sit amet dictum augue ' +
          'convallis. Etiam et feugiat ante. Vestibulum ante ipsum primis in ' +
          'faucibus orci luctus et ultrices posuere cubilia Curae; Morbi ' +
          'consequat viverra neque, vel varius neque pharetra at. Fusce leo ' +
          'nunc. Cras aliquet eros ligula, id mattis velit eleifend eget.';
      let content = new Content(text, {
        font: [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{start: 0, end: 441}]
        }]
      });
      let leafNode = new LeafNodeWrapper(content);
      leafNode.render(fakeParentElement);

      let testOffset = 15;
      let testRangeOffset = /** @type {!RangeOffset} */(leafNode.getRangeOffsetForOffset(testOffset));
      let topmostOffset =
          /** @type {!RangeOffset} */(leafNode.getTopmostOffsetByX(testRangeOffset.getViewportBounds().left));

      expect(topmostOffset.getNodeOffsetInfo().getNodeOffset()).toEqual(testOffset);

      dispose(leafNode);
    });
  });

  describe('test .getBottommostOffsetByX(...) method', () => {
    it('should return bottommost offset in the node by X axis', () => new Promise((done) => {
      const text = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '
          + 'Integer in urna pharetra, ultrices justo quis, molestie massa. '
          + 'Maecenas faucibus nunc volutpat arcu porta, sit amet dictum augue '
          + 'convallis. Etiam et feugiat ante. Vestibulum ante ipsum primis in '
          + 'faucibus orci luctus et ultrices posuere cubilia Curae; Morbi '
          + 'consequat viverra neque, vel varius neque pharetra at. Fusce leo '
          + 'nunc. Cras aliquet eros ligula, id mattis velit eleifend eget.';
      const content = new Content(text, {
        font: [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{start: 0, end: 441}]
        }]
      });
      const leafNode = new LeafNodeWrapper(content);

      leafNode.render(fakeParentElement);

      setTimeout(() => {
        const testOffset = 435;
        const lastLineIndex = leafNode.getChildCount() - 1;
        const testRangeOffset =
            /** @type {!RangeOffset} */
            (leafNode.getRangeOffsetForOffset(testOffset));
        const bottommostOffset =
            /** @type {!RangeOffset} */
            (leafNode.getBottommostOffsetByX(
                testRangeOffset.getViewportBounds().left));
        const nodeInfo = bottommostOffset.getNodeOffsetInfo();
        const lastLineStartOffset =
            leafNode.getLength() -
                nodeInfo.getLine().getContent().getLength();

        expect(lastLineStartOffset).toBeGreaterThanOrEqual(lastLineStartOffset);
        expect(nodeInfo.getLineIndex()).toEqual(lastLineIndex);

        dispose(leafNode);
        done();
      }, 2000);
    }));
  });

  describe('test .applyTextStyle(...) method', () => {
    it('should apply additional style to some range of node', () => {
      let text = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. ' +
          'Integer in urna pharetra, ultrices justo quis, molestie massa. ' +
          'Maecenas faucibus nunc volutpat arcu porta, sit amet dictum augue ' +
          'convallis. Etiam et feugiat ante. Vestibulum ante ipsum primis in ' +
          'faucibus orci luctus et ultrices posuere cubilia Curae; Morbi ' +
          'consequat viverra neque, vel varius neque pharetra at. Fusce leo ' +
          'nunc. Cras aliquet eros ligula, id mattis velit eleifend eget.';
      let content = new Content(text, {
        font: [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{start: 0, end: 441}]
        }]
      });
      let leafNode = new LeafNodeWrapper(content);
      let expectedResult = {
        'font': [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{start: 0, end: 441}]
        }],
        'backgroundColor': [{
          'color': '#F6C6CE',
          'offsets': [{start: 100, end: 300}]
        }],
      };
      let selectionStartOffset = 50;
      let selectionEndOffset = 350;
      let initialInnerHtml;
      let resultInnerHtml;
      let result;
      let resultSelectionStartOffset;
      let resultSelectionEndOffset;

      leafNode.render(fakeParentElement);
      leafNode.select(selectionStartOffset, selectionEndOffset);

      initialInnerHtml = leafNode.getElement().innerHTML;
      leafNode.applyTextStyle(TextStyle.BACKGROUND_COLOR, {'color': '#F6C6CE'}, 100, 300);
      result = leafNode.getContent().getTextStyles();
      resultInnerHtml = leafNode.getElement().innerHTML;
      resultSelectionStartOffset = leafNode.getSelectionRange().getStartOffset().getNodeOffset();
      resultSelectionEndOffset = leafNode.getSelectionRange().getEndOffset().getNodeOffset();

      expect(result).toEqual(expectedResult);
      expect(initialInnerHtml).not.toEqual(resultInnerHtml);
      expect(resultSelectionStartOffset).toEqual(selectionStartOffset);
      expect(resultSelectionEndOffset).toEqual(selectionEndOffset);

      dispose(leafNode);
    });

    it('should apply existing style to the same range of node with no effect',
        () => {
      let text = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. ' +
          'Integer in urna pharetra, ultrices justo quis, molestie massa. ' +
          'Maecenas faucibus nunc volutpat arcu porta, sit amet dictum augue ' +
          'convallis. Etiam et feugiat ante. Vestibulum ante ipsum primis in ' +
          'faucibus orci luctus et ultrices posuere cubilia Curae; Morbi ' +
          'consequat viverra neque, vel varius neque pharetra at. Fusce leo ' +
          'nunc. Cras aliquet eros ligula, id mattis velit eleifend eget.';
      let content = new Content(text, {
        font: [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{start: 0, end: 441}]
        }]
      });
      let leafNode = new LeafNodeWrapper(content);
      let initialInnerHtml;
      let resultInnerHtml;

      leafNode.render(fakeParentElement);

      initialInnerHtml = leafNode.getElement().innerHTML;
      leafNode.applyTextStyle(TextStyle.FONT, {'variation': 'liberation sans:n4', 'size': '14'}, 0, 441);
      resultInnerHtml = leafNode.getElement().innerHTML;

      expect(initialInnerHtml).toEqual(resultInnerHtml);

      dispose(leafNode);
    });
  });

  describe('test .applyTextStyles(...) method', () => {
    it('should apply several styles to the node', () => {
      let text = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. ' +
          'Integer in urna pharetra, ultrices justo quis, molestie massa. ' +
          'Maecenas faucibus nunc volutpat arcu porta, sit amet dictum augue ' +
          'convallis. Etiam et feugiat ante. Vestibulum ante ipsum primis in ' +
          'faucibus orci luctus et ultrices posuere cubilia Curae; Morbi ' +
          'consequat viverra neque, vel varius neque pharetra at. Fusce leo ' +
          'nunc. Cras aliquet eros ligula, id mattis velit eleifend eget.';
      let content = new Content(text, {
        font: [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{start: 0, end: 441}]
        }]
      });
      let leafNode = new LeafNodeWrapper(content);
      let expectedResult = {
        'font': [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{start: 0, end: 441}]
        }],
        'backgroundColor': [{
          'color': '#F6C6CE',
          'offsets': [{start: 100, end: 300}]
        }],
        'strikethrough': [{
          'offsets': [{'start': 125, 'end': 413}]
        }],
      };
      let stylesToApply = [
        {
          textStyle: TextStyle.BACKGROUND_COLOR,
          configuration: {'color': '#F6C6CE'},
          startOffset: 100,
          endOffset: 300
        },
        {
          textStyle: TextStyle.STRIKETHROUGH,
          configuration: {},
          startOffset: 125,
          endOffset: 413
        }
      ];
      let selectionStartOffset = 50;
      let selectionEndOffset = 350;
      let initialInnerHtml;
      let resultInnerHtml;
      let result;
      let resultSelectionStartOffset;
      let resultSelectionEndOffset;

      leafNode.render(fakeParentElement);
      leafNode.select(selectionStartOffset, selectionEndOffset);

      initialInnerHtml = leafNode.getElement().innerHTML;
      leafNode.applyTextStyles(stylesToApply);
      result = leafNode.getContent().getTextStyles();
      resultInnerHtml = leafNode.getElement().innerHTML;
      resultSelectionStartOffset = leafNode.getSelectionRange().getStartOffset().getNodeOffset();
      resultSelectionEndOffset = leafNode.getSelectionRange().getEndOffset().getNodeOffset();

      expect(result).toEqual(expectedResult);
      expect(initialInnerHtml).not.toEqual(resultInnerHtml);
      expect(resultSelectionStartOffset).toEqual(selectionStartOffset);
      expect(resultSelectionEndOffset).toEqual(selectionEndOffset);

      dispose(leafNode);
    });
  });

  describe('test .getRangeOffsetAround(...) method', () => {
    beforeEach(() => {
      const isWindows = platform.isWindows;
      platform.isWindows = false;
      return () => {
        platform.isWindows = isWindows;
      };
    });

    it('moves by grapheme while keeping offsets in code points', () => {
      const leaf = new LeafNodeWrapper(new Content('і\u0308👩🏽‍💻Z', {
        font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: 7}]}],
      }));
      leaf.render(fakeParentElement);
      const step = (offset, direction) =>
        leaf.getRangeOffsetAround(offset, direction, GRANULARITY.CHAR).getNodeOffsetInfo().getNodeOffset();

      expect(step(0, DIRECTIONS.FORWARD)).toBe(2);
      expect(step(2, DIRECTIONS.FORWARD)).toBe(6);
      expect(step(6, DIRECTIONS.BACKWARD)).toBe(2);
      expect(step(2, DIRECTIONS.BACKWARD)).toBe(0);
      dispose(leaf);
    });

    it('steps over a decimal, skips punctuation and stops on each side of a hyphen', () => {
      const leaf = new LeafNodeWrapper(new Content('🇺🇦 3.14,  co-op!', {
        font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: 16}]}],
      }));
      leaf.render(fakeParentElement);
      const step = (offset, direction) =>
        leaf.getRangeOffsetAround(offset, direction, GRANULARITY.WORD).getNodeOffsetInfo().getNodeOffset();

      expect(step(0, DIRECTIONS.FORWARD)).toBe(2);
      expect(step(2, DIRECTIONS.FORWARD)).toBe(7);
      expect(step(7, DIRECTIONS.FORWARD)).toBe(12);
      expect(step(12, DIRECTIONS.FORWARD)).toBe(15);
      expect(step(15, DIRECTIONS.FORWARD)).toBe(16);
      expect(step(16, DIRECTIONS.BACKWARD)).toBe(13);
      expect(step(13, DIRECTIONS.BACKWARD)).toBe(10);
      expect(step(10, DIRECTIONS.BACKWARD)).toBe(3);
      expect(step(3, DIRECTIONS.BACKWARD)).toBe(0);
      dispose(leaf);
    });

    it('stops at the next word start on Windows, including an adjacent emoji and the word after it', () => {
      platform.isWindows = true;
      const text = '3.14,  co-op🇺🇦end!';
      const leaf = new LeafNodeWrapper(new Content(text, {
        font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: [...text].length}]}],
      }));
      leaf.render(fakeParentElement);
      const next = (offset) => leaf.getRangeOffsetAround(offset, DIRECTIONS.FORWARD, GRANULARITY.WORD)
          .getNodeOffsetInfo().getNodeOffset();

      expect(next(0)).toBe(7);
      expect(next(2)).toBe(7);
      expect(next(4)).toBe(7);
      expect(next(7)).toBe(10);
      expect(next(10)).toBe(12);
      expect(next(12)).toBe(14);
      expect(next(14)).toBe(18);
      dispose(leaf);
    });

    it('moves across an emoji and finds Thai words without spaces after it', () => {
      const leaf = new LeafNodeWrapper(new Content('📘ภาษาไทย ', {
        font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: 9}]}],
      }));
      leaf.render(fakeParentElement);
      const emoji = leaf.getRangeOffsetAround(0, DIRECTIONS.FORWARD, GRANULARITY.WORD);
      expect(emoji.getNodeOffsetInfo().getNodeOffset()).toBe(1);
      const end = leaf.getRangeOffsetAround(1, DIRECTIONS.FORWARD, GRANULARITY.WORD);
      expect(end.getNodeOffsetInfo().getNodeOffset()).toBe(5);
      const word = leaf.getWordRangeOffsetFromOffset(6);
      expect(word.getStartRangeOffset().getNodeOffsetInfo().getNodeOffset()).toBe(5);
      expect(word.getEndRangeOffset().getNodeOffsetInfo().getNodeOffset()).toBe(8);
      const last = leaf.getRangeOffsetAround(9, DIRECTIONS.BACKWARD, GRANULARITY.WORD);
      expect(last.getNodeOffsetInfo().getNodeOffset()).toBe(5);

      platform.isWindows = true;
      const next = leaf.getRangeOffsetAround(1, DIRECTIONS.FORWARD, GRANULARITY.WORD);
      expect(next.getNodeOffsetInfo().getNodeOffset()).toBe(5);
      dispose(leaf);
    });

    it('keeps a keycap whole when moving by word or selecting the separator under the mouse', () => {
      const leaf = new LeafNodeWrapper(new Content('a#\u20e3b', {
        font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: 4}]}],
      }));
      leaf.render(fakeParentElement);
      const step = (offset, direction) =>
        leaf.getRangeOffsetAround(offset, direction, GRANULARITY.WORD).getNodeOffsetInfo().getNodeOffset();

      expect(step(1, DIRECTIONS.FORWARD)).toBe(3);
      expect(step(3, DIRECTIONS.BACKWARD)).toBe(1);
      const word = leaf.getWordRangeOffsetFromOffset(2);
      expect(word.getStartRangeOffset().getNodeOffsetInfo().getNodeOffset()).toBe(1);
      expect(word.getEndRangeOffset().getNodeOffsetInfo().getNodeOffset()).toBe(3);
      dispose(leaf);
    });

    it('should return char left to offset', () => {
      const text = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '
          + 'Integer in urna pharetra, ultrices justo quis, molestie massa. '
          +  'Maecenas faucibus nunc volutpat arcu porta, sit amet dictum '
          + 'augue convallis. Etiam et feugiat ante. Vestibulum ante ipsum '
          + 'primis in faucibus orci luctus et ultrices posuere cubilia Curae; '
          + 'Morbi consequat viverra neque, vel varius neque pharetra at. '
          + 'Fusce leo nunc. Cras aliquet eros ligula, id mattis velit '
          + 'eleifend eget.';
      const content = new Content(text, {
        font: [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{start: 0, end: 441}]
        }]
      });
      const leafNode = new LeafNodeWrapper(content);

      leafNode.render(fakeParentElement);

      /** @type {?RangeOffset} */
      const result = leafNode.getRangeOffsetAround(82, DIRECTIONS.BACKWARD, GRANULARITY.CHAR);

      expect(result).toBeDefined();
      expect(result.getNodeOffsetInfo().getNodeOffset()).toEqual(81);

      dispose(leafNode);
    });

    it('should return char right to offset', () => {
      const text = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '
          + 'Integer in urna pharetra, ultrices justo quis, molestie massa. '
          +  'Maecenas faucibus nunc volutpat arcu porta, sit amet dictum '
          + 'augue convallis. Etiam et feugiat ante. Vestibulum ante ipsum '
          + 'primis in faucibus orci luctus et ultrices posuere cubilia Curae; '
          + 'Morbi consequat viverra neque, vel varius neque pharetra at. '
          + 'Fusce leo nunc. Cras aliquet eros ligula, id mattis velit '
          + 'eleifend eget.';
      const content = new Content(text, {
        font: [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{start: 0, end: 441}]
        }]
      });
      const leafNode = new LeafNodeWrapper(content);

      leafNode.render(fakeParentElement);

      /** @type {?RangeOffset} */
      const result = leafNode.getRangeOffsetAround(82, DIRECTIONS.FORWARD, GRANULARITY.CHAR);

      expect(result).toBeDefined();
      expect(result.getNodeOffsetInfo().getNodeOffset()).toEqual(83);

      dispose(leafNode);
    });

    it('should return word start position close to offset', () => {
      const text = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '
          + 'Integer in urna pharetra, ultrices justo quis, molestie massa. '
          +  'Maecenas faucibus nunc volutpat arcu porta, sit amet dictum '
          + 'augue convallis. Etiam et feugiat ante. Vestibulum ante ipsum '
          + 'primis in faucibus orci luctus et ultrices posuere cubilia Curae; '
          + 'Morbi consequat viverra neque, vel varius neque pharetra at. '
          + 'Fusce leo nunc. Cras aliquet eros ligula, id mattis velit '
          + 'eleifend eget.';
      const content = new Content(text, {
        font: [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{start: 0, end: 441}]
        }]
      });
      const leafNode = new LeafNodeWrapper(content);

      leafNode.render(fakeParentElement);

      /** @type {?RangeOffset} */
      const result = leafNode.getRangeOffsetAround(
          77, DIRECTIONS.BACKWARD, GRANULARITY.WORD);
      const resultOffset = result.getNodeOffsetInfo().getNodeOffset();
      const wordRangeInOffset =
          leafNode.getWordRangeOffsetFromOffset(resultOffset);
      const startRangeOffsetInfo =
          wordRangeInOffset.getStartRangeOffset().getNodeOffsetInfo();
      const endRangeOffsetInfo =
          wordRangeInOffset.getEndRangeOffset().getNodeOffsetInfo();
      const wordStartOffset = startRangeOffsetInfo.getNodeOffset();
      const wordEndOffset = endRangeOffsetInfo.getNodeOffset();
      const wordInOffset =
          leafNode.getContent().getTextAt(wordStartOffset, wordEndOffset);

      expect(result).toBeDefined();
      expect(result.getNodeOffsetInfo().getNodeOffset()).toEqual(73);
      expect(wordInOffset).toEqual('pharetra');

      dispose(leafNode);
    });

    it('should return word end position close to offset', () => {
      const text = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '
          + 'Integer in urna pharetra, ultrices justo quis, molestie massa. '
          +  'Maecenas faucibus nunc volutpat arcu porta, sit amet dictum '
          + 'augue convallis. Etiam et feugiat ante. Vestibulum ante ipsum '
          + 'primis in faucibus orci luctus et ultrices posuere cubilia Curae; '
          + 'Morbi consequat viverra neque, vel varius neque pharetra at. '
          + 'Fusce leo nunc. Cras aliquet eros ligula, id mattis velit '
          + 'eleifend eget.';
      const content = new Content(text, {
        font: [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{start: 0, end: 441}]
        }]
      });
      const leafNode = new LeafNodeWrapper(content);

      leafNode.render(fakeParentElement);

      /** @type {?RangeOffset} */
      const result = leafNode.getRangeOffsetAround(77, DIRECTIONS.FORWARD, GRANULARITY.WORD);

      expect(result).toBeDefined();
      expect(result.getNodeOffsetInfo().getNodeOffset()).toEqual(81);

      dispose(leafNode);
    });

    it('should return start position of the line', () => {
      const text = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '
          + 'Integer in urna pharetra, ultrices justo quis, molestie massa. '
          +  'Maecenas faucibus nunc volutpat arcu porta, sit amet dictum '
          + 'augue convallis. Etiam et feugiat ante. Vestibulum ante ipsum '
          + 'primis in faucibus orci luctus et ultrices posuere cubilia Curae; '
          + 'Morbi consequat viverra neque, vel varius neque pharetra at. '
          + 'Fusce leo nunc. Cras aliquet eros ligula, id mattis velit '
          + 'eleifend eget.';
      const content = new Content(text, {
        font: [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{start: 0, end: 441}]
        }]
      });
      const leafNode = new LeafNodeWrapper(content);

      leafNode.render(fakeParentElement);

      /** @type {?RangeOffset} */
      const result = leafNode.getRangeOffsetAround(
          3, DIRECTIONS.BACKWARD, GRANULARITY.WORD);

      expect(result).toBeDefined();
      expect(result.getNodeOffsetInfo().getNodeOffset()).toEqual(0);

      dispose(leafNode);
    });

    it('should return end position of the node', () => {
      const text = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '
          + 'Integer in urna pharetra, ultrices justo quis, molestie massa. '
          +  'Maecenas faucibus nunc volutpat arcu porta, sit amet dictum '
          + 'augue convallis. Etiam et feugiat ante. Vestibulum ante ipsum '
          + 'primis in faucibus orci luctus et ultrices posuere cubilia Curae; '
          + 'Morbi consequat viverra neque, vel varius neque pharetra at. '
          + 'Fusce leo nunc. Cras aliquet eros ligula, id mattis velit '
          + 'eleifend eget';
      const content = new Content(text, {
        font: [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{start: 0, end: 440}]
        }]
      });
      const leafNode = new LeafNodeWrapper(content);

      leafNode.render(fakeParentElement);

      /** @type {?RangeOffset} */
      const result = leafNode.getRangeOffsetAround(
          437, DIRECTIONS.FORWARD, GRANULARITY.WORD);

      expect(result).toBeDefined();
      expect(result.getNodeOffsetInfo().getNodeOffset()).toEqual(440);

      dispose(leafNode);
    });

    it('should return 0 offset for empty node', () => {
      const content =
          new Content('', {}, null, {
            font: {
              variation: 'Roboto:i4',
              size: 10
            }
          });
      const leafNode = new LeafNodeWrapper(content);

      leafNode.render(fakeParentElement);

      /** @type {?RangeOffset} */
      const resultForwardWord = leafNode.getRangeOffsetAround(100,
          DIRECTIONS.FORWARD, GRANULARITY.WORD);
      const resultBackwardWord = leafNode.getRangeOffsetAround(100,
          DIRECTIONS.BACKWARD, GRANULARITY.WORD);
      const resultForwardChar = leafNode.getRangeOffsetAround(100,
          DIRECTIONS.FORWARD, GRANULARITY.CHAR);
      const resultBackwardChar = leafNode.getRangeOffsetAround(100,
          DIRECTIONS.BACKWARD, GRANULARITY.CHAR);

      expect(resultForwardWord).toBeDefined();
      expect(resultBackwardWord).toBeDefined();
      expect(resultForwardChar).toBeDefined();
      expect(resultBackwardChar).toBeDefined();
      expect(resultForwardWord.getNodeOffsetInfo().getNodeOffset()).toEqual(0);
      expect(resultBackwardWord.getNodeOffsetInfo().getNodeOffset()).toEqual(0);
      expect(resultForwardChar.getNodeOffsetInfo().getNodeOffset()).toEqual(0);
      expect(resultBackwardChar.getNodeOffsetInfo().getNodeOffset()).toEqual(0);

      dispose(leafNode);
    });

    it('should return end of node offset for end offset', () => {
      const text = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '
          + 'Integer in urna pharetra, ultrices justo quis, molestie massa. '
          +  'Maecenas faucibus nunc volutpat arcu porta, sit amet dictum '
          + 'augue convallis. Etiam et feugiat ante. Vestibulum ante ipsum '
          + 'primis in faucibus orci luctus et ultrices posuere cubilia Curae; '
          + 'Morbi consequat viverra neque, vel varius neque pharetra at. '
          + 'Fusce leo nunc. Cras aliquet eros ligula, id mattis velit '
          + 'eleifend eget';
      const content = new Content(text, {
        font: [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{start: 0, end: 440}]
        }]
      });
      const leafNode = new LeafNodeWrapper(content);

      leafNode.render(fakeParentElement);

      /** @type {?RangeOffset} */
      const result = leafNode.getRangeOffsetAround(
          440, DIRECTIONS.FORWARD, GRANULARITY.WORD);

      expect(result).toBeDefined();
      expect(result.getNodeOffsetInfo().getNodeOffset()).toEqual(440);

      dispose(leafNode);
    });
  });

  describe('test .getWordRangeOffsetFromOffset(...) method', () => {
    it('selects just the flag between two words from either of its code points', () => {
      const leaf = new LeafNodeWrapper(new Content('one🇺🇦two', {
        font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: 8}]}],
      }));
      leaf.render(fakeParentElement);

      for (const offset of [3, 4]) {
        const range = leaf.getWordRangeOffsetFromOffset(offset);
        expect(range.getStartRangeOffset().getNodeOffsetInfo().getNodeOffset()).toBe(3);
        expect(range.getEndRangeOffset().getNodeOffsetInfo().getNodeOffset()).toBe(5);
      }
      dispose(leaf);
    });

    it('selects a styled word from its combining mark and the hyphen separately', () => {
      const content = new Content('🇺🇦 cafe\u0301-au-lait', {
        font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: 16}]}],
        underline: [{offsets: [{start: 4, end: 6}]}],
      });
      const leaf = new LeafNodeWrapper(content);
      leaf.render(fakeParentElement);
      const textAt = (offset) => {
        const range = leaf.getWordRangeOffsetFromOffset(offset);
        return content.getTextAt(range.getStartRangeOffset().getNodeOffsetInfo().getNodeOffset(),
            range.getEndRangeOffset().getNodeOffsetInfo().getNodeOffset());
      };

      expect(textAt(7)).toBe('cafe\u0301');
      expect(textAt(8)).toBe('-');
      expect(textAt(9)).toBe('au');
      dispose(leaf);
    });

    it('should return word range by offset in the middle of the word', () => {
      const text = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '
          + 'Integer in urna pharetra, ultrices justo quis, molestie massa. '
          +  'Maecenas faucibus nunc volutpat arcu porta, sit amet dictum '
          + 'augue convallis. Etiam et feugiat ante. Vestibulum ante ipsum '
          + 'primis in faucibus orci luctus et ultrices posuere cubilia Curae; '
          + 'Morbi consequat viverra neque, vel varius neque pharetra at. '
          + 'Fusce leo nunc. Cras aliquet eros ligula, id mattis velit '
          + 'eleifend eget.';
      const content = new Content(text, {
        font: [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{start: 0, end: 441}]
        }]
      });
      const leafNode = new LeafNodeWrapper(content);

      leafNode.render(fakeParentElement);

      const wordRange = leafNode.getWordRangeOffsetFromOffset(33);
      const startOffset =
          wordRange.getStartRangeOffset().getNodeOffsetInfo().getNodeOffset();
      const endOffset =
          wordRange.getEndRangeOffset().getNodeOffsetInfo().getNodeOffset();
      const word = leafNode.getContent().getTextAt(startOffset, endOffset);

      expect(word).toEqual('consectetur');

      dispose(leafNode);
    });

    it('should return null for out of range offset', () => {
      const text = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit.';
      const content = new Content(text, {
        font: [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{start: 0, end: 56}]
        }]
      });
      const leafNode = new LeafNodeWrapper(content);

      leafNode.render(fakeParentElement);

      expect(leafNode.getWordRangeOffsetFromOffset(500)).toBeNull();

      dispose(leafNode);
    });
  });

  describe('test .applyNodeStyle(...) method', () => {
    it('should apply node style and re-render selection', () => {
      const text = '𐐀Lorem 𝌆iPsum DOLOR 𝌆sit amet.';
      const styles = {
        font: [{
          'variation': 'liberation sans:n4',
          'size': '14',
          offsets: [{start: 0, end: 30}]
        }]
      };
      const content = new Content(text, styles);
      const leafNode = new LeafNodeWrapper(content);
      /**
       * Gets selection overlay bounding rect.
       * @return {!DOMRect}
       */
      const getSelectionOverlayBounds = () => {
        const element = leafNode.getElement();
        const selectionOverlay =
            element.getElementsByClassName(SelectionOverlay.CSS_CLASS);
        return selectionOverlay[0].getBoundingClientRect();
      };

      leafNode.render(fakeParentElement);
      leafNode.select();
      const initialOverlayX = getSelectionOverlayBounds().left;
      leafNode.applyNodeStyle(NodeStyle.TEXT_ALIGN, TextAlign.CENTER);
      const resultOverlayX = getSelectionOverlayBounds().left;
      const spans = leafNode.getElement().querySelectorAll('span');

      expect(initialOverlayX).toBeLessThan(resultOverlayX);
      expect(spans[0].style.justifyContent).toEqual('center');

      dispose(leafNode);
    });
  });

  describe('test .getOuterHtml() method', () => {
    it('should return html for whole node', () => {
      const text = '𐐀Lorem 𝌆iPsum DOLOR 𝌆sit amet.';
      const nodeStyles = {
        'indent': 30,
        'textAlign': 'center',
      };
      const textStyles = {
        font: [{
          'variation': 'liberation sans:n4',
          'size': '14',
          offsets: [{start: 0, end: 30}]
        }]
      };
      const content = new Content(text, textStyles, nodeStyles);
      const leafNode = new LeafNodeWrapper(content);
      const expectedHtml =
          `<div>`+
            `<span class="itulau-line-content" style="justify-content: center;">` +
              `<span style="font-family:'liberation sans', 'Adobe NotDef';font-size:18.666662000000002px;` +
                  `font-weight:400;font-style:normal">𐐀Lorem 𝌆iPsum DOLOR 𝌆sit amet.</span>` +
            `</span>` +
          `</div>`;

      expect(leafNode.getOuterHtml(0)).toEqual(expectedHtml);

      dispose(leafNode);
    });
  });
});
