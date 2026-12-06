// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The details of a font in CSS terms: family, size in points, style and weight. Any of them can be null
 * for not set, as when the selection mixes values or a command changes only some of them.
 */

export class FontDetails {
  /**
   * @param {?string=} opt_fontName
   * @param {?string=} opt_fontSize
   * @param {?string=} opt_fontStyle
   * @param {?string=} opt_fontWeight
   */
  constructor(opt_fontName, opt_fontSize, opt_fontStyle, opt_fontWeight) {
    /**
     * Family name.
     * @type {?string}
     * @public
     */
    this.fontName = opt_fontName || null;

    /**
     * Font style. Possible values:
     *   - null  // Not set
     *   - 'normal'
     *   - 'italic'
     *   - 'oblique'
     * @type {?string}
     * @public
     */
    this.fontStyle = opt_fontStyle || null;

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
     * @type {?string}
     * @public
     */
    this.fontWeight = opt_fontWeight || null;

    /**
     * Font size in points (pt). null if not set.
     * @type {?string}
     * @public
     */
    this.fontSize = opt_fontSize || null;
  }
}
