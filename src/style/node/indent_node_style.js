// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The indent node style: a left margin on paragraphs and lists, in pixels. A list starts one indent
 * step in.
 */
import {APPLICABLE_AREA, BaseNodeStyle} from './base_node_style.js';
import {NodeType} from '../../content/node_type.js';

/**
 * Pixels that one indent or outdent adds or takes away.
 * @const {number}
 */
export const DEFAULT_INDENT_STEP = 50;

/**
 * @extends {BaseNodeStyle}
 */
export class IndentNodeStyle extends BaseNodeStyle {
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
   * @param {!Object|number|string} configuration Indent in pixels
   * @param {!APPLICABLE_AREA} area LEAF_NODE or BRANCH_NODE
   * @param {!NodeType} nodeType Type of the node
   * @return {!Object<string, string>} The left margin for a paragraph or a list, nothing for other nodes.
   * @override
   */
  getNodeStylesMap(configuration, area, nodeType) {
    switch (nodeType) {
      case NodeType.PARAGRAPH:
      case NodeType.LIST:
        return {'marginLeft': `${configuration}px`};

      default:
        return {};
    }
  }

  /**
   * @param {!APPLICABLE_AREA} area Where the style applies
   * @param {!NodeType=} opt_nodeType Type of the node
   * @return {!Object|number|string} One indent step for a list, 0 for other nodes.
   * @override
   */
  getDefaultConfiguration(area, opt_nodeType) {
    switch (opt_nodeType) {
      case NodeType.LIST:
        return DEFAULT_INDENT_STEP;

      default:
        return 0;
    }
  }
}
