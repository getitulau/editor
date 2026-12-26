// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Word boundaries for keyboard movement, double clicks and word counts.
 * Offsets count code points across changes of text style in a paragraph or list item.
 */
import {DIRECTIONS} from '../base.ts';
import {isEmojiSequence} from '../i18n/graphemes.ts';
import {getCharsCount, getCodePointAround} from '../i18n/uchar.ts';
import {platform} from '../utils/user_agent.ts';
import type {Content} from './content.ts';

interface WordRange {
  start: number;
  end: number;
}

const segmenter = new Intl.Segmenter(undefined, {granularity: 'word'});

/**
 * Going back, stops at a word's start. Going forward, stops at the next word's start on Windows and at a word's
 * end elsewhere. An emoji is a stop of its own.
 */
export function moveByWord(content: Content, offset: number, direction: DIRECTIONS): number {
  let word = nextWord(content, offset, direction);
  if (direction === DIRECTIONS.BACKWARD) {
    return word?.start ?? 0;
  }
  if (platform.isWindows) {
    if (word && word.start <= offset) {
      word = nextWord(content, word.end, direction);
    }
    return word?.start ?? content.getLength();
  }
  return word?.end ?? content.getLength();
}

/** Finds the first word or emoji on the requested side, including a word that straddles the offset. */
export function nextWord(content: Content, offset: number, direction: DIRECTIONS): WordRange | null {
  const text = content.getText();
  const segments = segmenter.segment(text);
  const backward = direction === DIRECTIONS.BACKWARD;
  const from = content.getTextIndexForOffset(offset);
  let index = from;

  // At a boundary, look on the side the caret is moving into. Skip spaces and punctuation.
  while (true) {
    const part = segments.containing(segmentLookupIndex(text, backward ? index - 1 : index));
    if (!part) {
      return null;
    }
    if (isWord(part) || /\p{Extended_Pictographic}/u.test(part.segment) || isEmojiSequence(part.segment)) {
      return segmentRange(content, part, offset, from);
    }
    index = backward ? part.index : part.index + part.segment.length;
  }
}

/** A double click can select a separator too. Keep the whole grapheme at either edge. */
export function wordRangeAt(content: Content, offset: number): WordRange | null {
  if (offset < 0 || offset >= content.getLength()) {
    return null;
  }
  const text = content.getText();
  const index = content.getTextIndexForOffset(offset);
  const part = segmenter.segment(text).containing(segmentLookupIndex(text, index));
  return part ? segmentRange(content, part, offset, index) : null;
}

/** Counts words and numbers. An emoji is a keyboard stop but does not add a word. */
export function countWords(text: string): number {
  // Document text omits U+FE0F, so a digit keycap is the digit followed by U+20E3.
  // Its digit can make it part of a number or join the words on either side.
  const words = text.replace(/\d\u20e3/g, ' ');
  let count = 0;
  for (const part of segmenter.segment(words)) {
    if (isWord(part)) {
      count++;
    }
  }
  return count;
}

/** Converts UTF-16 indexes near a known offset to code point offsets, keeping whole graphemes. */
function segmentRange(content: Content, part: Intl.SegmentData, offset: number, index: number): WordRange {
  const text = content.getText();
  const start = part.index < index ? offset - getCharsCount(text.slice(part.index, index)) :
      offset + getCharsCount(text.slice(index, part.index));
  return {
    start: content.getGraphemeBoundary(start, DIRECTIONS.BACKWARD),
    end: content.getGraphemeBoundary(start + getCharsCount(part.segment)),
  };
}

/** Classifies a segment by its visible text when it includes direction controls. */
function isWord(part: Intl.SegmentData): boolean {
  // Firefox can count a marked space as a word and skip a marked number.
  if (/\p{Bidi_Control}/u.test(part.segment)) {
    return /[\p{Letter}\p{Decimal_Number}]/u.test(part.segment);
  }
  // Firefox can mark the last Thai or Chinese word before a space as non-word text.
  return part.isWordLike || /\p{Letter}/u.test(part.segment);
}

/**
 * WebKit can include the preceding word when a lookup starts on the first half of a surrogate pair.
 * The second half belongs to the same code point and gives the correct segment.
 */
function segmentLookupIndex(text: string, index: number): number {
  return getCodePointAround(text, index) > 0xffff ? index + 1 : index;
}
