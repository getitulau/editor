// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Checks advances in CSS pixels after loading the document fonts. Compare equivalent spellings,
 * actual weights and the caret stops before and after a multi-code-point character.
 */
import {FontWidthCalculator} from '../../src/fonts/font_width_calculator.ts';

describe('FontWidthCalculator', () => {
  const calculator = FontWidthCalculator.getInstance();
  /** Measures text in CSS pixels for the given font and point size. */
  function measure(text: string, font = 'Liberation Sans:n4', size: number | string = 12) {
    return calculator.measure(text, font, size);
  }

  it('measures in CSS pixels for string and numeric point sizes', () => {
    const [size] = measure('D', 'Liberation Sans:i4', '12');
    expect(size).toEqual(calculator.getCharSizeByCharCode(68, 'Liberation Sans:i4', 12));
    expect(size.width).toBeCloseTo(11.5547, 3);
    expect(size.height).toBeCloseTo(18.3984, 3);
  });

  it('includes half the line gap on each side of the baseline', () => {
    // Liberation Sans has 1854 units above the baseline, 434 below and a gap of 67 in a 2048-unit em.
    const [size] = measure('D', 'Liberation Sans:n4', 18);
    expect(size.ascent).toBe((1854 + 67 / 2) * 24 / 2048);
    expect(size.height - size.ascent).toBe((434 + 67 / 2) * 24 / 2048);
  });

  it('allows room for a missing glyph above the baseline without shrinking the descent', () => {
    const [box, letter] = measure('🌞a', 'Liberation Mono:n4');
    expect(box.ascent).toBeCloseTo(14.08);
    expect(box.ascent).toBeGreaterThan(letter.ascent);
    expect(box.height - box.ascent).toBeCloseTo(letter.height - letter.ascent);
  });

  it('gives a decomposed Ukrainian letter the same width as the composed letter', () => {
    const [base, mark, next] = measure('і\u0308в');
    expect(base.width).toBe(measure('ї')[0].width);
    expect(mark.width).toBe(0);
    expect(next.width).toBe(measure('в')[0].width);
  });

  it('keeps both accents with the base without adding another advance', () => {
    const font = 'Roboto:n4';
    expect(measure('e\u0301\u0301', font).map((size) => size.width)).toEqual([measure('é', font)[0].width, 0, 0]);
  });

  it('shapes each script separately when Hebrew and Arabic alternate within one RTL run', () => {
    const parts = ['אב🙂 ', 'ـهَا ', 'שָׁלוֹם ', 'سلام'];
    const font = 'DejaVu Sans:n7';
    const expected = parts.flatMap(part => calculator.measure(part, font, 18, 1, true));
    expect(calculator.measure(parts.join(''), font, 18, 1, true)).toEqual(expected);
  });

  it.each(['لا', 'لأ', 'لإ', 'لآ'])('gives each letter of %s half of their single glyph', (pair) => {
    const font = 'DejaVu Sans Mono:n4';
    const [lam, alef] = calculator.measure(pair, font, 12, 1, true);
    expect(lam.width + alef.width).toBe(calculator.measure('ل', font, 12, 1, true)[0].width);
    expect(alef.width).toBe(lam.width);
    expect(alef.continuesLigature).toBe(true);
  });

  it('keeps separate advances for lam and alef with a non-joiner or a missing font glyph', () => {
    const font = 'DejaVu Sans:n4';
    const [lam, nonJoiner, alef] = calculator.measure('ل\u200cا', font, 12, 1, true);
    expect(lam).toEqual(calculator.measure('ل', font, 12, 1, true)[0]);
    expect(nonJoiner.width).toBe(0);
    expect(alef).toEqual(calculator.measure('ا', font, 12, 1, true)[0]);
    const boxes = calculator.measure('لا', 'Liberation Sans:n4', 12, 1, true);
    expect(boxes.map(size => size.width)).toEqual([16, 16]);
    expect(boxes[1].continuesLigature).toBeUndefined();
  });

  it('matches the nearest static face and the requested variable weight', () => {
    expect(measure('m', 'Liberation Sans:n5')).toEqual(measure('m', 'Liberation Sans:n4'));
    expect(measure('m', 'Liberation Sans:n6')).toEqual(measure('m', 'Liberation Sans:n7'));
    expect(measure('m', 'Roboto:n5')[0].width).not.toBe(measure('m', 'Roboto:n4')[0].width);
  });

  it('uses the fallback advance for a missing glyph without splitting its surrogate pair', () => {
    const [box, next] = measure('🌞a');
    expect(box.width).toBeCloseTo(16, 3);
    expect(next.width).toBe(measure('a')[0].width);
  });
});
