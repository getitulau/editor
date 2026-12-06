// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Glyph measurement as text styles and custom char renderers see it. FontWidthCalculator implements it;
 * the interface keeps those low-level classes from importing the font machinery, which imports them back.
 */

/**
 * Measures characters.
 * @interface
 */
export class CharSizeProvider {
  /**
   * @param {number} code Code point of the character
   * @param {string} fvd Font variation description, such as 'Liberation Sans:n4'. See https://github.com/typekit/fvd.
   * @param {string} fontSize Font size in points, such as '14'
   * @param {function(number, string, string, !CharSizeProvider):number=} opt_widthCallback Measures the width
   *    instead, for a text style that changes it
   * @param {string=} opt_widthCallbackStyle Name of that text style, which keeps its widths apart in the cache
   * @return {{width: number, height: number}} Glyph size in pixels.
   */
  getCharSizeByCharCode(code, fvd, fontSize, opt_widthCallback, opt_widthCallbackStyle) {}
}
