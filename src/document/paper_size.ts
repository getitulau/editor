// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Paper sizes a document can set in its settings model, by name. A name not among them gives Letter:
 * resolvePaperSizeName() says which size a name gives.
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

/** Paper size of a document that sets none, or a name not in PaperSize. */
const DEFAULT_PAPER_SIZE = 'Letter';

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

/**
 * @param name Name of a paper size, or undefined.
 * @return The name if it is one of PaperSize, Letter otherwise.
 */
export function resolvePaperSizeName(name: string | undefined): string {
  // Not `in` or a lookup: PaperSize inherits keys such as 'constructor' from Object.prototype.
  return name !== undefined && Object.hasOwn(PaperSize, name) ? name : DEFAULT_PAPER_SIZE;
}
