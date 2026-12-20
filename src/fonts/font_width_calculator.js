// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Measures text for line breaking. Each glyph is measured once per font and size, in a hidden span under
 * body, and the size is cached. Get the shared instance with FontWidthCalculator.getInstance().
 */
/** @import {CharSizeProvider} from './char_size_provider.ts' */
/** @import {CustomCharRendererBase} from '../content/char/custom_char_renderer_base.ts' */
/** @import {Font} from './font.ts' */
import {FontsManager} from './fonts_manager.ts';
import {env} from '../env.ts';
import {createElement} from '../utils/dom.ts';
import {Size} from '../utils/math.ts';
import {fromCharCode, getCodePointAround} from '../i18n/uchar.ts';

// TODO: Measure glyphs from the font files instead of the DOM, so that line breaks don't depend on the browser, as
//  https://github.com/opentypejs/opentype.js and https://github.com/ritzyed/ritzy do.

// Instance returned by FontWidthCalculator.getInstance().
let instance;

/**
 * @implements {CharSizeProvider}
 */
export class FontWidthCalculator {
  constructor() {
    /**
     * Canvas of the 2D context, created on first use.
     * @type {!HTMLCanvasElement}
     */
    this.canvas_;

    /**
     * @type {!CanvasRenderingContext2D}
     */
    this.context_;

    /**
     * Measured glyph sizes, by font variation description and size, then by code point.
     * @const {!Object<string, !Object<number, {height: number, width: number}>>}
     */
    this.widthsMap_ = {};

    /**
     * Hidden span under body that glyphs are measured in, created on first use.
     * @type {?Element}
     */
    this.textMetricsElement_;

    /**
     * @const {!FontsManager}
     * @private
     */
    this.fontsManager_ = FontsManager.getInstance();
  }

  /**
   * Gets the shared instance, creating it on first use.
   * @return {!FontWidthCalculator}
   */
  static getInstance() {
    return instance || (instance = new FontWidthCalculator());
  }

  /**
   * Measures text in the hidden span.
   * @param {string} text The text to measure
   * @param {!Font} font
   * @param {string} fontSize The CSS font-size, such as '14px'
   * @return {!Size} Size in pixels.
   */
  measureTextInDom(text, font, fontSize) {
    let element;

    if (!this.textMetricsElement_) {
      element = createElement('span');
      element.style.position = 'absolute';
      element.style.top = '-1000px';
      element.style.left = '-1000px';
      element.style.whiteSpace = 'pre';
      element.style.visibility = 'hidden';
      element.style.textRendering = 'geometricPrecision';

      document.body.appendChild(element);
      this.textMetricsElement_ = element;
    } else {
      element = this.textMetricsElement_;
    }

    element.innerHTML = text;
    element.style.font = font.getCssFontString(fontSize);

    let bounds = element.getBoundingClientRect();
    return new Size(bounds.width, bounds.height);
  }

  /**
   * @return {!CanvasRenderingContext2D} A 2D canvas context scaled for the device pixel ratio.
   */
  getContext2d() {
    if (!this.context_) {
      this.canvas_ = /** @type {!HTMLCanvasElement} */(document.createElement('canvas'));
      this.context_ = /** @type {!CanvasRenderingContext2D} */(this.canvas_.getContext('2d'));
    }

    let dpr = window.devicePixelRatio || 1;
    let bsr = this.context_['webkitBackingStorePixelRatio'] ||
        this.context_['mozBackingStorePixelRatio'] ||
        this.context_['msBackingStorePixelRatio'] ||
        this.context_['oBackingStorePixelRatio'] ||
        this.context_['backingStorePixelRatio'] || 1;
    let ratio = dpr / bsr;
    this.context_.setTransform(ratio, 0, 0, ratio, 0, 0);
    return this.context_;
  }

  /**
   * Adds up the widths of the text's characters.
   * @param {string} text The text to measure
   * @param {string} fontVariationDescription Font variation description, such as 'Liberation Sans:n4'
   * @param {number|string} fontSize Font size in points, such as 14 or '14'
   * @return {number} Width in pixels.
   */
  getTextWidth(text, fontVariationDescription, fontSize) {
    let totalWidth = 0;
    for (let i = 0, l = text.length; i < l; i++) {
      let codePoint = getCodePointAround(text, i);

      if (codePoint > 0) {
        totalWidth += this.getCharSizeByCharCode(codePoint, fontVariationDescription, fontSize).width;
      }
    }

    return totalWidth;
  }

  /**
   * Measures a character once per font and size. A text style's width callback, or a custom char renderer for the
   * character, decides the width instead; the height always comes from the DOM.
   * @param {number} code Code point of the character
   * @param {string} fvd Font variation description, such as 'Liberation Sans:n4'. See https://github.com/typekit/fvd.
   * @param {number|string} fontSize Font size in points, such as 14 or '14'
   * @param {((code: number, fvd: string, fontSize: number|string, provider: CharSizeProvider) => number)=}
   *    opt_widthCallback Measures the width instead, for a text style that changes it
   * @param {string=} opt_widthCallbackStyle Name of that text style, which keeps its widths apart in the cache
   * @return {{width: number, height: number}} Glyph size in pixels.
   * @override
   */
  getCharSizeByCharCode(code, fvd, fontSize, opt_widthCallback, opt_widthCallbackStyle) {
    let font = this.fontsManager_.getFontFromVariationDescription(fvd);
    let mapKey = fvd + ':' + fontSize;
    let sizeMap = /** @type {!Object<number, {height: number, width: number}> | undefined} */ (this.widthsMap_[mapKey]);
    let charWidth = undefined;

    if (sizeMap === undefined) {
      sizeMap = this.widthsMap_[mapKey] = {};
    }

    let key = opt_widthCallbackStyle ? `${code}-${opt_widthCallbackStyle}` : code;
    let charSize = /** @type {{width: number, height: number} | undefined} */ (sizeMap[key]);

    if (charSize === undefined && opt_widthCallback) {
      charWidth = opt_widthCallback(code, fvd, fontSize, this);
    }

    if (charSize === undefined) {
      /** @type {!Object<string, !CustomCharRendererBase>} */
      const renderers = env['char-renderers'];
      for (let charCode in renderers) {
        /** @type {!CustomCharRendererBase} */
        let renderer = renderers[charCode];
        if (code == charCode) {
          charWidth = renderer.getWidth(fvd, fontSize, this);
        }
      }
    }

    if (charSize === undefined) {
      const fontInPx = this.fontsManager_.convertPtToPx(fontSize) + 'px';
      const char = (/** @type {string} */(fromCharCode(code)));

      const metrics = this.measureTextInDom(char, font, fontInPx);
      charSize = sizeMap[key] = {width: charWidth ?? metrics.width, height: metrics.height};
    }

    return charSize;
  }
}
