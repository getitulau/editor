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

  describe('font variations', () => {
    it('reads each style from the first letter', () => {
      expect(new Font('My Family', 'n4').getCssStyle()).toBe('normal');
      expect(new Font('My Family', 'i4').getCssStyle()).toBe('italic');
      expect(new Font('My Family', 'o4').getCssStyle()).toBe('oblique');
    });

    it('expands the weight digit to a CSS weight', () => {
      for (let i = 1; i <= 9; i++) {
        expect(new Font('My Family', 'n' + i).getCssWeight()).toBe(String(i * 100));
      }
    });

    it('defaults to regular for an invalid variation', () => {
      for (const variation of ['', 'n', '1', 'n1x', 'I7', 'N7', 'O3']) {
        const font = new Font('My Family', variation);
        expect(font.getCssStyle(), variation).toBe('normal');
        expect(font.getCssWeight(), variation).toBe('400');
      }
    });
  });
});
