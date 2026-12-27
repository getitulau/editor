// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Resolves direction in paragraph context and orders the runs of each wrapped line.
 */
import {TYPES} from './data.ts';
import {getBidiCharType, getEmbeddingLevels, TRAILING_TYPES} from './embedding_levels.ts';
import {ParagraphDirection} from '../../typedefs.ts';

const MIXED = TYPES.R | TYPES.AL | TYPES.AN | TYPES.RLE | TYPES.RLO | TYPES.LRE | TYPES.LRO |
    TYPES.LRI | TYPES.RLI | TYPES.FSI;

/** Only left-to-right paragraphs without right-to-left text, Arabic numbers or embeddings can skip resolution. */
export function paragraphLevels(text: string, points: readonly number[],
    direction: ParagraphDirection = ParagraphDirection.LTR): Uint8Array | null {
  if (!points.length || (direction === ParagraphDirection.LTR &&
      (!/[\u0590-\uffff]/.test(text) || !points.some(point => point >= 0x590 && (getBidiCharType(point) & MIXED))))) {
    return null;
  }
  return getEmbeddingLevels(points, direction).levels;
}

/** Resets whitespace and formatting codes at a soft break to the paragraph level (UAX #9, L1). */
export function lineLevels(levels: Uint8Array, start: number, end: number, points: readonly number[],
    direction: ParagraphDirection = ParagraphDirection.LTR): Uint8Array {
  const line = levels.slice(start, end);
  for (let i = line.length - 1; i >= 0 && (getBidiCharType(points[i]) & TRAILING_TYPES); i--) {
    line[i] = direction === ParagraphDirection.RTL ? 1 : 0;
  }
  return line;
}

/** Both styling and geometry split the line where the embedding level changes. */
export function runStarts(levels: Uint8Array | null): number[] {
  const starts = [0];
  if (levels) {
    for (let i = 1; i < levels.length; i++) {
      if (levels[i] !== levels[i - 1]) {
        starts.push(i);
      }
    }
  }
  return starts;
}

/** Returns logical run indices from left to right by reversing nested ranges inside out (UAX #9, L2). */
export function visualOrder(levels: readonly number[]): number[] {
  const order = levels.map((_, i) => i);
  let highest = 0;
  let lowestOdd = Infinity;
  for (const level of levels) {
    highest = Math.max(highest, level);
    if (level % 2) {
      lowestOdd = Math.min(lowestOdd, level);
    }
  }
  for (let level = highest; level >= lowestOdd; level--) {
    for (let i = 0; i < levels.length; i++) {
      if (levels[i] < level) {
        continue;
      }
      const start = i;
      while (i + 1 < levels.length && levels[i + 1] >= level) {
        i++;
      }
      for (let left = start, right = i; left < right; left++, right--) {
        [order[left], order[right]] = [order[right], order[left]];
      }
    }
  }
  return order;
}
