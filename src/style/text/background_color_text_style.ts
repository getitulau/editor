// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The highlight text style: a background color behind text. Configuration: {'color': cssColor}.
 */
import {BaseTextStyle} from './base_text_style.ts';

export class BackgroundColorTextStyle extends BaseTextStyle {
  constructor() {
    super();
  }

  /**
   * @param configuration {'color': cssColor}
   * @return The background-color.
   */
  override getStylesMap(configuration: Record<string, unknown>): Record<string, string> {
    const color = configuration['color'] as string;
    return {'background-color': color};
  }

  /**
   * @return The current text color.
   */
  override getDefaultConfiguration(): Record<string, unknown> {
    return {'color': 'currentcolor'};
  }
}
