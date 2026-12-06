// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/style/text/background_color_text_style.ts.
 */
import {BackgroundColorTextStyle} from '../../../src/style/text/background_color_text_style.ts';
import {BaseTextStyle} from '../../../src/style/text/base_text_style.ts';


describe('BackgroundColorTextStyle', () => {
  it('should create instance, return text style and default configuration',
      () => {
    let backgroundColorTextStyle = new BackgroundColorTextStyle();
    let testConfig = {color: '#CCCFFF'};
    let expectedTextStylesResult = {
      'background-color': '#CCCFFF'
    };
    let defaultConfiguration = {color: 'currentcolor'};

    expect(backgroundColorTextStyle).toEqual(expect.any(BackgroundColorTextStyle));
    expect(backgroundColorTextStyle).toEqual(expect.any(BaseTextStyle));
    expect(backgroundColorTextStyle.getStylesMap(testConfig)).toEqual(expectedTextStylesResult);
    expect(backgroundColorTextStyle.getDefaultConfiguration()).toEqual(defaultConfiguration);
  });
});
