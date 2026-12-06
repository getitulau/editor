// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Draws the tab character as eight spaces of the surrounding font.
 * env['char-renderers'] registers it under code 9.
 */
import {CustomCharRendererBase} from './custom_char_renderer_base.js';
/** @import {CharSizeProvider} from '../../fonts/char_size_provider.ts' */

/** @type {string} */
const CHAR_STRING = '\t';

/** @type {number} */
const CHAR_CODE = 9;

/**
 * Tab renderer.
 * @extends {CustomCharRendererBase}
 */
export class TabRenderer extends CustomCharRendererBase {
  /** @override */
  getCharString() {
    return CHAR_STRING;
  }

  /** @override */
  getCharCode() {
    return CHAR_CODE;
  }

  /**
   * @param {string} fontVariationDescription A font and its variation, such as 'Liberation Sans:n4'.
   * @param {number|string} fontSize The font size in points, such as 14 or '14'.
   * @param {!CharSizeProvider} fontWidthCalculator
   * @return {number} The width of eight spaces, in pixels.
   * @override
   */
  getWidth(fontVariationDescription, fontSize, fontWidthCalculator) {
    const spaceSize = fontWidthCalculator.getCharSizeByCharCode(32, fontVariationDescription, fontSize);
    return spaceSize.width * 8;
  }

  /** @override */
  getHtmlString() {
    const cssClass = this.getCssClass();
    const innerText = '\u0020\u0020\u0020\u0020\u0020\u0020\u0020\u0020';
    return `<span class="${cssClass}">${innerText}</span>`;
  }
}
