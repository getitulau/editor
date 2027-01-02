// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The nodes, text area and page positions of a document in either layout.
 */
import {Disposable, dispose} from '../utils/disposable.ts';
import {removeNode} from '../utils/dom.ts';
import type {Node} from '../content/node.ts';
import {DocumentColumn} from './document_column.ts';
import type {DocumentSettings} from './document_settings.ts';
import type {Line} from '../content/line.ts';

export class DocumentContent extends Disposable {
  private readonly column: DocumentColumn;

  /** Takes ownership of the column and its top-level nodes. */
  constructor(settings: DocumentSettings) {
    super();
    this.column = new DocumentColumn(settings);
  }

  /** Renders the column inside the given element or the document body. */
  render(parentElement?: Element | null): void {
    this.column.render(parentElement);
  }

  /** Keeps the sheet and its input mounted while the text moves. */
  applyPageSettings(settings: DocumentSettings): void {
    this.column.applyPageSettings(settings);
  }

  /** Detaches the column and removes its element. */
  unrender(): void {
    this.column.exitDocument();
    removeNode(this.column.getElement());
  }

  /** Appends a node and renders it. */
  addNode(node: Node): void {
    this.column.addChild(node, true);
  }

  /** Inserts and renders a node at a zero-based index, including the end. */
  addNodeAt(node: Node, index: number): void {
    this.column.addChildAt(node, index, true);
  }

  /** Finds a top-level node by component id, or returns null. */
  getNode(id: string): Node | null {
    return this.column.getChild(id) as Node | null;
  }

  /** Returns the node at a zero-based index, or null outside the document. */
  getNodeAt(index: number): Node | null {
    return this.column.getChildAt(index) as Node | null;
  }

  /** Returns a node's zero-based index, or -1 if it is outside the column. */
  indexOfNode(node: Node): number {
    // TODO: Avoid scanning the whole column to find a node's index.
    return this.column.indexOfChild(node);
  }

  /** Detaches and returns the node at the given index. Throws if the index is out of range. */
  removeNodeAt(index: number): Node {
    return this.column.removeChildAt(index, true) as Node;
  }

  /** Detaches and returns a node. Throws if the node is outside the column. */
  removeNode(node: Node): Node {
    return this.column.removeChild(node, true) as Node;
  }

  /** Counts all top-level nodes, including those outside the view. */
  getNodeCount(): number {
    return this.column.getChildCount();
  }

  /** Returns the text container, or null while the layout has no element. */
  getRootElement(): Element | null {
    return this.column.getFlowElement();
  }

  /** @return The number of pages, at least 1. */
  getPageCount(): number {
    return this.column.getPageCount();
  }

  /** @return The page of a line, from 0, or -1 for a line not placed yet. */
  getPageOfLine(line: Line): number {
    return this.column.getPageOfLine(line);
  }

  /** Finds the node and offset of the first line on a page, or null past the last page. */
  getPageStart(page: number): {node: Node, offset: number} | null {
    return this.column.getPageStart(page);
  }

  /** Finds the attached node closest to a vertical position in the viewport. */
  getNodeNearY(y: number): Node | null {
    return this.column.getNodeNearY(y);
  }

  /** Releases the column and its children. */
  protected override disposeInternal(): void {
    super.disposeInternal();
    dispose(this.column);
  }
}
