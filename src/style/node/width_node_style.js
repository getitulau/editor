// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The width node style: the width of a paragraph or a list, in pixels, or 'auto' to take the width of
 * the parent.
 */
import {NodeType} from '../../content/node_type.js';
import {APPLICABLE_AREA, BaseNodeStyle} from './base_node_style.js';

/**
 * Width of a node that doesn't set one.
 * @const {string}
 */
export const DEFAULT_WIDTH_VALUE = 'auto';

/**
 * @extends {BaseNodeStyle}
 */
export class WidthNodeStyle extends BaseNodeStyle {
  constructor() {
    super();
  }

  /**
   * @return {!Set<!APPLICABLE_AREA>} Leaf and branch nodes.
   * @override
   */
  applicableFor() {
    return new Set([
      APPLICABLE_AREA.LEAF_NODE,
      APPLICABLE_AREA.BRANCH_NODE
    ]);
  }

  /**
   * @param {!Object|number|string} configuration Width in pixels, or 'auto'
   * @param {!APPLICABLE_AREA} area LEAF_NODE or BRANCH_NODE
   * @param {!NodeType} nodeType Type of the node
   * @return {!Object<string, string>} The width of a paragraph or a list, nothing for other nodes.
   * @override
   */
  getNodeStylesMap(configuration, area, nodeType) {
    switch (nodeType) {
      case NodeType.PARAGRAPH:
      case NodeType.LIST:
        return {'width': typeof configuration === 'number' ? `${configuration}px` : String(configuration)};

      default:
        return {};
    }
  }

  /**
   * @param {!APPLICABLE_AREA} area Where the style applies
   * @param {!NodeType=} opt_nodeType Type of the node
   * @return {!Object|number|string} DEFAULT_WIDTH_VALUE.
   * @override
   */
  getDefaultConfiguration(area, opt_nodeType) {
    return DEFAULT_WIDTH_VALUE;
  }
}
