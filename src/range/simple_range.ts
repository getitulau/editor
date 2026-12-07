// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview A document range as plain numbers: top-level node indexes and offsets in those nodes. It
 * names a range without measuring anything, as for the text an input method replaces.
 */

export class SimpleRange {
  startNodeIndex: number;

  endNodeIndex: number;

  startNodeOffset: number;

  endNodeOffset: number;

  /**
   * @param startNodeIndex Index of the top-level node where the range starts.
   * @param endNodeIndex Index of the top-level node where the range ends.
   * @param startNodeOffset Offset in the start node.
   * @param endNodeOffset Offset in the end node.
   */
  constructor(startNodeIndex: number, endNodeIndex: number, startNodeOffset: number, endNodeOffset: number) {
    this.startNodeIndex = startNodeIndex;
    this.endNodeIndex = endNodeIndex;
    this.startNodeOffset = startNodeOffset;
    this.endNodeOffset = endNodeOffset;
  }
}
