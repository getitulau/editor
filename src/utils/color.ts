// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Use toHex() to convert CSS colors to lowercase #rrggbb.
 */

/**
 * Converts a CSS color in #rgb, #rrggbb or rgb()/rgba() form to lowercase
 * #rrggbb.
 * @return The hex color, or null if the value is not one of these forms.
 */
export function toHex(color: string | null): string | null {
  if (!color) {
    return null;
  }

  const value = color.trim().toLowerCase();
  let match = value.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/);
  if (match) {
    return `#${match[1]}${match[1]}${match[2]}${match[2]}${match[3]}${match[3]}`;
  }
  if (/^#[0-9a-f]{6}$/.test(value)) {
    return value;
  }

  match = value.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*[\d.]+\s*)?\)$/);
  if (match) {
    return rgbToHex([Number(match[1]), Number(match[2]), Number(match[3])]);
  }
  return null;
}

/**
 * @param rgb Red, green and blue, 0 to 255.
 * @return Color in #rrggbb form.
 */
function rgbToHex(rgb: number[]): string {
  return `#${rgb.map((channel) => Math.max(0, Math.min(255, Math.round(channel))).toString(16).padStart(2, '0'))
      .join('')}`;
}
