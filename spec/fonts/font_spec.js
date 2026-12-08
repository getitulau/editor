// SPDX-License-Identifier: Apache-2.0
// Copyright (c) 2010-2017 Adobe Systems Incorporated, Google Incorporated (Web Font Loader).
// Changed for the Itulau editor by Dmytro Antonenko.

/**
 * @fileoverview Unit tests for src/fonts/font.ts.
 */
import {Font} from '../../src/fonts/font.ts';


describe('Font', () => {
  describe('#quote', () => {
    let quote = function (font) {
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

    it('should not quote when there is no space', () => {
      expect(quote('MyFamily')).toEqual('MyFamily');
    });

    it('should remove quotes when they are unnecessary', () => {
      expect(quote('"MyFamily"')).toEqual('MyFamily');
    });

    it('should not quote multiple names when there is no space', () => {
      expect(quote(`'family-1', 'family-2'`)).toEqual('family-1,family-2');
    });
  });

  describe('#toCssString', () => {
    function toCssString(fvd) {
      return new Font('My Family', fvd).toCssString();
    }

    it('should expand font styles correctly', () => {
      expect(toCssString('n4')).toEqual(`normal 400 300px 'My Family'`);
      expect(toCssString('i4')).toEqual(`italic 400 300px 'My Family'`);
      expect(toCssString('o4')).toEqual(`oblique 400 300px 'My Family'`);
    });

    it('should expand weights correctly', () => {
      for (let i = 1; i < 10; i += 1) {
        expect(toCssString('n' + i)).toEqual(`normal ` + (i * 100) + ` 300px 'My Family'`);
      }
    });
  });

  describe('#getCssVariation', () => {
    function toCss(fvd) {
      return new Font('My Family', fvd).getCssVariation();
    }

    it('should expand font-style', () => {
      expect(toCss('n4')).toEqual('font-style:normal;font-weight:400;');
      expect(toCss('i4')).toEqual('font-style:italic;font-weight:400;');
      expect(toCss('o4')).toEqual('font-style:oblique;font-weight:400;');
    });

    it('should expand weights correctly', () => {
      for (let i = 1; i < 10; i += 1) {
        expect(toCss('n' + i)).toEqual('font-style:normal;font-weight:' + (i * 100) + ';');
      }
    });

    it('should not expand incorrect input', () => {
      expect(toCss('')).toEqual('font-style:normal;font-weight:400;');
      expect(toCss('n')).toEqual('font-style:normal;font-weight:400;');
      expect(toCss('1')).toEqual('font-style:normal;font-weight:400;');
      expect(toCss('n1x')).toEqual('font-style:normal;font-weight:400;');
    });
  });
});
