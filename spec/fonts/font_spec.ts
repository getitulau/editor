// SPDX-License-Identifier: Apache-2.0
// Copyright (c) 2010-2017 Adobe Systems Incorporated, Google Incorporated (Web Font Loader).
// Changed for the Itulau editor by Dmytro Antonenko.

/**
 * @fileoverview Unit tests for src/fonts/font.ts.
 */
import {Font} from '../../src/fonts/font.ts';

describe('Font', () => {
  describe('#quote', () => {
    let quote = function (font: string) {
      return new Font(font).getCssName();
    };

    it('should quote names with spaces', () => {
      expect(quote('My Family')).toEqual(`'My Family'`);
    });

    it('should quote names with spaces and double quotes', () => {
      expect(quote('"My Family"')).toEqual(`'My Family'`);
    });

    it('should quote names with spaces and single quotes', () => {
      expect(quote(`'My Family'`)).toEqual(`'My Family'`);
    });

    it('should quote multiple single quoted names separated with a comma', () => {
      expect(quote(`'family 1','family 2'`)).toEqual(`'family 1','family 2'`);
    });

    it('should quote multiple single quoted names separated with a comma and space', () => {
      expect(quote(`'family 1', 'family 2'`)).toEqual(`'family 1','family 2'`);
    });

    it('should quote family names starting with a number', () => {
      expect(quote('5test')).toEqual(`'5test'`);
    });

    it('quotes a name even when it is also a CSS keyword', () => {
      expect(quote('Math')).toEqual(`'Math'`);
    });

    it('quotes a name with punctuation', () => {
      expect(quote('Foo.Bar')).toEqual(`'Foo.Bar'`);
    });

    it('quotes each name in a list', () => {
      expect(quote(`'family-1', 'family-2'`)).toEqual(`'family-1','family-2'`);
    });
  });

  describe('#getCssFontString', () => {
    /** Expands a font variation into the CSS font shorthand at 16 px. */
    function getCssFontString(fvd: string) {
      return new Font('My Family', fvd).getCssFontString('16px');
    }

    it('should expand font styles correctly', () => {
      expect(getCssFontString('n4')).toEqual(`normal 400 16px 'My Family', 'Adobe NotDef'`);
      expect(getCssFontString('i4')).toEqual(`italic 400 16px 'My Family', 'Adobe NotDef'`);
      expect(getCssFontString('o4')).toEqual(`oblique 400 16px 'My Family', 'Adobe NotDef'`);
    });

    it('should expand weights correctly', () => {
      for (let i = 1; i < 10; i += 1) {
        expect(getCssFontString('n' + i)).toEqual(`normal ` + (i * 100) + ` 16px 'My Family', 'Adobe NotDef'`);
      }
    });

    it('should not expand incorrect input', () => {
      expect(getCssFontString('')).toEqual(`normal 400 16px 'My Family', 'Adobe NotDef'`);
      expect(getCssFontString('n')).toEqual(`normal 400 16px 'My Family', 'Adobe NotDef'`);
      expect(getCssFontString('1')).toEqual(`normal 400 16px 'My Family', 'Adobe NotDef'`);
      expect(getCssFontString('n1x')).toEqual(`normal 400 16px 'My Family', 'Adobe NotDef'`);
    });

    it('should not expand a style letter in capitals', () => {
      expect(getCssFontString('I7')).toEqual(`normal 400 16px 'My Family', 'Adobe NotDef'`);
      expect(getCssFontString('N7')).toEqual(`normal 400 16px 'My Family', 'Adobe NotDef'`);
      expect(getCssFontString('O3')).toEqual(`normal 400 16px 'My Family', 'Adobe NotDef'`);
    });
  });
});
