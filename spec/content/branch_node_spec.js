// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Specs for src/content/branch_node.js. Nodes render into a detached
 * parent element through the fixture wrappers in spec/fixtures.
 */
import {BranchNodeModel, LeafNodeModel, NodeContentModel, TextAlign} from '../../src/typedefs.ts';
import {BranchNode} from '../../src/content/branch_node.js';
import {Content} from '../../src/content/content.js';
import {DIRECTIONS, GRANULARITY} from '../../src/base.ts';
import {LeafNode} from '../../src/content/leaf_node.js';
import {NodeOffsetInfo} from '../../src/range/node_offset_info.js';
import {NodeStyle} from '../../src/style/node/node_style.ts';
import {NodeType} from '../../src/content/node_type.ts';
import {Paragraph} from '../../src/content/paragraph.js';
import {TextStyle} from '../../src/style/text/text_style.ts';
import {BranchNodeWrapper} from '../fixtures/branch_node_wrapper.js';
import {LeafNodeWrapper} from '../fixtures/leaf_node_wrapper.js';
import {createElement} from '../../src/utils/dom.ts';
import {setStyle} from '../../src/utils/style.ts';
import {unsafeClone} from '../../src/utils/object.ts';
import {dispose} from '../../src/utils/disposable.ts';
/** @import {RangeOffset} from '../../src/range/range_offset.js' */


describe('BranchNode', () => {
  const fakeParentElement = createElement('div');
  const testText = '𐐀Lorem 𝌆iPsum DOLOR 𝌆sit amet.';
  const longText =
      'Lorem ipsum dolor sit amet, consectetur adipiscing elit. ' +
      'Integer in urna pharetra, ultrices justo quis, molestie massa. ' +
      'Maecenas faucibus nunc volutpat arcu porta, sit amet dictum augue ' +
      'convallis. Etiam et feugiat ante. Vestibulum ante ipsum primis in ' +
      'faucibus orci luctus et ultrices posuere cubilia Curae; Morbi ' +
      'consequat viverra neque, vel varius neque pharetra at. Fusce leo ' +
      'nunc. Cras aliquet eros ligula, id mattis velit eleifend eget.';
  const testTextStyles = {
    backgroundColor: [{
      color: '#C1B098',
      offsets: [{start: 0, end: 10}]
    }],
    font: [{
      'variation': 'liberation sans:n4',
      'size': '14',
      offsets: [{start: 0, end: 30}]
    }]
  };
  const longTextStyles = {
    backgroundColor: [{
      color: '#FF4000',
      offsets: [{start: 0, end: 441}]
    }],
    font: [{
      'variation': 'liberation sans:n4',
      'size': '14',
      offsets: [{start: 0, end: 441}]
    }]
  };

  /**
   * Creates content from the test text and a copy of its styles.
   * @return {!Content}
   */
  function getTestContent() {
    return new Content(testText, unsafeClone(testTextStyles));
  }

  function getLongTextTestContent() {
    return new Content(longText, unsafeClone(longTextStyles));
  }

  /**
   * Creates content without text or styles.
   * @return {!Content}
   */
  function getEmptyContent() {
    return new Content('', {});
  }

  beforeAll(() => {
    let documentDefaultStylesheets = {
      'width': '1000px'
    };

    setStyle(fakeParentElement, documentDefaultStylesheets);
    document.body.appendChild(fakeParentElement);
  });

  beforeEach(() => {
    vi.spyOn(LeafNode.prototype, 'getNodeType').mockReturnValue('FakeBranchNode');
    vi.spyOn(BranchNode.prototype, 'getNodeType').mockReturnValue('FakeBranchNode');
  });

  afterAll(() => {
    document.body.removeChild(fakeParentElement);
  });

  describe('Create component', () => {
    it('should instantiate empty', () => {
      const branchNode = new BranchNodeWrapper();
      branchNode.render(fakeParentElement);

      expect(branchNode.isInDocument()).toBe(true);
      expect(branchNode.getElement().parentElement).toEqual(fakeParentElement);

      dispose(branchNode);
    });

    it('should instantiate with leaf nodes', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new LeafNodeWrapper(getTestContent()),
      ];
      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);

      expect(branchNode.isInDocument()).toBe(true);
      expect(branchNode.getChildAt(0).isInDocument()).toBe(true);
      expect(branchNode.getChildAt(1).isInDocument()).toBe(true);
      expect(branchNode.getLength()).toEqual(61);
      expect(branchNode.getElement().parentElement).toEqual(fakeParentElement);

      dispose(branchNode);
    });

    it('should instantiate with leaf and branch nodes', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ];
      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);

      expect(branchNode.isInDocument()).toBe(true);
      expect(branchNode.getChildAt(0).isInDocument()).toBe(true);
      expect(branchNode.getChildAt(1).isInDocument()).toBe(true);
      expect(branchNode.getChildAt(2).isInDocument()).toBe(true);
      expect(branchNode.getElement().parentElement).toEqual(fakeParentElement);

      dispose(branchNode);
    });
  });

  describe('Get node length', () => {
    it('should return 0 for empty node', () => {
      const branchNode = new BranchNodeWrapper();
      branchNode.render(fakeParentElement);

      expect(branchNode.getLength()).toEqual(0);

      dispose(branchNode);
    });

    it('should return 2 for node with empty 3 leaf nodes inside', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getEmptyContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getEmptyContent())
        ]),
        new LeafNodeWrapper(getEmptyContent()),
      ];
      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);

      expect(branchNode.getLength()).toEqual(2);

      dispose(branchNode);
    });

    it('should return length for all inner nodes', () => {
      const innerBranchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new LeafNodeWrapper(getTestContent())
      ];
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper(innerBranchNodeContent),
        new LeafNodeWrapper(getTestContent()),
      ];
      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);

      expect(branchNode.getLength()).toEqual(123);

      dispose(branchNode);
    });
  });

  describe('Has content', () => {
    it('should return false for empty node', () => {
      const branchNode = new BranchNodeWrapper();
      branchNode.render(fakeParentElement);

      expect(branchNode.hasContent()).toBe(false);

      dispose(branchNode);
    });

    it('should return false for node with empty nodes inside', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getEmptyContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getEmptyContent())
        ]),
        new LeafNodeWrapper(getEmptyContent()),
      ];
      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);

      expect(branchNode.hasContent()).toBe(false);

      dispose(branchNode);
    });

    it('should return true for node with not empty nodes inside', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getEmptyContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ];
      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);

      expect(branchNode.hasContent()).toBe(true);

      dispose(branchNode);
    });
  });

  describe('Apply text style', () => {
    it('should apply text style for leaf and branch nodes', () => {
      const styleToApply = TextStyle.BACKGROUND_COLOR;
      const styleConfiguration = {'color': '#F6C6CE'};
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ];
      const leafNode0ExpectedStyles = {
        'backgroundColor': [
          {
            'color': '#C1B098',
            'offsets': [{'start': 0, 'end': 10}]
          },
          {
            'color': '#F6C6CE',
            'offsets': [{'start': 10, 'end': 30}]
          }
        ],
        'font': [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{'start': 0, 'end': 30}]
        }]
      }
      const leafNode1ExpectedStyles = {
        'font': [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{'start': 0, 'end': 30}]
        }],
        'backgroundColor': [{
          'color': '#F6C6CE',
          'offsets': [{'start': 0, 'end': 24}]
        }]
      };
      const branchNode = new BranchNodeWrapper(branchNodeContent);

      branchNode.render(fakeParentElement);
      branchNode.applyTextStyle(styleToApply, styleConfiguration, 10, 55);

      expect(branchNode.getChildAt(0).getContent().getTextStyles()).toEqual(leafNode0ExpectedStyles);
      expect(branchNode.getChildAt(1).getChildAt(0).getContent().getTextStyles()).toEqual(leafNode1ExpectedStyles);

      dispose(branchNode);
    });

    it('should apply text style for whole node in the middle', () => {
      const styleToApply = TextStyle.BACKGROUND_COLOR;
      const styleConfiguration = {'color': '#F6C6CE'};
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ];
      const unmodifiedNodesStyles = {
        'backgroundColor': [{
          'color': '#C1B098',
          'offsets': [{'start': 0, 'end': 10}]
        }],
        'font': [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{'start': 0, 'end': 30}]
        }]
      };
      const modifiedNodeStyles = {
        'font': [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{'start': 0, 'end': 30}]
        }],
        'backgroundColor': [{
          'color': '#F6C6CE',
          'offsets': [{'start': 0, 'end': 30}]
        }]
      };
      const branchNode = new BranchNodeWrapper(branchNodeContent);

      branchNode.render(fakeParentElement);
      branchNode.applyTextStyle(styleToApply, styleConfiguration, 31, 61);

      expect(branchNode.getChildAt(0).getContent().getTextStyles()).toEqual(unmodifiedNodesStyles);
      expect(branchNode.getChildAt(1).getChildAt(0).getContent().getTextStyles()).toEqual(modifiedNodeStyles);
      expect(branchNode.getChildAt(2).getContent().getTextStyles()).toEqual(unmodifiedNodesStyles);

      dispose(branchNode);
    });
  });

  describe('Apply test styles', () => {
    it('should apply several styles to the node', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getTestContent()),
          new LeafNodeWrapper(getTestContent()),
        ]),
        new LeafNodeWrapper(getTestContent()),
      ];
      const stylesToApply = [
        {
          textStyle: TextStyle.STRIKETHROUGH,
          configuration: {},
          startOffset: 80,
          endOffset: 89
        },
        {
          textStyle: TextStyle.BACKGROUND_COLOR,
          configuration: {'color': '#F18F01'},
          startOffset: 0,
          endOffset: 5
        },
        {
          textStyle: TextStyle.STRIKETHROUGH,
          configuration: {},
          startOffset: 30,
          endOffset: 35
        },
        {
          textStyle: TextStyle.BACKGROUND_COLOR,
          configuration: {'color': '#F6C6CE'},
          startOffset: 20,
          endOffset: 75
        },
        {
          textStyle: TextStyle.BACKGROUND_COLOR,
          configuration: {'color': '#2E86AB'},
          startOffset: 70,
          endOffset: 115
        },
        {
          textStyle: TextStyle.BACKGROUND_COLOR,
          configuration: {'color': '#CCCCCC'},
          startOffset: 5,
          endOffset: 15
        },
        {
          textStyle: TextStyle.STRIKETHROUGH,
          configuration: {},
          startOffset: 90,
          endOffset: 114
        }
      ];
      const expectedStylesLeafNode0 = {
        'backgroundColor': [
          {'color': '#F18F01', 'offsets': [{'start': 0, 'end': 5}]},
          {'color': '#F6C6CE', 'offsets': [{'start': 20, 'end': 30}]},
          {'color': '#CCCCCC', 'offsets': [{'start': 5, 'end': 15}]}
        ],
        'font': [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{'start': 0, 'end': 30}]
        }]
      };
      const expectedStylesLeafNode1 = {
        'font': [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{'start': 0, 'end': 30}]
        }],
        'strikethrough': [{
          'offsets': [{'start': 0, 'end': 4}]
        }],
        'backgroundColor': [{
          'color': '#F6C6CE',
          'offsets': [{'start': 0, 'end': 30}]
        }]
      };
      const expectedStylesLeafNode2 = {
        'font': [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{'start': 0, 'end': 30}]
        }],
        'strikethrough': [{
          'offsets': [{'start': 18, 'end': 27}, {'start': 28, 'end': 30}]
        }],
        'backgroundColor': [
          {'color': '#F6C6CE', 'offsets': [{'start': 0, 'end': 8}]},
          {'color': '#2E86AB', 'offsets': [{'start': 8, 'end': 30}]}
        ]
      };
      const expectedStylesLeafNode3 = {
        'font': [{
          'variation': 'liberation sans:n4',
          'size': '14',
          'offsets': [{'start': 0, 'end': 30}]
        }],
        'backgroundColor': [{
          'color': '#2E86AB',
          'offsets': [{'start': 0, 'end': 22}]
        }],
        'strikethrough': [{
          'offsets': [{'start': 0, 'end': 21}]
        }]
      };
      const branchNode = new BranchNodeWrapper(branchNodeContent);

      branchNode.render(fakeParentElement);
      branchNode.applyTextStyles(stylesToApply);

      expect(branchNode.getLength()).toEqual(123);
      expect(branchNode.getChildAt(0).getContent().getTextStyles()).toEqual(expectedStylesLeafNode0);
      expect(branchNode.getChildAt(1).getChildAt(0).getContent().getTextStyles()).toEqual(expectedStylesLeafNode1);
      expect(branchNode.getChildAt(1).getChildAt(1).getContent().getTextStyles()).toEqual(expectedStylesLeafNode2);
      expect(branchNode.getChildAt(2).getContent().getTextStyles()).toEqual(expectedStylesLeafNode3);

      dispose(branchNode);
    });
  });

  describe('Get content', () => {
    it('should return concatenated content from all inner nodes', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ];
      const branchNode = new BranchNodeWrapper(branchNodeContent);
      const expectedText = '𐐀Lorem 𝌆iPsum DOLOR 𝌆sit amet.𐐀Lorem 𝌆iPsum DOLOR '
          + '𝌆sit amet.𐐀Lorem 𝌆iPsum DOLOR 𝌆sit amet.𐐀Lorem 𝌆iPsum DOLOR 𝌆si'
          + 't amet.';

      branchNode.render(fakeParentElement);
      const content = branchNode.getContent();

      expect(content.getText()).toEqual(expectedText);

      dispose(branchNode);
    });
  });

  describe('Get content in offset', () => {
    it('should return the part of the content of topmost node', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new LeafNodeWrapper(getTestContent()),
      ];

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);
      const contentInOffset = branchNode.getContentAt(10, 15);

      expect(contentInOffset).toBeTypeOf('object');
      expect(Object.keys(contentInOffset)).not.toHaveLength(0);
      expect(contentInOffset.getText()).toEqual('sum D');
      expect(contentInOffset.getTextStyles()).toEqual({
        font: [{
          variation: 'liberation sans:n4',
          size: '14',
          offsets: [{start: 0, end: 5}]
        }]
      });
      expect(contentInOffset.getDefaultStyles()).toEqual({
        font: {variation: 'liberation sans:n4', size: '14'}
      });

      dispose(branchNode);
    });

    it('should return empty content for the start and end offsets of the ' +
        'neighbor leaf nodes', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new LeafNodeWrapper(getTestContent()),
      ];
      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);
      const contentInOffset = branchNode.getContentAt(30, 31);

      expect(contentInOffset.getText()).toEqual('');
      expect(contentInOffset.getTextStyles()).toEqual({});
      expect(contentInOffset.getDefaultStyles()).toEqual({});
      expect(contentInOffset.getLength()).toEqual(0);

      dispose(branchNode);
    });

    it('should return empty content for the start and end offsets of the ' +
        'neighbor leaf and branch nodes', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ];
      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);
      const contentInOffset = branchNode.getContentAt(30, 31);

      expect(contentInOffset.getText()).toEqual('');
      expect(contentInOffset.getTextStyles()).toEqual({});
      expect(contentInOffset.getDefaultStyles()).toEqual({});
      expect(contentInOffset.getLength()).toEqual(0);

      dispose(branchNode);
    });

    it('should return content for neighboring leaf nodes', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new LeafNodeWrapper(getTestContent()),
      ];

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);
      const contentInOffset = branchNode.getContentAt(20, 44);

      expect(contentInOffset.getLength()).toEqual(23);
      expect(contentInOffset.getText()).toEqual('𝌆sit amet.𐐀Lorem 𝌆iPsum');

      dispose(branchNode);
    });

    it('should return content for neighboring leaf and branch nodes', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ];

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);
      const contentInOffset = branchNode.getContentAt(20, 44);

      expect(contentInOffset.getLength()).toEqual(23);
      expect(contentInOffset.getText()).toEqual('𝌆sit amet.𐐀Lorem 𝌆iPsum');

      dispose(branchNode);
    });
  });

  describe('Insert content', () => {
    const textToInsert = '1234567890qwertyuiopasdfghjkl.';
    const textStylesToInsert = {
      backgroundColor: [{
        color: '#37FF8B',
        offsets: [{start: 5, end: 15}]
      }],
      font: [{
        'variation': 'liberation serif:i4',
        'size': '12',
        offsets: [{start: 0, end: 30}]
      }]
    };

    it('should insert content to the first inner leaf node', () => {
      const contentToInsert =
          new Content(textToInsert, unsafeClone(textStylesToInsert));
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new LeafNodeWrapper(getTestContent()),
      ];

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);
      branchNode.insertContentAt(contentToInsert, 13);

      expect(branchNode.getContent().getText()).toEqual(
          '𐐀Lorem 𝌆iPsum1234567890qwertyuiopasdfghjkl. DOLOR 𝌆sit amet.𐐀Lorem '
          + '𝌆iPsum DOLOR 𝌆sit amet.');
      expect(branchNode.getContent().getTextStyles()).toEqual({
        'backgroundColor': [
          {
            'color': '#C1B098',
            'offsets': [{'start': 0, 'end': 10}, {'start': 60, 'end': 70}]
          },
          {
            'color': '#37FF8B',
            'offsets': [{'start': 18, 'end': 28}]
          }
        ],
        'font': [
          {
            'variation': 'liberation sans:n4',
            'size': '14',
            'offsets': [{'start': 0, 'end': 13}, {'start': 43, 'end': 90}]
          },
          {
            'variation': 'liberation serif:i4',
            'size': '12',
            'offsets': [{'start': 13, 'end': 43}]
          }
        ]
      });

      dispose(branchNode);
    });

    it('should insert content to the beginning of the second leaf node', () => {
      const contentToInsert =
          new Content(textToInsert, unsafeClone(textStylesToInsert));
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new LeafNodeWrapper(getTestContent()),
      ];

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);
      branchNode.insertContentAt(contentToInsert, 31);

      expect(branchNode.getContent().getText()).toEqual(
          testText + textToInsert + testText
      );
      expect(branchNode.getChildAt(1).getContent().getText()).toEqual(
          textToInsert + testText
      );

      dispose(branchNode);
    });

    it('should insert content to the beginning of the second node (branch)',
        () => {
          const contentToInsert =
              new Content(textToInsert, unsafeClone(textStylesToInsert));
          const branchNodeContent = [
            new LeafNodeWrapper(getTestContent()),
            new BranchNodeWrapper([
              new LeafNodeWrapper(getTestContent()),
              new LeafNodeWrapper(getTestContent())
            ]),
            new LeafNodeWrapper(getTestContent()),
          ];

          const branchNode = new BranchNodeWrapper(branchNodeContent);
          branchNode.render(fakeParentElement);
          branchNode.insertContentAt(contentToInsert, 31);

          expect(branchNode.getContent().getText()).toEqual(
              testText + textToInsert + testText + testText + testText
          );
          expect(branchNode.getChildAt(1).getContent().getText()).toEqual(
              textToInsert + testText + testText
          );

          dispose(branchNode);
        });

    it('should insert content to the beginning of the third leaf node',
        () => {
          const contentToInsert =
              new Content(textToInsert, unsafeClone(textStylesToInsert));
          const branchNodeContent = [
            new LeafNodeWrapper(getTestContent()),
            new BranchNodeWrapper([
              new LeafNodeWrapper(getTestContent()),
              new LeafNodeWrapper(getTestContent())
            ]),
            new LeafNodeWrapper(getTestContent()),
          ];

          const branchNode = new BranchNodeWrapper(branchNodeContent);
          branchNode.render(fakeParentElement);
          branchNode.insertContentAt(contentToInsert, 93);

          expect(branchNode.getContent().getText()).toEqual(
              testText + testText + testText + textToInsert + testText
          );
          expect(branchNode.getChildAt(2).getContent().getText()).toEqual(
              textToInsert + testText
          );

          dispose(branchNode);
        });
  });

  describe('Select node', () => {
    it('should select part of the branch node', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ]; // Total length: 123.

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);
      branchNode.select(14, 80);

      const selectionRange = branchNode.getSelectionRange();
      const firstLeafNode = branchNode.getChildAt(0);
      const thirdLeafNode = branchNode.getChildAt(1).getChildAt(1);

      expect(selectionRange.getStartOffset().getNode()).toEqual(firstLeafNode);
      expect(selectionRange.getStartOffset().getNodeOffset()).toEqual(14);
      expect(selectionRange.getStartOffset().getBranchNode()).toEqual(branchNode);
      expect(selectionRange.getStartOffset().getBranchNodeOffset()).toEqual(14);
      expect(selectionRange.getEndOffset().getNode()).toEqual(thirdLeafNode);
      expect(selectionRange.getEndOffset().getNodeOffset()).toEqual(18);
      expect(selectionRange.getEndOffset().getBranchNode()).toEqual(branchNode);
      expect(selectionRange.getEndOffset().getBranchNodeOffset()).toEqual(80);

      dispose(branchNode);
    });

    it('selection range should be collapsed', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ]; // Total length: 123.

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);
      branchNode.select(55, 55);

      const selectionRange = branchNode.getSelectionRange();

      expect(selectionRange).not.toBeNull();
      expect(selectionRange.getStartOffset().getNode()).toEqual(
          selectionRange.getEndOffset().getNode());
      expect(selectionRange.getStartOffset().getNodeOffset()).toEqual(
          selectionRange.getEndOffset().getNodeOffset());
      expect(selectionRange.getStartOffset().getBranchNode()).toEqual(
          selectionRange.getEndOffset().getBranchNode());
      expect(selectionRange.getStartOffset().getBranchNodeOffset()).toEqual(
          selectionRange.getEndOffset().getBranchNodeOffset());

      dispose(branchNode);
    });

    it('should select the first position of a node after the first in the branch node', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ]; // Total length: 123.

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);
      branchNode.select(61, 62);

      const selectionRange = branchNode.getSelectionRange();
      const secondLeafNode = branchNode.getChildAt(1).getChildAt(0);
      const thirdLeafNode = branchNode.getChildAt(1).getChildAt(1);

      expect(selectionRange.getStartOffset().getNode()).toEqual(secondLeafNode);
      expect(selectionRange.getStartOffset().getNodeOffset()).toEqual(30);
      expect(selectionRange.getStartOffset().getBranchNode()).toEqual(branchNode);
      expect(selectionRange.getStartOffset().getBranchNodeOffset()).toEqual(61);
      expect(selectionRange.getEndOffset().getNode()).toEqual(thirdLeafNode);
      expect(selectionRange.getEndOffset().getNodeOffset()).toEqual(0);
      expect(selectionRange.getEndOffset().getBranchNode()).toEqual(branchNode);
      expect(selectionRange.getEndOffset().getBranchNodeOffset()).toEqual(62);

      dispose(branchNode);
    });
  });

  describe('Unselect node', () => {
    it('should unselect selected nodes content', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ]; // Total length: 123.

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);
      branchNode.select(14, 80);

      const selectionRange = branchNode.getSelectionRange();
      expect(selectionRange.getStartOffset().getNodeOffset()).toEqual(14);
      expect(selectionRange.getEndOffset().getNodeOffset()).toEqual(18);

      branchNode.unselect();

      expect(branchNode.getSelectionRange()).toBeNull();

      dispose(branchNode);
    });

    it('should unselect collapsed selection', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ]; // Total length: 123.

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      const secondLeafNode = branchNode.getChildAt(1).getChildAt(0);
      branchNode.render(fakeParentElement);
      branchNode.select(55, 55);

      expect(branchNode.getSelectionRange()).not.toBeNull();
      expect(secondLeafNode.getSelectionRange()).not.toBeNull();

      branchNode.unselect();

      expect(branchNode.getSelectionRange()).toBeNull();
      expect(secondLeafNode.getSelectionRange()).toBeNull();

      dispose(branchNode);
    });
  });

  describe('Whether the node is fully selected', () => {
    it('should return false for unselected node', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ]; // Total length: 123.

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);

      expect(branchNode.isSelectedEntirely()).toBe(false);

      dispose(branchNode);
    });

    it('should return false for partially selected node', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ]; // Total length: 123.

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);
      branchNode.select(14, 80);

      expect(branchNode.isSelectedEntirely()).toBe(false);

      dispose(branchNode);
    });

    it('should return true for fully selected node', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ]; // Total length: 123.

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);
      branchNode.select(0, 123);

      expect(branchNode.isSelectedEntirely()).toBe(true);

      dispose(branchNode);
    });
  });

  describe('Selected content', () => {
    it('should return selected content', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ]; // Total length: 123.

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);
      branchNode.select(14, 75);

      const selectedContent = branchNode.getSelectedContent();
      expect(selectedContent.getText()).toEqual(
          'DOLOR 𝌆sit amet.𐐀Lorem 𝌆iPsum DOLOR 𝌆sit amet.𐐀Lorem 𝌆iPsum');
      expect(selectedContent.getLength()).toEqual(59);

      dispose(branchNode);
    });
  });

  describe('Apply node styles', () => {
    it('should not apply node style for branch node without selection', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ]; // Total length: 123.

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      const firstLeafNode = branchNode.getChildAt(0);
      const secondLeafNode = branchNode.getChildAt(1).getChildAt(0);
      const thirdLeafNode = branchNode.getChildAt(1).getChildAt(1);
      branchNode.render(fakeParentElement);

      expect(firstLeafNode.getContent().getNodeStyle(NodeStyle.TEXT_ALIGN)).toEqual(TextAlign.LEFT);
      expect(secondLeafNode.getContent().getNodeStyle(NodeStyle.TEXT_ALIGN)).toEqual(TextAlign.LEFT);
      expect(thirdLeafNode.getContent().getNodeStyle(NodeStyle.TEXT_ALIGN)).toEqual(TextAlign.LEFT);

      branchNode.applyNodeStyle(NodeStyle.TEXT_ALIGN, TextAlign.JUSTIFY);

      expect(firstLeafNode.getContent().getNodeStyle(NodeStyle.TEXT_ALIGN)).toEqual(TextAlign.JUSTIFY);
      expect(secondLeafNode.getContent().getNodeStyle(NodeStyle.TEXT_ALIGN)).toEqual(TextAlign.JUSTIFY);
      expect(thirdLeafNode.getContent().getNodeStyle(NodeStyle.TEXT_ALIGN)).toEqual(TextAlign.JUSTIFY);

      dispose(branchNode);
    });

    it('should apply node style in the caret position', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ]; // Total length: 123.

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      const firstLeafNode = branchNode.getChildAt(0);
      const secondLeafNode = branchNode.getChildAt(1).getChildAt(0);
      const thirdLeafNode = branchNode.getChildAt(1).getChildAt(1);
      branchNode.render(fakeParentElement);

      expect(firstLeafNode.getContent().getNodeStyle(NodeStyle.TEXT_ALIGN)).toEqual(TextAlign.LEFT);
      expect(secondLeafNode.getContent().getNodeStyle(NodeStyle.TEXT_ALIGN)).toEqual(TextAlign.LEFT);
      expect(thirdLeafNode.getContent().getNodeStyle(NodeStyle.TEXT_ALIGN)).toEqual(TextAlign.LEFT);

      branchNode.select(40, 40);
      branchNode.applyNodeStyle(NodeStyle.TEXT_ALIGN, TextAlign.CENTER);

      expect(firstLeafNode.getContent().getNodeStyle(NodeStyle.TEXT_ALIGN)).toEqual(TextAlign.LEFT);
      expect(secondLeafNode.getContent().getNodeStyle(NodeStyle.TEXT_ALIGN)).toEqual(TextAlign.CENTER);
      expect(thirdLeafNode.getContent().getNodeStyle(NodeStyle.TEXT_ALIGN)).toEqual(TextAlign.LEFT);

      dispose(branchNode);
    });

    it('should apply style for several selected nodes', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ]; // Total length: 123.

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      const firstLeafNode = branchNode.getChildAt(0);
      const secondLeafNode = branchNode.getChildAt(1).getChildAt(0);
      const thirdLeafNode = branchNode.getChildAt(1).getChildAt(1);
      const fourthLeafNode = branchNode.getChildAt(2);
      branchNode.render(fakeParentElement);

      expect(firstLeafNode.getContent().getNodeStyle(NodeStyle.TEXT_ALIGN)).toEqual(TextAlign.LEFT);
      expect(secondLeafNode.getContent().getNodeStyle(NodeStyle.TEXT_ALIGN)).toEqual(TextAlign.LEFT);
      expect(thirdLeafNode.getContent().getNodeStyle(NodeStyle.TEXT_ALIGN)).toEqual(TextAlign.LEFT);
      expect(fourthLeafNode.getContent().getNodeStyle(NodeStyle.TEXT_ALIGN)).toEqual(TextAlign.LEFT);

      branchNode.select(40, 80);
      branchNode.applyNodeStyle(NodeStyle.TEXT_ALIGN, TextAlign.CENTER);

      expect(firstLeafNode.getContent().getNodeStyle(NodeStyle.TEXT_ALIGN)).toEqual(TextAlign.LEFT);
      expect(secondLeafNode.getContent().getNodeStyle(NodeStyle.TEXT_ALIGN)).toEqual(TextAlign.CENTER);
      expect(thirdLeafNode.getContent().getNodeStyle(NodeStyle.TEXT_ALIGN)).toEqual(TextAlign.CENTER);
      expect(fourthLeafNode.getContent().getNodeStyle(NodeStyle.TEXT_ALIGN)).toEqual(TextAlign.LEFT);

      dispose(branchNode);
    });
  });

  describe('toModel', () => {
    it('should return model for branch node', () => {
      const middleNode =
          new BranchNodeWrapper([
            new Paragraph(getTestContent()),
            new Paragraph(getTestContent())
          ]);
      const branchNodeContent = [
        new Paragraph(getTestContent()),
        middleNode,
        new Paragraph(getTestContent()),
      ];

      const expectedModel = new BranchNodeModel();
      expectedModel.nodeType = 'FakeBranchNode';
      expectedModel.nodeStyles = {};
      expectedModel.childNodes = [
        new LeafNodeModel(),
        new BranchNodeModel(),
        new LeafNodeModel(),
      ];
      expectedModel.childNodes[0].nodeType = NodeType.PARAGRAPH;
      expectedModel.childNodes[0].content = new NodeContentModel();
      expectedModel.childNodes[0].content.text = testText;
      expectedModel.childNodes[0].content.nodeStyles = {};
      expectedModel.childNodes[0].content.styles = {
        "backgroundColor": [
          {
            "color": "#C1B098",
            "offsets": [
              {
                "start": 0,
                "end": 10
              }
            ]
          }
        ],
        "font": [
          {
            "variation": "liberation sans:n4",
            "size": "14",
            "offsets": [
              {
                "start": 0,
                "end": 30
              }
            ]
          }
        ]
      };
      expectedModel.childNodes[2].nodeType = NodeType.PARAGRAPH;
      expectedModel.childNodes[2].content = new NodeContentModel();
      expectedModel.childNodes[2].content.text = testText;
      expectedModel.childNodes[2].content.nodeStyles = {};
      expectedModel.childNodes[2].content.styles = {
        "backgroundColor": [
          {
            "color": "#C1B098",
            "offsets": [
              {
                "start": 0,
                "end": 10
              }
            ]
          }
        ],
        "font": [
          {
            "variation": "liberation sans:n4",
            "size": "14",
            "offsets": [
              {
                "start": 0,
                "end": 30
              }
            ]
          }
        ]
      };
      expectedModel.childNodes[1].nodeType = 'FakeBranchNode';
      expectedModel.childNodes[1].nodeStyles = {};
      expectedModel.childNodes[1].childNodes = [
        new LeafNodeModel(),
        new LeafNodeModel(),
      ];
      expectedModel.childNodes[1].childNodes[0].nodeType = NodeType.PARAGRAPH;
      expectedModel.childNodes[1].childNodes[0].content = new NodeContentModel();
      expectedModel.childNodes[1].childNodes[0].content.text = testText;
      expectedModel.childNodes[1].childNodes[0].content.styles = {
        "backgroundColor": [
          {
            "color": "#C1B098",
            "offsets": [
              {
                "start": 0,
                "end": 10
              }
            ]
          }
        ],
        "font": [
          {
            "variation": "liberation sans:n4",
            "size": "14",
            "offsets": [
              {
                "start": 0,
                "end": 30
              }
            ]
          }
        ]
      };
      expectedModel.childNodes[1].childNodes[0].content.nodeStyles = {};
      expectedModel.childNodes[1].childNodes[1].nodeType = NodeType.PARAGRAPH;
      expectedModel.childNodes[1].childNodes[1].content = new NodeContentModel();
      expectedModel.childNodes[1].childNodes[1].content.text = testText;
      expectedModel.childNodes[1].childNodes[1].content.styles = {
        "backgroundColor": [
          {
            "color": "#C1B098",
            "offsets": [
              {
                "start": 0,
                "end": 10
              }
            ]
          }
        ],
        "font": [
          {
            "variation": "liberation sans:n4",
            "size": "14",
            "offsets": [
              {
                "start": 0,
                "end": 30
              }
            ]
          }
        ]
      };
      expectedModel.childNodes[1].childNodes[1].content.nodeStyles = {};

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);

      expect(branchNode.toModel()).toEqual(expectedModel);

      dispose(branchNode);
    });

    it('should return model for branch node selection', () => {
      const middleNode =
          new BranchNodeWrapper([
            new Paragraph(getTestContent()),
            new Paragraph(getTestContent())
          ]);
      const branchNodeContent = [
        new Paragraph(getTestContent()),
        middleNode,
        new Paragraph(getTestContent()),
      ];

      const expectedModel = new BranchNodeModel();
      expectedModel.nodeType = 'FakeBranchNode';
      expectedModel.nodeStyles = {};
      expectedModel.childNodes = [
        new LeafNodeModel(),
        new BranchNodeModel(),
      ];
      expectedModel.childNodes[0].nodeType = NodeType.PARAGRAPH;
      expectedModel.childNodes[0].content = new NodeContentModel();
      expectedModel.childNodes[0].content.text = ' 𝌆sit amet.';
      expectedModel.childNodes[0].content.nodeStyles = {};
      expectedModel.childNodes[0].content.styles = {
        "font": [
          {
            "variation": "liberation sans:n4",
            "size": "14",
            "offsets": [
              {
                "start": 0,
                "end": 11
              }
            ]
          }
        ]
      };
      expectedModel.childNodes[1].nodeType = 'FakeBranchNode';
      expectedModel.childNodes[1].nodeStyles = {};
      expectedModel.childNodes[1].childNodes = [
        new LeafNodeModel(),
        new LeafNodeModel(),
      ];
      expectedModel.childNodes[1].childNodes[0].nodeType = NodeType.PARAGRAPH;
      expectedModel.childNodes[1].childNodes[0].content = new NodeContentModel();
      expectedModel.childNodes[1].childNodes[0].content.text = testText;
      expectedModel.childNodes[1].childNodes[0].content.styles = {
        "backgroundColor": [
          {
            "color": "#C1B098",
            "offsets": [
              {
                "start": 0,
                "end": 10
              }
            ]
          }
        ],
        "font": [
          {
            "variation": "liberation sans:n4",
            "size": "14",
            "offsets": [
              {
                "start": 0,
                "end": 30
              }
            ]
          }
        ]
      };
      expectedModel.childNodes[1].childNodes[0].content.nodeStyles = {};
      expectedModel.childNodes[1].childNodes[1].nodeType = NodeType.PARAGRAPH;
      expectedModel.childNodes[1].childNodes[1].content = new NodeContentModel();
      expectedModel.childNodes[1].childNodes[1].content.text = '𐐀Lorem 𝌆iPsum DOLO';
      expectedModel.childNodes[1].childNodes[1].content.styles = {
        "backgroundColor": [
          {
            "color": "#C1B098",
            "offsets": [
              {
                "start": 0,
                "end": 10
              }
            ]
          }
        ],
        "font": [
          {
            "variation": "liberation sans:n4",
            "size": "14",
            "offsets": [
              {
                "start": 0,
                "end": 18
              }
            ]
          }
        ]
      };
      expectedModel.childNodes[1].childNodes[1].content.nodeStyles = {};

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);
      branchNode.select(19, 80);

      expect(branchNode.toModel(true)).toEqual(expectedModel);

      dispose(branchNode);
    });
  });

  describe('getBottommostOffsetByX', () => {
    it('should return bottommost offset in the node by X axis', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ]; // Total length: 123.

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);

      const testRangeOffset =
          /** @type {!RangeOffset} */(branchNode.getRangeOffsetForOffset(100));
      const bottommostOffset =
          /** @type {!RangeOffset} */
          (branchNode.getBottommostOffsetByX(testRangeOffset.getViewportBounds().left));
      const bottommostNodeInfo = bottommostOffset.getNodeOffsetInfo();

      expect(bottommostNodeInfo.getBranchNode()).toEqual(branchNode);
      expect(bottommostNodeInfo.getBranchNodeOffset()).toEqual(100);
      expect(NodeOffsetInfo.equals(
          testRangeOffset.getNodeOffsetInfo(),
          bottommostOffset.getNodeOffsetInfo())).toBe(true);

      dispose(branchNode);
    });
  });

  describe('getTopmostOffsetByX', () => {
    it('should return topmost offset in the node by X axis', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ]; // Total length: 123.

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);

      const testRangeOffset =
          /** @type {!RangeOffset} */(branchNode.getRangeOffsetForOffset(25));
      const topmostOffset =
          /** @type {!RangeOffset} */
          (branchNode.getTopmostOffsetByX(testRangeOffset.getViewportBounds().left));
      const topmostNodeInfo = topmostOffset.getNodeOffsetInfo();

      expect(topmostNodeInfo.getBranchNode()).toEqual(branchNode);
      expect(topmostNodeInfo.getBranchNodeOffset()).toEqual(25);
      expect(NodeOffsetInfo.equals(
          testRangeOffset.getNodeOffsetInfo(),
          topmostOffset.getNodeOffsetInfo())).toBe(true);

      dispose(branchNode);
    });
  });

  describe('getOffsetBelow', () => {
    it('should return offset below inside the multiline node', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getLongTextTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ];

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);
      const startOffset =
          /** @type {!RangeOffset} */(branchNode.getRangeOffsetForOffset(181));
      /** @type {!RangeOffset|undefined} */
      const offsetBelow =
          branchNode.getOffsetBelow(startOffset, startOffset.getNodeBounds().left);

      expect(offsetBelow.getNode()).toEqual(startOffset.getNode());
      expect(offsetBelow.getNodeOffsetInfo().getLineIndex()).toEqual(
          startOffset.getNodeOffsetInfo().getLineIndex() + 1);
      expect(offsetBelow.getNodeOffsetInfo().getBranchNode()).toEqual(
          startOffset.getNodeOffsetInfo().getBranchNode());
      expect(offsetBelow.getNodeBounds().top).toBeGreaterThan(
          startOffset.getNodeBounds().top);

      dispose(branchNode);
    });

    it('should return offset below inside inner branch node', () => {
      const expectedNode = new LeafNodeWrapper(getTestContent());
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getLongTextTestContent()),
          expectedNode
        ]),
        new LeafNodeWrapper(getTestContent()),
      ];

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);
      const startOffset =
          /** @type {!RangeOffset} */(branchNode.getRangeOffsetForOffset(460));
      /** @type {!RangeOffset|undefined} */
      const offsetBelow =
          branchNode.getOffsetBelow(startOffset, startOffset.getNodeBounds().left);

      expect(offsetBelow.getNode()).toEqual(expectedNode);
      expect(offsetBelow.getNodeOffsetInfo().getLineIndex()).toEqual(0);
      expect(offsetBelow.getNodeOffsetInfo().getBranchNode()).toEqual(
          startOffset.getNodeOffsetInfo().getBranchNode());
      expect(offsetBelow.getViewportBounds().top).toBeGreaterThan(
          startOffset.getViewportBounds().top);

      dispose(branchNode);
    });

    it('should return offset next to inner branch node', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getLongTextTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ];

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);
      const startOffset =
          /** @type {!RangeOffset} */(branchNode.getRangeOffsetForOffset(486));
      /** @type {!RangeOffset|undefined} */
      const offsetBelow =
          branchNode.getOffsetBelow(startOffset, startOffset.getNodeBounds().left);

      expect(offsetBelow.getNode()).toEqual(branchNode.getChildAt(2));
      expect(offsetBelow.getNodeOffsetInfo().getLineOffset()).toEqual(
          startOffset.getNodeOffsetInfo().getLineOffset());
      expect(offsetBelow.getNodeOffsetInfo().getLineIndex()).toEqual(0);
      expect(offsetBelow.getNodeOffsetInfo().getBranchNodeOffset()).toBeGreaterThan(
          startOffset.getNodeOffsetInfo().getBranchNodeOffset());
      expect(offsetBelow.getViewportBounds().top).toBeGreaterThan(
          startOffset.getViewportBounds().top);

      dispose(branchNode);
    });

    it('should return undefined', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getLongTextTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ];

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);
      const startOffset =
          /** @type {!RangeOffset} */(branchNode.getRangeOffsetForOffset(517));
      /** @type {!RangeOffset|undefined} */
      const offsetBelow =
          branchNode.getOffsetBelow(startOffset, startOffset.getNodeBounds().left);

      expect(offsetBelow).toBeUndefined();

      dispose(branchNode);
    });
  });

  describe('getOffsetAbove', () => {
    it('should return offset above inside the multiline node', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getLongTextTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ];

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);
      const startOffset =
          /** @type {!RangeOffset} */(branchNode.getRangeOffsetForOffset(181));
      /** @type {!RangeOffset|undefined} */
      const offsetAbove =
          branchNode.getOffsetAbove(startOffset, startOffset.getNodeBounds().left);

      expect(offsetAbove.getNode()).toEqual(startOffset.getNode());
      expect(offsetAbove.getNodeOffsetInfo().getLineIndex()).toEqual(
          startOffset.getNodeOffsetInfo().getLineIndex() - 1);
      expect(offsetAbove.getNodeOffsetInfo().getBranchNode()).toEqual(
          startOffset.getNodeOffsetInfo().getBranchNode());
      expect(offsetAbove.getNodeOffsetInfo().getBranchNodeOffset()).toBeLessThan(
          startOffset.getNodeOffsetInfo().getBranchNodeOffset());
      expect(offsetAbove.getNodeBounds().top).toBeLessThan(
          startOffset.getNodeBounds().top);

      dispose(branchNode);
    });

    it('should return bottommost offset of the node above', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getLongTextTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ];

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);
      const startOffset =
          /** @type {!RangeOffset} */(branchNode.getRangeOffsetForOffset(45));
      /** @type {!RangeOffset|undefined} */
      const offsetAbove =
          branchNode.getOffsetAbove(startOffset, startOffset.getNodeBounds().left);

      expect(offsetAbove.getNode()).toEqual(branchNode.getChildAt(0));
      expect(offsetAbove.getNodeOffsetInfo().getLineIndex()).toEqual(0);
      expect(offsetAbove.getNodeOffsetInfo().getBranchNode()).toEqual(
          startOffset.getNodeOffsetInfo().getBranchNode());
      expect(offsetAbove.getNodeOffsetInfo().getBranchNodeOffset()).toBeLessThan(
          startOffset.getNodeOffsetInfo().getBranchNodeOffset());
      expect(offsetAbove.getViewportBounds().top).toBeLessThan(
          startOffset.getViewportBounds().top);

      dispose(branchNode);
    });

    it('should return undefined', () => {
      const longTextContent = new Content(longText, longTextStyles);
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(longTextContent),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ];

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);
      const startOffset =
          /** @type {!RangeOffset} */(branchNode.getRangeOffsetForOffset(15));
      /** @type {!RangeOffset|undefined} */
      const offsetAbove =
          branchNode.getOffsetAbove(startOffset, startOffset.getNodeBounds().left);

      expect(offsetAbove).toBeUndefined();

      dispose(branchNode);
    });
  });

  describe('getRangeOffsetAround', () => {
    it('should return char left to offset', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getLongTextTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ];

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);

      const result1 =
          branchNode.getRangeOffsetAround(
              15, DIRECTIONS.BACKWARD, GRANULARITY.CHAR);
      const result2 =
          branchNode.getRangeOffsetAround(
              50, DIRECTIONS.BACKWARD, GRANULARITY.CHAR);
      const result3 =
          branchNode.getRangeOffsetAround(
              31, DIRECTIONS.BACKWARD, GRANULARITY.CHAR);

      expect(result1.getNodeOffsetInfo().getBranchNode()).toEqual(branchNode);
      expect(result1.getNodeOffsetInfo().getBranchNodeOffset()).toEqual(14);
      expect(result1.getNodeOffsetInfo().getNode()).toEqual(branchNode.getChildAt(0));
      expect(result1.getNodeOffsetInfo().getLineOffset()).toEqual(14);
      expect(result1.getNodeOffsetInfo().getLineIndex()).toEqual(0);

      expect(result2.getNodeOffsetInfo().getBranchNode()).toEqual(branchNode);
      expect(result2.getNodeOffsetInfo().getBranchNodeOffset()).toEqual(49);
      expect(result2.getNodeOffsetInfo().getNode()).toEqual(
          branchNode.getChildAt(1).getChildAt(0));
      expect(result2.getNodeOffsetInfo().getLineOffset()).toEqual(18);
      expect(result2.getNodeOffsetInfo().getLineIndex()).toEqual(0);

      expect(result3.getNodeOffsetInfo().getBranchNode()).toEqual(branchNode);
      expect(result3.getNodeOffsetInfo().getBranchNodeOffset()).toEqual(30);
      expect(result3.getNodeOffsetInfo().getNode()).toEqual(branchNode.getChildAt(0));
      expect(result3.getNodeOffsetInfo().getLineOffset()).toEqual(30);
      expect(result3.getNodeOffsetInfo().getLineIndex()).toEqual(0);

      dispose(branchNode);
    });

    it('should return null', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getLongTextTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ];

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);

      const result =
          branchNode.getRangeOffsetAround(
              0, DIRECTIONS.BACKWARD, GRANULARITY.CHAR);

      expect(result).toBeNull();

      dispose(branchNode);
    });
  });

  describe('getRangeOffsetFromPoint', () => {
    it('should return 0 offset for first line of the first node', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getLongTextTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ];

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);

      let rangeOffset = branchNode.getRangeOffsetFromPoint(0, 0);

      expect(rangeOffset.getNodeOffsetInfo().getLineIndex()).toEqual(0);
      expect(rangeOffset.getNodeOffsetInfo().getNodeOffset()).toEqual(0);
      expect(rangeOffset.getNodeOffsetInfo().getLineOffset()).toEqual(0);
      expect(rangeOffset.getNodeOffsetInfo().getBranchNode()).toEqual(branchNode);
      expect(rangeOffset.getNodeOffsetInfo().getBranchNodeOffset()).toEqual(0);

      dispose(branchNode);
    });

    it('should return last offset for first line of the first node', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getLongTextTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ];

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);

      let rangeOffset = branchNode.getRangeOffsetFromPoint(2000, 0);

      expect(rangeOffset.getNodeOffsetInfo().getLineIndex()).toEqual(0);
      expect(rangeOffset.getNodeOffsetInfo().getLineOffset()).toEqual(30);
      expect(rangeOffset.getNodeOffsetInfo().getBranchNode()).toEqual(branchNode);
      expect(rangeOffset.getNodeOffsetInfo().getBranchNodeOffset()).toEqual(30);

      dispose(branchNode);
    });

    it('should return left lower offset position of the branch node', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getLongTextTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ];

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);

      let rangeOffset = branchNode.getRangeOffsetFromPoint(0, 2000);

      expect(rangeOffset.getNodeOffsetInfo().getLineIndex()).toEqual(0);
      expect(rangeOffset.getNodeOffsetInfo().getLineOffset()).toEqual(0);
      expect(rangeOffset.getNodeOffsetInfo().getBranchNode()).toEqual(branchNode);
      expect(rangeOffset.getNodeOffsetInfo().getBranchNodeOffset()).toEqual(504);
      expect(rangeOffset.getNodeOffsetInfo().getNode()).toEqual(
          branchNode.getChildAt(2));

      dispose(branchNode);
    });

    it('should return exact position for screen point', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getLongTextTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ];

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);

      const testRangeOffset = branchNode.getRangeOffsetForOffset(440);
      const testBounds = testRangeOffset.getViewportBounds();
      const x = testBounds.left;
      const y = testBounds.top + (testBounds.height / 2);
      const rangeOffset = branchNode.getRangeOffsetFromPoint(x, y);

      expect(rangeOffset.getNodeOffsetInfo().getNode()).toEqual(
          testRangeOffset.getNodeOffsetInfo().getNode());
      expect(rangeOffset.getNodeOffsetInfo().getNodeOffset()).toEqual(
          testRangeOffset.getNodeOffsetInfo().getNodeOffset());
      expect(rangeOffset.getNodeOffsetInfo().getBranchNode()).toEqual(branchNode);
      expect(rangeOffset.getNodeOffsetInfo().getBranchNodeOffset()).toEqual(440);

      dispose(branchNode);
    });
  });

  describe('getWordRangeOffsetFromOffset', () => {
    it('should return word range by offset in the middle of the word', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getLongTextTestContent()),
          new LeafNodeWrapper(getTestContent())
        ]),
        new LeafNodeWrapper(getTestContent()),
      ];

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);

      const wordRange = branchNode.getWordRangeOffsetFromOffset(45);
      const startOffset = wordRange.getStartRangeOffset().getNodeOffsetInfo().getBranchNodeOffset();
      const endOffset = wordRange.getEndRangeOffset().getNodeOffsetInfo().getBranchNodeOffset();
      const word = branchNode.getContentAt(startOffset, endOffset);

      expect(word.getText()).toEqual('dolor');

      dispose(branchNode);
    });
  });

  describe('getNodeStyles', () => {
    it('should return styles for given offset', () => {
      const firstChildNode = new LeafNodeWrapper(getTestContent());
      const secondChildNode = new BranchNodeWrapper([
        new LeafNodeWrapper(getLongTextTestContent()),
        new LeafNodeWrapper(getTestContent())
      ]);
      const thirdChildNode = new LeafNodeWrapper(getTestContent());
      const branchNodeContent = [
        firstChildNode,
        secondChildNode,
        thirdChildNode,
      ];

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);
      firstChildNode.applyNodeStyle(NodeStyle.TEXT_ALIGN, TextAlign.JUSTIFY);
      secondChildNode.applyNodeStyle(NodeStyle.TEXT_ALIGN, TextAlign.JUSTIFY);
      thirdChildNode.applyNodeStyle(NodeStyle.TEXT_ALIGN, TextAlign.LEFT);

      const nodeStyles1 = branchNode.getNodeStyles(6, 60);
      const nodeStyles2 = branchNode.getNodeStyles(6);

      expect(nodeStyles1.textAlign).toEqual(TextAlign.JUSTIFY);
      expect(nodeStyles2.textAlign).toBeNull();

      dispose(branchNode);
    });
  });

  describe('getBottommostLeafNodeOffset', () => {
    it('should return the bottommost leaf node offset', () => {
      const bottommostLeafNode = new LeafNodeWrapper(getTestContent());
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getTestContent()),
          new LeafNodeWrapper(getTestContent()),
          new BranchNodeWrapper([
            new LeafNodeWrapper(getTestContent()),
            bottommostLeafNode,
          ]),
        ]),
      ];

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);
      const rangeOffset = branchNode.getBottommostLeafNodeOffset();

      expect(rangeOffset.getNode()).toEqual(bottommostLeafNode);
      expect(rangeOffset.getNodeOffsetInfo().getRootNode()).toEqual(branchNode);
      expect(rangeOffset.getNodeOffsetInfo().getNodeOffset()).toEqual(0);
      expect(rangeOffset.getNodeOffsetInfo().getRootNodeOffset()).not.toEqual(0);

      dispose(branchNode);
    });
  });

  describe('getInnerNodeAboveNodeInOffset', () => {
    it('should return inner node above node in offset', () => {
      const expectedNode = new LeafNodeWrapper(getTestContent());
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getTestContent()),
          new BranchNodeWrapper([
            new LeafNodeWrapper(getTestContent()),
            expectedNode,
          ]),
          new BranchNodeWrapper([
            new LeafNodeWrapper(getTestContent()),
            new LeafNodeWrapper(getTestContent()),
          ]),
        ]),
      ];

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);
      const rangeOffset = branchNode.getRangeOffsetForOffset(130);
      const offsetInOffset =
          branchNode.getInnerNodeAboveNodeInOffset(/** @type {!RangeOffset} */rangeOffset);

      expect(offsetInOffset.getNode()).toEqual(expectedNode);
      expect(offsetInOffset.getNodeOffsetInfo().getNodeOffset()).toEqual(0);

      dispose(branchNode);
    });
  });

  describe('getInnerNodeBelowNodeInOffset', () => {
    it('should return inner node below node in offset', () => {
      const expectedNode = new LeafNodeWrapper(getTestContent());
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getTestContent()),
          new BranchNodeWrapper([
            new LeafNodeWrapper(getTestContent()),
            new LeafNodeWrapper(getTestContent()),
          ]),
          new BranchNodeWrapper([
            expectedNode,
            new LeafNodeWrapper(getTestContent()),
          ]),
        ]),
      ];

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);
      const rangeOffset = branchNode.getRangeOffsetForOffset(100);
      const offsetInOffset = branchNode.getInnerNodeBelowNodeInOffset(/** @type {!RangeOffset} */rangeOffset);

      expect(offsetInOffset.getNode()).toEqual(expectedNode);
      expect(offsetInOffset.getNodeOffsetInfo().getNodeOffset()).toEqual(0);

      dispose(branchNode);
    });
  });

  describe('toPlainText', () => {
    it('should return plain text', () => {
      const branchNodeContent = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getTestContent()),
          new BranchNodeWrapper([
            new LeafNodeWrapper(getTestContent()),
          ]),
          new BranchNodeWrapper([
            new LeafNodeWrapper(getTestContent()),
          ]),
        ]),
      ];

      const branchNode = new BranchNodeWrapper(branchNodeContent);
      branchNode.render(fakeParentElement);

      expect(branchNode.toPlainText()).toEqual([testText, testText, testText, testText].join('\n'));
      expect(branchNode.toPlainText(0, 30)).toEqual(testText);

      dispose(branchNode);
    });
  });

  describe('merge', () => {
    it('should merge two branch nodes', () => {
      const branchNodeContent1 = [
        new LeafNodeWrapper(getTestContent()),
        new BranchNodeWrapper([
          new LeafNodeWrapper(getTestContent()),
          new BranchNodeWrapper([
            new LeafNodeWrapper(getTestContent()),
          ]),
          new BranchNodeWrapper([
            new LeafNodeWrapper(getTestContent()),
          ]),
        ]),
      ];
      const branchNodeContent2 = [
        new LeafNodeWrapper(getTestContent()),
      ];
      const branchNode1 = new BranchNodeWrapper(branchNodeContent1);
      const branchNode2 = new BranchNodeWrapper(branchNodeContent2);
      branchNode1.merge(branchNode2);

      expect(branchNode1.getChildCount()).toEqual(3);
      expect(branchNode2.getChildCount()).toEqual(0);

      dispose(branchNode1);
      dispose(branchNode2);
    });
  });
});
