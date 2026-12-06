// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Paper sizes a document can set in its settings model, by name.
 */

/**
 * Size of a sheet of paper, in inches.
 */
export class PaperSizeModel {
  /** Page height. */
  declare height: number;

  /** Page width. */
  declare width: number;
}

/** Millimeters in an inch. */
const MM_PER_INCH = 25.4;

/**
 * Paper sizes in inches, by name.
 */
export const PaperSize: Record<string, PaperSizeModel> = {
  'Pocket Book': {
    width: 4.25,
    height: 6.87,
  },
  'A4': {
    width: 210 / MM_PER_INCH,
    height: 297 / MM_PER_INCH,
  },
  'Letter': {
    width: 8.5,
    height: 11,
  },
  'Legal': {
    width: 8.5,
    height: 14,
  },
};
