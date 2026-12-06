// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview A document range as plain numbers: top-level node indexes and offsets in those nodes. It
 * names a range without measuring anything, as for the text an input method replaces.
 */

export class SimpleRange {
  /**
   * @param {number} startNodeIndex Index of the top-level node where the range starts.
   * @param {number} endNodeIndex Index of the top-level node where the range ends.
   * @param {number} startNodeOffset Offset in the start node.
   * @param {number} endNodeOffset Offset in the end node.
   */
  constructor(startNodeIndex, endNodeIndex, startNodeOffset, endNodeOffset) {
    /** @type {number} */
    this.startNodeIndex = startNodeIndex;

    /** @type {number} */
    this.endNodeIndex = endNodeIndex;

    /** @type {number} */
    this.startNodeOffset = startNodeOffset;

    /** @type {number} */
    this.endNodeOffset = endNodeOffset;
  }
}
