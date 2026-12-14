// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview One end of a Range: an offset in a leaf node, where it falls in the node's lines, and the
 * caret rectangle there. Nodes build them, as Node#getRangeOffsetForOffset does.
 */
import {getBounds} from '../utils/style.ts';
import type {Node} from '../content/node.js';
import type {NodeOffsetInfo} from './node_offset_info.ts';
import type {Rect} from '../utils/math.ts';

export class RangeOffset {
  private readonly node: Node;
  private readonly nodeOffsetInfo: NodeOffsetInfo;
  private readonly bounds: Rect;

  /**
   * @param node The leaf node the offset is in.
   * @param nodeOffsetInfo Where the offset falls in the node.
   * @param bounds The caret rectangle at the offset, relative to the node's element.
   */
  constructor(node: Node, nodeOffsetInfo: NodeOffsetInfo, bounds: Rect) {
    this.node = node;
    this.nodeOffsetInfo = nodeOffsetInfo;
    this.bounds = bounds;
  }

  /**
   * @return The leaf node the offset is in.
   */
  getNode(): Node {
    return this.node;
  }

  /**
   * @return Where the offset falls in the node.
   */
  getNodeOffsetInfo(): NodeOffsetInfo {
    return this.nodeOffsetInfo;
  }

  /**
   * @return The caret rectangle at the offset, relative to the node's element.
   */
  getNodeBounds(): Rect {
    return this.bounds;
  }

  /**
   * Puts the node in the DOM if it is out of it, to measure it.
   * @return The caret rectangle at the offset, relative to the viewport.
   */
  getViewportBounds(): Rect {
    this.node.requestAttach();
    const nodeElementBounds = getBounds(this.node.getElementStrict());
    const offsetBounds = this.bounds;

    nodeElementBounds.top += offsetBounds.top;
    nodeElementBounds.left += offsetBounds.left;
    nodeElementBounds.height = offsetBounds.height;

    return nodeElementBounds;
  }

  /**
   * @return Whether both are at the same offset in the same node.
   */
  equalTo(rangeOffset: RangeOffset): boolean {
    return this.getNode() === rangeOffset.getNode() &&
        this.getNodeOffsetInfo().getNodeOffset() ===
            rangeOffset.getNodeOffsetInfo().getNodeOffset();
  }
}
