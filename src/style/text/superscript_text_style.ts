// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The superscript text style: smaller text, raised from the baseline, measured at the smaller size. It
 * takes no configuration. Background: https://en.wikipedia.org/wiki/Subscript_and_superscript
 */
import {BaseTextStyle} from './base_text_style.ts';
import type {CharSizeProvider} from '../../fonts/char_size_provider.ts';

/**
 * Size of superscript text, as a percentage of the text around it.
 */
const FONT_PERCENTAGE = 58.3;

export class SuperscriptTextStyle extends BaseTextStyle {
  /**
   * @param configuration Ignored
   * @return No properties: the HTML wrap does the work.
   */
  override getStylesMap(configuration: Record<string, unknown>): Record<string, string> {
    return {};
  }

  /**
   * @return An empty configuration.
   */
  override getDefaultConfiguration(): Record<string, unknown> {
    return {};
  }

  /**
   * @param configuration Ignored
   * @return A span that sets the text smaller and raised.
   */
  override getHtmlWrap(configuration: Record<string, unknown>): {openTag: string, closeTag: string} {
    return {
      openTag: `<span style="display: inline-block; font-size: ${FONT_PERCENTAGE}%; ` +
          'transform: translate(0, -50%); text-decoration: inherit;">',
      closeTag: '</span>'
    };
  }

  /**
   * @param code Code point of the character
   * @param fontVariationDescription Font variation description, such as 'Liberation Sans:n4'
   * @param fontSize Font size of the text around it, in points
   * @return Width in pixels at the smaller size.
   */
  override getWidth(code: number, fontVariationDescription: string, fontSize: number | string,
      fontWidthCalculator: CharSizeProvider): number {
    const newFontSize = (FONT_PERCENTAGE/100) * Number(fontSize);
    return fontWidthCalculator.getCharSizeByCharCode(code, fontVariationDescription, String(newFontSize)).width;
  }
}
