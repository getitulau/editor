// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The indent node style: a left margin on paragraphs and lists, in pixels. A list starts one indent
 * step in.
 */
import {APPLICABLE_AREA, BaseNodeStyle} from './base_node_style.ts';
import {NodeType} from '../../content/node_type.ts';
import type {NodeStyleConfiguration} from './base_node_style.ts';

/**
 * Pixels that one indent or outdent adds or takes away.
 */
export const DEFAULT_INDENT_STEP = 50;

export class IndentNodeStyle extends BaseNodeStyle {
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
   * @param configuration Indent in pixels
   * @param area LEAF_NODE or BRANCH_NODE
   * @param nodeType Type of the node
   * @return The left margin for a paragraph or a list, nothing for other nodes.
   */
  override getNodeStylesMap(configuration: NodeStyleConfiguration, area: APPLICABLE_AREA, nodeType: NodeType):
      Record<string, string> {
    switch (nodeType) {
      case NodeType.PARAGRAPH:
      case NodeType.LIST:
        return {'marginLeft': `${configuration}px`};

      default:
        return {};
    }
  }

  /**
   * @param area Where the style applies
   * @param nodeType Type of the node
   * @return One indent step for a list, 0 for other nodes.
   */
  override getDefaultConfiguration(area?: APPLICABLE_AREA, nodeType?: NodeType): NodeStyleConfiguration {
    switch (nodeType) {
      case NodeType.LIST:
        return DEFAULT_INDENT_STEP;

      default:
        return 0;
    }
  }
}
