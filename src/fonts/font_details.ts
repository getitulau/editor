// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The details of a font in CSS terms: family, size in points, style and weight. Any of them can be null
 * for not set, as when the selection mixes values or a command changes only some of them.
 */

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

  /** Font size in points (pt), such as 14 or '14'. null if not set. */
  fontSize: number | string | null;

  constructor(fontName?: string | null, fontSize?: number | string | null, fontStyle?: string | null,
      fontWeight?: string | null) {
    this.fontName = fontName || null;
    this.fontStyle = fontStyle || null;
    this.fontWeight = fontWeight || null;
    this.fontSize = fontSize || null;
  }
}
