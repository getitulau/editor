// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The nodes of the last copy, kept with the HTML that copy put on the clipboard. A paste
 * whose clipboard holds the same HTML but not the nodes can still insert them with their full model.
 */
import {IS_WEBKIT} from './utils/user_agent.ts';
import type {NodeModel} from './typedefs.ts';

export class InternalClipboard {
  private data: NodeModel[] = [];

  private htmlRepresentation = '';

  /**
   * @param data The copied nodes.
   * @param html The HTML the copy put on the clipboard.
   */
  setData(data: NodeModel[], html: string): void {
    this.data = data;
    this.htmlRepresentation = html;
  }

  /**
   * @return The copied nodes.
   */
  getData(): NodeModel[] {
    return this.data;
  }

  /** Forgets the last copy. */
  clearData(): void {
    this.data.length = 0;
    this.htmlRepresentation = '';
  }

  /**
   * @param html HTML from the clipboard.
   * @return Whether it is the HTML of the last copy.
   */
  isInternalClipboardContent(html: string): boolean {
    // WebKit and Blink put a charset meta tag before the copied HTML.
    if (IS_WEBKIT) {
      const metaUtf8 = `<meta charset='utf-8'>`;
      html = html.replace(metaUtf8, '');
    }

    return html.length > 0 && this.htmlRepresentation === html;
  }
}
