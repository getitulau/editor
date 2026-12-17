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
 * - Google: fonts to load from fonts.google.com
 */
export type FontsMap = Partial<Record<'LoadOnly' | 'Custom' | 'Google', Record<string, string[]>>>;

/**
 * Google Fonts CSS API endpoint.
 */
const GOOGLE_FONTS_CSS_URL = 'https://fonts.googleapis.com/css2';

/**
 * How long to wait for fonts before initializing the editor anyway, in
 * milliseconds.
 */
const FONTS_LOADING_TIMEOUT = 60000;

/**
 * Matches a single @font-face rule and captures its declarations.
 */
const FONT_FACE_RULE_REGEX = /@font-face\s*{([^}]*)}/g;

export class FontsManager {
  private static readonly instance = new FontsManager();

  /** Fonts by font variation description. */
  private readonly fontsCache = new Map<string, Font>();

  /** Each Google variation shares its request until its faces load, then stays registered on the page. */
  private readonly googleLoads = new Map<string, Promise<void>>();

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

    const requests = [loadLocalFonts(localFonts)];
    if (fonts.Google) {
      requests.push(...this.loadGoogleFonts(this.getFonts(fonts.Google)));
    }
    const loading = Promise.allSettled(requests).then((results) => {
      for (const result of results) {
        if (result.status === 'rejected') {
          console.warn('Fonts loading failed:', result.reason);
        }
      }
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

  /** Reuse pending and completed requests. Only new variations need another stylesheet. */
  private loadGoogleFonts(fonts: Font[]): Set<Promise<void>> {
    const loads = new Set<Promise<void>>();
    const missing = new Map<string, Font>();
    for (const font of fonts) {
      const key = font.getName() + ':' + googleVariant(font);
      const load = this.googleLoads.get(key);
      if (load) {
        loads.add(load);
      } else {
        missing.set(key, font);
      }
    }

    if (missing.size) {
      const load = loadGoogleFaces([...missing.values()]).catch((error) => {
        for (const key of missing.keys()) {
          this.googleLoads.delete(key);
        }
        throw error;
      });
      for (const key of missing.keys()) {
        this.googleLoads.set(key, load);
      }
      loads.add(load);
    }
    return loads;
  }
}

/**
 * Loads fonts declared in CSS or registered on the page.
 */
function loadLocalFonts(fonts: Font[]): Promise<void> {
  return Promise.all(fonts.map((font) => document.fonts.load(font.toCssString()))).then(() => {});
}

/**
 * Loads fonts from the Google Fonts CSS API. Every unicode-range subset of a
 * font is loaded, so text in any script is measured with the real glyphs.
 */
async function loadGoogleFaces(fonts: Font[]): Promise<void> {
  const response = await fetch(buildGoogleFontsCssUrl(fonts));

  if (!response.ok) {
    throw new Error(`Google Fonts request failed with status ${response.status}`);
  }

  const faces = parseFontFaces(await response.text());
  // Register the whole batch together so retrying a failed subset doesn't duplicate the others.
  await Promise.all(faces.map((face) => face.load()));
  for (const face of faces) {
    document.fonts.add(face);
  }
}

/** The italic and weight axes that identify a variation in a Google Fonts request. */
function googleVariant(font: Font): string {
  return (font.getCssStyle() === 'normal' ? '0,' : '1,') + font.getCssWeight();
}

/**
 * Builds the Google Fonts CSS API URL that requests the given fonts.
 */
export function buildGoogleFontsCssUrl(fonts: Font[]): string {
  const families = new Map<string, Set<string>>();

  for (const font of fonts) {
    const variants = families.get(font.getName()) || new Set();
    variants.add(googleVariant(font));
    families.set(font.getName(), variants);
  }

  const params: string[] = [];
  families.forEach((variants, name) => {
    params.push(`family=${name.replace(/ /g, '+')}:ital,wght@${[...variants].sort().join(';')}`);
  });

  return `${GOOGLE_FONTS_CSS_URL}?${params.join('&')}`;
}

/**
 * Parses the @font-face rules of a stylesheet into font faces.
 * @param cssText Stylesheet text.
 */
export function parseFontFaces(cssText: string): FontFace[] {
  const faces = [];

  for (const match of cssText.matchAll(FONT_FACE_RULE_REGEX)) {
    const declarations: Record<string, string> = {};

    for (const declaration of match[1].split(';')) {
      const separatorIndex = declaration.indexOf(':');
      if (separatorIndex > 0) {
        const property = declaration.slice(0, separatorIndex).trim();
        declarations[property] = declaration.slice(separatorIndex + 1).trim();
      }
    }

    const family = (declarations['font-family'] || '').replace(/['"]/g, '');
    const source = declarations['src'];

    if (family && source) {
      faces.push(new FontFace(family, source, {
        style: declarations['font-style'] || 'normal',
        weight: declarations['font-weight'] || '400',
        stretch: declarations['font-stretch'] || 'normal',
        unicodeRange: declarations['unicode-range'] || 'U+0-10FFFF',
      }));
    }
  }

  return faces;
}
