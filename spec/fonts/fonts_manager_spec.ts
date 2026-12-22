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

      const italic = manager.getFontFromVariationDescription('Liberation Sans:i7');
      expect(italic.getCssName()).toBe("'Liberation Sans'");
      expect(italic.getCssStyle()).toBe('italic');
      expect(italic.getCssWeight()).toBe('700');

      const invalid = manager.getFontFromVariationDescription('Liberation Sans:n7:extra');
      expect(invalid.getCssName()).toBe("'Liberation Sans'");
      expect(invalid.getCssStyle()).toBe('normal');
      expect(invalid.getCssWeight()).toBe('400');
    });

    it('should read a family named as a property every object has as that family', () => {
      const manager = new FontsManager();

      for (const name of ['constructor', 'toString', 'hasOwnProperty', '__proto__']) {
        const font = manager.getFontFromVariationDescription(name);
        expect(font.getCssName()).toBe(`'${name}'`);
        expect(font.getCssStyle()).toBe('normal');
        expect(font.getCssWeight()).toBe('400');
      }
    });
  });
});
