// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Content of a document set on pages: its top-level nodes in one
 * column over page frames, with the page count and the page of each line.
 */
import {DocumentColumn} from './document_column.ts';
import {DocumentContentBase} from './document_content_base.js';
import {dispose} from '../utils/disposable.ts';
import {removeNode} from '../utils/dom.ts';
import type {DocumentSettings} from './document_settings.ts';
import type {Line} from '../content/line.js';
import type {Node} from '../content/node.js';

/** Content of a document set on pages. */
export class PaginatedDocumentContent extends DocumentContentBase {
  private readonly component: DocumentColumn;

  constructor(settings: DocumentSettings) {
    super();
    this.component = new DocumentColumn(settings, {cssClass: 'itulau-page-layout', pages: true});
  }

  override render(parentElement?: Element | null): void {
    this.component.render(parentElement);
  }

  override unrender(): void {
    this.component.exitDocument();
    removeNode(this.component.getElement());
  }

  override addNode(node: Node): void {
    this.component.addChild(node, true);
  }

  override addNodeAt(node: Node, index: number): void {
    this.component.addChildAt(node, index, true);
  }

  override getNode(id: string): Node | null {
    return this.component.getChild(id) as Node | null;
  }

  override getNodeAt(index: number): Node | null {
    return this.component.getChildAt(index) as Node | null;
  }

  override indexOfNode(node: Node): number {
    return this.component.indexOfChild(node);
  }

  override removeNodeAt(index: number): Node {
    return this.component.removeChildAt(index, true) as Node;
  }

  override removeNode(node: Node): Node {
    return this.component.removeChild(node, true) as Node;
  }

  override getNodeCount(): number {
    return this.component.getChildCount();
  }

  /** The area inside the page margins, which holds the column of nodes. */
  override getRootElement(): Element | null {
    return this.component.getFlowElement();
  }

  override getNodeNearY(y: number): Node | null {
    return this.component.getNodeNearY(y);
  }

  /** @return The number of pages, at least 1. */
  getPageCount(): number {
    return this.component.getPageCount();
  }

  /** @return The page of a line, from 0, or -1 for a line not placed yet. */
  getPageOfLine(line: Line): number {
    return this.component.getPageOfLine(line);
  }

  /**
   * @return The top-level node where a page's text starts, and the offset in it of the page's first line; null for
   *     a page past the last one.
   */
  getPageStart(page: number): {node: Node, offset: number} | null {
    return this.component.getPageStart(page);
  }

  protected override disposeInternal(): void {
    dispose(this.component);
  }
}
