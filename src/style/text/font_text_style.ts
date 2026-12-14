// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The font text style: family, style, weight and size. Configuration: {'variation': fvd, 'size': pt},
 * where fvd is a font variation description such as 'Liberation Sans:n4' (see https://github.com/typekit/fvd) and the
 * size is in points. Creating it sets up the FontsManager with the fonts to load.
 */
import {BaseTextStyle} from './base_text_style.ts';
import {FontsManager} from '../../fonts/fonts_manager.ts';
import {NOT_DEF_FONT} from '../../base.ts';
import {clone, isEmpty} from '../../utils/object.ts';
import type {Content} from '../../content/content.js';
import type {FontDetails} from '../../fonts/font_details.ts';
import type {FontsMap} from '../../fonts/fonts_manager.ts';
import type {FontStyleModel, StyleModelBase} from '../../typedefs.ts';

type FontConfiguration = Omit<FontStyleModel, 'offsets'>;

/** A font on a run also carries its offsets. An empty paragraph's default font has none. */
type InlineFont = FontConfiguration & Partial<StyleModelBase>;

export class FontTextStyle extends BaseTextStyle {
  private readonly fontsManager: FontsManager;

  /**
   * @param defaultFontsConfiguration Fonts to load, as in env['fonts']
   */
  constructor(defaultFontsConfiguration: FontsMap) {
    super();

    FontsManager.initialize(defaultFontsConfiguration);
    this.fontsManager = FontsManager.getInstance();
  }

  /**
   * @param configuration {'variation': fvd, 'size': pt}
   * @return The font family, falling back to the font that marks missing glyphs, and the size in pixels,
   *     weight and style.
   */
  override getStylesMap(configuration: FontConfiguration): Record<string, string> {
    const fvd = configuration['variation'];
    const font = this.fontsManager.getFontFromVariationDescription(fvd);

    return {
      'font-family': font.getCssName() + ', ' + NOT_DEF_FONT,
      'font-size': this.fontsManager.convertPtToPx(configuration['size']) + 'px',
      'font-weight': font.getCssWeight(),
      'font-style': font.getCssStyle()
    };
  }

  /**
   * @return Liberation Sans, regular, 10 points.
   */
  override getDefaultConfiguration(): FontConfiguration {
    return {
      'variation': 'Liberation Sans:n4',
      'size': 10
    };
  }

  /**
   * Changes only the font details the command sets, keeping the range's others.
   * @param configuration Configuration being applied
   * @param currentInlineStyle The font of the range now
   * @param content The range's Content, read-only
   * @param details The font details to apply. Null values keep the range's existing details.
   * @return The range's font with the new details.
   */
  override preProcessStyle(configuration: Record<string, unknown>, currentInlineStyle: InlineFont,
      content: Content, details: FontDetails): FontConfiguration {
    let newConfiguration: InlineFont;

    // A range without a font of its own starts from the default font.
    if (isEmpty(currentInlineStyle)) {
      newConfiguration = this.getDefaultConfiguration();
    } else {
      newConfiguration = clone(currentInlineStyle);
      delete newConfiguration.offsets;
    }

    const font = this.fontsManager.getFontFromVariationDescription(newConfiguration.variation);
    newConfiguration.variation = font.toVariationDescription(details);

    if (details.fontSize != null) {
      newConfiguration.size = details.fontSize;
    }

    return newConfiguration;
  }
}
