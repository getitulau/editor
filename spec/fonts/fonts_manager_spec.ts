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

      expect(manager.getFontFromVariationDescription('Liberation Sans:i7').getCssFontString('16px'))
          .toBe('italic 700 16px \'Liberation Sans\', \'Adobe NotDef\'');
      expect(manager.getFontFromVariationDescription('Liberation Sans:n7:extra').getCssFontString('16px'))
          .toBe('normal 400 16px \'Liberation Sans\', \'Adobe NotDef\'');
    });

    it('should read a family named as a property every object has as that family', () => {
      const manager = new FontsManager();

      for (const name of ['constructor', 'toString', 'hasOwnProperty', '__proto__']) {
        expect(manager.getFontFromVariationDescription(name).getCssFontString('16px'), name)
            .toBe(`normal 400 16px '${name}', 'Adobe NotDef'`);
      }
    });
  });
});
