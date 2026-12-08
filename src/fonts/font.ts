// SPDX-License-Identifier: Apache-2.0
// Copyright (c) 2010-2017 Adobe Systems Incorporated, Google Incorporated (Web Font Loader).
// Changed for the Itulau editor by Dmytro Antonenko.

/**
 * @fileoverview A single typeface: a family name with a style and weight, written as a font variation description
 * such as 'n4' (see https://github.com/typekit/fvd), and the CSS forms of both. Create one with
 * new Font('Liberation Sans', 'i7').
 */
import {FontDetails} from './font_details.ts';
import {NOT_DEF_FONT} from '../base.ts';

/**
 * A single font or typeface: the family name and the variation, that is the style and weight. A collection of Font
 * instances can represent a font family.
 */
export class Font {
  private readonly name: string;

  private weight = 4;

  private style = 'n';

  /** The family name quoted for CSS, built on first use. */
  private cssName: string | undefined;

  /**
   * @param name The font family name
   * @param variation A font variation description: n, i or o in lowercase, then a weight from 1 to 9. Any other
   *    value, or none, gives 'n4'.
   */
  constructor(name: string, variation?: string) {
    this.name = name;

    const match = (variation || 'n4').match(/^([nio])([1-9])$/);

    if (match) {
      this.style = match[1];
      this.weight = parseInt(match[2], 10);
    }
  }

  /**
   * @return The family name.
   */
  getName(): string {
    return this.name;
  }

  /**
   * @return The family name, with quotes where CSS needs them.
   */
  getCssName(): string {
    let cssName = this.cssName;

    if (cssName == null) {
      cssName = this.cssName = this.quote(this.name);
    }

    return cssName;
  }

  /**
   * @return The font as a CSS font shorthand, at a size of 300px.
   */
  toCssString(): string {
    return this.getCssStyle() + ' ' + this.getCssWeight() + ' 300px ' +
        this.getCssName();
  }

  /**
   * @return The CSS font-weight, such as '400'.
   */
  getCssWeight(): string {
    return this.weight + '00';
  }

  /**
   * @return The CSS font-style: normal, italic or oblique.
   */
  getCssStyle(): string {
    let style = 'normal';

    if (this.style === 'o') {
      style = 'oblique';
    } else if (this.style === 'i') {
      style = 'italic';
    }

    return style;
  }

  /**
   * @param fontSize The CSS font-size, such as '14px'
   * @return The font as a CSS font shorthand, falling back to NOT_DEF_FONT, which draws a box for every
   *    glyph the font lacks.
   */
  getCssFontString(fontSize: string): string {
    return this.getCssStyle() + ' ' + this.getCssWeight() + ' ' + fontSize +
        ' ' + this.getCssName() + ', ' + NOT_DEF_FONT;
  }

  /**
   * @param fontSize Font size in points, such as 14 or '14'
   * @return The details of this font at that size.
   */
  getFontDetails(fontSize: number | string): FontDetails {
    return new FontDetails(
        this.getName(), fontSize, this.getCssStyle(), this.getCssWeight());
  }

  /**
   * @param details The family, style and weight to set; those left null keep this font's
   * @return The font variation description, such as 'Liberation Sans:i7', of this font with the details set.
   */
  toVariationDescription(details: FontDetails): string {
    const name = details.fontName || this.name;
    // A CSS style starts with its letter and a CSS weight with its digit: 'italic' is i, '700' is 7.
    const style = details.fontStyle != null ? details.fontStyle[0] : this.style;
    const weight = details.fontWeight != null ? details.fontWeight[0] : String(this.weight);
    return name + ':' + style + weight;
  }

  /**
   * Quotes each comma-separated family name that contains a space or starts with a digit.
   */
  private quote(name: string): string {
    const quoted = [];
    let split = name.split(/,\s*/);
    for (let i = 0; i < split.length; i++) {
      let part = split[i].replace(/['"]/g, '');
      if (part.indexOf(' ') == -1 && !(/^\d/.test(part))) {
        quoted.push(part);
      } else {
        quoted.push(`'${part}'`);
      }
    }
    return quoted.join(',');
  }
}
