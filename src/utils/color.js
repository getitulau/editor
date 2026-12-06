// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Color parsing and blending: converts CSS colors to #rrggbb
 * and RGB arrays, mixes them towards black or white and measures brightness.
 */

/**
 * Converts a CSS color in #rgb, #rrggbb or rgb()/rgba() form to lowercase
 * #rrggbb.
 * @param {?string} color
 * @return {?string} The hex color, or null if the value is not one of these
 *     forms.
 */
export function toHex(color) {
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
 * @param {string} hex Color in #rrggbb form.
 * @return {!Array<number>} Red, green and blue, 0 to 255.
 */
export function hexToRgb(hex) {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}

/**
 * @param {!Array<number>} rgb Red, green and blue, 0 to 255.
 * @return {string} Color in #rrggbb form.
 */
export function rgbToHex(rgb) {
  return `#${rgb.map((channel) => Math.max(0, Math.min(255, Math.round(channel))).toString(16).padStart(2, '0'))
      .join('')}`;
}

/**
 * Mixes a color towards black.
 * @param {!Array<number>} rgb
 * @param {number} factor 0 keeps the color, 1 gives black.
 * @return {!Array<number>}
 */
export function darken(rgb, factor) {
  return rgb.map((channel) => channel * (1 - factor));
}

/**
 * Mixes a color towards white.
 * @param {!Array<number>} rgb
 * @param {number} factor 0 keeps the color, 1 gives white.
 * @return {!Array<number>}
 */
export function lighten(rgb, factor) {
  return rgb.map((channel) => channel + factor * (255 - channel));
}

/**
 * Perceived brightness, per ITU-R BT.709.
 * @param {!Array<number>} rgb
 * @return {number} 0 (black) to 255 (white).
 */
export function getLuma(rgb) {
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}
