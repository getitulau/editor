// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Specs for src/env.js: the text styles and character renderers
 * it registers by default.
 */
import {BackgroundColorTextStyle} from '../src/style/text/background_color_text_style.ts';
import {FontTextStyle} from '../src/style/text/font_text_style.js';
import {TabRenderer} from '../src/content/char/tab_renderer.js';
import {env} from '../src/env.js';


describe('env', () => {
  it('should have defined text styles', () => {
    let textStyles = env['textStyles'];

    expect(textStyles['font']).toEqual(expect.any(FontTextStyle));
    expect(textStyles['backgroundColor']).toEqual(expect.any(BackgroundColorTextStyle));
  });

  it('should have defined char renderers', () => {
    let charRenderers = env['char-renderers'];

    expect(charRenderers['9']).toEqual(expect.any(TabRenderer));
  });
});
