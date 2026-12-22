// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Specs for src/range/node_offset_info.ts.
 */
import {NodeOffsetInfo} from '../../src/range/node_offset_info.ts';
import type {Node} from '../../src/content/node.ts';
import type {Line} from '../../src/content/line.ts';

describe('NodeOffsetInfo', () => {
  // The offset info only keeps the nodes and the line, so stand-ins do.
  const leaf = {} as Node;
  const line = {} as Line;
  const branch = {} as Node;

  describe('getRootNodeOffset', () => {
    it('should give the offset in a top-level leaf', () => {
      const nodeOffsetInfo = new NodeOffsetInfo(leaf, line, 0, 5, 5);

      expect(nodeOffsetInfo.getRootNode()).toBe(leaf);
      expect(nodeOffsetInfo.getRootNodeOffset()).toEqual(5);
    });

    it('should give the offset in the branch around a leaf', () => {
      const nodeOffsetInfo = new NodeOffsetInfo(leaf, line, 0, 5, 5, branch, 12);

      expect(nodeOffsetInfo.getRootNode()).toBe(branch);
      expect(nodeOffsetInfo.getRootNodeOffset()).toEqual(12);
    });

    it('should give a branch offset of 0, not the offset in the leaf', () => {
      const nodeOffsetInfo = new NodeOffsetInfo(leaf, line, 0, 5, 5, branch, 0);

      expect(nodeOffsetInfo.getRootNodeOffset()).toEqual(0);
    });
  });
});
