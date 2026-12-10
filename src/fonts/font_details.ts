// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The details of a font in CSS terms: family, size in points, style and weight. Any of them can be null
 * for not set, as when the selection mixes values or a command changes only some of them.
 */

/** The font styles a font variation description can name. */
const FONT_STYLES: readonly string[] = ['normal', 'italic', 'oblique'];

/** The font weights a font variation description can name. */
const FONT_WEIGHTS: readonly string[] = ['100', '200', '300', '400', '500', '600', '700', '800', '900'];

export class FontDetails {
  /** Family name. */
  fontName: string | null;

  /**
   * Font style. Possible values:
   *   - null  // Not set
   *   - 'normal'
   *   - 'italic'
   *   - 'oblique'
   */
  fontStyle: string | null;

  /**
   * Font weight. Possible values:
   *   - null  // Not set
   *   - '100' // Thin
   *   - '200' // Extra Light (Ultra Light)
   *   - '300' // Light
   *   - '400' // Normal
   *   - '500' // Medium
   *   - '600' // Semi Bold (Demi Bold)
   *   - '700' // Bold
   *   - '800' // Extra Bold (Ultra Bold)
   *   - '900' // Black (Heavy)
   */
  fontWeight: string | null;

  /** Font size in points (pt). null if not set. */
  fontSize: number | null;

  /**
   * @param fontSize Font size in points, as a number or a string such as '14'. It's kept as a number, so 14 and
   *     '14' compare equal and a size applied to text saves as a number. A size that isn't a positive number is
   *     null: not set.
   * @param fontStyle 'normal', 'italic' or 'oblique'. Any other style is null: not set.
   * @param fontWeight A weight from '100' to '900' in hundreds. Any other weight, a keyword such as 'bold'
   *     included, is null: not set.
   */
  constructor(fontName?: string | null, fontSize?: number | string | null, fontStyle?: string | null,
      fontWeight?: string | null) {
    this.fontName = fontName || null;
    this.fontStyle = fontStyle != null && FONT_STYLES.includes(fontStyle) ? fontStyle : null;
    this.fontWeight = fontWeight != null && FONT_WEIGHTS.includes(fontWeight) ? fontWeight : null;
    const size = Number(fontSize);
    this.fontSize = Number.isFinite(size) && size > 0 ? size : null;
  }
}
