// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Specs for src/content/char/tab_renderer.ts.
 */
import {Content} from '../../../src/content/content.js';
import {TabRenderer} from '../../../src/content/char/tab_renderer.ts';
import {convertStringToDom, expectFontSize} from '../../helpers.js';


describe('TabRenderer', () => {
  it('should replace tab character with specific markup', () => {
    const text = '1\t2';
    const content =
        new Content(text, {
          font: [{
            'variation': 'Liberation Sans:n4',
            'size': '14',
            'offsets': [{'start': 0, 'end': 3}]
          }]
        });
    const tabRenderer = new TabRenderer();
    const dom = convertStringToDom(content.toHtmlString());
    const spans = dom.querySelectorAll('span');

    expect(content.getText()).toEqual(text);
    expect(spans.length).toEqual(3);
    expect(tabRenderer.getCharCode()).toEqual(9);
    expect(spans[1].style.fontFamily.toLowerCase()).toContain('liberation sans');
    expect(spans[1].style.fontWeight).toEqual('400');
    expect(spans[1].style.fontStyle).toEqual('normal');
    expect(spans[1].innerHTML).toEqual(`1${tabRenderer.getHtmlString()}2`);
    expectFontSize(spans[1], 14);
  });

  it('should skip tabs in the end of the line', () => {
    const text = '  \t  \t';
    const content =
        new Content(text, {
          font: [{
            'variation': 'Liberation Sans:n4',
            'size': '14',
            'offsets': [{'start': 0, 'end': 1}]
          }]
        });
    const tabRenderer = new TabRenderer();
    const dom = convertStringToDom(content.toHtmlString());
    const spans = dom.querySelectorAll('span');

    expect(content.getText()).toEqual(text);
    expect(spans.length).toEqual(2);
    expect(tabRenderer.getCharCode()).toEqual(9);
    expect(spans[1].style.fontFamily.toLowerCase()).toContain('liberation sans');
    expect(spans[1].style.fontWeight).toEqual('400');
    expect(spans[1].style.fontStyle).toEqual('normal');
    expect(spans[1].innerHTML).toEqual(' ');
    expectFontSize(spans[1], 14);
  });
});
