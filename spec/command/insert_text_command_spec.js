// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/command/insert_text_command.ts.
 */
import {InsertTextCommand} from '../../src/command/insert_text_command.ts';
import {RemoveCommand} from '../../src/command/remove_command.js';
import {DocumentModel, NodeModel} from '../../src/typedefs.ts';
import {Document} from '../../src/document/document.js';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {Range} from '../../src/range/range.ts';
import {createElement, removeChildren, removeNode} from '../../src/utils/dom.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {waitFor} from '../helpers.js';
import {KeyHandler} from '../../src/events/key_handler.ts';

describe('InsertTextCommand', () => {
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
    it('should do nothing', async () => {
      const firstNode = doc.getNodeAt(0);
      let rangeOffset = /** @type {!RangeOffset} */(firstNode.getRangeOffsetForOffset(1));
      doc.getSelection().setSelectionRange(new Range(rangeOffset, rangeOffset));

      doc.getCommandManager().executeCommand(new InsertTextCommand(''));

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      expect(firstNode.getLength()).toEqual(1208);
      expect(doc.getCommandManager().undoStack().length).toEqual(0);
    });

    it('should insert text content', async () => {
      const textToInsert = 'Hello Sancho!';
      const firstNode = doc.getNodeAt(0);
      let rangeOffset = /** @type {!RangeOffset} */(firstNode.getRangeOffsetForOffset(57));
      doc.getSelection().setSelectionRange(new Range(rangeOffset, rangeOffset));

      doc.getCommandManager().executeCommand(new InsertTextCommand(textToInsert));

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      const expectedText = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. ';
      expect(firstNode.getLength()).toEqual(1221);
      expect(firstNode.getContent().getText().startsWith(expectedText + textToInsert)).toBe(true);
    });

    it('undoes and redoes the removal and insertion as one replacement', async () => {
      const commandManager = doc.getCommandManager();
      const textToInsert = 'Hello Sancho!';
      const firstNode = doc.getNodeAt(0);
      const original = firstNode.toModel();
      const startRangeOffset = /** @type {!RangeOffset} */(firstNode.getRangeOffsetForOffset(0));
      const endRangeOffset = /** @type {!RangeOffset} */(firstNode.getRangeOffsetForOffset(57));
      doc.getSelection().setSelectionRange(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new InsertTextCommand(textToInsert));

      await waitFor(() => !commandManager.executionInProgress());
      expect(firstNode.getLength()).toEqual(1164);
      expect(firstNode.getContent().getText().startsWith(textToInsert)).toBe(true);
      expect(commandManager.undoStack().length).toEqual(2);
      expect(commandManager.undoStack()[1] instanceof InsertTextCommand).toBe(true);
      expect(commandManager.undoStack()[0] instanceof RemoveCommand).toBe(true);
      const replaced = firstNode.toModel();

      commandManager.undo();
      await waitFor(() => !commandManager.executionInProgress());
      expect(doc.getNodeAt(0).toModel()).toEqual(original);

      commandManager.redo();
      await waitFor(() => !commandManager.executionInProgress());
      expect(doc.getNodeAt(0).toModel()).toEqual(replaced);
    });

    it('keeps an empty replacement separate from the next edit', async () => {
      const commandManager = doc.getCommandManager();
      const firstNode = doc.getNodeAt(0);
      const original = firstNode.getContent().getText();
      doc.getSelection().setAndUpdateSelection(new Range(
          firstNode.getRangeOffsetForOffset(0), firstNode.getRangeOffsetForOffset(6)));

      commandManager.executeCommand(new InsertTextCommand(''));
      await waitFor(() => !commandManager.executionInProgress());
      commandManager.executeCommand(new InsertTextCommand('New '));
      await waitFor(() => !commandManager.executionInProgress());

      commandManager.undo();
      await waitFor(() => !commandManager.executionInProgress());
      expect(doc.getNodeAt(0).getContent().getText()).toBe(original.slice(6));

      commandManager.undo();
      await waitFor(() => !commandManager.executionInProgress());
      expect(doc.getNodeAt(0).getContent().getText()).toBe(original);
    });

    it('should execute several commands as continuous typing', async () => {
      const commandManager = doc.getCommandManager();
      const firstNode = doc.getNodeAt(0);
      const rangeOffset = /** @type {!RangeOffset} */(firstNode.getRangeOffsetForOffset(0));
      doc.getSelection().setSelectionRange(new Range(rangeOffset, rangeOffset));

      commandManager.executeCommand(new InsertTextCommand('O'));
      commandManager.executeCommand(new InsertTextCommand('K'));
      commandManager.executeCommand(new InsertTextCommand('!'));
      commandManager.executeCommand(new InsertTextCommand(' '));

      await waitFor(() => !commandManager.executionInProgress());
      const undoCommand = /** @type {!InsertTextCommand} */ (commandManager.undoStack()[0]);
      expect(firstNode.getLength()).toEqual(1212);
      expect(firstNode.getContent().getText().startsWith('OK! ')).toBe(true);
      expect(undoCommand instanceof InsertTextCommand).toBe(true);
      expect(undoCommand.getTextContent()).toEqual('OK! ');
      expect(commandManager.undoStack().length).toEqual(1);
    });

    it('should continue typing after characters outside the Basic Multilingual Plane', async () => {
      const commandManager = doc.getCommandManager();
      const firstNode = doc.getNodeAt(0);
      const rangeOffset = /** @type {!RangeOffset} */(firstNode.getRangeOffsetForOffset(0));
      doc.getSelection().setSelectionRange(new Range(rangeOffset, rangeOffset));

      // Each is one character but two UTF-16 units.
      commandManager.executeCommand(new InsertTextCommand('😀'));
      commandManager.executeCommand(new InsertTextCommand('𐐀'));
      commandManager.executeCommand(new InsertTextCommand('a'));

      await waitFor(() => !commandManager.executionInProgress());
      expect(firstNode.getContent().getText().startsWith('😀𐐀a')).toBe(true);
      expect(commandManager.undoStack().length).toEqual(1);
      expect(commandManager.undoStack()[0].getTextContent()).toEqual('😀𐐀a');
    });

    it('should apply styles from previous selection', async () => {
      const commandManager = doc.getCommandManager();
      const firstNode = doc.getNodeAt(0);
      const startRangeOffset = /** @type {!RangeOffset} */(firstNode.getRangeOffsetForOffset(28));
      const endRangeOffset = /** @type {!RangeOffset} */(firstNode.getRangeOffsetForOffset(56));
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      const currentTextStyles = doc.getSelection().getTextStyles();
      Object.keys(currentTextStyles['styles']).forEach((k) =>
          currentTextStyles['styles'][k] == null && delete currentTextStyles['styles'][k]);

      commandManager.executeCommand(new InsertTextCommand('+'));

      await waitFor(() => !commandManager.executionInProgress());
      const expectedContentStyles = {
        "backgroundColor": [
          {
            "color": "#F4CCCC",
            "offsets" : [{"start":0,"end":1}]
          }
        ],
        "font": [
          {
            "variation": "Liberation Sans:i7",
            "size": "8",
            "offsets": [{"start":0,"end":1}]
          }
        ]
      };
      const content = firstNode.getContentAt(28, 29);
      expect(content.getTextStyles()).toEqual(expectedContentStyles);
    });

    it('should save a font size loaded as a string as loaded, with the text typed in it', async () => {
      const commandManager = doc.getCommandManager();
      const firstNode = doc.getNodeAt(0);
      const caret = /** @type {!RangeOffset} */(firstNode.getRangeOffsetForOffset(100));
      doc.getSelection().setAndUpdateSelection(new Range(caret, caret));

      commandManager.executeCommand(new InsertTextCommand('abc'));

      await waitFor(() => !commandManager.executionInProgress());
      expect(firstNode.toModel().content.styles['font'][0]).toEqual({
        'variation': 'Liberation Sans:i7',
        'size': '8',
        'offsets': [{'start': 0, 'end': 153}],
      });
    });
  });
});
