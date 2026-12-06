// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The text alignment node style. A line's content is a flex box, so alignment sets its
 * justify-content. TextAlign.JUSTIFY sets nothing, so justified text lines up on the left.
 */
import {APPLICABLE_AREA, BaseNodeStyle} from './base_node_style.ts';
import {TextAlign} from '../../typedefs.ts';
import type {NodeStyleConfiguration} from './base_node_style.ts';
import type {NodeType} from '../../content/node_type.ts';

export class TextAlignNodeStyle extends BaseNodeStyle {
  constructor() {
    super();
  }

  /**
   * @return The content inside a node.
   */
  override applicableFor(): Set<APPLICABLE_AREA> {
    return new Set([APPLICABLE_AREA.CONTENT]);
  }

  /**
   * @param area Where the style applies
   * @param nodeType Type of the node
   * @return TextAlign.LEFT.
   */
  override getDefaultConfiguration(area?: APPLICABLE_AREA, nodeType?: NodeType): NodeStyleConfiguration {
    return TextAlign.LEFT;
  }

  /**
   * @param configuration A TextAlign value
   * @return The justify-content for the line's content.
   */
  override getContentStylesMap(configuration: NodeStyleConfiguration): Record<string, string> {
    let map;

    switch (configuration) {
      case TextAlign.LEFT:
        map = {'justifyContent': 'flex-start'};
        break;

      case TextAlign.RIGHT:
        map = {'justifyContent': 'flex-end'};
        break;

      case TextAlign.CENTER:
        map = {'justifyContent': 'center'};
        break;

      case TextAlign.JUSTIFY:
      default:
        map = {};
    }

    return map;
  }
}
