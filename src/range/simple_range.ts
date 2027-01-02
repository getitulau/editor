// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview A document range as plain numbers: top-level node indexes and offsets in those nodes. It
 * names a range without measuring anything, as for the text an input method replaces.
 */
import type {Document} from '../document/document.ts';
import type {Range} from './range.ts';

export class SimpleRange {
  /** Capture both ends in selection order, independent of the lines and nodes that hold them. */
  static fromRange(document: Document, range: Range): SimpleRange {
    const start = range.getStartRangeOffset().getNodeOffsetInfo();
    const end = range.getEndRangeOffset().getNodeOffsetInfo();
    return new SimpleRange(document.indexOfNode(start.getRootNode()), document.indexOfNode(end.getRootNode()),
        start.getRootNodeOffset(), end.getRootNodeOffset());
  }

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
