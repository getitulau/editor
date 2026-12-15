// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Word boundaries in a paragraph or list item. Use moveByWord for the keyboard
 * and wordRangeAt for a double click. Both work in code points across changes of text style.
 */
import {DIRECTIONS} from '../base.ts';
import {isEmojiSequence} from '../i18n/graphemes.ts';
import {getCharsCount, getCodePointAround} from '../i18n/uchar.ts';
import {platform} from '../utils/user_agent.ts';
import type {Content} from './content.js';

const segmenter = new Intl.Segmenter(undefined, {granularity: 'word'});

/**
 * Going back, stops at a word's start. Going forward, stops at the next word's start on Windows and at a word's
 * end elsewhere. An emoji is a stop of its own.
 */
export function moveByWord(content: Content, offset: number, direction: DIRECTIONS): number {
  const text = content.getText();
  const segments = segmenter.segment(text);
  const backward = direction === DIRECTIONS.BACKWARD;
  const from = content.getTextIndexForOffset(offset);
  let index = from;

  // At a boundary, look on the side the caret is moving into. Skip spaces and punctuation.
  while (true) {
    const part = segments.containing(segmentLookupIndex(text, backward ? index - 1 : index));
    if (!part) {
      return backward ? 0 : content.getLength();
    }
    // Firefox can mark the last Thai or Chinese word before a space as non-word text.
    const isWord = part.isWordLike || /[\p{Letter}\p{Extended_Pictographic}]/u.test(part.segment) ||
        isEmojiSequence(part.segment);
    const end = part.index + part.segment.length;
    const stop = backward || platform.isWindows ? part.index : end;
    // On Windows the current word can start at or behind the caret. Ctrl+Right must advance.
    if (isWord && (backward || stop > from)) {
      index = stop;
      break;
    }
    index = backward ? part.index : end;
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
  const part = segmenter.segment(text).containing(segmentLookupIndex(text, index));
  if (!part) {
    return null;
  }
  const start = offset - getCharsCount(text.slice(part.index, index));
  return {
    start: content.getGraphemeBoundary(start, DIRECTIONS.BACKWARD),
    end: content.getGraphemeBoundary(start + getCharsCount(part.segment)),
  };
}

/**
 * WebKit can include the preceding word when a lookup starts on the first half of a surrogate pair.
 * The second half belongs to the same code point and gives the correct segment.
 */
function segmentLookupIndex(text: string, index: number): number {
  return getCodePointAround(text, index) > 0xffff ? index + 1 : index;
}
