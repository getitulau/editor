// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Marks the text an input method is composing, with a line under it drawn as a background image.
 * Configuration: {'thickness': cssLength}, 0.1em by default.
 */
import {BaseTextStyle} from './base_text_style.ts';

export class ImeTextStyle extends BaseTextStyle {
  /**
   * @param configuration {'thickness': cssLength}
   * @return The background that draws the line.
   */
  override getStylesMap(configuration: Record<string, unknown>): Record<string, string> {
    const thickness = configuration['thickness'] ?? '0.1em';
    const stylesMap = {
      'background-image': 'linear-gradient(to right, currentColor 0%, currentColor 100%)',
      'background-repeat': 'repeat-x',
      'background-position': '0 100%',
      'background-size': `100% ${thickness}`
    };

    return stylesMap;
  }

  /**
   * @return An empty configuration.
   */
  override getDefaultConfiguration(): Record<string, unknown> {
    return {};
  }
}
