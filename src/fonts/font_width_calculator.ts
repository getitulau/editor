// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Measures a styled run in pixels. Use FontWidthCalculator.getInstance() once the document fonts
 * are ready. HarfBuzz supplies both the advances and the distances to the baseline.
 */
import {NOT_DEF_FONT} from '../base.ts';
import {env} from '../env.ts';
import {stringToCodePoints} from '../i18n/uchar.ts';
import {FontsManager} from './fonts_manager.ts';
import {getShapingFont} from './font_family.ts';
import type {CharSizeProvider} from './char_size_provider.ts';
import type {Size} from '../utils/math.ts';
import type {ShapingFont} from './shaping.ts';

/** Distances from the baseline in CSS pixels, including the line gap. */
export interface LineExtent {
  ascent: number;
  descent: number;
}

export interface CharacterSize extends Size {
  /** Pixels from the top of the line box to the baseline. */
  ascent: number;

  /** The spelling to draw at this offset. An empty string means the preceding letter absorbed the mark. */
  display?: string;

  /** The caret can stop here, but a line break would split a single glyph. */
  continuesLigature?: boolean;

  /** Widths of hidden joining strokes outside the measured text, in pixels. */
  joinBefore?: number;
  joinAfter?: number;
}

/** An Arabic joining stroke. It gives a neighboring letter its connected form. */
export const TATWEEL = 0x0640;

const NOT_DEF_VARIATION = `${NOT_DEF_FONT}:n4`;

/** Splits right-to-left text into stretches without Arabic and stretches without Hebrew. */
const SCRIPT_RUNS = /[^\p{Script_Extensions=Arabic}]+|[^\p{Script_Extensions=Hebrew}]+/gu;

export class FontWidthCalculator implements CharSizeProvider {
  private static readonly instance = new FontWidthCalculator();

  private readonly fonts = FontsManager.getInstance();

  static getInstance(): FontWidthCalculator {
    return FontWidthCalculator.instance;
  }

  /**
   * Measures the run together so a base letter and its combining marks share one advance.
   * A smaller script scales the width but keeps the surrounding line height.
   * At a join, shape with the same hidden strokes as the browser and exclude them from document offsets.
   */
  measure(text: string, fvd: string, fontSize: number | string, scale = 1, rtl = false,
      joins?: {before: boolean, after: boolean}): CharacterSize[] {
    if (joins?.before) {
      text = String.fromCodePoint(TATWEEL) + text;
    }
    if (joins?.after) {
      text += String.fromCodePoint(TATWEEL);
    }
    // HarfBuzz guesses only one script per buffer. Hebrew and Arabic can share a directional run.
    const parts = rtl ? text.match(SCRIPT_RUNS) : null;
    const sizes = parts && parts.length > 1 ?
        parts.flatMap(part => this.measureRun(part, fvd, fontSize, scale, rtl)) :
        this.measureRun(text, fvd, fontSize, scale, rtl);
    if (joins?.before) {
      const stroke = sizes.shift()!;
      sizes[0].joinBefore = stroke.width;
    }
    if (joins?.after) {
      const stroke = sizes.pop()!;
      sizes.at(-1)!.joinAfter = stroke.width;
    }
    return sizes;
  }

  /**
   * Runs that fill the line share its height so highlights on adjacent lines touch. Round smaller runs
   * down so aligning the baselines keeps the caret inside the line. A unitless height scales with scripts.
   */
  getCssLineHeight(fvd: string, fontSize: number | string, line: LineExtent): number {
    const face = getShapingFont(this.fonts.getFontFromVariationDescription(fvd));
    const px = this.fonts.convertPtToPx(fontSize);
    const ascent = face.ascent * px;
    const height = ascent + face.descent * px;
    const fillsLine = ascent === line.ascent && height - ascent === line.descent;
    return (fillsLine ? Math.ceil(height) : Math.floor(height)) / px;
  }

  /** Whether the face itself can draw this code point without a fallback font. */
  hasGlyph(fvd: string, point: number): boolean {
    const font = this.fonts.getFontFromVariationDescription(fvd);
    return font.getName() !== NOT_DEF_FONT && getShapingFont(font).hasGlyph(point);
  }

  /** Checks the two letters across a style or line break, skipping vowels but respecting a non-joiner. */
  joinsArabic(points: number[], offset: number, before: string, after: string): boolean {
    let index = offset - 1;
    while (index >= 0 && /\p{Mark}/u.test(String.fromCodePoint(points[index]))) {
      index--;
    }
    if (index < 0 || !isArabicLetter(points[index]) || !isArabicLetter(points[offset])) {
      return false;
    }
    const first = getShapingFont(this.fonts.getFontFromVariationDescription(before));
    const second = getShapingFont(this.fonts.getFontFromVariationDescription(after));
    return first.hasGlyph(points[index]) && second.hasGlyph(points[offset]) &&
        first.hasGlyph(TATWEEL) && second.hasGlyph(TATWEEL) && first.joinsArabicLetters(points[index], points[offset]);
  }

  /** Measures a single character such as the space that sets the width of a tab. */
  getCharSizeByCharCode(code: number, fvd: string, fontSize: number | string): CharacterSize {
    return this.measure(String.fromCodePoint(code), fvd, fontSize)[0];
  }

  /** Converts shaped advances to pixels and restores the original code point offsets. */
  private measureRun(
      text: string, fvd: string, fontSize: number | string, scale: number, rtl: boolean): CharacterSize[] {
    const font = this.fonts.getFontFromVariationDescription(fvd);
    const face = getShapingFont(font);
    const original = stringToCodePoints(text);
    const display = /[\p{Mark}\u2010\u2011]/u.test(text) ? resolveSpelling(original, face) : undefined;
    const points = display ? display.filter((code) => code !== null) : original;
    const fallback = getShapingFont(this.fonts.getFontFromVariationDescription(NOT_DEF_VARIATION));
    const {widths, missing} = face.advances(points, fallback, rtl);
    const px = this.fonts.convertPtToPx(fontSize);
    const ascent = face.ascent * px;
    const descent = face.descent * px;
    const height = ascent + descent;
    const sizes: CharacterSize[] = [];
    const renderers = env['char-renderers'];
    for (let i = 0; i < points.length; i++) {
      const point = points[i];
      const renderer = renderers[point];
      const width = renderer ? renderer.getWidth(fvd, fontSize, this) : widths[i] * px;
      const size: CharacterSize = {width: width * scale, height, ascent};
      // A fallback glyph can extend above or below the primary font's line box.
      if (!renderer && missing?.has(i)) {
        size.ascent = Math.max(ascent, fallback.ascent * px);
        size.height = size.ascent + Math.max(descent, fallback.descent * px);
      } else if (point > 0x7f && !face.hasGlyph(point)) {
        size.display = splitLetter(point, face);
      }
      sizes.push(size);
    }
    if (rtl && text.includes('ل')) {
      shareLamAlef(points, sizes);
    }
    if (!display) {
      return sizes;
    }

    // Restore one entry per document offset, including the marks absorbed by a composed letter.
    let index = 0;
    return display.map((code, i) => {
      if (code === null) {
        return {width: 0, height, ascent, display: ''};
      }
      const size = sizes[index++];
      if (code !== original[i]) {
        size.display = String.fromCodePoint(code);
      }
      return size;
    });
  }
}

/** Punctuation and digits in Arabic text do not connect to adjacent letters. */
function isArabicLetter(point: number): boolean {
  const char = String.fromCodePoint(point);
  return /\p{Script_Extensions=Arabic}/u.test(char) && /\p{Letter}/u.test(char);
}

/** Shares the glyph between two editable letters only when the font gives alef no advance of its own. */
function shareLamAlef(points: number[], sizes: CharacterSize[]): void {
  for (let lam = 0; lam < points.length - 1; lam++) {
    if (points[lam] !== 0x0644) {
      continue;
    }
    let alef = lam + 1;
    while (alef < points.length && /\p{Mark}/u.test(String.fromCodePoint(points[alef]))) {
      alef++;
    }
    if (alef < points.length && sizes[alef].width === 0 && /[اأإآ]/u.test(String.fromCodePoint(points[alef]))) {
      sizes[lam].width /= 2;
      sizes[alef].width = sizes[lam].width;
      sizes[alef].continuesLigature = true;
    }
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
