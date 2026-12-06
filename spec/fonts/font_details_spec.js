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
});
