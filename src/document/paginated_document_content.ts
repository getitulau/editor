// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Content of a document set on pages: its top-level nodes in one
 * column over page frames, with the page count and the page of each line.
 */
import {DocumentColumn} from './document_column.ts';
import {DocumentContentBase} from './document_content_base.ts';
import type {DocumentSettings} from './document_settings.ts';
import type {Line} from '../content/line.ts';
import type {Node} from '../content/node.ts';

/** Content of a document set on pages. */
export class PaginatedDocumentContent extends DocumentContentBase {
  /** Creates a column whose lines are placed on pages. */
  constructor(settings: DocumentSettings) {
    super(new DocumentColumn(settings, {cssClass: 'itulau-page-layout', pages: true}));
  }

  /** The area inside the page margins, which holds the column of nodes. */
  override getRootElement(): Element | null {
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
}
