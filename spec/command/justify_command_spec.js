// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/command/justify_command.ts.
 */
import {DocumentModel, NodeModel} from '../../src/typedefs.ts';
import {Document} from '../../src/document/document.js';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {JustifyCommand} from '../../src/command/justify_command.ts';
import {NodeStyle} from '../../src/style/node/node_style.ts';
import {Range} from '../../src/range/range.js';
import {TextAlign} from '../../src/typedefs.ts';
import {createElement, removeChildren, removeNode} from '../../src/utils/dom.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {waitFor} from '../helpers.js';
import {KeyHandler} from '../../src/events/key_handler.ts';

describe('JustifyCommand', () => {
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
    it('should align text to center', async () => {
      const firstNode = doc.getNodeAt(0);
      // Check initial alignment
      expect(firstNode.getNodeStyles().textAlign).toEqual(TextAlign.JUSTIFY);

      doc.getCommandManager().executeCommand(new JustifyCommand(TextAlign.CENTER));

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      expect(firstNode.getNodeStyles().textAlign).toEqual(TextAlign.CENTER);
    });
  });

  describe('test undo', () => {
    function content(text, textAlign) {
      const font = {variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: text.length}]};
      return {text, nodeStyles: {textAlign}, styles: {font: [font]}};
    }

    it('restores both paragraph alignments and centers the paragraphs again on redo', async () => {
      doc.insertNodeAt(doc.nodeFromModel({nodeType: 'paragraph', content: content('alpha', TextAlign.JUSTIFY)}), 0);
      doc.insertNodeAt(doc.nodeFromModel({nodeType: 'paragraph', content: content('beta', TextAlign.RIGHT)}), 1);
      const alignments = () => [0, 1].map(i => doc.getNodeAt(i).getNodeStyles().textAlign);
      const selection = doc.getSelection();
      selection.setAndUpdateSelection(new Range(
          doc.getNodeAt(0).getRangeOffsetForOffset(1), doc.getNodeAt(1).getRangeOffsetForOffset(2)));
      const manager = doc.getCommandManager();
      manager.executeCommand(new JustifyCommand(TextAlign.CENTER));
      await waitFor(() => !manager.executionInProgress());
      expect(alignments()).toEqual([TextAlign.CENTER, TextAlign.CENTER]);

      manager.undo();
      await waitFor(() => !manager.executionInProgress());
      expect(alignments()).toEqual([TextAlign.JUSTIFY, TextAlign.RIGHT]);
      expect(selection.toPlainText()).toBe('lpha\nbe');
      expect(doc.getRuntimeTextStylesConfiguration().getNodeStyleConfiguration(NodeStyle.TEXT_ALIGN)).toBeNull();

      manager.redo();
      await waitFor(() => !manager.executionInProgress());
      expect(alignments()).toEqual([TextAlign.CENTER, TextAlign.CENTER]);
    });

    it('restores the individual alignments of list items selected backwards', async () => {
      doc.insertNodeAt(doc.nodeFromModel({nodeType: 'list', childNodes: [
        {nodeType: 'list-item', content: content('alpha', TextAlign.JUSTIFY)},
        {nodeType: 'list-item', content: content('beta', TextAlign.RIGHT)},
        {nodeType: 'list-item', content: content('gamma', TextAlign.LEFT)},
      ]}), 0);
      const alignments = () => [0, 1, 2].map(i => doc.getNodeAt(0).getChildNodeAt(i).getNodeStyles().textAlign);
      const selection = doc.getSelection();
      const list = doc.getNodeAt(0);
      selection.setAndUpdateSelection(new Range(list.getRangeOffsetForOffset(8), list.getRangeOffsetForOffset(1)));
      const manager = doc.getCommandManager();
      manager.executeCommand(new JustifyCommand(TextAlign.CENTER));
      await waitFor(() => !manager.executionInProgress());
      expect(alignments()).toEqual([TextAlign.CENTER, TextAlign.CENTER, TextAlign.LEFT]);

      manager.undo();
      await waitFor(() => !manager.executionInProgress());
      expect(alignments()).toEqual([TextAlign.JUSTIFY, TextAlign.RIGHT, TextAlign.LEFT]);
      expect(selection.getRangeOffsetsInfo().isReversed).toBe(true);
    });

    it('should revert text align configuration', async () => {
      const commandManager = doc.getCommandManager();
      const firstNode = doc.getNodeAt(0);

      // Check initial alignment
      expect(firstNode.getNodeStyles().textAlign).toEqual(TextAlign.JUSTIFY);

      commandManager.executeCommand(new JustifyCommand(TextAlign.CENTER));
      commandManager.undo();

      await waitFor(() => !commandManager.executionInProgress());
      expect(firstNode.getNodeStyles().textAlign).toEqual(TextAlign.JUSTIFY);
    });
  });

  describe('test redo', () => {
    it('should execute, undo and redo', async () => {
      const commandManager = doc.getCommandManager();
      const firstNode = doc.getNodeAt(0);

      // Check initial alignment
      expect(firstNode.getNodeStyles().textAlign).toEqual(TextAlign.JUSTIFY);

      commandManager.executeCommand(new JustifyCommand(TextAlign.CENTER));
      commandManager.undo();
      commandManager.redo();

      await waitFor(() => !commandManager.executionInProgress());
      expect(firstNode.getNodeStyles().textAlign).toEqual(TextAlign.CENTER);
    });
  });
});
