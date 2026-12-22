// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/i18n/uchar.ts.
 */
import {
  clearVariationSelectors,
  getCharsCount,
  stringToCodePoints,
} from '../../src/i18n/uchar.ts';

describe('uChar', () => {
  let text = '𐐀Lorem 𝌆i psum dolor𝌆sitamet.';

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
