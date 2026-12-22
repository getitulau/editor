// SPDX-License-Identifier: Apache-2.0
// Copyright The Closure Library Authors.
// Changed for the Itulau editor by Dmytro Antonenko.

/**
 * @fileoverview Read and count code points in UTF-16 text, treating each surrogate pair as one character.
 */

/** Largest valid Unicode code point. */
const CODE_POINT_MAX_VALUE = 0x10ffff;

/** Smallest code point outside the Basic Multilingual Plane. */
const SUPPLEMENTARY_CODE_POINT_MIN_VALUE = 0x10000;

/**
 * @param code UTF-16 code unit.
 * @return Whether the code unit is a lead (high) surrogate.
 */
const isLeadSurrogate = (code: number): boolean => code >= 0xd800 && code <= 0xdbff;

/**
 * @param code UTF-16 code unit.
 * @return Whether the code unit is a trail (low) surrogate.
 */
const isTrailSurrogate = (code: number): boolean => code >= 0xdc00 && code <= 0xdfff;

/**
 * Gets the code point at a UTF-16 index. When the index points at the second
 * half of a surrogate pair, returns the negated code point of the pair, so
 * callers that walk a string unit by unit can skip it.
 * @param text Text string.
 * @param index UTF-16 code unit index.
 * @return The code point, negated for the trail half of a pair.
 */
export const getCodePointAround = (text: string, index: number): number => {
  const charCode = text.charCodeAt(index);

  if (isLeadSurrogate(charCode) && index + 1 < text.length) {
    const trail = text.charCodeAt(index + 1);
    if (isTrailSurrogate(trail)) {
      return text.codePointAt(index) as number;
    }
  } else if (isTrailSurrogate(charCode) && index > 0) {
    if (isLeadSurrogate(text.charCodeAt(index - 1))) {
      return -(text.codePointAt(index - 1) as number);
    }
  }

  return charCode;
};

/**
 * @param codePoint Code point
 * @return How many UTF-16 code units the code point takes: 2 outside the Basic Multilingual Plane, 1 otherwise.
 */
export const charCount = (codePoint: number): number =>
    codePoint >= SUPPLEMENTARY_CODE_POINT_MIN_VALUE && codePoint <= CODE_POINT_MAX_VALUE ? 2 : 1;

/**
 * @return The number of characters, counting a surrogate pair as one.
 */
export const getCharsCount = (text: string): number => {
  const textLength = text.length;
  let count = 0;

  for (let i = 0; i < textLength; i++) {
    if (getCodePointAround(text, i) > 0) {
      count++;
    }
  }
  return count;
};

/**
 * Removes variation selectors (U+FE00 to U+FE0F), which would otherwise count as characters of their own.
 */
export const clearVariationSelectors = (text: string): string => text.replace(/[︀-️]/g, '');

/**
 * @return The code points of the text's characters.
 */
export const stringToCodePoints = (text: string): number[] => {
  const length = text.length;
  const codePoints: number[] = [];

  for (let i = 0, loopCode; i < length; i++) {
    loopCode = getCodePointAround(text, i);
    if (loopCode > 0) {
      codePoints.push(loopCode);
    }
  }

  return codePoints;
};
