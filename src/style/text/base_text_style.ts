// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Base class of text styles, such as font, color and underline. A subclass turns its configuration into
 * CSS properties for the spans of styled text. The other hooks are optional. Register an instance in
 * env['textStyles'] under its TextStyle name.
 */

export abstract class BaseTextStyle {
  /**
   * @param configuration The style's configuration for a range of text
   * @param forDisplay Whether to resolve a missing font for the screen. Copied HTML keeps the requested family.
   * @return CSS properties for the range's spans, by property name.
   */
  abstract getStylesMap(configuration: Record<string, unknown>, forDisplay?: boolean): Record<string, string>;

  /**
   * @return The configuration the style has when text doesn't set it.
   */
  abstract getDefaultConfiguration(): Record<string, unknown>;

  /**
   * Optional. Adjusts the configuration being applied to each styled range of the selection, so that a style can
   * change part of a range's configuration instead of replacing it, as the font does for its size alone.
   * @param configuration Configuration being applied
   * @param currentInlineStyle The style's configuration for the range now
   * @param content The range's Content, read-only: changes to it are lost
   * @param data Data given with the command that applies the style
   * @return Configuration for the range, or null to remove the style from it.
   */
  preProcessStyle(configuration: Record<string, unknown>, currentInlineStyle: Record<string, unknown>,
      content: object, data?: object): Record<string, unknown> | null | undefined {
    return undefined;
  }

  /**
   * Optional. Finds what several configurations of the style have in common, as for a style that can mean both
   * underline and overline. The configurations cover their ranges without gaps.
   * @param configurations Configurations to compare
   * @return The common configuration.
   */
  getCommonStylesConfiguration(configurations: Array<Record<string, unknown>>): Record<string, unknown> | undefined {
    return undefined;
  }

  /**
   * Optional. HTML to wrap around the styled text.
   * @param configuration The style's configuration
   */
  getHtmlWrap(configuration: Record<string, unknown>): {openTag: string, closeTag: string} | undefined {
    return undefined;
  }

  /** A factor applied to the width of the shaped run when the style changes the text size. */
  getFontScale(): number | undefined {
    return undefined;
  }
}
