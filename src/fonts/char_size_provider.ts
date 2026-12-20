// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Glyph measurement for custom character renderers. FontWidthCalculator implements it.
 * The interface keeps those low-level classes from importing the font machinery, which imports them back.
 */

/**
 * Measures characters.
 */
export interface CharSizeProvider {
  /**
   * @param code Code point of the character
   * @param fvd Font variation description, such as 'Liberation Sans:n4'. See https://github.com/typekit/fvd.
   * @param fontSize Font size in points, such as 14 or '14'
   * @return Glyph size in pixels.
   */
  getCharSizeByCharCode(code: number, fvd: string, fontSize: number | string): {width: number, height: number};
}
