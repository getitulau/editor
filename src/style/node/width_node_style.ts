// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The width node style: the width of a paragraph or a list, in pixels, or 'auto' to take the width of
 * the parent.
 */
import {NodeType} from '../../content/node_type.ts';
import {APPLICABLE_AREA, BaseNodeStyle} from './base_node_style.ts';
import type {NodeStyleConfiguration} from './base_node_style.ts';

/**
 * Width of a node that doesn't set one.
 */
export const DEFAULT_WIDTH_VALUE = 'auto';

export class WidthNodeStyle extends BaseNodeStyle {
  constructor() {
    super();
  }

  /**
   * @return Leaf and branch nodes.
   */
  override applicableFor(): Set<APPLICABLE_AREA> {
    return new Set([
      APPLICABLE_AREA.LEAF_NODE,
      APPLICABLE_AREA.BRANCH_NODE
    ]);
  }

  /**
   * @param configuration Width in pixels, or 'auto'
   * @param area LEAF_NODE or BRANCH_NODE
   * @param nodeType Type of the node
   * @return The width of a paragraph or a list, nothing for other nodes.
   */
  override getNodeStylesMap(configuration: NodeStyleConfiguration, area: APPLICABLE_AREA, nodeType: NodeType):
      Record<string, string> {
    switch (nodeType) {
      case NodeType.PARAGRAPH:
      case NodeType.LIST:
        return {'width': typeof configuration === 'number' ? `${configuration}px` : String(configuration)};

      default:
        return {};
    }
  }

  /**
   * @param area Where the style applies
   * @param nodeType Type of the node
   * @return DEFAULT_WIDTH_VALUE.
   */
  override getDefaultConfiguration(area?: APPLICABLE_AREA, nodeType?: NodeType): NodeStyleConfiguration {
    return DEFAULT_WIDTH_VALUE;
  }
}
