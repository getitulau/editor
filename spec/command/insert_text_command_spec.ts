// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/command/insert_text_command.ts.
 */
import {InsertTextCommand} from '../../src/command/insert_text_command.ts';
import {RemoveCommand} from '../../src/command/remove_command.ts';
import {Document} from '../../src/document/document.ts';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {Range} from '../../src/range/range.ts';
import {createElement, removeNode} from '../../src/utils/dom.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {waitFor} from '../helpers.ts';
import {KeyHandler} from '../../src/events/key_handler.ts';
import {getTestListModel, getTestParagraphModel} from '../fixtures/command_models.ts';
import {flowDocument} from '../fixtures/editing.ts';
import type {Paragraph} from '../../src/content/paragraph.ts';

describe('InsertTextCommand', () => {
  const fakeEditorContainer = createElement('div');
  fakeEditorContainer.id = EditorRenderer.EDITOR_CONTENT_ID;

  let keyHandler: KeyHandler;

  let doc: Document;

  beforeAll(() => {
    document.body.appendChild(fakeEditorContainer);
  });

  afterAll(() => {
    removeNode(fakeEditorContainer);
  });

  beforeEach(() => {
    keyHandler = new KeyHandler(document);
    doc = new Document(keyHandler, flowDocument([getTestParagraphModel()]));

    doc.render(fakeEditorContainer);
  });

  afterEach(() => {
    dispose(doc);
    fakeEditorContainer.replaceChildren();
  });

  describe('test execute', () => {
    it('should do nothing', async () => {
      const firstNode = doc.getNodeAt(0)!;
      let rangeOffset = firstNode.getRangeOffsetForOffset(1)!;
      doc.getSelection().setSelectionRange(new Range(rangeOffset, rangeOffset));

      doc.getCommandManager().executeCommand(new InsertTextCommand(''));

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      expect(firstNode.getLength()).toEqual(1208);
      expect(doc.getCommandManager().undoStack().length).toEqual(0);
    });

    it('should insert text content', async () => {
      const textToInsert = 'Hello Sancho!';
      const firstNode = doc.getNodeAt(0)!;
      let rangeOffset = firstNode.getRangeOffsetForOffset(57)!;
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
      const firstNode = doc.getNodeAt(0)!;
      const original = firstNode.toModel();
      const startRangeOffset = firstNode.getRangeOffsetForOffset(0)!;
      const endRangeOffset = firstNode.getRangeOffsetForOffset(57)!;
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
      expect(doc.getNodeAt(0)!.toModel()).toEqual(original);

      commandManager.redo();
      await waitFor(() => !commandManager.executionInProgress());
      expect(doc.getNodeAt(0)!.toModel()).toEqual(replaced);
    });

    it('keeps an empty replacement separate from the next edit', async () => {
      const commandManager = doc.getCommandManager();
      const firstNode = doc.getNodeAt(0)!;
      const original = firstNode.getContent().getText();
      doc.getSelection().setAndUpdateSelection(new Range(
          firstNode.getRangeOffsetForOffset(0)!, firstNode.getRangeOffsetForOffset(6)!));

      commandManager.executeCommand(new InsertTextCommand(''));
      await waitFor(() => !commandManager.executionInProgress());
      commandManager.executeCommand(new InsertTextCommand('New '));
      await waitFor(() => !commandManager.executionInProgress());

      commandManager.undo();
      await waitFor(() => !commandManager.executionInProgress());
      expect(doc.getNodeAt(0)!.getContent().getText()).toBe(original.slice(6));

      commandManager.undo();
      await waitFor(() => !commandManager.executionInProgress());
      expect(doc.getNodeAt(0)!.getContent().getText()).toBe(original);
    });

    it('should execute several commands as continuous typing', async () => {
      const commandManager = doc.getCommandManager();
      const firstNode = doc.getNodeAt(0)!;
      const rangeOffset = firstNode.getRangeOffsetForOffset(0)!;
      doc.getSelection().setSelectionRange(new Range(rangeOffset, rangeOffset));

      commandManager.executeCommand(new InsertTextCommand('O'));
      commandManager.executeCommand(new InsertTextCommand('K'));
      commandManager.executeCommand(new InsertTextCommand('!'));
      commandManager.executeCommand(new InsertTextCommand(' '));

      await waitFor(() => !commandManager.executionInProgress());
      const undoCommand = commandManager.undoStack()[0] as InsertTextCommand;
      expect(firstNode.getLength()).toEqual(1212);
      expect(firstNode.getContent().getText().startsWith('OK! ')).toBe(true);
      expect(undoCommand instanceof InsertTextCommand).toBe(true);
      expect(undoCommand.getTextContent()).toEqual('OK! ');
      expect(commandManager.undoStack().length).toEqual(1);
    });

    it('copies the list once per undo step when typing two words', async () => {
      const list = doc.nodeFromModel(getTestListModel());
      doc.insertNodeAt(list, 0);
      const start = list.getRangeOffsetForOffset(0)!;
      doc.getSelection().setAndUpdateSelection(new Range(start, start));
      const snapshot = vi.spyOn(list, 'toModel');
      const commands = doc.getCommandManager();
      for (const key of 'one two') {
        commands.executeCommand(new InsertTextCommand(key));
      }
      await waitFor(() => !commands.executionInProgress());

      expect(commands.undoStack()).toHaveLength(2);
      expect(snapshot).toHaveBeenCalledTimes(2);
    });

    it('should continue typing after characters outside the Basic Multilingual Plane', async () => {
      const commandManager = doc.getCommandManager();
      const firstNode = doc.getNodeAt(0)!;
      const rangeOffset = firstNode.getRangeOffsetForOffset(0)!;
      doc.getSelection().setSelectionRange(new Range(rangeOffset, rangeOffset));

      // Each is one character but two UTF-16 units.
      commandManager.executeCommand(new InsertTextCommand('😀'));
      commandManager.executeCommand(new InsertTextCommand('𐐀'));
      commandManager.executeCommand(new InsertTextCommand('a'));

      await waitFor(() => !commandManager.executionInProgress());
      expect(firstNode.getContent().getText().startsWith('😀𐐀a')).toBe(true);
      expect(commandManager.undoStack().length).toEqual(1);
      expect((commandManager.undoStack()[0] as InsertTextCommand).getTextContent()).toEqual('😀𐐀a');
    });

    it('should apply styles from previous selection', async () => {
      const commandManager = doc.getCommandManager();
      const firstNode = doc.getNodeAt(0)!;
      const startRangeOffset = firstNode.getRangeOffsetForOffset(28)!;
      const endRangeOffset = firstNode.getRangeOffsetForOffset(56)!;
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
      const firstNode = doc.getNodeAt(0)!;
      const caret = firstNode.getRangeOffsetForOffset(100)!;
      doc.getSelection().setAndUpdateSelection(new Range(caret, caret));

      commandManager.executeCommand(new InsertTextCommand('abc'));

      await waitFor(() => !commandManager.executionInProgress());
      expect((firstNode as Paragraph).toModel().content.styles.font![0]).toEqual({
        'variation': 'Liberation Sans:i7',
        'size': '8',
        'offsets': [{'start': 0, 'end': 153}],
      });
    });
  });
});
