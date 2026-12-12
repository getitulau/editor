// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/command/superscript_command.ts.
 */
import {DocumentModel, NodeModel} from '../../src/typedefs.ts';
import {Document} from '../../src/document/document.js';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {Range} from '../../src/range/range.js';
import {SubscriptCommand} from '../../src/command/subscript_command.ts';
import {SuperscriptCommand} from '../../src/command/superscript_command.ts';
import {TextStyle} from '../../src/style/text/text_style.ts';
import {createElement, removeChildren, removeNode} from '../../src/utils/dom.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {waitFor} from '../helpers.js';
import {KeyHandler} from '../../src/events/key_handler.ts';

describe('SuperscriptCommand', () => {
  /** @const {!Element} */
  const fakeEditorContainer = createElement('div');
  fakeEditorContainer.id = EditorRenderer.EDITOR_CONTENT_ID;

  /** @type {!KeyHandler} */
  let keyHandler;

  /** @type {!DocumentModel} */
  let documentModel;

  /** @type {!Document} */
  let doc;

  /** @return {!NodeModel} */
  function getTestParagraphModel() {
    return Object.assign(new NodeModel, {
      'nodeType': 'paragraph',
      'content': {
        'text': 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '
            + 'Pellentesque interdum dapibus pharetra. Aliquam erat '
            + 'volutpat. Curabitur eget nunc turpis. Sed vulputate tincidunt '
            + 'mauris a rhoncus. Nullam at euismod est, vel congue neque. '
            + 'Vestibulum ante ipsum primis in faucibus orci luctus et '
            + 'ultrices posuere cubilia Curae; Vestibulum justo dui, posuere '
            + 'non tincidunt sit amet, tristique non tellus. Sed malesuada, '
            + 'diam non efficitur maximus, felis metus pellentesque velit, '
            + 'in tempor dolor metus vitae metus. Proin consectetur massa ut '
            + 'lorem auctor, eget porttitor elit tincidunt. Nunc risus nisl, '
            + 'scelerisque a elit blandit, faucibus gravida tellus. Proin '
            + 'sed neque in urna fermentum pretium eget ut dolor. Nunc non '
            + 'aliquet justo, tincidunt pharetra sapien. Sed fermentum '
            + 'fermentum dolor, consectetur iaculis orci finibus et. Cras '
            + 'efficitur scelerisque ante, elementum ornare mauris blandit '
            + 'at. Vivamus non massa ac turpis congue tristique vitae ac '
            + 'nibh. Integer iaculis massa et risus iaculis luctus. Aenean '
            + 'suscipit finibus libero vel porta. Quisque erat dolor, '
            + 'ultricies vitae mi vel, vulputate interdum lacus. Proin nibh '
            + 'massa, consectetur et velit vitae, tincidunt elementum '
            + 'mauris. Morbi volutpat posuere.',
        'styles': {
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
              'variation': 'Roboto:i4',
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
        },
        'nodeStyles': {
          'textAlign': 'justify',
          'indent': 100
        },
      }
    });
  }

  beforeAll(() => {
    document.body.appendChild(fakeEditorContainer);
  });

  afterAll(() => {
    removeNode(fakeEditorContainer);
  });

  beforeEach(() => {
    documentModel = new DocumentModel();
    documentModel.content = [
      getTestParagraphModel()
    ];

    keyHandler = new KeyHandler(document);

    doc = new Document(keyHandler, documentModel);

    doc.render(fakeEditorContainer);
  });

  afterEach(() => {
    dispose(doc);
    removeChildren(fakeEditorContainer);
  });

  describe('test execute', () => {
    it('should apply superscript', async () => {
      const commandManager = doc.getCommandManager();
      const paragraph = doc.getNodeAt(0);
      const startRangeOffset = /** @type {!RangeOffset} */(paragraph.getRangeOffsetForOffset(28));
      const endRangeOffset = /** @type {!RangeOffset} */(paragraph.getRangeOffsetForOffset(56));
      doc.getSelection().setSelectionRange(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new SuperscriptCommand());

      await waitFor(() => !commandManager.executionInProgress());
      const textStyles = doc.getNodeAt(0).getContentAt(28, 56).getTextStyles();
      const expectedDecorationStyles = [
        {
          "offsets": [
            {
              "start": 0,
              "end": 28
            }
          ]
        }
      ];
      expect(textStyles.hasOwnProperty(TextStyle.SUPERSCRIPT)).toBe(true);
      expect(textStyles[TextStyle.SUPERSCRIPT]).toEqual(expectedDecorationStyles);
    });

    it('should clean subscript before apply superscript', async () => {
      const commandManager = doc.getCommandManager();
      const paragraph = doc.getNodeAt(0);
      const startRangeOffset = /** @type {!RangeOffset} */(paragraph.getRangeOffsetForOffset(28));
      const endRangeOffset = /** @type {!RangeOffset} */(paragraph.getRangeOffsetForOffset(56));
      doc.getSelection().setSelectionRange(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new SubscriptCommand());
      commandManager.executeCommand(new SuperscriptCommand());

      await waitFor(() => !commandManager.executionInProgress());
      const textStyles = doc.getNodeAt(0).getContentAt(28, 56).getTextStyles();
      const expectedDecorationStyles = [
        {
          "offsets": [
            {
              "start": 0,
              "end": 28
            }
          ]
        }
      ];
      expect(textStyles.hasOwnProperty(TextStyle.SUBSCRIPT)).toBe(false);
      expect(textStyles.hasOwnProperty(TextStyle.SUPERSCRIPT)).toBe(true);
      expect(textStyles[TextStyle.SUPERSCRIPT]).toEqual(expectedDecorationStyles);
    });

    it('should clean subscript', async () => {
      const commandManager = doc.getCommandManager();
      const paragraph = doc.getNodeAt(0);
      const startRangeOffset = /** @type {!RangeOffset} */(paragraph.getRangeOffsetForOffset(28));
      const endRangeOffset = /** @type {!RangeOffset} */(paragraph.getRangeOffsetForOffset(56));
      doc.getSelection().setSelectionRange(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new SuperscriptCommand());
      commandManager.executeCommand(new SuperscriptCommand(true));

      await waitFor(() => !commandManager.executionInProgress());
      const textStyles = doc.getNodeAt(0).getContentAt(28, 56).getTextStyles();
      expect(textStyles.hasOwnProperty(TextStyle.SUPERSCRIPT)).toBe(false);
    });
  });
});
