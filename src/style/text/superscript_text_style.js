// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The superscript text style: smaller text, raised from the baseline, measured at the smaller size. It
 * takes no configuration. Background: https://en.wikipedia.org/wiki/Subscript_and_superscript
 */
import {BaseTextStyle} from './base_text_style.js';
import {CharSizeProvider} from '../../fonts/char_size_provider.js';

/**
 * Size of superscript text, as a percentage of the text around it.
 * @const {number}
 */
const FONT_PERCENTAGE = 58.3;

export class SuperscriptTextStyle extends BaseTextStyle {
  /**
   * @param {!Object} configuration Ignored
   * @return {!Object<string, string>} No properties: the HTML wrap does the work.
   * @override
   */
  getStylesMap(configuration) {
    return {};
  }

  /**
   * @return {!Object} An empty configuration.
   * @override
   */
  getDefaultConfiguration() {
    return {};
  }

  /**
   * @param {!Object} configuration Ignored
   * @return {{
   *    openTag:string,
   *    closeTag:string
   * }} A span that sets the text smaller and raised.
   * @override
   */
  getHtmlWrap(configuration) {
    return {
      openTag: `<span style="display: inline-block; font-size: ${FONT_PERCENTAGE}%; ` +
          'transform: translate(0, -50%); text-decoration: inherit;">',
      closeTag: '</span>'
    };
  }

  /**
   * @param {number} code Code point of the character
   * @param {string} fontVariationDescription Font variation description, such as 'Liberation Sans:n4'
   * @param {string} fontSize Font size of the text around it, in points
   * @param {!CharSizeProvider} fontWidthCalculator
   * @return {number} Width in pixels at the smaller size.
   * @override
   */
  getWidth(code, fontVariationDescription, fontSize, fontWidthCalculator) {
    const newFontSize = (FONT_PERCENTAGE/100) * Number(fontSize);
    return fontWidthCalculator.getCharSizeByCharCode(code, fontVariationDescription, String(newFontSize)).width;
  }
}
