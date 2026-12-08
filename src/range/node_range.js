// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The selected part of one node, from one offset to another. A node keeps one while part of
 * it is selected.
 */
/** @import {NodeOffsetInfo} from './node_offset_info.js' */

export class NodeRange {
  /**
   * @param {!NodeOffsetInfo} startOffset Where the part starts.
   * @param {!NodeOffsetInfo} endOffset Where the part ends.
   */
  constructor(startOffset, endOffset) {
    /**
     * @const {!NodeOffsetInfo}
     * @private
     */
    this.startOffset_ = startOffset;

    /**
     * @const {!NodeOffsetInfo}
     * @private
     */
    this.endOffset_ = endOffset;
  }

  /**
   * @return {!NodeOffsetInfo} Where the part starts.
   */
  getStartOffset() {
    return this.startOffset_;
  }

  /**
   * @return {!NodeOffsetInfo} Where the part ends.
   */
  getEndOffset() {
    return this.endOffset_;
  }
}
