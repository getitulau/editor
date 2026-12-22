// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/command/simple_command_base.ts.
 */
import {InsertTextCommand} from '../../src/command/insert_text_command.ts';
import {SimpleCommandBase} from '../../src/command/simple_command_base.ts';
import {DocumentModel} from '../../src/typedefs.ts';
import {Document} from '../../src/document/document.ts';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {Range} from '../../src/range/range.ts';
import {createElement, removeChildren, removeNode} from '../../src/utils/dom.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {waitFor} from '../helpers.ts';
import {KeyHandler} from '../../src/events/key_handler.ts';
import {getTestParagraphModel} from '../fixtures/command_models.ts';
import type {CommandManager} from '../../src/command/command_manager.ts';

/**
 * A command that types text through a chained InsertTextCommand, a SimpleCommandBase too, to check what the base class
 * undoes and redoes.
 */
class HelloCommand extends SimpleCommandBase {
  /**
   * Types "Hello Amigo!" at the selection through another command.
   * False: the InsertTextCommand carries the history, so this command stays out of it.
   */
  override execute(document: Document) {
    const commandManager = document.getCommandManager();
    commandManager.executeCommand(new InsertTextCommand('Hello Amigo!'), true);
    return false;
  }
}

/**
 * Expects the undo stack to hold only the InsertTextCommand that HelloCommand runs.
 */
function expectOnlyInsertTextCommandInHistory(commandManager: CommandManager) {
  expect(commandManager.undoStack().length).toEqual(1);
  expect(commandManager.undoStack()[0] instanceof InsertTextCommand).toBe(true);
}

describe('SimpleCommandBase', () => {
  const fakeEditorContainer = createElement('div');
  fakeEditorContainer.id = EditorRenderer.EDITOR_CONTENT_ID;

  let keyHandler: KeyHandler;

  let documentModel: DocumentModel;

  let doc: Document;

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
      const paragraph = doc.getNodeAt(0)!;
      const startRangeOffset = paragraph.getRangeOffsetForOffset(0)!;
      const endRangeOffset = paragraph.getRangeOffsetForOffset(0)!;
      doc.getSelection().setSelectionRange(new Range(startRangeOffset, endRangeOffset));
      const commandManager = doc.getCommandManager();

      commandManager.executeCommand(new HelloCommand());
      await waitFor(() => !commandManager.executionInProgress());
      expect(doc.getNodeAt(0)!.getLength()).toEqual(1220);
      expectOnlyInsertTextCommandInHistory(commandManager);

      commandManager.undo();
      await waitFor(() => !commandManager.executionInProgress());
      expect(doc.getNodeAt(0)!.getLength()).toEqual(1208);
      expect(commandManager.undoStack().length).toEqual(0);
    });
  });

  describe('test redo', () => {
    it('should redo node changes', async () => {
      const paragraph = doc.getNodeAt(0)!;
      const startRangeOffset = paragraph.getRangeOffsetForOffset(0)!;
      const endRangeOffset = paragraph.getRangeOffsetForOffset(0)!;
      doc.getSelection().setSelectionRange(new Range(startRangeOffset, endRangeOffset));
      const commandManager = doc.getCommandManager();

      commandManager.executeCommand(new HelloCommand());
      commandManager.undo();
      commandManager.redo();

      await waitFor(() => !commandManager.executionInProgress());
      expect(doc.getNodeAt(0)!.getLength()).toEqual(1220);
      expectOnlyInsertTextCommandInHistory(commandManager);
    });
  });
});
