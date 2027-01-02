// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Named paper sizes and the dimensions of a custom sheet, in inches.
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
export const MM_PER_INCH = 25.4;

/** Paper size of a document that sets none, or a name not in PaperSize. */
export const DEFAULT_PAPER_SIZE = 'Letter';

/**
 * Paper sizes in inches, by name.
 */
export const PaperSize: Record<string, PaperSizeModel> = {
  'Pocket Book': {
    width: 4.25,
    height: 6.87,
  },
  'A5': {
    width: 148 / MM_PER_INCH,
    height: 210 / MM_PER_INCH,
  },
  'A4': {
    width: 210 / MM_PER_INCH,
    height: 297 / MM_PER_INCH,
  },
  'A3': {
    width: 297 / MM_PER_INCH,
    height: 420 / MM_PER_INCH,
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
