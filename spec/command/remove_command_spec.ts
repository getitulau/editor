// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/command/remove_command.ts.
 */
import {DocumentModel} from '../../src/typedefs.ts';
import {Content} from '../../src/content/content.ts';
import {Document} from '../../src/document/document.ts';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {InsertTextCommand} from '../../src/command/insert_text_command.ts';
import {List} from '../../src/content/list.ts';
import {Paragraph} from '../../src/content/paragraph.ts';
import {Range} from '../../src/range/range.ts';
import {RemoveCommand} from '../../src/command/remove_command.ts';
import {ReturnCommand} from '../../src/command/return_command.ts';
import {createElement, removeChildren, removeNode} from '../../src/utils/dom.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {waitFor} from '../helpers.ts';
import {KeyHandler} from '../../src/events/key_handler.ts';
import {getTestParagraphModel, getTestListModel} from '../fixtures/command_models.ts';
import type {BranchNodeModel, LeafNodeModel, NodeContentModel, ParagraphModel} from '../../src/typedefs.ts';
import type {Command} from '../../src/command/command.ts';
import type {Line} from '../../src/content/line.ts';

describe('RemoveCommand', () => {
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
      getTestParagraphModel(),
      getTestListModel()
    ];

    keyHandler = new KeyHandler(document);

    doc = new Document(keyHandler, documentModel);

    doc.render(fakeEditorContainer);
  });

  afterEach(() => {
    dispose(doc);
    removeChildren(fakeEditorContainer);
  });

  describe('graphemes', () => {
    /** Places the caret at an offset in a new paragraph. */
    function placeCaret(text: string, offset: number) {
      const font = {variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: Array.from(text).length}]};
      const node = doc.nodeFromModel({nodeType: 'paragraph' as const, content: {text, styles: {font: [font]}}});
      doc.insertNodeAt(node, 0);
      const caret = node.getRangeOffsetForOffset(offset)!;
      doc.getSelection().setAndUpdateSelection(new Range(caret, caret));
      return node;
    }

    it('removes one mark at a time with Backspace', () => {
      for (const [text, base] of [
        ['ב\u05bc\u05b7', 'ב\u05bc'], ['ك\u064e', 'ك'], ['і\u0308', 'і'], ['e\u0301', 'e'], ['1\u0308', '1'],
      ]) {
        const node = placeCaret(text + '!', text.length);
        new RemoveCommand(true).execute(doc);
        expect(node.getContent().getText()).toBe(base + '!');
      }
    });

    it('removes an emoji sequence in one Backspace', () => {
      for (const emoji of ['🇺🇦', '👍🏽', '👨‍👩‍👧‍👦', '1\u20e3']) {
        const node = placeCaret('a' + emoji + 'b', 1 + Array.from(emoji).length);
        new RemoveCommand(true).execute(doc);
        expect(node.getContent().getText()).toBe('ab');
      }
    });

    it('deletes the entire following grapheme without losing the caret position on undo or redo', () => {
      const node = placeCaret('aі\u0308👩🏽‍💻b', 1);
      const command = new RemoveCommand();
      command.execute(doc);
      expect(node.getContent().getText()).toBe('a👩🏽‍💻b');
      command.undo(doc);
      expect(doc.getNodeAt(0)!.getContent().getText()).toBe('aі\u0308👩🏽‍💻b');
      command.redo(doc);
      expect(doc.getNodeAt(0)!.getContent().getText()).toBe('a👩🏽‍💻b');
      new RemoveCommand().execute(doc);
      expect(doc.getNodeAt(0)!.getContent().getText()).toBe('ab');
    });

    it('uses the list item offset for the grapheme and the list offset for removal', () => {
      const list = doc.getNodeAt(1) as List;
      const item = (list.getChildNodeAt(1) as List).getChildNodeAt(0)!;
      const text = item.getContent().getText();
      const offset = list.getChildNodeAt(0)!.getLength() + 1;
      item.insertContentAt(new Content('🇺🇦', {
        font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: 2}]}],
      }), 0);
      const caret = list.getRangeOffsetForOffset(offset)!;
      doc.getSelection().setAndUpdateSelection(new Range(caret, caret));
      new RemoveCommand().execute(doc);
      expect(item.getContent().getText()).toBe(text);
    });

    it('backspaces over a flag at a wrap without turning the list item into a paragraph', () => {
      const list = doc.getNodeAt(1) as List;
      const item = list.getChildNodeAt(0)!;
      const flags = '🇺🇦'.repeat(100);
      const text = item.getContent().getText();
      item.insertContentAt(new Content(flags, {
        font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: 200}]}],
      }), 0);
      const caret = list.getRangeOffsetForOffset((item.getChildAt(0) as Line).getContent().getLength())!;
      expect(caret.getNodeOffsetInfo().getLineIndex()).toBe(1);
      doc.getSelection().setAndUpdateSelection(new Range(caret, caret));
      new RemoveCommand(true).execute(doc);
      expect(doc.getNodeAt(1)).toBe(list);
      expect(item.getContent().getText()).toBe('🇺🇦'.repeat(99) + text);
    });
  });

  describe('removing selected list items', () => {
    type Item = string | Item[];

    /** Convert nested text to lists and give each leaf its own font. */
    function model(text: Item): ParagraphModel | BranchNodeModel {
      if (Array.isArray(text)) {
        const childNodes = text.map(item => Array.isArray(item) ? model(item) as BranchNodeModel :
            {nodeType: 'list-item' as const, content: content(item)});
        return {nodeType: 'list', childNodes};
      }
      return {nodeType: 'paragraph', content: content(text)};
    }

    /** Give empty text a default font and nonempty text a font run. */
    function content(text: string): NodeContentModel {
      const font = {variation: 'Liberation Sans:n4', size: 12};
      if (!text) {
        return {text, styles: {}, defaultStyles: {font}};
      }
      return {text, styles: {font: [{...font, offsets: [{start: 0, end: text.length}]}]}};
    }

    /** Replace the list and select its text between two root offsets. */
    function selectItems(items: Item[], from: number, to: number) {
      const list = doc.nodeFromModel(model(items));
      doc.replaceNode(doc.getNodeAt(1)!, list);
      doc.getSelection().setAndUpdateSelection(
          new Range(list.getRangeOffsetForOffset(from)!, list.getRangeOffsetForOffset(to)!));
    }

    /** Collect text without losing the shape of nested lists. */
    function text(node: BranchNodeModel | LeafNodeModel): Item {
      return node.nodeType === 'list' ? node.childNodes.map(text) : node.content.text;
    }

    /** Check an edit across two nodes and both directions of history. */
    async function checkAcrossNodes(command: Command, first: Item, from: number, last: Item, to: number,
        expected: Item[]) {
      const top = doc.nodeFromModel(model(first));
      const bottom = doc.nodeFromModel(model(last));
      doc.replaceNode(doc.getNodeAt(0)!, top);
      doc.replaceNode(doc.getNodeAt(1)!, bottom);
      const start = top.getRangeOffsetForOffset(from)!;
      const end = bottom.getRangeOffsetForOffset(to)!;
      doc.getSelection().setAndUpdateSelection(new Range(start, end));
      const models = () => Array.from({length: doc.getNodeCount()}, (_, i) => doc.getNodeAt(i)!.toModel());
      const before = models();
      const commands = doc.getCommandManager();
      commands.executeCommand(command);
      await waitFor(() => !commands.executionInProgress());
      const after = models();
      expect(after.map(text)).toEqual(expected);
      commands.undo();
      await waitFor(() => !commands.executionInProgress());
      expect(models()).toEqual(before);
      commands.redo();
      await waitFor(() => !commands.executionInProgress());
      expect(models()).toEqual(after);
    }

    it.each([
      ['a paragraph into a list', 'Top', 0, ['A', 'B', 'C'], 3, ['X', ['C']]],
      ['a list into a paragraph', ['A', 'B'], 2, 'End', 3, [['A', 'X']]],
      ['a list into part of a paragraph', ['A', 'B'], 2, 'End', 1, [['A', 'Xnd']]],
      ['a whole item into part of another list', ['A', 'B'], 2, ['CD', 'E'], 1, [['A', 'XD', 'E']]],
      ['part of an item into another list', ['AB'], 1, ['C', 'E'], 1, [['AX', 'E']]],
    ])('replaces text from %s without joining adjacent items', (_, first, from, last, to, expected) =>
      checkAcrossNodes(new InsertTextCommand('X'), first, from, last, to, expected));

    it.each([
      ['a paragraph into a list', 'Top', 1, ['A', 'B', 'C'], 3, ['T', ['C']]],
      ['a list into part of a paragraph', ['A', 'B'], 2, 'End', 1, [['A', 'nd']]],
      ['whole items in two lists', ['A', 'B'], 2, ['C', 'D'], 1, [['A', 'D']]],
      ['the end of the first list', ['A', 'B'], 2, ['CD', 'E'], 1, [['A', 'D', 'E']]],
      ['the start of the second list', ['AB'], 1, ['C', 'E'], 1, [['A', 'E']]],
      ['the entire second list', ['A', 'B'], 2, ['C'], 1, [['A']]],
      ['parts of both items', ['AB'], 1, ['CD'], 1, [['AD']]],
    ])('deletes across %s without taking neighbouring text', (_, first, from, last, to, expected) =>
      checkAcrossNodes(new RemoveCommand(), first, from, last, to, expected));

    it.each([
      ['a paragraph into a list', 'Top', 1, ['A', 'B', 'C'], 3, ['T', '', ['C']]],
      ['a list into part of a paragraph', ['A', 'B'], 2, 'End', 1, [['A', '', 'nd']]],
      ['a list through a whole paragraph', ['A', 'B'], 2, 'End', 3, [['A', '', '']]],
      ['one list into another', ['A', 'B'], 2, ['C', 'D'], 1, [['A', '', '', 'D']]],
    ])('inserts a break across %s without taking neighbouring text', (_, first, from, last, to, expected) =>
      checkAcrossNodes(new ReturnCommand(), first, from, last, to, expected));

    it.each([
      ['Backspace', 3, 3, true],
      ['Delete', 2, 2, false],
      ['Delete over a selection', 2, 3, false],
      ['Backspace over a backward selection', 3, 2, true],
    ])('%s leaves the caret in the cleared nested item', (_, from, to, backspace) => {
      selectItems(['A', ['B'], 'C'], from, to);
      const before = doc.getNodeAt(1)!.toModel();
      const command = new RemoveCommand(backspace);
      const check = () => {
        const list = doc.getNodeAt(1) as List;
        expect(text(list.toModel())).toEqual(['A', [''], 'C']);
        const range = doc.getSelection().getSelectionRange()!;
        expect(range.isCollapsed()).toBe(true);
        const caret = range.getStartRangeOffset().getNodeOffsetInfo();
        expect(caret.getNode()).toBe((list.getChildNodeAt(1) as List).getChildNodeAt(0));
        expect(caret.getNodeOffset()).toBe(0);
      };
      command.execute(doc);
      check();
      command.undo(doc);
      expect(doc.getNodeAt(1)!.toModel()).toEqual(before);
      command.redo(doc);
      check();
    });

    it.each([
      ['the only item in a sublist', ['A', [''], 'C'], 2, ['A', 'C']],
      ['the last of two nested items', ['A', ['B', ''], 'C'], 4, ['A', ['B'], 'C']],
      ['an item before a sublist', ['A', '', ['C']], 2, ['A', ['C']]],
    ])('deletes %s when empty without changing the depth of the next item', (_, items, offset, expected) => {
      selectItems(items, offset, offset);
      new RemoveCommand().execute(doc);
      expect(text(doc.getNodeAt(1)!.toModel())).toEqual(expected);
    });

    it('keeps the last empty item ready for typing after deleting the empty sublist above it', () => {
      selectItems(['A', [''], ''], 2, 2);
      const before = doc.getNodeAt(1)!.toModel();
      const command = new RemoveCommand();
      command.execute(doc);
      const after = doc.getNodeAt(1)!.toModel();
      expect(text(after)).toEqual(['A', '']);
      command.undo(doc);
      expect(doc.getNodeAt(1)!.toModel()).toEqual(before);
      command.redo(doc);
      expect(doc.getNodeAt(1)!.toModel()).toEqual(after);

      new InsertTextCommand('X').execute(doc);
      expect(text(doc.getNodeAt(1)!.toModel())).toEqual(['A', 'X']);
    });

    it('keeps the first item nested when replacing through part of a later item', () => {
      selectItems(['A', ['B'], 'CD'], 2, 5);
      RemoveCommand.forReplacement().execute(doc);
      const list = doc.getNodeAt(1) as List;
      expect(list.getChildCount()).toBe(2);
      expect(list.getChildNodeAt(1)).toBeInstanceOf(List);
      expect(list.getChildNodeAt(1)!.toPlainText()).toBe('D');
    });

    it.each([
      ['in the middle', ['A', 'B', 'C', 'D'], 2, 5, ['A', '', 'D']],
      ['backward at the end', ['A', 'B', 'C'], 5, 2, ['A', '']],
      ['up to a partial item', ['A', 'B', 'CD'], 2, 5, ['A', 'D']],
    ])('leaves the insertion point for a replacement %s', (_, items, from, to, expected) => {
      selectItems(items, from, to);
      const before = doc.getNodeAt(1)!.toModel();
      const command = RemoveCommand.forReplacement();
      const check = () => {
        const list = doc.getNodeAt(1) as List;
        expect(text(list.toModel())).toEqual(expected);
        const caret = doc.getSelection().getSelectionRange()!.getStartRangeOffset().getNodeOffsetInfo();
        expect(caret.getNode()).toBe(list.getChildNodeAt(1));
        expect(caret.getNodeOffset()).toBe(0);
      };
      command.execute(doc);
      check();
      command.undo(doc);
      expect(doc.getNodeAt(1)!.toModel()).toEqual(before);
      command.redo(doc);
      check();
    });

    it('keeps the first item at its depth when replacing a whole nested list', () => {
      const list = doc.getNodeAt(1) as List;
      const nested = list.getChildNodeAt(1) as List;
      const start = list.getChildNodeAt(0)!.getLength() + 1;
      const end = start + nested.getLength();
      doc.getSelection().setAndUpdateSelection(
          new Range(list.getRangeOffsetForOffset(start)!, list.getRangeOffsetForOffset(end)!));
      RemoveCommand.forReplacement().execute(doc);
      expect(list.getChildNodeAt(1)).toBeInstanceOf(List);
      expect(nested.getChildCount()).toBe(1);
      expect(nested.getLength()).toBe(0);
    });

    it('removes the items themselves when there is no replacement', () => {
      selectItems(['A', 'B', 'C', 'D'], 2, 5);
      new RemoveCommand().execute(doc);
      expect(text(doc.getNodeAt(1)!.toModel())).toEqual(['A', 'D']);
    });

    it('keeps the empty item on redo after a cancelled composition', () => {
      selectItems(['A', 'B', 'C', 'D'], 2, 5);
      const command = RemoveCommand.forReplacement();
      command.execute(doc);
      command.finishReplacement(false);
      command.undo(doc);
      command.redo(doc);
      expect(text(doc.getNodeAt(1)!.toModel())).toEqual(['A', '', 'D']);
    });
  });

  describe('test execute', () => {
    it('should split list node and extract first item', async () => {
      const commandManager = doc.getCommandManager();
      const list = doc.getNodeAt(1) as List;
      const startRangeOffset = list.getRangeOffsetForOffset(20)!;
      const endRangeOffset = list.getRangeOffsetForOffset(20)!;
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new RemoveCommand(true));

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      const secondNode = doc.getNodeAt(1)!;
      const thirdNode = doc.getNodeAt(2);
      const fourthNode = doc.getNodeAt(3);

      expect(secondNode instanceof List).toBe(true);
      expect(thirdNode instanceof Paragraph).toBe(true);
      expect(fourthNode instanceof List).toBe(true);
      expect(secondNode.getLength()).toEqual(19);
    });

    it('should merge active node to node above', async () => {
      const commandManager = doc.getCommandManager();
      const secondNode = doc.nodeFromModel(getTestParagraphModel());
      doc.insertNodeAt(secondNode, 1);

      const startRangeOffset = secondNode.getRangeOffsetForOffset(0)!;
      const endRangeOffset = secondNode.getRangeOffsetForOffset(0)!;
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new RemoveCommand(true));

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      const firstNode = doc.getNodeAt(0)!;
      expect(firstNode.getLength()).toEqual(2416);
      expect(doc.getNodeAt(1) instanceof List).toBe(true);
    });

    it('should remove one content item back', async () => {
      const commandManager = doc.getCommandManager();
      const firstNode = doc.getNodeAt(0)!;
      const startRangeOffset = firstNode.getRangeOffsetForOffset(10)!;
      const endRangeOffset = firstNode.getRangeOffsetForOffset(10)!;
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new RemoveCommand(true));

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      expect(firstNode.getLength()).toEqual(1207);
      expect(firstNode.getContent().getText().startsWith('Lorem ipsm')).toBe(true);
    });

    it('should merge active node to node below', async () => {
      const commandManager = doc.getCommandManager();
      const firstNode = doc.getNodeAt(0)!;
      const secondNode = doc.nodeFromModel(getTestParagraphModel());
      doc.insertNodeAt(secondNode, 1);

      const startRangeOffset = firstNode.getRangeOffsetForOffset(1208)!;
      const endRangeOffset = firstNode.getRangeOffsetForOffset(1208)!;
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new RemoveCommand());

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      expect(firstNode.getLength()).toEqual(2416);
      expect(secondNode.isInDocument()).toBe(false);
      expect(doc.getNodeAt(1) instanceof List).toBe(true);
    });

    it('restores a list only once after Delete joins its first item to the preceding paragraph', () => {
      const models = () => Array.from({length: doc.getNodeCount()}, (_, i) => doc.getNodeAt(i)!.toModel());
      const before = models();
      const paragraph = doc.getNodeAt(0)!;
      const end = paragraph.getRangeOffsetForOffset(paragraph.getLength())!;
      doc.getSelection().setAndUpdateSelection(new Range(end, end));
      const command = new RemoveCommand();

      command.execute(doc);
      expect(paragraph.getContent().getText()).toMatch(/1\. First list item\.$/);
      const joined = models();
      command.undo(doc);
      expect(models()).toEqual(before);
      command.redo(doc);
      expect(models()).toEqual(joined);
      command.undo(doc);
      expect(models()).toEqual(before);
    });

    it('should remove one content item forward', async () => {
      const commandManager = doc.getCommandManager();
      const firstNode = doc.getNodeAt(0)!;
      const startRangeOffset = firstNode.getRangeOffsetForOffset(10)!;
      const endRangeOffset = firstNode.getRangeOffsetForOffset(10)!;
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new RemoveCommand());

      await waitFor(() => !commandManager.executionInProgress());
      expect(firstNode.getLength()).toEqual(1207);
      expect(firstNode.getContent().getText().startsWith('Lorem ipsu dolor')).toBe(true);
    });

    it('removes the whole range even if the caret moves before redo', async () => {
      const commandManager = doc.getCommandManager();
      const firstNode = doc.getNodeAt(0)!;
      const secondNode = doc.nodeFromModel(getTestParagraphModel());
      const thirdNode = doc.nodeFromModel(getTestParagraphModel());
      doc.insertNodeAt(secondNode, 1);
      doc.insertNodeAt(thirdNode, 2);
      const startRangeOffset = firstNode.getRangeOffsetForOffset(700)!;
      const endRangeOffset = thirdNode.getRangeOffsetForOffset(100)!;
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new RemoveCommand());

      await waitFor(() => !commandManager.executionInProgress());
      expect(firstNode.getLength()).toEqual(1808);
      expect(secondNode.isInDocument()).toBe(false);
      expect(doc.getNodeAt(1) instanceof List).toBe(true);

      commandManager.undo();
      await waitFor(() => !commandManager.executionInProgress());
      expect(doc.getNodeCount()).toBe(4);

      const caret = doc.getNodeAt(0)!.getRangeOffsetForOffset(0)!;
      doc.getSelection().setAndUpdateSelection(new Range(caret, caret));
      commandManager.redo();
      await waitFor(() => !commandManager.executionInProgress());
      expect(doc.getNodeCount()).toBe(2);
      expect(doc.getNodeAt(0)!.getLength()).toBe(1808);
      expect(doc.getNodeAt(1) instanceof List).toBe(true);
    });
  });

  describe('test undo', () => {
    it('should restore removed content', async () => {
      const commandManager = doc.getCommandManager();
      const firstNode = doc.getNodeAt(0)!;
      const secondNode = doc.getNodeAt(1)!;
      const startRangeOffset = firstNode.getRangeOffsetForOffset(0)!;
      const endRangeOffset = secondNode.getRangeOffsetForOffset(secondNode.getLength())!;
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new RemoveCommand());
      commandManager.undo();

      await waitFor(() => !commandManager.executionInProgress());
      expect(doc.getDocumentContent().getNodeCount()).toEqual(2);
      expect(doc.getNodeAt(0)!.getLength()).toEqual(1208);
      expect(doc.getNodeAt(1)!.getLength()).toEqual(799);
    });
  });

  describe('test redo', () => {
    it('should redo content removal', async () => {
      const commandManager = doc.getCommandManager();
      const firstNode = doc.getNodeAt(0)!;
      const secondNode = doc.getNodeAt(1)!;
      const startRangeOffset = firstNode.getRangeOffsetForOffset(0)!;
      const endRangeOffset = secondNode.getRangeOffsetForOffset(secondNode.getLength())!;
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      commandManager.executeCommand(new RemoveCommand());
      commandManager.undo();
      commandManager.redo();

      await waitFor(() => !commandManager.executionInProgress());
      expect(doc.getDocumentContent().getNodeCount()).toEqual(1);
      expect(doc.getNodeAt(0)!.getLength()).toEqual(0);
    });
  });
});
