// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Page setup keeps untouched measurements in inches. Only a field being edited needs a string,
 * so changing units never rounds a preset or an existing margin to its displayed value.
 */
import {MAX_SIDE, MIN_TEXT, ROUNDING} from '../document/document_settings.ts';
import {MM_PER_INCH} from '../document/paper_size.ts';
import type {PaperSizeModel} from '../index.ts';
import type {Margins, PageUnit} from './editor_session.ts';

export type Measurements = PaperSizeModel & Margins;
export type Field = keyof Measurements;
export type PageDraft = Record<Field, number | string>;
export interface Problem {
  readonly field: Field;
  readonly message: string;
}

export const LABELS = {
  width: 'Width', height: 'Height', top: 'Top', bottom: 'Bottom', left: 'Left', right: 'Right',
} as const;

/**
 * The fields accept either decimal separator, with no thousands separators. Japanese input can give full-width
 * digits.
 */
function inches(value: number | string, unit: PageUnit): number {
  if (typeof value === 'number') {
    return value;
  }
  const text = value.normalize('NFKC').trim().replace(',', '.');
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) {
    return NaN;
  }
  return Number(text) / (unit === 'mm' ? MM_PER_INCH : 1);
}

/** Read the draft in document units, leaving incomplete fields invalid. */
export function measurements(draft: PageDraft, unit: PageUnit): Measurements {
  return {
    width: inches(draft.width, unit), height: inches(draft.height, unit),
    top: inches(draft.top, unit), bottom: inches(draft.bottom, unit),
    left: inches(draft.left, unit), right: inches(draft.right, unit),
  };
}

/** Preserve the exact value on a unit change and leave invalid text available to correct. */
export function convertDraft(draft: PageDraft, unit: PageUnit): PageDraft {
  const result: PageDraft = {...draft};
  for (const key of Object.keys(LABELS) as Field[]) {
    const value = inches(draft[key], unit);
    if (Number.isFinite(value)) {
      result[key] = value;
    }
  }
  return result;
}

/** Display at most two fractional digits. Round a suggested maximum down to a usable value. */
export function dimension(value: number, unit: PageUnit, maximum = false): string {
  const shown = unit === 'mm' ? value * MM_PER_INCH : value;
  return String(maximum ? Math.floor((shown + ROUNDING) * 100) / 100 : Number(shown.toFixed(2)));
}

/** Report the first invalid side. When two margins conflict, name the one the reader changed. */
export function findProblem(page: Measurements, unit: PageUnit, edited?: Field): Problem | null {
  for (const field of Object.keys(LABELS) as Field[]) {
    const size = field === 'width' || field === 'height';
    if (!size && !Number.isFinite(page[field])) {
      return {field, message: `Enter 0 or more for the ${field} margin.`};
    }
    if (size && (!Number.isFinite(page[field]) || page[field] + ROUNDING < MIN_TEXT || page[field] > MAX_SIDE)) {
      const limits = `${dimension(MIN_TEXT, unit)} to ${dimension(MAX_SIDE, unit)} ${unit}`;
      return {field, message: `Use ${limits} for ${field}.`};
    }
  }

  /** A margin can use the space left by its opposite and the minimum text area. */
  function checkPair(side: number, first: keyof Margins, second: keyof Margins): Problem | null {
    if (page[first] + page[second] + MIN_TEXT <= side + ROUNDING) {
      return null;
    }
    const changeSecond = page[first] + MIN_TEXT <= side + ROUNDING &&
        (edited === second || page[second] + MIN_TEXT > side + ROUNDING);
    const field = changeSecond ? second : first;
    const limit = Math.max(0, side - MIN_TEXT - page[changeSecond ? first : second]);
    return {field, message: `Use ${dimension(limit, unit, true)} ${unit} or less for the ${field} margin.`};
  }

  return checkPair(page.height, 'top', 'bottom') ?? checkPair(page.width, 'left', 'right');
}
