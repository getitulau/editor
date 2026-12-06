// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The selected part of one line, as character offsets in the line. A line keeps one while
 * part of it is selected.
 */

export class LineRange {
  /**
   * @param {number} startOffset Offset in the line where the part starts.
   * @param {number} endOffset Offset in the line where the part ends.
   */
  constructor(startOffset, endOffset) {
    /**
     * @type {number}
     */
    this.startOffset = startOffset;

    /**
     * @type {number}
     */
    this.endOffset = endOffset;
  }
}
