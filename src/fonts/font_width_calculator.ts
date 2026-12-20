// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Measures a styled run in pixels. Use FontWidthCalculator.getInstance() once the document fonts
 * are ready. HarfBuzz gives the horizontal advances. Line heights come from the browser's normal line boxes.
 */
import {env} from '../env.ts';
import {stringToCodePoints} from '../i18n/uchar.ts';
import {FontsManager} from './fonts_manager.ts';
import {getShapingFont} from './font_family.ts';
import type {CharSizeProvider} from './char_size_provider.ts';
import type {Font} from './font.ts';
import type {Size} from '../utils/math.ts';
import type {ShapingFont} from './shaping.ts';

export interface CharacterSize extends Size {
  /** The spelling to draw at this offset. An empty string means the preceding letter absorbed the mark. */
  display?: string;
}

export class FontWidthCalculator implements CharSizeProvider {
  private static readonly instance = new FontWidthCalculator();

  private readonly fonts = FontsManager.getInstance();
  private readonly heights = new Map<string, number>();
  private span?: HTMLSpanElement;

  static getInstance(): FontWidthCalculator {
    return FontWidthCalculator.instance;
  }

  /**
   * Measures the run together so a base letter and its combining marks share one advance.
   * A smaller script scales the width but keeps the surrounding line height.
   */
  measure(text: string, fvd: string, fontSize: number | string, scale = 1): CharacterSize[] {
    const font = this.fonts.getDocumentFont(fvd);
    const face = getShapingFont(font);
    const original = stringToCodePoints(text);
    const display = /[\p{Mark}\u2010\u2011]/u.test(text) ? resolveSpelling(original, face) : undefined;
    const points = display ? display.filter((code) => code !== null) : original;
    const fallback = this.fonts.getFontFromVariationDescription('Adobe NotDef:n4');
    const {widths, missing} = face.advances(points, getShapingFont(fallback));
    const px = this.fonts.convertPtToPx(fontSize);
    const height = this.getHeight(font, px);
    const sizes: CharacterSize[] = [];
    const renderers = env['char-renderers'];
    for (let i = 0; i < points.length; i++) {
      const point = points[i];
      const renderer = renderers[point];
      const width = renderer ? renderer.getWidth(fvd, fontSize, this) : widths[i] * px;
      // A fallback glyph can extend above or below the primary font's line box.
      const lineHeight = !renderer && missing?.has(i) ? this.getHeight(font, px, point) : height;
      const size: CharacterSize = {width: width * scale, height: lineHeight};
      if (point > 0x7f && !missing?.has(i) && !face.hasGlyph(point)) {
        size.display = splitLetter(point, face);
      }
      sizes.push(size);
    }
    if (!display) {
      return sizes;
    }

    // Restore one entry per document offset, including the marks absorbed by a composed letter.
    let index = 0;
    return display.map((code, i) => {
      if (code === null) {
        return {width: 0, height, display: ''};
      }
      const size = sizes[index++];
      if (code !== original[i]) {
        size.display = String.fromCodePoint(code);
      }
      return size;
    });
  }

  /** Whether the face itself can draw this code point without a fallback font. */
  hasGlyph(fvd: string, point: number): boolean {
    const font = this.fonts.getDocumentFont(fvd);
    return font.getName() !== 'Adobe NotDef' && getShapingFont(font).hasGlyph(point);
  }

  /** Measures a single character such as the space that sets the width of a tab. */
  getCharSizeByCharCode(code: number, fvd: string, fontSize: number | string): Size {
    return this.measure(String.fromCodePoint(code), fvd, fontSize)[0];
  }

  private getHeight(font: Font, px: number, fallback?: number): number {
    const css = font.getCssFontString(px + 'px');
    const key = css + (fallback === undefined ? '' : ':fallback');
    let height = this.heights.get(key);
    if (height === undefined) {
      if (!this.span) {
        this.span = document.createElement('span');
        this.span.style.cssText = 'position:absolute;top:-1000px;visibility:hidden;font-synthesis:none';
        this.span.style.textRendering = 'geometricPrecision';
        document.body.appendChild(this.span);
      }
      this.span.style.font = css;
      this.span.style.fontVariantEmoji = 'text';
      this.span.textContent = fallback === undefined ? 'M' : String.fromCodePoint(fallback);
      height = this.span.getBoundingClientRect().height;
      this.heights.set(key, height);
    }
    return height;
  }
}

/**
 * HarfBuzz can build a letter that Firefox and WebKit draw as a box. Find the longest composed
 * prefix the font covers, such as ü plus an acute accent for ǘ when the separate dots are missing.
 */
function splitLetter(point: number, face: ShapingFont): string | undefined {
  const parts = [...String.fromCodePoint(point).normalize('NFD')];
  for (let i = parts.length; i > 0; i--) {
    const spelling = parts.slice(0, i).join('').normalize('NFC') + parts.slice(i).join('');
    if (stringToCodePoints(spelling).every((code) => face.hasGlyph(code))) {
      return spelling;
    }
  }
  return undefined;
}

/** Give HarfBuzz and the browser the same spelling without changing document offsets. */
function resolveSpelling(points: number[], face: ShapingFont): (number | null)[] | undefined {
  let display: (number | null)[] | undefined;
  for (let start = 0; start < points.length; start++) {
    // Browsers draw a plain hyphen when the font lacks both Unicode hyphens.
    let point = points[start];
    if ((point === 0x2010 || point === 0x2011) && !face.hasGlyph(0x2010) && !face.hasGlyph(0x2011)) {
      display ??= points.slice();
      point = 0x2d;
      display[start] = point;
    }
    let end = start + 1;
    let missing = false;
    while (end < points.length && /\p{Mark}/u.test(String.fromCodePoint(points[end]))) {
      missing ||= !face.hasGlyph(points[end]);
      end++;
    }
    if (missing) {
      display ??= points.slice();
      // Keep supported marks next to the letter. A box between them starts a new run in WebKit.
      const original = [point, ...points.slice(start + 1, end)];
      const letter = original.map((point) => String.fromCodePoint(point)).join('').normalize('NFC');
      const composed = stringToCodePoints(letter);
      const [base, ...marks] = composed.length < original.length && face.hasGlyph(composed[0]) ? composed : original;
      display[start] = base;
      let next = start + 1;
      const boxes = [];
      for (const mark of marks) {
        if (face.hasGlyph(mark)) {
          display[next++] = mark;
        } else {
          boxes.push(mark);
        }
      }
      for (const box of boxes) {
        display[next++] = box;
      }
      display.fill(null, next, end);
    }
    start = end - 1;
  }
  return display;
}
