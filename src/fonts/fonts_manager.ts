// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Loads the editor's fonts with the CSS Font Loading API and turns font variation descriptions into Font
 * objects. Call FontsManager.getInstance().preloadFonts() with the fonts for the document before measuring text.
 */
import {NOT_DEF_FONT} from '../base.ts';
import {FontLoadError, hasFontFamily, loadFontFamily} from './font_family.ts';
import type {BranchNodeModel, FontStyleModel, LeafNodeModel} from '../typedefs.ts';
import {Font} from './font.ts';

/**
 * The fonts to use, as variations by family name under one of these keys:
 * - LoadOnly: fonts that are only loaded, such as the fallback font
 * - Custom: families offered by the picker
 */
export type FontsMap = Partial<Record<'LoadOnly' | 'Custom', Record<string, string[]>>>;

type FontModel = Pick<FontStyleModel, 'variation'>;
type DocumentNodes = readonly (LeafNodeModel | BranchNodeModel)[];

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

  /** Loads the menu and document families, including the default and the missing glyph font. */
  async preloadFonts(fonts: FontsMap, documentFamilies: readonly string[] = []): Promise<void> {
    const names = uniqueFamilies(['Liberation Sans', NOT_DEF_FONT, ...Object.keys(fonts.Custom ?? {}),
      ...Object.keys(fonts.LoadOnly ?? {}), ...documentFamilies]);

    // Give the host all missing names together so it can supply them in one attempt.
    const results = await Promise.allSettled(names.map(loadFontFamily));
    const failures: FontLoadError[] = [];
    for (const result of results) {
      if (result.status === 'rejected') {
        if (!(result.reason instanceof FontLoadError)) {
          throw result.reason;
        }
        failures.push(result.reason);
      }
    }
    if (failures.length === 1) {
      throw failures[0];
    }
    if (failures.length) {
      throw new FontLoadError(failures.flatMap((error) => error.families), new AggregateError(failures));
    }
  }

  /**
   * @param pt Size in points
   * @return The size in CSS pixels: 1pt is 4/3px.
   */
  convertPtToPx(pt: number | string): number {
    return Number(pt) * 4 / 3;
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

/**
 * The families needed for the initial layout. A variation can occur in many paragraphs.
 */
export function documentFontFamilies(nodes: DocumentNodes): string[] {
  const variations = new Set<string>();
  forEachFont(nodes, (font) => variations.add(font.variation));
  return uniqueFamilies(Array.from(variations, (variation) => variation.split(':', 1)[0]));
}

/** Change only the family in a freshly decoded clipboard slice. Keep each run's style and weight. */
export function replaceMissingFonts(nodes: DocumentNodes, family: string): void {
  forEachFont(nodes, (font) => {
    const [name] = font.variation.split(':', 1);
    if (!hasFontFamily(name)) {
      font.variation = family + font.variation.slice(name.length);
    }
  });
}

/** Only empty paragraphs and list items take their font from the default styles. */
function forEachFont(nodes: DocumentNodes, visit: (font: FontModel) => void): void {
  for (const node of nodes) {
    if ('childNodes' in node) {
      forEachFont(node.childNodes, visit);
    } else if (node.content.text) {
      node.content.styles.font?.forEach(visit);
    } else {
      const font = node.content.defaultStyles?.font;
      if (font && hasVariation(font)) {
        visit(font);
      }
    }
  }
}

function hasVariation(style: object): style is FontModel {
  return 'variation' in style && typeof style.variation === 'string';
}

/** Match the registry case-insensitively, but report the spelling the host or document supplied. */
function uniqueFamilies(names: string[]): string[] {
  const families = new Map<string, string>();
  for (const name of names) {
    const key = name.toLowerCase();
    if (!families.has(key)) {
      families.set(key, name);
    }
  }
  return [...families.values()];
}
