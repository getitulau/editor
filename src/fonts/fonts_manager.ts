// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Loads the editor's fonts with the CSS Font Loading API and turns font variation descriptions into Font
 * objects. Fonts come from the editor's own @font-face rules or from the Google Fonts CSS API. Call
 * FontsManager.initialize(fontsMap) once, then FontsManager.getInstance().
 */
import {Font} from './font.ts';

/**
 * The fonts to use, as variations by family name under one of these keys:
 * - LoadOnly: fonts that are only loaded, such as the fallback font
 * - Custom: fonts declared by the editor's own @font-face rules
 * - Google: fonts to load from fonts.google.com
 */
type FontsMap = Record<string, Record<string, string[]>>;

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

/**
 * Sizes in CSS pixels by size in points, shared by every instance.
 */
const pxByPt = new Map<number, number>();

// The instance FontsManager.initialize() creates.
let instance: FontsManager | undefined;

export class FontsManager {
  /** Fonts by font variation description. */
  private readonly fontsCache: Record<string, Font> = {};

  /** The fonts to use. */
  private readonly fontsMap: FontsMap;

  /**
   * @param fontsMap The fonts to use.
   */
  constructor(fontsMap: FontsMap) {
    this.fontsMap = fontsMap;
  }

  /**
   * @return The instance initialize() created. Throws if initialize() wasn't called.
   */
  static getInstance(): FontsManager {
    if (!instance) {
      throw new Error('Please initialize class before getting instance.');
    }
    return instance;
  }

  /**
   * Creates the shared instance, replacing any earlier one.
   * @param fontsMap The fonts to use, as for the constructor
   */
  static initialize(fontsMap: FontsMap): void {
    instance = new FontsManager(fontsMap);
  }

  /**
   * @param fontVariationDescription Font variation description, such as 'Liberation Sans:n4'. See
   *    https://github.com/typekit/fvd.
   * @return The font it describes, created once and cached.
   */
  getFontFromVariationDescription(fontVariationDescription: string): Font {
    let font = this.fontsCache[fontVariationDescription];

    if (font === undefined) {
      let groups = fontVariationDescription.split(':');
      font = new Font(groups[0], groups[1]);
      this.fontsCache[fontVariationDescription] = font;
    }

    return font;
  }

  /**
   * Loads every font in the map. The callback runs once each font has loaded or failed, or when loading takes longer
   * than FONTS_LOADING_TIMEOUT.
   * @param callbackFn Called when loading is over
   */
  preloadFonts(callbackFn: () => void): void {
    const localFonts = [...this.getFonts('LoadOnly'), ...this.getFonts('Custom')];
    const googleFonts = this.getFonts('Google');
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    const loading = Promise.allSettled([
      loadLocalFonts(localFonts),
      googleFonts.length > 0 ? loadGoogleFonts(googleFonts) : Promise.resolve(),
    ]).then((results) => {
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
    const key = Number(pt);
    let px = pxByPt.get(key);

    if (px === undefined) {
      px = key * 1.333333;
      pxByPt.set(key, px);
    }

    return px;
  }

  /**
   * @param configurationName LoadOnly, Custom or Google
   * @return The fonts under that key, one per variation.
   */
  private getFonts(configurationName: string): Font[] {
    const fonts = [];
    const configuration = this.fontsMap[configurationName] || {};

    for (const fontFamily of Object.keys(configuration)) {
      for (const variation of configuration[fontFamily]) {
        fonts.push(this.getFontFromVariationDescription(`${fontFamily}:${variation}`));
      }
    }

    return fonts;
  }
}

/**
 * Loads fonts declared by the editor's own @font-face rules.
 */
function loadLocalFonts(fonts: Font[]): Promise<void> {
  return Promise.all(fonts.map((font) => document.fonts.load(font.toCssString()))).then(() => {});
}

/**
 * Loads fonts from the Google Fonts CSS API. Every unicode-range subset of a
 * font is loaded, so text in any script is measured with the real glyphs.
 */
async function loadGoogleFonts(fonts: Font[]): Promise<void> {
  const response = await fetch(buildGoogleFontsCssUrl(fonts));

  if (!response.ok) {
    throw new Error(`Google Fonts request failed with status ${response.status}`);
  }

  const faces = parseFontFaces(await response.text());
  await Promise.all(faces.map((face) => {
    document.fonts.add(face);
    return face.load();
  }));
}

/**
 * Builds the Google Fonts CSS API URL that requests the given fonts.
 */
export function buildGoogleFontsCssUrl(fonts: Font[]): string {
  const families = new Map<string, Set<string>>();

  for (const font of fonts) {
    const variants = families.get(font.getName()) || new Set();
    const italic = font.getCssStyle() === 'normal' ? 0 : 1;
    variants.add(`${italic},${font.getCssWeight()}`);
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
