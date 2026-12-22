// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Edit a selection in a generated document, then undo and redo it. Run a failing seed again
 * with the same command to reproduce the document, the selection and its direction.
 */
import {BackspaceCommand} from '../../src/command/backspace_command.ts';
import {Document} from '../../src/document/document.ts';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {InsertContentCommand} from '../../src/command/insert_content_command.ts';
import {InsertTextCommand} from '../../src/command/insert_text_command.ts';
import {KeyHandler} from '../../src/events/key_handler.ts';
import {Range} from '../../src/range/range.ts';
import {RemoveCommand} from '../../src/command/remove_command.ts';
import {ReturnCommand} from '../../src/command/return_command.ts';
import {randomFrom, sansText} from '../fixtures/editing.ts';
import {waitFor} from '../helpers.ts';
import type {BranchNodeModel, DocumentModel, LeafNodeModel} from '../../src/typedefs.ts';

interface Leaf {
  text: string;
  depth: number;
  root: number;
  offset: number;
}

// Seed 69 selects part of two items across lists. Seed 98 selects the only item in a sublist.
const seeds = [...Array.from({length: 24}, (_, index) => index + 1), 69, 98];
const edits = {
  type: () => new InsertTextCommand('X'),
  paste: () => new InsertContentCommand([{nodeType: 'paragraph', content: sansText('X')}]),
  list: () => new InsertContentCommand([{
    nodeType: 'list',
    childNodes: ['I', 'J'].map(text => ({nodeType: 'list-item', content: sansText(text)})),
  }]),
  Delete: () => new RemoveCommand(),
  Backspace: () => new BackspaceCommand(),
  Enter: () => new ReturnCommand(),
};

/** Builds a repeatable mix of paragraphs, lists and nested items. */
function randomDocument(random: () => number): DocumentModel {
  let next = 0;
  // Distinct ASCII labels make an item that moves or disappears easy to identify.
  const text = () => sansText(random() < 0.2 ? '' : 'w' + next++);
  const list = (depth: number): BranchNodeModel => ({
    nodeType: 'list',
    childNodes: Array.from({length: 1 + Math.floor(random() * 3)}, () =>
      depth < 2 && random() < 0.35 ? list(depth + 1) : {nodeType: 'list-item', content: text()}),
  });
  return {
    title: 'Edits',
    settings: {type: 'pages'},
    content: Array.from({length: 2 + Math.floor(random() * 3)}, () =>
      random() < 0.65 ? list(0) : {nodeType: 'paragraph', content: text()}),
  };
}

/** Each break counts once in its outer list, regardless of the nesting on either side. */
function leaves(nodes: Array<BranchNodeModel | LeafNodeModel>): Leaf[] {
  const result: Leaf[] = [];
  nodes.forEach((node, root) => {
    let offset = 0;
    /** Collects each leaf and its depth in reading order. */
    function visit(part: BranchNodeModel | LeafNodeModel, depth: number): void {
      if (part.nodeType === 'list') {
        part.childNodes.forEach(child => visit(child, depth + 1));
      } else {
        const text = part.content.text;
        result.push({text, depth, root, offset});
        offset += text.length + 1;
      }
    }
    visit(node, 0);
  });
  return result;
}

/**
 * Editing can split a list or join two lists, changing the root indexes and offsets of untouched items.
 * Compare the items on both sides in reading order and return the part between them.
 */
function checkNeighbours(before: Leaf[], after: Leaf[], first: number, last: number): Leaf[] {
  const tail = before.length - last - 1;
  expect(after.length).toBeGreaterThanOrEqual(first + tail);
  const outside = (items: Leaf[]) => items.map(({text, depth}) => ({text, depth}));
  expect(outside(after.slice(0, first))).toEqual(outside(before.slice(0, first)));
  expect(outside(after.slice(after.length - tail))).toEqual(outside(before.slice(last + 1)));
  return after.slice(first, after.length - tail);
}

describe.each(seeds)('Editing a selection, seed %i', seed => {
  it.each(Object.entries(edits))('%s preserves unselected text through undo and redo', async (name, edit) => {
    const random = randomFrom(seed);
    const model = randomDocument(random);
    const original = leaves(model.content);
    const first = Math.floor(random() * (original.length - 1));
    const start = original[first];
    const last = start.text.length > 0 && random() < 0.25 ? first :
        first + 1 + Math.floor(random() * (original.length - first - 1));
    const end = original[last];
    const from = random() < 0.5 ? 0 : Math.floor(random() * (start.text.length + (first === last ? 0 : 1)));
    const to = first === last || random() < 0.5 ? end.text.length : Math.floor(random() * (end.text.length + 1));

    const container = document.createElement('div');
    container.id = EditorRenderer.EDITOR_CONTENT_ID;
    document.body.appendChild(container);
    const keys = new KeyHandler();
    const doc = new Document(keys, model);
    try {
      doc.render(container);
      const at = (leaf: Leaf, offset: number) =>
        doc.getNodeAt(leaf.root)!.getRangeOffsetForOffset(leaf.offset + offset)!;
      const a = at(start, from);
      const b = at(end, to);
      const selection = doc.getSelection();
      selection.setAndUpdateSelection(random() < 0.5 ? new Range(a, b) : new Range(b, a));

      const commands = doc.getCommandManager();
      const idle = () => waitFor(() => !commands.executionInProgress());
      const snapshot = () => Array.from({length: doc.getNodeCount()}, (_, i) => doc.getNodeAt(i)!.toModel());
      const errors = vi.spyOn(console, 'error');
      const before = snapshot();
      commands.executeCommand(edit());
      await idle();
      const after = snapshot();
      const middle = checkNeighbours(original, leaves(after), first, last);
      const left = start.text.slice(0, from);
      const right = end.text.slice(to);
      const texts = middle.map(leaf => leaf.text);
      const range = selection.getSelectionRange()!;
      expect(range.isCollapsed()).toBe(true);
      const caret = range.getStartRangeOffset().getNodeOffsetInfo();
      expect(caret.getNode().isInDocument()).toBe(true);
      if (name === 'type' || name === 'paste') {
        expect(texts).toEqual([left + 'X' + right]);
        expect(middle[0].depth).toBe(start.depth);
        expect(caret.getNode().getContent().getText()).toBe(texts[0]);
        expect(caret.getNodeOffset()).toBe(from + 1);
      } else if (name === 'list') {
        expect(texts).toEqual([left, 'I', 'J', right].filter(Boolean));
        expect(caret.getNode().getContent().getText()).toBe(right || 'J');
        expect(caret.getNodeOffset()).toBe(right ? 0 : 1);
      } else if (name === 'Enter') {
        expect(middle).toMatchObject([{text: left, depth: start.depth}, {text: right, depth: start.depth}]);
        expect(caret.getRootNode()).toBe(doc.getNodeAt(middle[1].root));
        expect(caret.getRootNodeOffset()).toBe(middle[1].offset);
      } else {
        expect(texts.join('')).toBe(left + right);
        expect(middle.length).toBeLessThanOrEqual(1);
        if (first === last || left) {
          expect(middle).toMatchObject([{depth: start.depth}]);
        }
      }

      commands.undo();
      await idle();
      expect(snapshot()).toStrictEqual(before);
      commands.redo();
      await idle();
      expect(snapshot()).toStrictEqual(after);
      expect(errors).not.toHaveBeenCalled();
    } finally {
      doc.dispose();
      keys.dispose();
      container.remove();
    }
  });
});
