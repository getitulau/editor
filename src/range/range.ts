// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview A range of a document, from one RangeOffset to another: whole nodes and parts of text. The
 * selection holds one; nodes build its offsets.
 */
import type {RangeOffset} from './range_offset.ts';

/**
 * When a range represents a selection, the start is where the selection began and the end is the caret.
 * In a backward selection, the end comes before the start in document order.
 */
export class Range {
  private readonly startRangeOffset: RangeOffset;
  private readonly endRangeOffset: RangeOffset;

  /**
   * @param startRangeOffset Where the range starts.
   * @param endRangeOffset Where the range ends.
   */
  constructor(startRangeOffset: RangeOffset, endRangeOffset: RangeOffset) {
    this.startRangeOffset = startRangeOffset;
    this.endRangeOffset = endRangeOffset;
  }

  /**
   * @return Where the range starts.
   */
  getStartRangeOffset(): RangeOffset {
    return this.startRangeOffset;
  }

  /**
   * @return Where the range ends.
   */
  getEndRangeOffset(): RangeOffset {
    return this.endRangeOffset;
  }

  /**
   * @return Whether the start and the end are at the same offset in the same node.
   */
  isCollapsed(): boolean {
    return this.startRangeOffset.getNode() === this.endRangeOffset.getNode() &&
        this.startRangeOffset.getNodeOffsetInfo().getNodeOffset() ===
        this.endRangeOffset.getNodeOffsetInfo().getNodeOffset();
  }
}
