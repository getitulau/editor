// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Draws the tab character as eight spaces of the surrounding font.
 * env['char-renderers'] registers it under code 9.
 */
import {CustomCharRendererBase} from './custom_char_renderer_base.ts';
import type {CharSizeProvider} from '../../fonts/char_size_provider.ts';

const CHAR_STRING = '\t';

const CHAR_CODE = 9;

/**
 * Tab renderer.
 */
export class TabRenderer extends CustomCharRendererBase {
  override getCharString(): string {
    return CHAR_STRING;
  }

  override getCharCode(): number {
    return CHAR_CODE;
  }

  /**
   * @param fontVariationDescription A font and its variation, such as 'Liberation Sans:n4'.
   * @param fontSize The font size in points, such as 14 or '14'.
   * @return The width of eight spaces, in pixels.
   */
  override getWidth(fontVariationDescription: string, fontSize: number | string,
      fontWidthCalculator: CharSizeProvider): number {
    const spaceSize = fontWidthCalculator.getCharSizeByCharCode(32, fontVariationDescription, fontSize);
    return spaceSize.width * 8;
  }

  override getHtmlString(): string {
    const cssClass = this.getCssClass();
    const innerText = '        ';
    return `<span class="${cssClass}">${innerText}</span>`;
  }
}
