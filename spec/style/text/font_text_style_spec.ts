// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/style/text/font_text_style.ts.
 */
import {BaseTextStyle} from '../../../src/style/text/base_text_style.ts';
import {FontTextStyle} from '../../../src/style/text/font_text_style.ts';
import {NOT_DEF_FONT} from '../../../src/base.ts';

describe('FontTextStyle', () => {
  it('lists the fallback only once when it is the selected font', () => {
    const style = new FontTextStyle();
    const font = {variation: `${NOT_DEF_FONT}:n4`, size: 12};
    expect(style.getStylesMap(font, true)['font-family']).toBe(`'${NOT_DEF_FONT}'`);
  });

  it('should create instance, return text style and default configuration',
      () => {
    const fontTextStyle = new FontTextStyle();
    const testConfiguration = {
      variation: 'liberation sans:i4',
      size: '14'
    };
    const fontStylesResult = {
      'font-family': `'liberation sans', '${NOT_DEF_FONT}'`,
      'font-size': '18.666666666666668px',
      'font-weight': '400',
      'font-style': 'italic'
    };
    const expectedDefaultConfiguration = {
      'variation': 'Liberation Sans:n4',
      'size': 10
    };

    expect(fontTextStyle).toEqual(expect.any(FontTextStyle));
    expect(fontTextStyle).toEqual(expect.any(BaseTextStyle));
    expect(fontTextStyle.getStylesMap(testConfiguration, true)).toEqual(fontStylesResult);
    expect(fontTextStyle.getStylesMap(testConfiguration, false)).toEqual({
      ...fontStylesResult, 'font-family': "'liberation sans'",
    });
    expect(fontTextStyle.getDefaultConfiguration()).toEqual(expectedDefaultConfiguration);
  });
});
