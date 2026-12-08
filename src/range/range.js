// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview A range of a document, from one RangeOffset to another: whole nodes and parts of text. The
 * selection holds one; nodes build its offsets.
 */
/** @import {RangeOffset} from './range_offset.js' */

export class Range {
  /**
   * @param {!RangeOffset} startRangeOffset Where the range starts.
   * @param {!RangeOffset} endRangeOffset Where the range ends.
   */
  constructor(startRangeOffset, endRangeOffset) {
    /**
     * @const {!RangeOffset}
     * @private
     */
    this.startRangeOffset_ = startRangeOffset;

    /**
     * @const {!RangeOffset}
     * @private
     */
    this.endRangeOffset_ = endRangeOffset;
  }

  /**
   * @return {!RangeOffset} Where the range starts.
   */
  getStartRangeOffset() {
    return this.startRangeOffset_;
  }

  /**
   * @return {!RangeOffset} Where the range ends.
   */
  getEndRangeOffset() {
    return this.endRangeOffset_;
  }

  /**
   * @return {boolean} Whether the start and the end are at the same offset in the same node.
   */
  isCollapsed() {
    return this.startRangeOffset_.getNode() === this.endRangeOffset_.getNode() &&
        this.startRangeOffset_.getNodeOffsetInfo().getNodeOffset() ===
        this.endRangeOffset_.getNodeOffsetInfo().getNodeOffset();
  }
}
