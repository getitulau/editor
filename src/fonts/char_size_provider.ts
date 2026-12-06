// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Glyph measurement as text styles and custom char renderers see it. FontWidthCalculator implements it;
 * the interface keeps those low-level classes from importing the font machinery, which imports them back.
 */

/**
 * Measures characters.
 */
export interface CharSizeProvider {
  /**
   * @param code Code point of the character
   * @param fvd Font variation description, such as 'Liberation Sans:n4'. See https://github.com/typekit/fvd.
   * @param fontSize Font size in points, such as 14 or '14'
   * @param widthCallback Measures the width instead, for a text style that changes it
   * @param widthCallbackStyle Name of that text style, which keeps its widths apart in the cache
   * @return Glyph size in pixels.
   */
  getCharSizeByCharCode(code: number, fvd: string, fontSize: number | string,
      widthCallback?: (code: number, fvd: string, fontSize: number | string, provider: CharSizeProvider) => number,
      widthCallbackStyle?: string): {width: number, height: number};
}
