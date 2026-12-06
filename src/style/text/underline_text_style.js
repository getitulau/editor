// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The underline text style. It takes no configuration.
 */
import {BaseTextStyle} from './base_text_style.js';
import {add} from '../../utils/object.js';
import {IS_FIREFOX} from '../../utils/user_agent.js';

/**
 * @extends {BaseTextStyle}
 */
export class UnderlineTextStyle extends BaseTextStyle {
  /**
   * @param {!Object} configuration Ignored
   * @return {!Object<string, string>} The underline decoration, with an offset in Firefox.
   * @override
   */
  getStylesMap(configuration) {
    const stylesMap = {
      'text-decoration': 'underline',
      'text-decoration-thickness': '0.1em',
    };

    if (IS_FIREFOX) {
      add(stylesMap, 'text-underline-offset', '4%');
    }

    return stylesMap;
  }

  /**
   * @return {!Object} An empty configuration.
   * @override
   */
  getDefaultConfiguration() {
    return {};
  }
}
