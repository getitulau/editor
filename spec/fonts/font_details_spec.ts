// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/fonts/font_details.ts.
 */
import {FontDetails} from '../../src/fonts/font_details.ts';

describe('FontDetails', () => {
  it('should keep a size given as a number or a string as a number', () => {
    expect(new FontDetails(null, 14).fontSize).toBe(14);
    expect(new FontDetails(null, '14').fontSize).toBe(14);
    expect(new FontDetails(null, '14.5').fontSize).toBe(14.5);
  });

  it('should leave a size that isn\'t a positive number unset', () => {
    for (const size of [undefined, null, 0, '0', '', 'abc', -2, '-2', Infinity]) {
      expect(new FontDetails(null, size).fontSize).toBeNull();
    }
  });

  it('should keep only the styles normal, italic and oblique', () => {
    for (const style of ['normal', 'italic', 'oblique']) {
      expect(new FontDetails(null, null, style).fontStyle).toBe(style);
    }
    for (const style of [undefined, null, '', 'i', 'bold', 'italics', 'Italic']) {
      expect(new FontDetails(null, null, style).fontStyle, String(style)).toBeNull();
    }
  });

  it('should keep only the weights from 100 to 900 in hundreds', () => {
    for (let weight = 100; weight <= 900; weight += 100) {
      expect(new FontDetails(null, null, null, String(weight)).fontWeight).toBe(String(weight));
    }
    for (const weight of [undefined, null, '', '0', '7', '70', '750', '1000', 'bold', 'normal']) {
      expect(new FontDetails(null, null, null, weight).fontWeight, String(weight)).toBeNull();
    }
  });
});
