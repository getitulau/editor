// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Loads the editor's fonts with the CSS Font Loading API and turns font variation descriptions into Font
 * objects. Call FontsManager.getInstance().preloadFonts() with the fonts for the document before measuring text.
 */
import {Font} from './font.ts';

/**
 * The fonts to use, as variations by family name under one of these keys:
 * - LoadOnly: fonts that are only loaded, such as the fallback font
 * - Custom: fonts declared by @font-face rules or registered on the page
 */
export type FontsMap = Partial<Record<'LoadOnly' | 'Custom', Record<string, string[]>>>;

/**
 * How long to wait for fonts before initializing the editor anyway, in
 * milliseconds.
 */
const FONTS_LOADING_TIMEOUT = 60000;

export class FontsManager {
  private static readonly instance = new FontsManager();

  /** Fonts by font variation description. */
  private readonly fontsCache = new Map<string, Font>();

  /** @return The shared font manager. */
  static getInstance(): FontsManager {
    return FontsManager.instance;
  }

  /**
   * @param fontVariationDescription Font variation description, such as 'Liberation Sans:n4': the family, then
   *    everything after the first colon as the variation. See https://github.com/typekit/fvd.
   * @return The font it describes, created once and cached.
   */
  getFontFromVariationDescription(fontVariationDescription: string): Font {
    let font = this.fontsCache.get(fontVariationDescription);

    if (font === undefined) {
      const [name, ...variation] = fontVariationDescription.split(':');
      font = new Font(name, variation.join(':'));
      this.fontsCache.set(fontVariationDescription, font);
    }

    return font;
  }

  /**
   * Loads every font in the map. The callback runs once each font has loaded or failed, or when loading takes longer
   * than FONTS_LOADING_TIMEOUT.
   * @param callbackFn Called when loading is over
   */
  preloadFonts(fonts: FontsMap, callbackFn: () => void): void {
    const localFonts = [...this.getFonts(fonts.LoadOnly), ...this.getFonts(fonts.Custom)];
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    const loading = Promise.all(localFonts.map((font) => document.fonts.load(font.toCssString()))).catch((error) => {
      console.warn('Fonts loading failed:', error);
    });

    const timeout = new Promise<void>((resolve) => {
      timeoutId = setTimeout(() => {
        console.warn(`Fonts are still loading after ${FONTS_LOADING_TIMEOUT} ms, continuing without them.`);
        resolve(undefined);
      }, FONTS_LOADING_TIMEOUT);
    });

    Promise.race([loading, timeout]).then(() => {
      clearTimeout(timeoutId);
      callbackFn();
    });
  }

  /**
   * @param pt Size in points
   * @return The size in CSS pixels: 1pt is 4/3px.
   */
  convertPtToPx(pt: number | string): number {
    return Number(pt) * 1.333333;
  }

  /** @return One font per variation in the group. */
  getFonts(configuration: Record<string, string[]> = {}): Font[] {
    const fonts = [];

    for (const fontFamily of Object.keys(configuration)) {
      for (const variation of configuration[fontFamily]) {
        fonts.push(this.getFontFromVariationDescription(`${fontFamily}:${variation}`));
      }
    }

    return fonts;
  }
}
