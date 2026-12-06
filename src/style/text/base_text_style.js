// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Base class of text styles, such as font, color and underline. A subclass turns its configuration into
 * CSS properties for the spans of styled text. The other hooks are optional: the engine calls one only when a subclass
 * overrides it. Register an instance in env['textStyles'] under its TextStyle name.
 */
import {CharSizeProvider} from '../../fonts/char_size_provider.js';

/** @abstract */
export class BaseTextStyle {
  /**
   * @param {!Object} configuration The style's configuration for a range of text
   * @return {!Object<string, string>} CSS properties for the range's spans, by property name.
   */
  getStylesMap(configuration) {}

  /**
   * @return {!Object} The configuration the style has when text doesn't set it.
   * @abstract
   */
  getDefaultConfiguration() {}

  /**
   * Optional. Adjusts the configuration being applied to each styled range of the selection, so that a style can
   * change part of a range's configuration instead of replacing it, as the font does for its size alone.
   * @param {!Object<string, !*>} configuration Configuration being applied
   * @param {!Object<string, !*>} currentInlineStyle The style's configuration for the range now
   * @param {!Object} content The range's Content, read-only: changes to it are lost
   * @param {!Object=} opt_data Data given with the command that applies the style
   * @return {?Object<string, !Object>} Configuration for the range, or null to remove the style from it.
   */
  preProcessStyle(configuration, currentInlineStyle, content, opt_data) {}

  /**
   * Optional. Finds what several configurations of the style have in common, as for a style that can mean both
   * underline and overline. The configurations cover their ranges without gaps.
   * @param {!Array<!Object<string, !Object|string|number>>} configurations Configurations to compare
   * @return {!Object<string, !Object|string|number>} The common configuration.
   */
  getCommonStylesConfiguration(configurations) {}

  /**
   * Optional. HTML to wrap around the styled text.
   * @param {!Object} configuration The style's configuration
   * @return {{
   *    openTag:string,
   *    closeTag:string
   * }}
   */
  getHtmlWrap(configuration) {}

  /**
   * Optional. Measures a character for a style that changes how wide text is set.
   * @param {number} code Code point of the character
   * @param {string} fontVariationDescription Font variation description, such as 'Liberation Sans:n4'
   * @param {string} fontSize Font size in points, such as '14'
   * @param {!CharSizeProvider} fontWidthCalculator
   * @return {number} Width in pixels.
   */
  getWidth(code, fontVariationDescription, fontSize, fontWidthCalculator) {}
}
