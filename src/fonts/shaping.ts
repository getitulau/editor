// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Shapes a run with the same face and weight as its CSS. Load this module with the font files.
 * Read the vertical metrics and the advances in the document's code-point coordinates.
 */
import {Blob, Buffer, ClusterLevel, Direction, Face, Feature, Font, GlyphFlag, Variation, shape} from 'harfbuzzjs';

// One buffer suffices because shaping is synchronous and the results are copied out before the next run.
const buffer = new Buffer();
/** Arabic requires every lam-alef ligature. Fonts can list the ones with a hamza or madda as common ligatures. */
const rtlFeatures = [new Feature('kern', 0)];
const ltrFeatures = [...rtlFeatures, new Feature('liga', 0), new Feature('clig', 0)];

/** A font file shared by all the weights it supplies. */
export class ShapingFace {
  private readonly face: Face;
  private readonly fonts = new Map<number, ShapingFont>();

  constructor(bytes: ArrayBuffer) {
    this.face = new Face(new Blob(bytes));
  }

  atWeight(weight: number): ShapingFont {
    let font = this.fonts.get(weight);
    if (!font) {
      font = new ShapingFont(this.face, weight);
      this.fonts.set(weight, font);
    }
    return font;
  }
}

export class ShapingFont {
  /** Distances above and below the baseline in ems, each with half the line gap. */
  readonly ascent: number;
  readonly descent: number;

  private readonly font: Font;
  private readonly units: number;
  /** Cache glyph coverage so repeated letters need only one lookup across the WebAssembly boundary. */
  private readonly glyphs = new Map<number, boolean>();

  /** @internal The HarfBuzz face and its WebAssembly types are private to this module. */
  constructor(face: Face, weight: number) {
    this.font = new Font(face);
    this.units = face.upem;
    this.font.setVariations([new Variation('wght', weight), new Variation('wdth', 100)]);
    const {ascender, descender, lineGap} = this.font.hExtents();
    this.ascent = (ascender + lineGap / 2) / this.units;
    this.descent = (-descender + lineGap / 2) / this.units;
  }

  hasGlyph(point: number): boolean {
    let present = this.glyphs.get(point);
    if (present === undefined) {
      present = this.font.nominalGlyph(point) !== undefined;
      this.glyphs.set(point, present);
    }
    return present;
  }

  /** A joining pair changes shape when separated, or forms a single glyph such as lam-alef. */
  joinsArabicLetters(first: number, second: number): boolean {
    this.shape([first, second], true);
    const glyphs = buffer.getGlyphInfos();
    // In right-to-left output the first glyph belongs to the second letter.
    return glyphs.length === 1 || (glyphs[0].flags & GlyphFlag.UNSAFE_TO_BREAK) !== 0;
  }

  /**
   * Advances in ems, one per code point. A cluster that becomes one glyph takes its whole width on
   * the first code point. Characters missing from the face use the fallback's advance.
   */
  advances(points: number[], fallback: ShapingFont, rtl: boolean): {widths: Float64Array, missing?: Set<number>} {
    this.shape(points, rtl);

    // Reading the two arrays separately avoids constructing property descriptors for every glyph.
    const infos = buffer.getGlyphInfos();
    const positions = buffer.getGlyphPositions();
    const widths = new Float64Array(points.length);
    let missing: Set<number> | undefined;
    for (let i = 0; i < infos.length; i++) {
      const {cluster, codepoint} = infos[i];
      const advance = positions[i].xAdvance;
      if (codepoint === 0 && advance !== 0) {
        (missing ??= new Set()).add(cluster);
        const glyph = fallback.font.nominalGlyph(points[cluster]) ?? 0;
        widths[cluster] += fallback.font.glyphHAdvance(glyph) / fallback.units;
      } else {
        widths[cluster] += advance / this.units;
      }
    }
    return {widths, missing};
  }

  /** Shapes the run in the shared buffer, preserving the original index of each reordered mark. */
  private shape(points: number[], rtl: boolean): void {
    buffer.reset();
    buffer.setClusterLevel(ClusterLevel.CHARACTERS);
    buffer.addCodePoints(points);
    buffer.setDirection(rtl ? Direction.RTL : Direction.LTR);
    buffer.guessSegmentProperties();
    shape(this.font, buffer, rtl ? rtlFeatures : ltrFeatures);
  }
}
