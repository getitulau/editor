// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The fonts the interface offers: the families the editor loads, with their weights, the names of
 * weights, and the preset sizes.
 */
import {env} from '../index.ts';
import {Font} from '../fonts/font.ts';

export interface FontFamily {
  readonly name: string;
  /** CSS weights, such as 400 and 700, from lightest to boldest. */
  readonly weights: readonly number[];
}

/** Font groups that load but aren't offered, such as the fallback font. */
const HIDDEN_GROUPS = ['LoadOnly'];

const WEIGHT_NAMES: Readonly<Record<number, string>> = {
  100: 'Thin',
  200: 'Extra Light',
  300: 'Light',
  400: 'Regular',
  500: 'Medium',
  600: 'Semibold',
  700: 'Bold',
  800: 'Extra Bold',
  900: 'Black',
};

/** Sizes in points that the size field lists; any other size can be typed in. */
export const FONT_SIZES: readonly string[] =
    ['6', '8', '9', '10', '11', '12', '14', '18', '24', '30', '36', '48', '60', '72'];

let families: readonly FontFamily[] | null = null;

/** @return The font families in the editor's configuration, by name. Read once: change env before the first call. */
export function getFontFamilies(): readonly FontFamily[] {
  if (!families) {
    const configuration = env['fonts'] as Record<string, Record<string, string[]>>;
    const byName: Record<string, string[]> = {};
    for (const [group, fonts] of Object.entries(configuration)) {
      if (!HIDDEN_GROUPS.includes(group)) {
        Object.assign(byName, fonts);
      }
    }
    // Font reads each variation as the editor loads it, so a variation it can't read offers weight 400.
    const weightOf = (name: string, variation: string) => Number(new Font(name, variation).getCssWeight());
    families = Object.keys(byName).sort().map((name) => ({
      name,
      weights: [...new Set(byName[name].map((variation) => weightOf(name, variation)))].sort((a, b) => a - b),
    }));
  }
  return families;
}

/** @return The name of a weight, such as 'Bold' for 700. */
export function describeWeight(weight: number): string {
  return WEIGHT_NAMES[weight] ?? String(weight);
}

/** @return The CSS that draws text in a family and weight, for previews. */
export function previewStyle(family: string, weight: number): {fontFamily: string, fontWeight: number} {
  return {fontFamily: `'${family}', 'Adobe NotDef', sans-serif`, fontWeight: weight};
}
