// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Indentation in pixels from a paragraph's reading edge. A list's items can read in opposite
 * directions, so each item places its own indent.
 */
import {APPLICABLE_AREA, BaseNodeStyle} from './base_node_style.ts';
import {NodeType} from '../../content/node_type.ts';
import {ParagraphDirection} from '../../typedefs.ts';
import type {NodeStyleConfiguration} from './base_node_style.ts';

/**
 * Pixels that one indent or outdent adds or takes away.
 */
export const DEFAULT_INDENT_STEP = 50;

/** Remove default spacing on paste. List items get their indent from the enclosing list. */
export function setCopiedMargins(element: HTMLElement, indent?: number): void {
  if (indent !== undefined) {
    // Word ignores margin-inline-start on paste, so name the reading side.
    const side = element.dir === ParagraphDirection.RTL ? 'marginRight' : 'marginLeft';
    element.style.marginInlineStart = '';
    element.style[side] = indent + 'px';
  }
  element.style.marginTop = '0';
  element.style.marginBottom = '0';
}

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
   * @return The paragraph's margin on its reading side.
   */
  override getNodeStylesMap(configuration: NodeStyleConfiguration, area: APPLICABLE_AREA, nodeType: NodeType):
      Record<string, string> {
    return nodeType === NodeType.PARAGRAPH ? {marginInlineStart: configuration + 'px'} : {};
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
