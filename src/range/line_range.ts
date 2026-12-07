// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The selected part of one line, as character offsets in the line. A line keeps one while
 * part of it is selected.
 */

export class LineRange {
  startOffset: number;

  endOffset: number;

  /**
   * @param startOffset Offset in the line where the part starts.
   * @param endOffset Offset in the line where the part ends.
   */
  constructor(startOffset: number, endOffset: number) {
    this.startOffset = startOffset;
    this.endOffset = endOffset;
  }
}
