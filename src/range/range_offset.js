// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview One end of a Range: an offset in a leaf node, where it falls in the node's lines, and the
 * caret rectangle there. Nodes build them, as Node#getRangeOffsetForOffset does.
 */
import {getBounds} from '../utils/style.ts';
/** @import {Node} from '../content/node.js' */
/** @import {NodeOffsetInfo} from './node_offset_info.js' */
/** @import {Rect} from '../utils/math.ts' */

export class RangeOffset {
  /**
   * @param {!Node} node The leaf node the offset is in.
   * @param {!NodeOffsetInfo} nodeOffsetInfo Where the offset falls in the node.
   * @param {!Rect} bounds The caret rectangle at the offset, relative to the node's element.
   */
  constructor(node, nodeOffsetInfo, bounds) {
    /**
     * @const {!Node}
     * @private
     */
    this.node_ = node;

    /**
     * @const {!NodeOffsetInfo}
     * @private
     */
    this.nodeOffsetInfo_ = nodeOffsetInfo;

    /**
     * @const {!Rect}
     * @private
     */
    this.bounds_ = bounds;
  }

  /**
   * @return {!Node} The leaf node the offset is in.
   */
  getNode() {
    return this.node_;
  }

  /**
   * @return {!NodeOffsetInfo} Where the offset falls in the node.
   */
  getNodeOffsetInfo() {
    return this.nodeOffsetInfo_;
  }

  /**
   * @return {!Rect} The caret rectangle at the offset, relative to the node's element.
   */
  getNodeBounds() {
    return this.bounds_;
  }

  /**
   * Puts the node in the DOM if it is out of it, to measure it.
   * @return {!Rect} The caret rectangle at the offset, relative to the viewport.
   */
  getViewportBounds() {
    this.node_.requestAttach();
    const nodeElementBounds = getBounds(this.node_.getElement());
    const offsetBounds = this.bounds_;

    nodeElementBounds.top += offsetBounds.top;
    nodeElementBounds.left += offsetBounds.left;
    nodeElementBounds.height = offsetBounds.height;

    return nodeElementBounds;
  }

  /**
   * @param {!RangeOffset} rangeOffset
   * @return {boolean} Whether both are at the same offset in the same node.
   */
  equalTo(rangeOffset) {
    return this.getNode() === rangeOffset.getNode() &&
        this.getNodeOffsetInfo().getNodeOffset() ===
            rangeOffset.getNodeOffsetInfo().getNodeOffset();
  }
}
