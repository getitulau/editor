// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The selected part of one node, from one offset to another. A node keeps one while part of
 * it is selected.
 */
import type {NodeOffsetInfo} from './node_offset_info.ts';

export class NodeRange {
  private readonly startOffset: NodeOffsetInfo;
  private readonly endOffset: NodeOffsetInfo;

  /**
   * @param startOffset Where the part starts.
   * @param endOffset Where the part ends.
   */
  constructor(startOffset: NodeOffsetInfo, endOffset: NodeOffsetInfo) {
    this.startOffset = startOffset;
    this.endOffset = endOffset;
  }

  /**
   * @return Where the part starts.
   */
  getStartOffset(): NodeOffsetInfo {
    return this.startOffset;
  }

  /**
   * @return Where the part ends.
   */
  getEndOffset(): NodeOffsetInfo {
    return this.endOffset;
  }
}
