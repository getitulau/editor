// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Graphemes in the document's code-point coordinates. Use graphemeInteriors(text)
 * to find the offsets where a caret or line break would split a character.
 */
import {getCharsCount} from './uchar.ts';

const segmenter = new Intl.Segmenter(undefined, {granularity: 'grapheme'});
const NO_INTERIORS: ReadonlySet<number> = new Set();

/**
 * Only offsets inside a grapheme need an entry. A paragraph of single-code-point letters needs none.
 * The segmenter's indexes count UTF-16 units, so count the code points of each segment instead.
 */
export function graphemeInteriors(text: string): ReadonlySet<number> {
  // In Latin-1 only a carriage return followed by a line feed can form a pair.
  if (!/[^\x00-\xff]|\r\n/.test(text)) {
    return NO_INTERIORS;
  }

  let interiors: Set<number> | undefined;
  let start = 0;
  for (const {segment} of segmenter.segment(text)) {
    const end = start + getCharsCount(segment);
    for (let offset = start + 1; offset < end; offset++) {
      interiors ??= new Set();
      interiors.add(offset);
    }
    start = end;
  }
  return interiors ?? NO_INTERIORS;
}

/** Whether the grapheme ends in a flag, keycap, tag sequence, skin-tone modifier or joined emoji. */
export function isEmojiSequence(grapheme: string): boolean {
  return /(?:\p{Regional_Indicator}{2}|[#*0-9]\u20e3|\u{e007f})$/u.test(grapheme) ||
      /(?:\p{Emoji_Modifier_Base}\p{Emoji_Modifier}|\u200d\p{Extended_Pictographic})$/u.test(grapheme);
}
