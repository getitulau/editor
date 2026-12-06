// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Specs for the helpers in src/base.js: isTextNode,
 * isObjectEquals and measurePerformance.
 */
import {createElement} from '../src/utils/dom.js';
import {isTextNode, isObjectEquals, measurePerformance} from '../src/base.js';


describe('Test common helpers and utilities', () => {
  describe('isTextNode', () => {
    it('should differentiate text node and element', () => {
      let textNode = document.createTextNode('test');
      let elementNode = createElement('a');

      expect(isTextNode(textNode)).toBeTruthy();
      expect(isTextNode(elementNode)).toBeFalsy();
    });
  });

  describe('isObjectEquals', () => {
    it('should compare two POJOs, leaving out some fields', () => {
      let pojo1 = {
        field1: 'test text here',
        field2: 123456,
        field3: 'bla-bla-bla',
        field4: 'oho-ho-ho',
      };
      let pojo2 = {
        field1: 'test text here',
        field2: 123456,
        field3: 'oho-ho-ho',
        field4: 'bla-bla-bla',
      };
      let pojo3 = {
        field1: 'test text here',
        field2: 123456,
        field3: 'bla-bla-bla',
        field4: 'oho-ho-ho',
        field5: 'hello amigo!',
      };
      let fieldsToSkip = ['field3', 'field4'];

      expect(isObjectEquals(pojo1, pojo2)).toBeFalsy();
      expect(isObjectEquals(pojo1, pojo3)).toBeFalsy();

      // The fields to skip are left out of the comparison.
      expect(isObjectEquals(pojo1, pojo2, fieldsToSkip)).toBeTruthy();
    });
  });

  describe('measurePerformance', () => {
    it('should measure function performance', () => {
      const tmp = console.log;
      const regexp = /measurePerformance: [+-]?([0-9]+\.?[0-9]*|\.[0-9]+) ms/g;
      const fn = () => {
        for (let i = 0; i < 100000;) {
          i++;
        }
      };
      console.log = vi.fn();

      measurePerformance('measurePerformance', fn);
      expect(console.log.mock.lastCall[0]).toMatch(regexp);

      console.log = tmp;
    });

    it('should name the measure after what it measures', () => {
      const measure = vi.spyOn(performance, 'measure');
      vi.spyOn(console, 'log').mockImplementation(() => {});

      measurePerformance('Typing', () => {});

      expect(measure).toHaveBeenCalledTimes(1);
      expect(measure.mock.calls[0][0]).toEqual('Typing');
    });
  });
});
