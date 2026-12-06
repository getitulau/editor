// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Base class for characters the editor draws with its own markup
 * and width, such as the tab. Extend it and register an instance in
 * env['char-renderers'] under the character's code.
 */
/** @import {CharSizeProvider} from '../../fonts/char_size_provider.ts' */

/**
 * CSS class of the markup a renderer generates.
 * @const {string}
 */
const CSS_CLASS = 'itulau-char';

/**
 * Draws one character with its own markup and width.
 * @abstract
 */
export class CustomCharRendererBase {
  /**
   * @param {string} fontVariationDescription A font and its variation, such as
   *    'Liberation Sans:n4'. See https://github.com/typekit/fvd for the variation part.
   * @param {number|string} fontSize The font size in points, such as 14 or '14'.
   * @param {!CharSizeProvider} fontWidthCalculator
   * @return {number} Width in pixels.
   * @abstract
   */
  getWidth(fontVariationDescription, fontSize, fontWidthCalculator) {}

  /**
   * @return {string} The character.
   * @abstract
   */
  getCharString() {}

  /**
   * @return {number} The character's Unicode code point.
   * @abstract
   */
  getCharCode() {}

  /**
   * @return {string} The HTML that draws the character.
   * @abstract
   */
  getHtmlString() {}

  /**
   * @return {string} CSS class of the generated markup.
   */
  getCssClass() {
    return CSS_CLASS;
  }
}
