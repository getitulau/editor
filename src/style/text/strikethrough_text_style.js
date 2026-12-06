// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The strikethrough text style. It takes no configuration.
 */
import {BaseTextStyle} from './base_text_style.js';

/**
 * @extends {BaseTextStyle}
 */
export class StrikethroughTextStyle extends BaseTextStyle {
  constructor() {
    super();
  }

  /**
   * @param {!Object} configuration Ignored
   * @return {!Object<string, string>} The line-through decoration.
   * @override
   */
  getStylesMap(configuration) {
    return {
      'text-decoration': 'line-through',
      'text-decoration-thickness': '7%', // Firefox draws the line at another thickness without it.
    };
  }

  /**
   * @return {!Object} An empty configuration.
   * @override
   */
  getDefaultConfiguration() {
    return {};
  }
}
