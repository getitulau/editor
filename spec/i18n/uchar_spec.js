// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/i18n/uchar.js.
 */
import {
  clearVariationSelectors,
  getCharsCount,
  getTextIndexByOffset,
  stringToCodePoints,
} from '../../src/i18n/uchar.js';

describe('uChar', () => {
  let text = '𐐀Lorem 𝌆i psum dolor𝌆sitamet.';

  it('should return char index in the given offset', () => {
    expect(getTextIndexByOffset(text, 1)).toEqual(2);
    expect(getTextIndexByOffset(text, 8)).toEqual(10);
  });

  it('gives the length of the text for an offset past its end', () => {
    expect(getTextIndexByOffset('a𐐀b', 3)).toBe(4);
    expect(getTextIndexByOffset('a𐐀b', 10)).toBe(4);
  });

  it('removes variation selectors wherever they are, and nothing else', () => {
    expect(clearVariationSelectors('I \u2764\uFE0F tea \u263A\uFE0E!')).toBe('I \u2764 tea \u263A!');
    expect(clearVariationSelectors('plain')).toBe('plain');
  });

  it('should return number of characters', () => {
    expect(getCharsCount(text)).toEqual(29);
  });

  it('should return code points array for string', () => {
    let codePoints = stringToCodePoints(text);
    let expectedResult = [66560, 76, 111, 114, 101, 109, 32, 119558, 105, 32,
      112, 115, 117, 109, 32, 100, 111, 108, 111, 114, 119558, 115, 105, 116,
      97, 109, 101, 116, 46];
    expect(codePoints).toEqual(expectedResult);
  });
});
