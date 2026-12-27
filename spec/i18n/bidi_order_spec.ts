// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Checks paragraph levels, soft breaks and the visual order of nested directional runs.
 */
import {lineLevels, paragraphLevels, runStarts, visualOrder} from '../../src/i18n/bidi/order.ts';
import {stringToCodePoints} from '../../src/i18n/uchar.ts';
import {ParagraphDirection} from '../../src/typedefs.ts';

describe('Bidirectional order', () => {
  it('skips the resolver for ordinary left-to-right text, including non-Latin letters and emoji', () => {
    const text = 'Kyiv Київ 京都 123 🙂';
    expect(paragraphLevels(text, stringToCodePoints(text))).toBeNull();
  });

  it('resolves neutral punctuation and resets a wrapped Latin space at the RTL paragraph level', () => {
    const text = 'abc def!';
    const points = stringToCodePoints(text);
    const levels = paragraphLevels(text, points, ParagraphDirection.RTL)!;
    expect(levels).toEqual(Uint8Array.of(2, 2, 2, 2, 2, 2, 2, 1));
    expect(lineLevels(levels, 0, 4, points.slice(0, 4), ParagraphDirection.RTL)).toEqual(Uint8Array.of(2, 2, 2, 1));
    expect(levels[3]).toBe(2);
  });

  it('assigns a single level to a supplementary right-to-left letter', () => {
    const text = '\u{10900}אב Z';
    expect(paragraphLevels(text, stringToCodePoints(text))).toEqual(Uint8Array.of(1, 1, 1, 0, 0));
  });

  it('keeps the number inside the Hebrew phrase in reading order and resets only the soft break', () => {
    const text = 'a אב 12 גד z';
    const points = stringToCodePoints(text);
    const levels = paragraphLevels(text, points)!;
    expect(lineLevels(levels, 2, 5, points.slice(2, 5))).toEqual(Uint8Array.of(1, 1, 0));
    expect(levels[4]).toBe(1);
    const starts = runStarts(levels);
    expect(starts).toEqual([0, 2, 5, 7, 10]);
    expect(visualOrder(starts.map(start => levels[start]))).toEqual([0, 3, 2, 1, 4]);
  });

  it('resumes the surrounding Hebrew run on both sides of adjacent Latin isolates', () => {
    const text = 'א\u2066x\u2069ב\u2066y\u2069ג';
    const levels = paragraphLevels(text, stringToCodePoints(text));
    expect(levels).toEqual(Uint8Array.of(1, 1, 2, 1, 1, 1, 2, 1, 1));
  });
});
