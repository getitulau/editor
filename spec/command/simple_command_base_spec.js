// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/command/simple_command_base.js.
 */
import {InsertTextCommand} from '../../src/command/insert_text_command.js';
import {SimpleCommandBase} from '../../src/command/simple_command_base.js';
import {DocumentModel, NodeModel, TextAlign} from '../../src/typedefs.js';
import {Document} from '../../src/document/document.js';
import {EditorRenderer} from '../../src/editor_renderer.js';
import {Range} from '../../src/range/range.js';
import {createElement, removeChildren, removeNode} from '../../src/utils/dom.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {waitFor} from '../helpers.js';
import {KeyHandler} from '../../src/events/key_handler.js';

/**
 * A command that types text through a chained InsertTextCommand, a SimpleCommandBase too, to check what the base class
 * undoes and redoes.
 */
class HelloCommand extends SimpleCommandBase {
  constructor() {
    super();
  }

  /**
   * Types "Hello Amigo!" at the selection through another command.
   * @param {!Document} document
   * @return {boolean} False: the InsertTextCommand carries the history, so this command stays out of it.
   * @override
   */
  execute(document) {
    const commandManager = document.getCommandManager();
    commandManager.executeCommand(new InsertTextCommand('Hello Amigo!'), true);
    return false;
  }
}

/**
 * Expects the undo stack to hold only the InsertTextCommand that HelloCommand runs.
 * @param {!CommandManager} commandManager
 */
function expectOnlyInsertTextCommandInHistory(commandManager) {
  expect(commandManager.undoStack().length).toEqual(1);
  expect(commandManager.undoStack()[0] instanceof InsertTextCommand).toBe(true);
}

describe('SimpleCommandBase', () => {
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

  describe('test undo', () => {
    it('should revert node changes', async () => {
      const paragraph = doc.getNodeAt(0);
      const startRangeOffset = /** @type {!RangeOffset} */(paragraph.getRangeOffsetForOffset(0));
      const endRangeOffset = /** @type {!RangeOffset} */(paragraph.getRangeOffsetForOffset(0));
      doc.getSelection().setSelectionRange(new Range(startRangeOffset, endRangeOffset));
      const commandManager = doc.getCommandManager();

      commandManager.executeCommand(new HelloCommand());
      await waitFor(() => !commandManager.executionInProgress());
      expect(doc.getNodeAt(0).getLength()).toEqual(1220);
      expectOnlyInsertTextCommandInHistory(commandManager);

      commandManager.undo();
      await waitFor(() => !commandManager.executionInProgress());
      expect(doc.getNodeAt(0).getLength()).toEqual(1208);
      expect(commandManager.undoStack().length).toEqual(0);
    });
  });

  describe('test redo', () => {
    it('should redo node changes', async () => {
      const paragraph = doc.getNodeAt(0);
      const startRangeOffset = /** @type {!RangeOffset} */(paragraph.getRangeOffsetForOffset(0));
      const endRangeOffset = /** @type {!RangeOffset} */(paragraph.getRangeOffsetForOffset(0));
      doc.getSelection().setSelectionRange(new Range(startRangeOffset, endRangeOffset));
      const commandManager = doc.getCommandManager();

      commandManager.executeCommand(new HelloCommand());
      commandManager.undo();
      commandManager.redo();

      await waitFor(() => !commandManager.executionInProgress());
      expect(doc.getNodeAt(0).getLength()).toEqual(1220);
      expectOnlyInsertTextCommandInHistory(commandManager);
    });
  });
});
