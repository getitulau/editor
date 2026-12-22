// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview A document laid out in one continuous column without page frames.
 */
import {DocumentColumn} from './document_column.ts';
import {DocumentContentBase} from './document_content_base.ts';
import type {DocumentSettings} from './document_settings.ts';

export class PagelessDocumentContent extends DocumentContentBase {
  /** Creates the continuous column with the document's dimensions. */
  constructor(settings: DocumentSettings) {
    super(new DocumentColumn(settings, {cssClass: 'itulau-flow-layout', pages: false}));
  }

  /** The column itself holds the text in the flow layout. */
  override getRootElement(): Element | null {
    return this.column.getElement();
  }
}
