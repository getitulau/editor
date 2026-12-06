// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The highlight text style: a background color behind text. Configuration: {'color': cssColor}.
 */
import {BaseTextStyle} from './base_text_style.js';

/**
 * @extends {BaseTextStyle}
 */
export class BackgroundColorTextStyle extends BaseTextStyle {
  constructor() {
    super();
  }

  /**
   * @param {!Object} configuration {'color': cssColor}
   * @return {!Object<string, string>} The background-color.
   * @override
   */
  getStylesMap(configuration) {
    const color = configuration['color'];
    return {'background-color': color};
  }

  /**
   * @return {!Object} The current text color.
   * @override
   */
  getDefaultConfiguration() {
    return {'color': 'currentcolor'};
  }
}
