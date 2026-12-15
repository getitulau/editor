// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Word boundaries in a paragraph or list item. Use moveByWord for the keyboard
 * and wordRangeAt for a double click. Both work in code points across changes of text style.
 */
import {DIRECTIONS} from '../base.ts';
import {isEmojiSequence} from '../i18n/graphemes.ts';
import {getCharsCount} from '../i18n/uchar.ts';
import type {Content} from './content.js';

const segmenter = new Intl.Segmenter(undefined, {granularity: 'word'});

/** Move to the start of a word going back or its end going forward. An emoji is a stop of its own. */
export function moveByWord(content: Content, offset: number, direction: DIRECTIONS): number {
  const text = content.getText();
  const segments = segmenter.segment(text);
  const backward = direction === DIRECTIONS.BACKWARD;
  const from = content.getTextIndexForOffset(offset);
  let index = from;

  // At a boundary, look on the side the caret is moving into. Skip spaces and punctuation.
  while (true) {
    const part = segments.containing(backward ? index - 1 : index);
    if (!part) {
      return backward ? 0 : content.getLength();
    }
    index = backward ? part.index : part.index + part.segment.length;
    if (part.isWordLike || /\p{Extended_Pictographic}/u.test(part.segment) || isEmojiSequence(part.segment)) {
      break;
    }
  }

  // Segment indexes count UTF-16 units. Count code points only in the text crossed by this step.
  const boundary = backward ?
      offset - getCharsCount(text.slice(index, from)) :
      offset + getCharsCount(text.slice(from, index));
  return content.getGraphemeBoundary(boundary, direction);
}

/** A double click can select a separator too. Keep the whole grapheme at either edge. */
export function wordRangeAt(content: Content, offset: number): {start: number, end: number} | null {
  if (offset < 0 || offset >= content.getLength()) {
    return null;
  }
  const text = content.getText();
  const index = content.getTextIndexForOffset(offset);
  const part = segmenter.segment(text).containing(index);
  if (!part) {
    return null;
  }
  const start = offset - getCharsCount(text.slice(part.index, index));
  return {
    start: content.getGraphemeBoundary(start, DIRECTIONS.BACKWARD),
    end: content.getGraphemeBoundary(start + getCharsCount(part.segment)),
  };
}
