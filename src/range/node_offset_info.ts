// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Where an offset in a leaf node falls: the line it is on, the offset in that line and,
 * for a leaf inside a branch node such as a list, the offset in the topmost branch. A RangeOffset carries
 * one; leaf and branch nodes build them.
 */
import type {Line} from '../content/line.ts';
import type {Node} from '../content/node.ts';

export class NodeOffsetInfo {
  private readonly node: Node;
  private readonly line: Line;
  private readonly lineIndex: number;

  private readonly lineOffset: number;
  private readonly nodeOffset: number;

  private readonly branchNode: Node | null | undefined;
  private readonly branchNodeOffset: number | undefined;

  /**
   * @param node The leaf node the offset is in.
   * @param line The line the offset is on. At a wrap, the same offset can fall at the end of one line
   *     or the start of the next.
   * @param lineIndex Zero-based index of that line in the node.
   * @param lineOffset The offset from the start of the line, in Unicode code points.
   * @param nodeOffset The offset from the start of the leaf node, in Unicode code points.
   * @param branchNode Topmost branch node around the leaf, for a leaf inside one.
   * @param branchNodeOffset The offset in that branch node. Each break between children counts as one.
   */
  constructor(node: Node, line: Line, lineIndex: number, lineOffset: number, nodeOffset: number,
      branchNode?: Node | null, branchNodeOffset?: number) {
    this.node = node;
    this.line = line;
    this.lineIndex = lineIndex;
    this.lineOffset = lineOffset;
    this.nodeOffset = nodeOffset;
    this.branchNode = branchNode;
    this.branchNodeOffset = branchNodeOffset;
  }

  /**
   * @return The leaf node the offset is in.
   */
  getNode(): Node {
    return this.node;
  }

  /**
   * @return Topmost branch node around the leaf, or nothing for a top-level leaf.
   */
  getBranchNode(): Node | null | undefined {
    return this.branchNode;
  }

  /**
   * @return The offset in the topmost branch node, for a leaf inside one.
   */
  getBranchNodeOffset(): number | undefined {
    return this.branchNodeOffset;
  }

  /**
   * @return Index of the line in the node.
   */
  getLineIndex(): number {
    return this.lineIndex;
  }

  /**
   * @return The line the offset is on.
   */
  getLine(): Line {
    return this.line;
  }

  /**
   * @return The offset in the line.
   */
  getLineOffset(): number {
    return this.lineOffset;
  }

  /**
   * @return The offset in the leaf node.
   */
  getNodeOffset(): number {
    return this.nodeOffset;
  }

  /**
   * @return The offset in the top-level node: the branch offset for a leaf inside a branch,
   *     the leaf offset otherwise.
   */
  getRootNodeOffset(): number {
    return this.getBranchNodeOffset() ?? this.getNodeOffset();
  }

  /**
   * @return The top-level node: the topmost branch for a leaf inside one, the leaf otherwise.
   */
  getRootNode(): Node {
    return this.getBranchNode() || this.getNode();
  }

  /**
   * @return Whether both point at the same offset in the same leaf node.
   */
  static equals(nodeOffsetInfo1: NodeOffsetInfo, nodeOffsetInfo2: NodeOffsetInfo): boolean {
    return nodeOffsetInfo1.getNode() === nodeOffsetInfo2.getNode() &&
        nodeOffsetInfo1.getNodeOffset() === nodeOffsetInfo2.getNodeOffset();
  }
}
