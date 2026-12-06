// SPDX-License-Identifier: Apache-2.0
// Copyright The Closure Library Authors.
// Changed for the Itulau editor by Dmytro Antonenko.

/**
 * @fileoverview Helpers for Unicode text in UTF-16 strings: the code point at an index, and character counts and
 * offsets that count a surrogate pair as one character.
 */

/**
 * Largest valid Unicode code point.
 * @const {number}
 */
const CODE_POINT_MAX_VALUE = 0x10ffff;

/**
 * Smallest code point outside the Basic Multilingual Plane.
 * @const {number}
 */
const SUPPLEMENTARY_CODE_POINT_MIN_VALUE = 0x10000;

/**
 * @param {number} code UTF-16 code unit.
 * @return {boolean} Whether the code unit is a lead (high) surrogate.
 */
const isLeadSurrogate = (code) => code >= 0xd800 && code <= 0xdbff;

/**
 * @param {number} code UTF-16 code unit.
 * @return {boolean} Whether the code unit is a trail (low) surrogate.
 */
const isTrailSurrogate = (code) => code >= 0xdc00 && code <= 0xdfff;

/**
 * Gets the code point at a UTF-16 index. When the index points at the second
 * half of a surrogate pair, returns the negated code point of the pair, so
 * callers that walk a string unit by unit can skip it.
 * @param {string} text Text string.
 * @param {number} index UTF-16 code unit index.
 * @return {number} The code point, negated for the trail half of a pair.
 */
export const getCodePointAround = (text, index) => {
  const charCode = text.charCodeAt(index);

  if (isLeadSurrogate(charCode) && index + 1 < text.length) {
    const trail = text.charCodeAt(index + 1);
    if (isTrailSurrogate(trail)) {
      return /** @type {number} */ (text.codePointAt(index));
    }
  } else if (isTrailSurrogate(charCode) && index > 0) {
    if (isLeadSurrogate(text.charCodeAt(index - 1))) {
      return -(/** @type {number} */ (text.codePointAt(index - 1)));
    }
  }

  return charCode;
};

/**
 * @param {string} char Character
 * @return {number} The code point of the first character.
 */
export const toCharCode = (char) => getCodePointAround(char, 0);

/**
 * @param {?number} code Code point
 * @return {?string} The character, or null if the code point is not valid.
 */
export const fromCharCode = (code) => {
  if (code == null || !(code >= 0 && code <= CODE_POINT_MAX_VALUE)) {
    return null;
  }
  return String.fromCodePoint(code);
};

/**
 * @param {number} codePoint Code point
 * @return {number} How many UTF-16 code units the code point takes: 2 outside the Basic Multilingual Plane, 1
 *     otherwise.
 */
export const charCount = (codePoint) =>
    codePoint >= SUPPLEMENTARY_CODE_POINT_MIN_VALUE && codePoint <= CODE_POINT_MAX_VALUE ? 2 : 1;

/**
 * Turns an offset in characters, counting a surrogate pair as one, into a UTF-16 index.
 * @param {string} text
 * @param {number} offset Offset in characters
 * @return {number} The UTF-16 index of the character at the offset, or the length of the text for an offset past
 *     its end.
 */
export const getTextIndexByOffset = (text, offset) => {
  let index = 0;
  let loopCharPoint;

  for (let i = 0, j = 0; j < offset && i < text.length; i++) {
    loopCharPoint = getCodePointAround(text, i);
    if (loopCharPoint > 0) {
      index += charCount(loopCharPoint);
      j++;
    }
  }

  return index;
};

/**
 * @param {string} text
 * @return {number} The number of characters, counting a surrogate pair as one.
 */
export const getCharsCount = (text) => {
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
 * @param {string} text
 * @return {string}
 */
export const clearVariationSelectors = (text) => text.replace(/[\uFE00-\uFE0F]/g, '');

/**
 * @param {string} text
 * @return {!Array<number>} The code points of the text's characters.
 */
export const stringToCodePoints = (text) => {
  const length = text.length;
  const codePoints = [];

  for (let i = 0, loopCode; i < length; i++) {
    loopCode = getCodePointAround(text, i);
    if (loopCode > 0) {
      codePoints.push(loopCode);
    }
  }

  return codePoints;
};
