// SPDX-License-Identifier: Apache-2.0
// Copyright (c) 2010-2017 Adobe Systems Incorporated, Google Incorporated (Web Font Loader).
// Changed for the Itulau editor by Dmytro Antonenko.

/**
 * @fileoverview A single typeface: a family name with a style and weight, written as a font variation description
 * such as 'n4' (see https://github.com/typekit/fvd), and the CSS forms of both. Create one with
 * new Font('Liberation Sans', 'i7').
 */
import {FontDetails} from './font_details.ts';
import {NOT_DEF_FONT} from '../base.js';

/**
 * A single font or typeface: the family name and the variation, that is the style and weight. A collection of Font
 * instances can represent a font family.
 */
export class Font {
  /**
   * @param {string} name The font family name
   * @param {string=} opt_variation A font variation description, 'n4' by default
   */
  constructor(name, opt_variation) {
    this.name_ = name;
    this.weight_ = 4;
    this.style_ = 'n';

    const variation = opt_variation || 'n4',
        match = variation.match(/^([nio])([1-9])$/i);

    if (match) {
      this.style_ = match[1];
      this.weight_ = parseInt(match[2], 10);
    }

    /**
     * The family name quoted for CSS, built on first use.
     * @type {string|undefined}
     */
    this.cssName_;
  }

  /**
   * @return {string} The family name.
   */
  getName() {
    return this.name_;
  }

  /**
   * @return {string} The family name, with quotes where CSS needs them.
   */
  getCssName() {
    let cssName = this.cssName_;

    if (cssName == null) {
      cssName = this.cssName_ = this.quote_(this.name_);
    }

    return cssName;
  }

  /**
   * @return {string} The font as a CSS font shorthand, at a size of 300px.
   */
  toCssString() {
    return this.getCssStyle() + ' ' + this.getCssWeight() + ' 300px ' +
        this.getCssName();
  }

  /**
   * Quotes each comma-separated family name that contains a space or starts with a digit.
   * @private
   * @param {string} name
   * @return {string}
   */
  quote_(name) {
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

  /**
   * @return {string} CSS declarations for the style and weight.
   */
  getCssVariation() {
    return 'font-style:' + this.getCssStyle() + ';font-weight:' +
        this.getCssWeight() + ';';
  }

  /**
   * @return {string} The CSS font-weight, such as '400'.
   */
  getCssWeight() {
    return this.weight_ + '00';
  }

  /**
   * @return {string} The CSS font-style: normal, italic or oblique.
   */
  getCssStyle() {
    let style = 'normal';

    if (this.style_ === 'o') {
      style = 'oblique';
    } else if (this.style_ === 'i') {
      style = 'italic';
    }

    return style;
  }

  /**
   * Reads the style and weight from CSS font declarations.
   * @param {string} css
   * @return {string} The font variation description, such as 'i7'.
   */
  static parseCssVariation(css) {
    let weight = 4,
        style = 'n',
        m = null;

    if (css) {
      m = css.match(/(normal|oblique|italic)/i);

      if (m && m[1]) {
        style = m[1].substr(0, 1).toLowerCase();
      }

      m = css.match(/([1-9]00|normal|bold)/i);

      if (m && m[1]) {
        if (/bold/i.test(m[1])) {
          weight = 7;
        } else if (/[1-9]00/.test(m[1])) {
          weight = parseInt(m[1].substr(0, 1), 10);
        }
      }
    }
    return style + weight;
  }

  /**
   * @param {string} fontSize The CSS font-size, such as '14px'
   * @return {string} The font as a CSS font shorthand, falling back to NOT_DEF_FONT, which draws a box for every
   *    glyph the font lacks.
   */
  getCssFontString(fontSize) {
    return this.getCssStyle() + ' ' + this.getCssWeight() + ' ' + fontSize +
        ' ' + this.getCssName() + ', ' + NOT_DEF_FONT;
  }

  /**
   * @param {number|string} fontSize Font size in points, such as 14 or '14'
   * @return {!FontDetails} The details of this font at that size.
   */
  getFontDetails(fontSize) {
    return new FontDetails(
        this.getName(), fontSize, this.getCssStyle(), this.getCssWeight());
  }
}
