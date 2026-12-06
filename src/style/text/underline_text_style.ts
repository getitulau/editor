// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The underline text style. It takes no configuration.
 */
import {BaseTextStyle} from './base_text_style.ts';
import {add} from '../../utils/object.ts';
import {IS_FIREFOX} from '../../utils/user_agent.ts';

export class UnderlineTextStyle extends BaseTextStyle {
  /**
   * @param configuration Ignored
   * @return The underline decoration, with an offset in Firefox.
   */
  override getStylesMap(configuration: Record<string, unknown>): Record<string, string> {
    const stylesMap: Record<string, string> = {
      'text-decoration': 'underline',
      'text-decoration-thickness': '0.1em',
    };

    if (IS_FIREFOX) {
      add(stylesMap, 'text-underline-offset', '4%');
    }

    return stylesMap;
  }

  /**
   * @return An empty configuration.
   */
  override getDefaultConfiguration(): Record<string, unknown> {
    return {};
  }
}
