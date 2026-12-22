// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/command/insert_content_command.ts.
 */
import {BranchNodeModel, DocumentModel, LeafNodeModel} from '../../src/typedefs.ts';
import {Document} from '../../src/document/document.ts';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {InsertContentCommand} from '../../src/command/insert_content_command.ts';
import {LeafNode} from '../../src/content/leaf_node.ts';
import {List} from '../../src/content/list.ts';
import {Paragraph} from '../../src/content/paragraph.ts';
import {Range} from '../../src/range/range.ts';
import {waitFor} from '../helpers.ts';
import {createElement, removeChildren, removeNode} from '../../src/utils/dom.ts';
import {dispose} from '../../src/utils/disposable.ts';
import {KeyHandler} from '../../src/events/key_handler.ts';
import {getTestParagraphModel, getTestListModel} from '../fixtures/command_models.ts';
import type {ListItemModel} from '../../src/typedefs.ts';

describe('InsertContentCommand', () => {
  const fakeEditorContainer = createElement('div');
  fakeEditorContainer.id = EditorRenderer.EDITOR_CONTENT_ID;

  let keyHandler: KeyHandler;

  let documentModel: DocumentModel;

  let doc: Document;

  /** A list with one styled item. */
  function getSingleItemListModel() {
    return Object.assign(new BranchNodeModel(), {
      "nodeType": "list" as const,
      "nodeStyles": {
        "indent": 0
      },
      "childNodes": [
        {
          "nodeType": "list-item" as const,
          "content": {
            "text": "1. First list item.",
            "nodeStyles": {
              "textAlign": "left" as const
            },
            "styles": {
              "font": [
                {
                  "variation": "DejaVu Sans:n4",
                  "size": "14",
                  "offsets": [
                    {
                      "start": 0,
                      "end": 19
                    }
                  ]
                }
              ]
            }
          }
        }
      ]
    });
  }

  /** A short paragraph for testing where pasted text joins the line. */
  function getShortTestLeafNodeModel() {
    return Object.assign(new LeafNodeModel(), {
      nodeType: 'paragraph' as const,
      content: {
        text: '«Не мала баба клопоту та купила порося»',
        nodeStyles: {textAlign: 'left' as const},
        styles: {
          font: [
            {
              variation: 'Liberation Sans:n4',
              size: 34,
              offsets: [{start: 0, end: 39}]
            }
          ]
        }
      }
    });
  }

  /** An empty paragraph with default text styles. */
  function getEmptyParagraph() {
    return Object.assign(new LeafNodeModel(), {
      nodeType: 'paragraph' as const,
      content: {
        text: '',
        nodeStyles: {textAlign: 'justify' as const},
        styles: {},
        defaultStyles: {
          font: {
            variation: 'Roboto:i4',
            size: 10
          }
        }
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

  describe('test execute', () => {
    it.each([
      ['paragraph', 0, 12],
      ['list item', 1, 70],
    ])('breaks each %s into lines just once during a multi-paragraph paste', async (_, index, offset) => {
      const start = doc.getNodeAt(index)!.getRangeOffsetForOffset(offset)!;
      doc.getSelection().setAndUpdateSelection(new Range(start, start));
      const render = vi.spyOn(LeafNode.prototype, 'renderContent');
      const pieces = [getShortTestLeafNodeModel(), getEmptyParagraph(), getShortTestLeafNodeModel()];
      const commands = doc.getCommandManager();
      commands.executeCommand(new InsertContentCommand(pieces));
      await waitFor(() => !commands.executionInProgress());

      expect(render).toHaveBeenCalledTimes(3);
      expect(new Set(render.mock.instances).size).toBe(3);
    });

    it('should do nothing if no content to insert', async () => {
      const leadNode = doc.getNodeAt(0)!;
      const rangeOffset = leadNode.getRangeOffsetForOffset(0)!;
      doc.getSelection().setAndUpdateSelection(new Range(rangeOffset, rangeOffset));

      doc.getCommandManager().executeCommand(new InsertContentCommand([]));

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      expect(leadNode.getLength()).toEqual(1208);
    });

    it('should insert leaf node inside leaf node', async () => {
      const leadNode = doc.getNodeAt(0)!;
      const rangeOffset = leadNode.getRangeOffsetForOffset(0)!;
      doc.getSelection().setAndUpdateSelection(new Range(rangeOffset, rangeOffset));

      doc.getCommandManager().executeCommand(new InsertContentCommand([getShortTestLeafNodeModel()]));

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      expect(leadNode.getLength()).toEqual(1247);
      expect(leadNode.getContent().getText().startsWith('«Не мала баба клопоту та купила порося»')).toBe(true);
    });

    it('joins the last piece to the suffix with the destination paragraph styles and both fonts', async () => {
      const contentToInsert = [getShortTestLeafNodeModel(), getShortTestLeafNodeModel()];
      const leadNode = doc.getNodeAt(0)!;
      const suffix = leadNode.toPlainText(12);
      const rangeOffset = leadNode.getRangeOffsetForOffset(12)!;
      doc.getSelection().setAndUpdateSelection(new Range(rangeOffset, rangeOffset));

      doc.getCommandManager().executeCommand(new InsertContentCommand(contentToInsert));

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      const expectedFirstNodeText = 'Lorem ipsum «Не мала баба клопоту та купила порося»';
      const secondNode = doc.getNodeAt(1)!;
      expect(doc.getNodeCount()).toBe(3);
      expect(leadNode.getContent().getText()).toEqual(expectedFirstNodeText);
      expect(secondNode.toPlainText()).toBe(contentToInsert[1].content.text + suffix);
      expect(secondNode.getNodeStyles()).toMatchObject({textAlign: 'justify' as const, indent: 100});
      expect(secondNode.getContentAt(38, 39).getDefaultStyles().font).toMatchObject({variation: 'Liberation Sans:n4'});
      expect(secondNode.getContentAt(39, 40).getDefaultStyles().font).toMatchObject({variation: 'Liberation Sans:i7'});
      const caret = doc.getSelection().getSelectionRange()!.getStartRangeOffset().getNodeOffsetInfo();
      expect(caret.getNode()).toBe(secondNode);
      expect(caret.getNodeOffset()).toBe(39);
    });

    it('keeps a pasted list separate and joins the paragraph after it to the suffix', async () => {
      const lead = doc.getNodeAt(0)!;
      const caret = lead.getRangeOffsetForOffset(12)!;
      doc.getSelection().setAndUpdateSelection(new Range(caret, caret));
      const paragraph = getShortTestLeafNodeModel();
      const expected = paragraph.content.text + lead.toPlainText(12);
      const commands = doc.getCommandManager();
      commands.executeCommand(new InsertContentCommand([getTestListModel(), paragraph]));
      await waitFor(() => !commands.executionInProgress());

      expect(doc.getNodeCount()).toBe(4);
      expect(doc.getNodeAt(1)).toBeInstanceOf(List);
      expect(doc.getNodeAt(2)!.toPlainText()).toBe(expected);
      expect(doc.getNodeAt(3)).toBeInstanceOf(List);
    });

    it('joins a final single-item list as text at the start of the next paragraph', async () => {
      const lead = doc.getNodeAt(0)!;
      const caret = lead.getRangeOffsetForOffset(0)!;
      doc.getSelection().setAndUpdateSelection(new Range(caret, caret));
      const expected = '1. First list item.' + lead.toPlainText();
      const commands = doc.getCommandManager();
      commands.executeCommand(new InsertContentCommand([getShortTestLeafNodeModel(), getSingleItemListModel()]));
      await waitFor(() => !commands.executionInProgress());

      expect(doc.getNodeCount()).toBe(3);
      expect(doc.getNodeAt(1)!.toPlainText()).toBe(expected);
    });

    it('should remove content before insertion', async () => {
      const leadNode = doc.getNodeAt(0)!;
      const startRangeOffset = leadNode.getRangeOffsetForOffset(0)!;
      const endRangeOffset = leadNode.getRangeOffsetForOffset(100)!;
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      doc.getCommandManager().executeCommand(new InsertContentCommand([getShortTestLeafNodeModel()]));

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      expect(leadNode.getLength()).toEqual(1147);
      expect(leadNode.getContent().getText().startsWith('«Не мала баба клопоту та купила порося»')).toBe(true);
    });

    it('should insert list item content for list with single list item', async () => {
      const leadNode = doc.getNodeAt(0)!;
      const rangeOffset = leadNode.getRangeOffsetForOffset(0)!;
      doc.getSelection().setAndUpdateSelection(new Range(rangeOffset, rangeOffset));

      doc.getCommandManager().executeCommand(new InsertContentCommand([getSingleItemListModel()]));

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      expect(leadNode.getLength()).toEqual(1227);
      expect(leadNode.getContent().getText().startsWith('1. First list item.')).toBe(true);
    });

    it('should split the leaf node during branch node insertion', async () => {
      const leadNode = doc.getNodeAt(0)!;
      const rangeOffset = leadNode.getRangeOffsetForOffset(500)!;
      doc.getSelection().setAndUpdateSelection(new Range(rangeOffset, rangeOffset));

      doc.getCommandManager().executeCommand(new InsertContentCommand([getTestListModel()]));

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      const firstNode = doc.getNodeAt(0)!;
      const secondNode = doc.getNodeAt(1)!;
      const thirdNode = doc.getNodeAt(2)!;

      expect(firstNode instanceof LeafNode).toBe(true);
      expect(firstNode.getLength()).toEqual(500);
      expect(secondNode instanceof List).toBe(true);
      expect(secondNode.getLength()).toEqual(799);
      expect(thirdNode instanceof LeafNode).toBe(true);
      expect(thirdNode.getLength()).toEqual(708);
    });

    it('should insert leaf node inside branch node', async () => {
      const branchNode = doc.getNodeAt(1)!;
      const rangeOffset = branchNode.getRangeOffsetForOffset(70)!;
      doc.getSelection().setAndUpdateSelection(new Range(rangeOffset, rangeOffset));

      doc.getCommandManager().executeCommand(new InsertContentCommand([getShortTestLeafNodeModel()]));

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      const updatedListItem = rangeOffset.getNodeOffsetInfo().getNode();
      const expectedUpdatedContent = '4. Third «Не мала баба клопоту та купила порося»list item.';
      expect(branchNode.getLength()).toEqual(838);
      expect(updatedListItem.getContent().getText()).toEqual(expectedUpdatedContent);
    });

    it('joins the last pasted paragraph to the rest of a nested list item', async () => {
      const contentToInsert = [getShortTestLeafNodeModel(), getShortTestLeafNodeModel()];
      const branchNode = doc.getNodeAt(1)!;
      const rangeOffset = branchNode.getRangeOffsetForOffset(70)!;
      doc.getSelection().setAndUpdateSelection(new Range(rangeOffset, rangeOffset));

      doc.getCommandManager().executeCommand(new InsertContentCommand(contentToInsert));

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      const updatedListItem = rangeOffset.getNodeOffsetInfo().getNode();
      const expectedUpdatedContent = '4. Third «Не мала баба клопоту та купила порося»';
      expect(branchNode.getLength()).toEqual(878);
      expect(updatedListItem.getContent().getText()).toEqual(expectedUpdatedContent);
      const caret = doc.getSelection().getSelectionRange()!.getStartRangeOffset().getNodeOffsetInfo();
      expect(caret.getNode().getParent()).toBe(updatedListItem.getParent());
      expect(caret.getNode().toPlainText()).toBe(contentToInsert[1].content.text + 'list item.');
      expect(caret.getNodeOffset()).toBe(39);
    });

    it('should insert branch node with single leaf node inside branch node', async () => {
      const branchNode = doc.getNodeAt(1)!;
      const rangeOffset = branchNode.getRangeOffsetForOffset(70)!;
      doc.getSelection().setAndUpdateSelection(new Range(rangeOffset, rangeOffset));

      doc.getCommandManager().executeCommand(new InsertContentCommand([getSingleItemListModel()]));

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      const updatedListItem = rangeOffset.getNodeOffsetInfo().getNode();
      const expectedUpdatedContent = '4. Third 1. First list item.list item.';
      expect(branchNode.getLength()).toEqual(818);
      expect(updatedListItem.getContent().getText()).toEqual(expectedUpdatedContent);
    });

    it.each(['start', 'end', 'empty'])('pastes a list without an extra blank paragraph (%s)', async (where) => {
      const paragraph = where === 'empty' ? doc.nodeFromModel(getEmptyParagraph()) : doc.getNodeAt(0)!;
      if (where === 'empty') {
        doc.insertNodeAt(paragraph, 0);
      }
      const before = paragraph.toModel();
      const caret = paragraph.getRangeOffsetForOffset(where === 'end' ? paragraph.getLength() : 0)!;
      doc.getSelection().setAndUpdateSelection(new Range(caret, caret));
      const commands = doc.getCommandManager();
      commands.executeCommand(new InsertContentCommand([getTestListModel()]));
      await waitFor(() => !commands.executionInProgress());

      expect(doc.getNodeCount()).toBe(3);
      expect(doc.getNodeAt(where === 'end' ? 1 : 0)).toBeInstanceOf(List);
      expect(doc.getNodeAt(where === 'end' ? 0 : 1)!.getLength()).toBe(1208);
      commands.undo();
      await waitFor(() => !commands.executionInProgress());
      expect(doc.getNodeCount()).toBe(where === 'empty' ? 3 : 2);
      expect(doc.getNodeAt(0)!.toModel()).toEqual(before);
    });

    it('keeps the break before a pasted list without inserting an extra paragraph', async () => {
      const lead = doc.getNodeAt(0)!;
      const caret = lead.getRangeOffsetForOffset(12)!;
      const suffix = lead.toPlainText(12);
      doc.getSelection().setAndUpdateSelection(new Range(caret, caret));
      const commands = doc.getCommandManager();
      commands.executeCommand(new InsertContentCommand([getShortTestLeafNodeModel(), getTestListModel()]));
      await waitFor(() => !commands.executionInProgress());
      expect(doc.getNodeCount()).toBe(4);
      expect(doc.getNodeAt(1)).toBeInstanceOf(List);
      expect(doc.getNodeAt(2)!.toPlainText()).toBe(suffix);
    });

    it.each([0, 19, 70, 799])('continues after a pasted list at offset %i through undo and redo', async (offset) => {
      const list = doc.getNodeAt(1)!;
      const before = list.toModel();
      const start = list.getRangeOffsetForOffset(offset)!;
      const info = start.getNodeOffsetInfo();
      const suffix = info.getNode().toPlainText(info.getNodeOffset());
      doc.getSelection().setAndUpdateSelection(new Range(start, start));
      const paragraph = getShortTestLeafNodeModel();
      const commands = doc.getCommandManager();
      commands.executeCommand(new InsertContentCommand([getTestListModel(), paragraph]));
      await waitFor(() => !commands.executionInProgress());

      const checkPaste = () => {
        const index = offset === 0 ? 1 : 2;
        expect(doc.getNodeAt(0)).toBeInstanceOf(Paragraph);
        expect(doc.getNodeAt(index)!.getLength()).toBe(799);
        const caret = doc.getSelection().getSelectionRange()!.getStartRangeOffset().getNodeOffsetInfo();
        expect(caret.getRootNode()).toBe(doc.getNodeAt(index + 1));
        expect(caret.getNode().toPlainText()).toBe(paragraph.content.text + suffix);
        expect(caret.getNodeOffset()).toBe(39);
      };
      checkPaste();
      commands.undo();
      await waitFor(() => !commands.executionInProgress());
      expect(doc.getNodeCount()).toBe(2);
      expect(doc.getNodeAt(1)!.toModel()).toEqual(before);
      commands.redo();
      await waitFor(() => !commands.executionInProgress());
      checkPaste();
    });

    const labs = 'Labs: 30%';
    const quizzes = 'Quizzes: 20%';
    it.each([
      ['before more items', [labs], [quizzes, 'Midterm exam: 20%', 'Final exam: 30%']],
      ['before an empty item', [labs], ['']],
      ['before an empty item followed by text', [labs], ['', quizzes]],
      ['into an empty first item', [''], [quizzes]],
      ['into an empty middle item', [labs, ''], [quizzes]],
      ['into the first of two empty items', [labs, ''], ['', quizzes]],
    ])('pastes a list %s', async (_, throughCaret, remaining) => {
      const list = (...items: string[]) => ({
        nodeType: 'list' as const,
        childNodes: items.map(text => ({
          nodeType: 'list-item' as const,
          content: text ? {
            text,
            styles: {font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: text.length}]}]},
          } : getEmptyParagraph().content,
        })),
      });
      const target = doc.nodeFromModel(list(...throughCaret, ...remaining));
      doc.replaceNode(doc.getNodeAt(1)!, target);
      const before = target.toModel();
      const start = target.getRangeOffsetForOffset(throughCaret.join('\n').length)!;
      const selection = doc.getSelection();
      selection.setAndUpdateSelection(new Range(start, start));
      const commands = doc.getCommandManager();
      const checkPaste = () => {
        const items = (index: number) => (doc.getNodeAt(index) as List).toModel().childNodes
            .map(item => (item as ListItemModel).content.text);
        const pastedIndex = throughCaret[0] === labs ? 2 : 1;
        expect(doc.getNodeCount()).toBe(pastedIndex + 2);
        if (pastedIndex === 2) {
          expect(items(1)).toEqual([labs]);
        }
        expect(items(pastedIndex)).toEqual(['I', 'J']);
        expect(items(pastedIndex + 1)).toEqual(remaining);
        const caret = selection.getSelectionRange()!.getStartRangeOffset().getNodeOffsetInfo();
        expect(caret.getNode()).toBe((doc.getNodeAt(pastedIndex) as List).getChildNodeAt(1));
        expect(caret.getNodeOffset()).toBe(1);
      };

      commands.executeCommand(new InsertContentCommand([list('I', 'J')]));
      await waitFor(() => !commands.executionInProgress());
      checkPaste();
      commands.undo();
      await waitFor(() => !commands.executionInProgress());
      expect(doc.getNodeCount()).toBe(2);
      expect(doc.getNodeAt(1)!.toModel()).toEqual(before);
      commands.redo();
      await waitFor(() => !commands.executionInProgress());
      checkPaste();
    });

    it('restores both parts of a list when undoing a list paste', async () => {
      const branchNode = doc.getNodeAt(1)!;
      const before = branchNode.toModel();
      const rangeOffset = branchNode.getRangeOffsetForOffset(70)!;
      doc.getSelection().setAndUpdateSelection(new Range(rangeOffset, rangeOffset));

      doc.getCommandManager().executeCommand(new InsertContentCommand([getTestListModel()]));

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      const topListNode = doc.getNodeAt(1)!;
      const insertedList = doc.getNodeAt(2)!;
      const splittedNode = doc.getNodeAt(3)!;
      expect(topListNode.getLength()).toEqual(70);
      expect(insertedList.getLength()).toEqual(799);
      expect(splittedNode.getLength()).toEqual(729);
      doc.getCommandManager().undo();
      await waitFor(() => !doc.getCommandManager().executionInProgress());
      expect(doc.getNodeCount()).toBe(2);
      expect(doc.getNodeAt(1)!.toModel()).toEqual(before);
    });
  });

  describe('test undo', () => {
    it('should undo content for single node update', async () => {
      const commandManager = doc.getCommandManager();
      const leadNode = doc.getNodeAt(0)!;
      const rangeOffset = leadNode.getRangeOffsetForOffset(0)!;
      doc.getSelection().setAndUpdateSelection(new Range(rangeOffset, rangeOffset));

      commandManager.executeCommand(new InsertContentCommand([getShortTestLeafNodeModel()]));
      commandManager.undo();

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      const firstNode = doc.getNodeAt(0)!;
      expect(firstNode.getLength()).toEqual(1208);
      expect(firstNode.getContent().getText().startsWith('«Не мала баба клопоту та купила порося»')).toBe(false);
    });

    it('should undo content for a split node', async () => {
      const commandManager = doc.getCommandManager();
      const leadNode = doc.getNodeAt(0)!;
      const rangeOffset = leadNode.getRangeOffsetForOffset(500)!;
      doc.getSelection().setAndUpdateSelection(new Range(rangeOffset, rangeOffset));

      commandManager.executeCommand(new InsertContentCommand([getTestListModel()]));
      commandManager.undo();

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      const firstNode = doc.getNodeAt(0)!;
      const secondNode = doc.getNodeAt(1)!;
      const thirdNode = doc.getNodeAt(2);

      expect(firstNode instanceof LeafNode).toBe(true);
      expect(firstNode.getLength()).toEqual(1208);
      expect(secondNode instanceof List).toBe(true);
      expect(secondNode.getLength()).toEqual(799);
      expect(thirdNode).toBeNull();
    });

    it('should undo content after paste several leaf nodes', async () => {
      const commandManager = doc.getCommandManager();
      const firstNode = doc.getNodeAt(0)!;
      const emptyParagraph = doc.nodeFromModel(getEmptyParagraph());
      const notEmptyParagraph = doc.nodeFromModel(getTestParagraphModel());
      doc.insertNodeAt(emptyParagraph, 1);
      doc.insertNodeAt(notEmptyParagraph, 2);

      const startRangeOffset = firstNode.getRangeOffsetForOffset(500)!;
      const endRangeOffset = notEmptyParagraph.getRangeOffsetForOffset(500)!;
      doc.getSelection().setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

      const selectedContent = doc.getSelection().toModelList();

      commandManager.executeCommand(new InsertContentCommand(selectedContent));
      commandManager.undo();

      await waitFor(() => !commandManager.executionInProgress());
      {
        const firstNode = doc.getNodeAt(0)!;
        const secondNode = doc.getNodeAt(1)!;
        const thirdNode = doc.getNodeAt(2)!;
        const fourthNode = doc.getNodeAt(3)!;

        expect(doc.getNodeCount()).toEqual(4);
        expect(firstNode instanceof Paragraph).toBe(true);
        expect(secondNode instanceof Paragraph).toBe(true);
        expect(thirdNode instanceof Paragraph).toBe(true);
        expect(fourthNode instanceof List).toBe(true);
        expect(firstNode.getLength()).toEqual(1208);
        expect(secondNode.getLength()).toEqual(0);
        expect(thirdNode.getLength()).toEqual(1208);
        expect(fourthNode.getLength()).toEqual(799);
      }
    });
  });

  describe('test redo', () => {
    it('should execute, undo and redo', async () => {
      const commandManager = doc.getCommandManager();
      const leadNode = doc.getNodeAt(0)!;
      const rangeOffset = leadNode.getRangeOffsetForOffset(500)!;
      doc.getSelection().setAndUpdateSelection(new Range(rangeOffset, rangeOffset));

      commandManager.executeCommand(new InsertContentCommand([getTestListModel()]));
      commandManager.undo();
      commandManager.redo();

      await waitFor(() => !doc.getCommandManager().executionInProgress());
      const firstNode = doc.getNodeAt(0)!;
      const secondNode = doc.getNodeAt(1)!;
      const thirdNode = doc.getNodeAt(2)!;

      expect(firstNode instanceof LeafNode).toBe(true);
      expect(firstNode.getLength()).toEqual(500);
      expect(secondNode instanceof List).toBe(true);
      expect(secondNode.getLength()).toEqual(799);
      expect(thirdNode instanceof LeafNode).toBe(true);
      expect(thirdNode.getLength()).toEqual(708);
    });
  });
});
