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

    it('should not expand incorrect input', () => {
      expect(toCssString('')).toEqual(`normal 400 300px 'My Family'`);
      expect(toCssString('n')).toEqual(`normal 400 300px 'My Family'`);
      expect(toCssString('1')).toEqual(`normal 400 300px 'My Family'`);
      expect(toCssString('n1x')).toEqual(`normal 400 300px 'My Family'`);
    });

    it('should not expand a style letter in capitals', () => {
      expect(toCssString('I7')).toEqual(`normal 400 300px 'My Family'`);
      expect(toCssString('N7')).toEqual(`normal 400 300px 'My Family'`);
      expect(toCssString('O3')).toEqual(`normal 400 300px 'My Family'`);
    });
  });
});
