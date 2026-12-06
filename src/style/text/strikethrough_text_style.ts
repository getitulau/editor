// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The strikethrough text style. It takes no configuration.
 */
import {BaseTextStyle} from './base_text_style.ts';

export class StrikethroughTextStyle extends BaseTextStyle {
  constructor() {
    super();
  }

  /**
   * @param configuration Ignored
   * @return The line-through decoration.
   */
  override getStylesMap(configuration: Record<string, unknown>): Record<string, string> {
    return {
      'text-decoration': 'line-through',
      'text-decoration-thickness': '7%', // Firefox draws the line at another thickness without it.
    };
  }

  /**
   * @return An empty configuration.
   */
  override getDefaultConfiguration(): Record<string, unknown> {
    return {};
  }
}
