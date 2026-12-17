// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The fonts the interface offers: the families the editor loads, with their weights, the names of
 * weights, and the preset sizes.
 */
import {env} from '../index.ts';
import {FontsManager} from '../fonts/fonts_manager.ts';

export interface FontFamily {
  readonly name: string;
  /** CSS weights, such as 400 and 700, from lightest to boldest. */
  readonly weights: readonly number[];
}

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

/** @return The families offered in the picker, with the weights from every visible group. */
export function getFontFamilies(): readonly FontFamily[] {
  const manager = FontsManager.getInstance();
  const byName = new Map<string, Set<number>>();
  for (const font of [...manager.getFonts(env.fonts.Custom), ...manager.getFonts(env.fonts.Google)]) {
    const name = font.getName();
    const weights = byName.get(name) ?? new Set<number>();
    weights.add(Number(font.getCssWeight()));
    byName.set(name, weights);
  }
  return Array.from(byName, ([name, weights]) => ({
    name, weights: [...weights].sort((a, b) => a - b),
  })).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
}

/** @return The name of a weight, such as 'Bold' for 700. */
export function describeWeight(weight: number): string {
  return WEIGHT_NAMES[weight] ?? String(weight);
}

/** @return The CSS that draws text in a family and weight, for previews. */
export function previewStyle(family: string, weight: number): {fontFamily: string, fontWeight: number} {
  return {fontFamily: `'${family}', 'Adobe NotDef', sans-serif`, fontWeight: weight};
}
