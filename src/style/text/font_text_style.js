// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The font text style: family, style, weight and size. Configuration: {'variation': fvd, 'size': pt},
 * where fvd is a font variation description such as 'Liberation Sans:n4' (see https://github.com/typekit/fvd) and the
 * size is in points. Creating it sets up the FontsManager with the fonts to load.
 */
import {BaseTextStyle} from './base_text_style.ts';
import {FontsManager} from '../../fonts/fonts_manager.js';
import {NOT_DEF_FONT} from '../../base.js';
import {clone, isEmpty} from '../../utils/object.ts';
/** @import {FontDetails} from '../../fonts/font_details.ts' */
/** @import {FontStyleModel} from '../../typedefs.ts' */

/**
 * @extends {BaseTextStyle}
 */
export class FontTextStyle extends BaseTextStyle {
  /**
   * @param {!Object<string, !Object<string, !Array<string>>>} defaultFontsConfiguration Fonts to load, as in
   *    env['fonts']
   */
  constructor(defaultFontsConfiguration) {
    super();

    FontsManager.initialize(defaultFontsConfiguration);

    /**
     * @const {!FontsManager}
     */
    this.fontsManager_ = FontsManager.getInstance();
  }

  /**
   * @param {!Object} configuration {'variation': fvd, 'size': pt}
   * @return {!Object<string, string>} The font family, falling back to the font that marks missing glyphs, and the
   *    size in pixels, weight and style.
   * @override
   */
  getStylesMap(configuration) {
    const fvd = configuration['variation'];
    const font = this.fontsManager_.getFontFromVariationDescription(fvd);

    return {
      'font-family': font.getCssName() + ', ' + NOT_DEF_FONT,
      'font-size': this.fontsManager_.convertPtToPx(configuration['size']) + 'px',
      'font-weight': font.getCssWeight(),
      'font-style': font.getCssStyle()
    };
  }

  /**
   * @return {!Object} Liberation Sans, regular, 10 points.
   * @override
   */
  getDefaultConfiguration() {
    return {
      'variation': 'Liberation Sans:n4',
      'size': 10
    };
  }

  /**
   * Changes only the font details the command sets, keeping the range's others.
   * @param {!Object<string, !*>} configuration Configuration being applied
   * @param {!Object<string, !*>} currentInlineStyle The font of the range now
   * @param {!Object} content The range's Content, read-only
   * @param {!Object=} opt_data The FontDetails to apply; details left null keep the range's
   * @return {?Object<string, !Object>} The range's font with the new details.
   * @override
   */
  preProcessStyle(configuration, currentInlineStyle, content, opt_data) {
    const selectedFontDetails = /** @type {!FontDetails} */(opt_data);
    /** @type {!FontStyleModel} */
    let newConfiguration;

    // A range without a font of its own starts from the default font.
    if (isEmpty(currentInlineStyle)) {
      newConfiguration = /** @type {!FontStyleModel} */(this.getDefaultConfiguration());
    } else {
      newConfiguration = /** @type {!FontStyleModel} */(clone(currentInlineStyle));
      delete newConfiguration.offsets;
    }

    const variation = newConfiguration.variation;
    const fvdGroups = variation.split(':');
    const fontName = selectedFontDetails.fontName || fvdGroups[0];
    const fontStyle = selectedFontDetails.fontStyle != null ? selectedFontDetails.fontStyle[0] : fvdGroups[1][0];
    const fontWeight = selectedFontDetails.fontWeight != null ? selectedFontDetails.fontWeight[0] : fvdGroups[1][1];
    newConfiguration.variation = fontName + ':' + fontStyle + fontWeight;

    if (selectedFontDetails.fontSize != null) {
      newConfiguration.size = Number(selectedFontDetails.fontSize);
    }

    return newConfiguration;
  }
}
