// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/style/text/font_text_style.js.
 */
import {BaseTextStyle} from '../../../src/style/text/base_text_style.ts';
import {FontTextStyle} from '../../../src/style/text/font_text_style.js';
import {NOT_DEF_FONT} from '../../../src/base.js';
import {env} from '../../../src/env.js';


describe('FontTextStyle', () => {
  it('should create instance, return text style and default configuration',
      () => {
    const fontTextStyle = new FontTextStyle(env['fonts']);
    const testConfiguration = {
      variation: 'liberation sans:i4',
      size: '14'
    };
    const fontStylesResult = {
      'font-family': "'liberation sans', " + NOT_DEF_FONT,
      'font-size': '18.666662000000002px',
      'font-weight': '400',
      'font-style': 'italic'
    };
    const expectedDefaultConfiguration = {
      'variation': 'Liberation Sans:n4',
      'size': 10
    };

    expect(fontTextStyle).toEqual(expect.any(FontTextStyle));
    expect(fontTextStyle).toEqual(expect.any(BaseTextStyle));
    expect(fontTextStyle.getStylesMap(testConfiguration)).toEqual(fontStylesResult);
    expect(fontTextStyle.getDefaultConfiguration()).toEqual(expectedDefaultConfiguration);
  });
});
