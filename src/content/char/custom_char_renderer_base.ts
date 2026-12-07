// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Base class for characters the editor draws with its own markup
 * and width, such as the tab. Extend it and register an instance in
 * env['char-renderers'] under the character's code.
 */
import type {CharSizeProvider} from '../../fonts/char_size_provider.ts';

/**
 * CSS class of the markup a renderer generates.
 */
const CSS_CLASS = 'itulau-char';

/**
 * Draws one character with its own markup and width.
 */
export abstract class CustomCharRendererBase {
  /**
   * @param fontVariationDescription A font and its variation, such as
   *    'Liberation Sans:n4'. See https://github.com/typekit/fvd for the variation part.
   * @param fontSize The font size in points, such as 14 or '14'.
   * @return Width in pixels.
   */
  abstract getWidth(fontVariationDescription: string, fontSize: number | string,
      fontWidthCalculator: CharSizeProvider): number;

  /**
   * @return The character.
   */
  abstract getCharString(): string;

  /**
   * @return The character's Unicode code point.
   */
  abstract getCharCode(): number;

  /**
   * @return The HTML that draws the character.
   */
  abstract getHtmlString(): string;

  /**
   * @return CSS class of the generated markup.
   */
  getCssClass(): string {
    return CSS_CLASS;
  }
}
