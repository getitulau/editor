// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The text alignment node style. A line's content is a flex box, so alignment sets its
 * justify-content. TextAlign.JUSTIFY sets nothing, so justified text lines up on the left.
 */
import {APPLICABLE_AREA, BaseNodeStyle} from './base_node_style.js';
import {NodeType} from '../../content/node_type.js';
import {TextAlign} from '../../typedefs.js';

/**
 * @extends {BaseNodeStyle}
 */
export class TextAlignNodeStyle extends BaseNodeStyle {
  constructor() {
    super();
  }

  /**
   * @return {!Set<!APPLICABLE_AREA>} The content inside a node.
   * @override
   */
  applicableFor() {
    return new Set([APPLICABLE_AREA.CONTENT]);
  }

  /**
   * @param {!APPLICABLE_AREA} area Where the style applies
   * @param {!NodeType=} opt_nodeType Type of the node
   * @return {!Object|string} TextAlign.LEFT.
   * @override
   */
  getDefaultConfiguration(area, opt_nodeType) {
    return TextAlign.LEFT;
  }

  /**
   * @param {!Object|number|string} configuration A TextAlign value
   * @return {!Object<string, string>} The justify-content for the line's content.
   * @override
   */
  getContentStylesMap(configuration) {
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
