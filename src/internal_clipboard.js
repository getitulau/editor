// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The nodes of the last copy, kept with the HTML that copy put on the clipboard. A paste
 * whose clipboard holds the same HTML but not the nodes can still insert them with their full model.
 */
import {IS_WEBKIT} from './utils/user_agent.ts';
/** @import {NodeModel} from './typedefs.ts' */

export class InternalClipboard {
  constructor() {
    /**
     * @type {!Array<!NodeModel>}
     * @private
     */
    this.data_ = [];

    /**
     * @type {string}
     * @private
     */
    this.htmlRepresentation_ = '';
  }

  /**
   * @param {!Array<!NodeModel>} data The copied nodes.
   * @param {string} html The HTML the copy put on the clipboard.
   */
  setData(data, html) {
    this.data_ = data;
    this.htmlRepresentation_ = html;
  }

  /**
   * @return {!Array<!NodeModel>} The copied nodes.
   */
  getData() {
    return this.data_;
  }

  /** Forgets the last copy. */
  clearData() {
    this.data_.length = 0;
    this.htmlRepresentation_ = '';
  }

  /**
   * @param {string} html HTML from the clipboard.
   * @return {boolean} Whether it is the HTML of the last copy.
   */
  isInternalClipboardContent(html) {
    // WebKit and Blink put a charset meta tag before the copied HTML.
    if (IS_WEBKIT) {
      const metaUtf8 = `<meta charset='utf-8'>`;
      html = html.replace(metaUtf8, '');
    }

    return html.length > 0 && this.htmlRepresentation_ === html;
  }
}
