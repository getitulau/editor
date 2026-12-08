// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Where an offset in a leaf node falls: the line it is on, the offset in that line and,
 * for a leaf inside a branch node such as a list, the offset in the topmost branch. A RangeOffset carries
 * one; leaf and branch nodes build them.
 */
/** @import {Line} from '../content/line.js' */
/** @import {Node} from '../content/node.js' */

export class NodeOffsetInfo {
  /**
   * @param {!Node} node The leaf node the offset is in.
   * @param {!Line} line The line the offset is on.
   * @param {number} lineIndex Index of that line in the node.
   * @param {number} lineOffset The offset in that line.
   * @param {number} nodeOffset The offset in the leaf node.
   * @param {?Node=} opt_branchNode Topmost branch node around the leaf, for a leaf inside one.
   * @param {number=} opt_branchNodeOffset The offset in that branch node.
   */
  constructor(node, line, lineIndex, lineOffset, nodeOffset, opt_branchNode,
              opt_branchNodeOffset) {
    /**
     * @const {!Node}
     * @private
     */
    this.node_ = node;

    /**
     * @const {!Line}
     * @private
     */
    this.line_ = line;

    /**
     * @const {number}
     * @private
     */
    this.lineIndex_ = lineIndex;

    /**
     * @const {number}
     * @private
     */
    this.lineOffset_ = lineOffset;

    /**
     * @const {number}
     * @private
     */
    this.nodeOffset_ = nodeOffset;

    /**
     * @const {?Node|undefined}
     * @private
     */
    this.branchNode_ = opt_branchNode;

    /**
     * @const {number|undefined}
     * @private
     */
    this.branchNodeOffset_ = opt_branchNodeOffset;
  }

  /**
   * @return {!Node} The leaf node the offset is in.
   */
  getNode() {
    return this.node_;
  }

  /**
   * @return {?Node|undefined} Topmost branch node around the leaf, or nothing for a top-level leaf.
   */
  getBranchNode() {
    return this.branchNode_;
  }

  /**
   * @return {number|undefined} The offset in the topmost branch node, for a leaf inside one.
   */
  getBranchNodeOffset() {
    return this.branchNodeOffset_;
  }

  /**
   * @return {number} Index of the line in the node.
   */
  getLineIndex() {
    return this.lineIndex_;
  }

  /**
   * @return {!Line} The line the offset is on.
   */
  getLine() {
    return this.line_;
  }

  /**
   * @return {number} The offset in the line.
   */
  getLineOffset() {
    return this.lineOffset_;
  }

  /**
   * @return {number} The offset in the leaf node.
   */
  getNodeOffset() {
    return this.nodeOffset_;
  }

  /**
   * @return {number} The offset in the top-level node: the branch offset for a leaf inside a branch,
   *     the leaf offset otherwise.
   */
  getRootNodeOffset() {
    return this.getBranchNodeOffset() ?? this.getNodeOffset();
  }

  /**
   * @return {!Node} The top-level node: the topmost branch for a leaf inside one, the leaf otherwise.
   */
  getRootNode() {
    return this.getBranchNode() || this.getNode();
  }

  /**
   * @param {!NodeOffsetInfo} nodeOffsetInfo1
   * @param {!NodeOffsetInfo} nodeOffsetInfo2
   * @return {boolean} Whether both point at the same offset in the same leaf node.
   */
  static equals(nodeOffsetInfo1, nodeOffsetInfo2) {
    return nodeOffsetInfo1.getNode() === nodeOffsetInfo2.getNode() &&
        nodeOffsetInfo1.getNodeOffset() === nodeOffsetInfo2.getNodeOffset();
  }
}
