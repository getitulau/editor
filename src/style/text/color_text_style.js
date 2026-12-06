// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The text color style. Configuration: {'color': cssColor}.
 */
import {BaseTextStyle} from './base_text_style.js';

/**
 * @extends {BaseTextStyle}
 */
export class ColorTextStyle extends BaseTextStyle {
  constructor() {
    super();
  }

  /**
   * @param {!Object} configuration {'color': cssColor}
   * @return {!Object<string, string>} The color.
   * @override
   */
  getStylesMap(configuration) {
    const color = configuration['color'];
    return {'color': color};
  }

  /**
   * @return {!Object} The current text color.
   * @override
   */
  getDefaultConfiguration() {
    return {'color': 'currentcolor'};
  }
}
