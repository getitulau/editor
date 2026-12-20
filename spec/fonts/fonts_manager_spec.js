// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Tests the font manager's interpretation of stored font variations.
 */
import {FontsManager} from '../../src/fonts/fonts_manager.ts';

describe('FontsManager', () => {
  describe('getFontFromVariationDescription', () => {
    it('should read the whole description after the first colon as the variation', () => {
      const manager = new FontsManager();

      expect(manager.getFontFromVariationDescription('Liberation Sans:i7').toCssString())
          .toBe('italic 700 300px \'Liberation Sans\'');
      expect(manager.getFontFromVariationDescription('Liberation Sans:n7:extra').toCssString())
          .toBe('normal 400 300px \'Liberation Sans\'');
    });

    it('should read a family named as a property every object has as that family', () => {
      const manager = new FontsManager();

      for (const name of ['constructor', 'toString', 'hasOwnProperty', '__proto__']) {
        expect(manager.getFontFromVariationDescription(name).toCssString(), name).toBe(`normal 400 300px ${name}`);
      }
    });
  });
});
