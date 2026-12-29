// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Keeps a native text selection in sync with the document for screen readers and input methods.
 * One block per paragraph or list item lets surrounding text stay in place as the selection moves.
 */
import {BranchNode} from '../content/branch_node.ts';
import {LeafNode} from '../content/leaf_node.ts';
import {getCharsCount, getCodePointAround} from '../i18n/uchar.ts';
import {Range} from '../range/range.ts';
import type {Document} from '../document/document.ts';
import type {RangeOffset} from '../range/range_offset.ts';
import type {Component} from '../ui/component.ts';

interface Point {
  node: Node;
  offset: number;
}

const CONTEXT = 8;

/** The selected leaves and enough neighbors to move past either end without losing the caret. */
export class ParagraphField {
  private readonly document: Document;
  private rows = new Map<LeafNode, HTMLDivElement>();
  private readonly leafByRow = new WeakMap<Node, LeafNode>();
  /** The order before a native edit. Numbering from either end avoids shifting rows on a backward extension. */
  private readonly leaves = new Map<number, LeafNode>();
  private first = 0;
  private last = -1;

  /** Maps the field's rows and their selection to one document. */
  constructor(doc: Document) {
    this.document = doc;
  }

  /** Puts the native selection on the same characters as the editor, preserving its direction. */
  show(input: HTMLDivElement, selectionOnly: boolean): void {
    const doc = this.document;
    const selection = doc.getSelection();
    const {topNodeIndex, bottomNodeIndex, topOffset, bottomOffset, isReversed} = selection.getRangeOffsetsInfo()!;
    const first = topOffset.getNode() as LeafNode;
    const last = bottomOffset.getNode() as LeafNode;
    const above = neighbors(doc, first, topNodeIndex, -1, this.leaves.get(this.first));
    const below = neighbors(doc, last, bottomNodeIndex, 1, this.leaves.get(this.last));
    if (selectionOnly && first !== last && this.rows.has(first) && this.rows.has(last)) {
      this.updateEdge(input, first, above, true);
      this.updateEdge(input, last, below, false);
    } else {
      const selected: LeafNode[] = [];
      selection.forEachLeafInSelection(leaf => selected.push(leaf));
      this.render(input, [...above.reverse(), ...selected, ...below]);
    }

    const top = point(this.rows.get(first)!, topOffset);
    const bottom = point(this.rows.get(last)!, bottomOffset);
    const anchor = isReversed ? bottom : top;
    const focus = isReversed ? top : bottom;
    const native = window.getSelection()!;
    if (anchor.node !== native.anchorNode || anchor.offset !== native.anchorOffset) {
      native.setBaseAndExtent(anchor.node, anchor.offset, focus.node, focus.offset);
    } else if (focus.node !== native.focusNode || focus.offset !== native.focusOffset) {
      // Move just the active end without a temporary caret at the anchor.
      native.extend(focus.node, focus.offset);
    }
    // Focusing an unselected field can first put the caret in the opening paragraph of the excerpt.
    input.focus({preventScroll: true});
  }

  /** Reads a directed native selection, including one moved by assistive technology without a key event. */
  read(input: HTMLDivElement): Range | null {
    const native = window.getSelection()!;
    if (!native.rangeCount) {
      return null;
    }
    const range = native.getRangeAt(0);
    const forward = native.anchorNode === range.startContainer && native.anchorOffset === range.startOffset;
    if (this.isAllSelected(input)) {
      return this.document.getSelection().getDocumentRange(!forward);
    }
    const start = this.position(range.startContainer, range.startOffset, !range.collapsed);
    const end = range.collapsed ? start : this.position(range.endContainer, range.endOffset, false);
    if (!start || !end) {
      return null;
    }
    return forward ? new Range(start, end) : new Range(end, start);
  }

  /** The browser's Select All covers every row, including empty ones. It can anchor on the field itself. */
  isAllSelected(input: HTMLDivElement): boolean {
    const native = window.getSelection()!;
    const range = native.rangeCount ? native.getRangeAt(0) : null;
    const first = input.firstChild?.firstChild;
    const last = input.lastChild?.firstChild;
    return !!range && !range.collapsed && input.contains(range.commonAncestorContainer) && !!first && !!last &&
        range.isPointInRange(first instanceof Text ? first : first.parentNode!, 0) &&
        range.isPointInRange(last instanceof Text ? last : last.parentNode!, last instanceof Text ? last.length : 0);
  }

  /** Some native corrections send only input. Locate the old range by the unchanged prefix and suffix. */
  replacedRange(input: HTMLDivElement, inserted: string): Range | null {
    const native = window.getSelection()!;
    const focus = native.focusNode;
    // Deleting whole paragraphs leaves an empty block or, in Firefox, a break directly inside the field.
    const row = focus === input ? input.childNodes[native.focusOffset] :
        focus instanceof Text && focus.parentElement !== input ? focus.parentElement : focus;
    if (!row || row.parentNode !== input || !native.isCollapsed) {
      return null;
    }
    // A cross-paragraph replacement can leave the suffix in a separate text node in the joined row.
    let caret = focus === input ? 0 : native.focusOffset;
    if (focus instanceof Text && focus !== row) {
      for (let sibling = focus.previousSibling; sibling; sibling = sibling.previousSibling) {
        caret += sibling.textContent?.length ?? 0;
      }
    }
    const index = this.first + [...input.childNodes].findIndex(child => child === row);
    const removedRows = this.rows.size - input.childNodes.length;
    const first = this.leaves.get(index);
    const last = this.leaves.get(index + removedRows);
    // An edit that added rows replaced nothing this comparison can locate.
    if (!first || !last || removedRows < 0 || caret < inserted.length) {
      return null;
    }
    const text = row.textContent ?? '';
    // Joining emoji can advance the caret past characters that were already there.
    const before = Math.min(caret - inserted.length, commonPrefixLength(first.getContent().getText(), text));
    if (!text.startsWith(inserted, before)) {
      return null;
    }
    const after = text.length - before - inserted.length;
    const start = documentOffset(first, before, true);
    const end = documentOffset(last, last.getContent().getText().length - after, false);
    return start && end ? new Range(start, end) : null;
  }

  /** A single deletion at the caret crosses at most one grapheme or one paragraph break. */
  isSingleDeletion(input: HTMLDivElement, range: Range): boolean {
    const start = range.getStartRangeOffset().getNodeOffsetInfo();
    const end = range.getEndRangeOffset().getNodeOffsetInfo();
    if (start.getNode() !== end.getNode()) {
      return this.rows.size - input.childNodes.length === 1 &&
          start.getNodeOffset() === start.getNode().getLength() && end.getNodeOffset() === 0;
    }
    return start.getNode().getContent().getGraphemeBoundary(start.getNodeOffset() + 1) >= end.getNodeOffset();
  }

  /** Adjusts the context outside one end without visiting the selected rows. */
  private updateEdge(input: HTMLDivElement, end: LeafNode, context: LeafNode[], above: boolean): void {
    const edge = context.at(-1) ?? end;
    if (this.rows.has(edge)) {
      while (this.leaves.get(above ? this.first : this.last) !== edge) {
        const index = above ? this.first++ : this.last--;
        const leaf = this.leaves.get(index)!;
        this.leaves.delete(index);
        this.rows.get(leaf)!.remove();
        this.rows.delete(leaf);
      }
    } else {
      // At most one row is left beyond the selection. The rest of the context is new.
      for (const leaf of context.filter(leaf => !this.rows.has(leaf))) {
        const row = this.rowFor(leaf);
        this.leaves.set(above ? --this.first : ++this.last, leaf);
        this.rows.set(leaf, row);
        input.insertBefore(row, above ? input.firstChild : null);
      }
    }
  }

  /** Connects a row to its leaf and updates its direction and text in place. */
  private rowFor(leaf: LeafNode, row = document.createElement('div')): HTMLDivElement {
    this.leafByRow.set(row, leaf);
    const content = leaf.getContent();
    if (row.dir !== content.getDirection()) {
      row.dir = content.getDirection();
    }
    updateText(row, content.getText());
    return row;
  }

  /** Leaves retained siblings attached, even when new context is added before the selection. */
  private render(input: HTMLDivElement, leaves: LeafNode[]): void {
    // Undo can rebuild an entire list. Reuse the unchanged items' native rows in reading order.
    const restored = new Map<string, HTMLDivElement[]>();
    for (let i = this.first; i <= this.last; i++) {
      const leaf = this.leaves.get(i)!;
      const row = this.rows.get(leaf)!;
      if (!leaf.isInDocument() && row.parentNode === input) {
        const matches = restored.get(row.textContent) ?? [];
        matches.push(row);
        restored.set(row.textContent, matches);
      }
    }
    const next = new Map<LeafNode, HTMLDivElement>();
    this.leaves.clear();
    this.first = 0;
    this.last = leaves.length - 1;
    for (const [index, leaf] of leaves.entries()) {
      const row = this.rows.get(leaf) ?? restored.get(leaf.getContent().getText())?.shift();
      this.leaves.set(index, leaf);
      next.set(leaf, this.rowFor(leaf, row));
    }
    const retained = new Set(next.values());
    for (const child of [...input.childNodes]) {
      if (!(child instanceof HTMLDivElement) || !retained.has(child)) {
        child.remove();
      }
    }
    let cursor = input.firstChild;
    for (const row of next.values()) {
      if (cursor !== row) {
        input.insertBefore(row, cursor);
      }
      cursor = row.nextSibling;
    }
    this.rows = next;
  }

  /** Maps a DOM boundary to its leaf, then counts enclosing list items and their breaks. */
  private position(node: Node, offset: number, roundDown: boolean): RangeOffset | null {
    const row = node instanceof HTMLDivElement ? node : node.parentNode;
    const leaf = row && this.leafByRow.get(row);
    if (!leaf || this.rows.get(leaf) !== row || (node !== row && node !== row.firstChild)) {
      return null;
    }
    const index = node === row && offset ? leaf.getContent().getText().length : offset;
    return documentOffset(leaf, index, roundDown);
  }
}

/** Counts code points inside the leaf and includes the breaks and items of its outermost list. */
function documentOffset(leaf: LeafNode, index: number, roundDown: boolean): RangeOffset | null {
  const text = leaf.getContent().getText();
  if (roundDown && getCodePointAround(text, index) < 0) {
    index--;
  }
  const local = leaf.getRangeOffsetForOffset(getCharsCount(text.slice(0, index)));
  let root: LeafNode | BranchNode = leaf;
  let parent = root.getParent();
  while (parent instanceof BranchNode) {
    root = parent;
    parent = root.getParent();
  }
  return local && root instanceof BranchNode ? root.getRangeOffsetForChildRangeOffset(local) : local;
}

/** A blank paragraph has a line break and a caret before it. All other offsets address a text node. */
function point(row: HTMLDivElement, offset: RangeOffset): Point {
  const info = offset.getNodeOffsetInfo();
  const index = info.getNode().getContent().getTextIndexForOffset(info.getNodeOffset());
  return {node: row.firstChild instanceof Text ? row.firstChild : row, offset: index};
}

/** Returns the length in UTF-16 units of the unchanged prefix, without splitting a surrogate pair. */
function commonPrefixLength(old: string, text: string): number {
  let start = 0;
  while (start < old.length && old[start] === text[start]) {
    start++;
  }
  return getCodePointAround(old, start) < 0 ? start - 1 : start;
}

/** Preserves a native edit and changes only the differing span for a command such as Backspace. */
function updateText(row: HTMLDivElement, text: string): void {
  const child = row.firstChild;
  if (!text) {
    if (!(child instanceof HTMLBRElement) || child.nextSibling) {
      row.replaceChildren(document.createElement('br'));
    }
  } else if (!(child instanceof Text) || child.nextSibling) {
    row.replaceChildren(text);
  } else if (child.data !== text) {
    const old = child.data;
    const start = commonPrefixLength(old, text);
    let tail = 0;
    while (tail < Math.min(old.length, text.length) - start && old.at(-1 - tail) === text.at(-1 - tail)) {
      tail++;
    }
    if (getCodePointAround(old, old.length - tail) < 0) {
      tail--;
    }
    child.replaceData(start, old.length - start - tail, text.slice(start, text.length - tail));
  }
}

/** Walks through nested items to the previous edge, keeping one to two spans of context on each side. */
function neighbors(doc: Document, leaf: LeafNode, index: number, step: -1 | 1, edge?: LeafNode): LeafNode[] {
  const result: LeafNode[] = [];
  let node: Component | null = leaf;
  while (result.length < CONTEXT * 2) {
    let parent: Component | null = node.getParent();
    while (parent instanceof BranchNode) {
      const sibling = parent.getChildAt(parent.indexOfChild(node) + step);
      if (sibling) {
        node = sibling;
        break;
      }
      node = parent;
      parent = parent.getParent();
    }
    if (!(parent instanceof BranchNode)) {
      index += step;
      node = doc.getNodeAt(index);
    }
    while (node instanceof BranchNode) {
      node = node.getChildAt(step < 0 ? node.getChildCount() - 1 : 0);
    }
    if (!(node instanceof LeafNode)) {
      break;
    }
    result.push(node);
    // With a single row left, a selection growing by a paragraph would cover the field like Select All.
    if (node === edge && result.length > 1) {
      return result;
    }
  }
  return result.slice(0, CONTEXT);
}
