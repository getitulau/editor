// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Loads the editor's fonts with the CSS Font Loading API and turns font variation descriptions into Font
 * objects. Fonts come from the editor's own @font-face rules or from the Google Fonts CSS API. Call
 * FontsManager.initialize(fontsMap) once, then FontsManager.getInstance().
 */
import {Font} from './font.js';

/**
 * Google Fonts CSS API endpoint.
 * @const {string}
 */
const GOOGLE_FONTS_CSS_URL = 'https://fonts.googleapis.com/css2';

/**
 * How long to wait for fonts before initializing the editor anyway, in
 * milliseconds.
 * @const {number}
 */
const FONTS_LOADING_TIMEOUT = 60000;

/**
 * Matches a single @font-face rule and captures its declarations.
 * @const {!RegExp}
 */
const FONT_FACE_RULE_REGEX = /@font-face\s*{([^}]*)}/g;

// The instance FontsManager.initialize() creates.
let instance;

export class FontsManager {
  /**
   * @param {!Object<string, !Object<string, !Array<string>>>} fontsMap The fonts to use, as variations by family
   *    name under one of these keys:
   *    - LoadOnly: fonts that are only loaded, such as the fallback font
   *    - Custom: fonts declared by the editor's own @font-face rules
   *    - Google: fonts to load from fonts.google.com
   */
  constructor(fontsMap) {
    /**
     * Fonts by font variation description.
     * @const {!Object<string, !Font>}
     * @private
     */
    this.fontsCache_ = {};

    /**
     * The fonts to use.
     * @type {!Object<string, !Object<string, !Array<string>>>}
     */
    this.fontsMap_ = fontsMap;
  }

  /**
   * @return {!FontsManager} The instance initialize() created. Throws if initialize() wasn't called.
   */
  static getInstance() {
    if (!instance) {
      throw new Error('Please initialize class before getting instance.');
    }
    return instance;
  }

  /**
   * Creates the shared instance, replacing any earlier one.
   * @param {!Object<string, !Object<string, !Array<string>>>} fontsMap The fonts to use, as for the constructor
   */
  static initialize(fontsMap) {
    instance = new FontsManager(fontsMap);
  }

  /**
   * @param {string} fontVariationDescription Font variation description, such as 'Liberation Sans:n4'. See
   *    https://github.com/typekit/fvd.
   * @return {!Font} The font it describes, created once and cached.
   */
  getFontFromVariationDescription(fontVariationDescription) {
    let font = this.fontsCache_[fontVariationDescription];

    if (font === undefined) {
      let groups = fontVariationDescription.split(':');
      font = new Font(groups[0], groups[1]);
      this.fontsCache_[fontVariationDescription] = font;
    }

    return font;
  }

  /**
   * @param {string} configurationName LoadOnly, Custom or Google
   * @return {!Array<!Font>} The fonts under that key, one per variation.
   * @private
   */
  getFonts_(configurationName) {
    const fonts = [];
    const configuration = this.fontsMap_[configurationName] || {};

    for (const fontFamily of Object.keys(configuration)) {
      for (const variation of configuration[fontFamily]) {
        fonts.push(this.getFontFromVariationDescription(`${fontFamily}:${variation}`));
      }
    }

    return fonts;
  }

  /**
   * Loads every font in the map. The callback runs once each font has loaded or failed, or when loading takes longer
   * than FONTS_LOADING_TIMEOUT.
   * @param {!Function} callbackFn Called when loading is over
   */
  preloadFonts(callbackFn) {
    const localFonts = [...this.getFonts_('LoadOnly'), ...this.getFonts_('Custom')];
    const googleFonts = this.getFonts_('Google');
    let timeoutId;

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

    const timeout = new Promise((resolve) => {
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
   * @param {number|string} pt Size in points
   * @return {number} The size in CSS pixels: 1pt is 4/3px.
   */
  convertPtToPx(pt) {
    const key = Number(pt);
    let cache = this.convertPtToPx.cache_;

    if (cache === undefined) {
      cache = this.convertPtToPx.cache_ = new Map();
    }

    if (!cache.has(key)) {
      cache.set(key, key * 1.333333);
    }

    return cache.get(key);
  }
}

/**
 * Loads fonts declared by the editor's own @font-face rules.
 * @param {!Array<!Font>} fonts
 * @return {!Promise<void>}
 */
function loadLocalFonts(fonts) {
  return Promise.all(fonts.map((font) => document.fonts.load(font.toCssString()))).then(() => {});
}

/**
 * Loads fonts from the Google Fonts CSS API. Every unicode-range subset of a
 * font is loaded, so text in any script is measured with the real glyphs.
 * @param {!Array<!Font>} fonts
 * @return {!Promise<void>}
 */
async function loadGoogleFonts(fonts) {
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
 * @param {!Array<!Font>} fonts
 * @return {string}
 */
export function buildGoogleFontsCssUrl(fonts) {
  /** @type {!Map<string, !Set<string>>} */
  const families = new Map();

  for (const font of fonts) {
    const variants = families.get(font.getName()) || new Set();
    const italic = font.getCssStyle() === 'normal' ? 0 : 1;
    variants.add(`${italic},${font.getCssWeight()}`);
    families.set(font.getName(), variants);
  }

  const params = [];
  families.forEach((variants, name) => {
    params.push(`family=${name.replace(/ /g, '+')}:ital,wght@${[...variants].sort().join(';')}`);
  });

  return `${GOOGLE_FONTS_CSS_URL}?${params.join('&')}`;
}

/**
 * Parses the @font-face rules of a stylesheet into font faces.
 * @param {string} cssText Stylesheet text.
 * @return {!Array<!FontFace>}
 */
export function parseFontFaces(cssText) {
  const faces = [];

  for (const match of cssText.matchAll(FONT_FACE_RULE_REGEX)) {
    /** @type {!Object<string, string>} */
    const declarations = {};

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
