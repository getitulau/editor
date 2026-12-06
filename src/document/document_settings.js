// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Document settings: the layout type, paper size and page
 * margins of a document, with the page and text area sizes they give. Create
 * DocumentSettings from the settings model; the settings of the document being
 * edited are available through getActiveDocumentSettings().
 */
import {DocumentType} from './document_type.ts';
import {PaperSize} from './paper_size.ts';
/** @import {DocumentSettingsModel, PageMarginsModel} from '../typedefs.ts' */
/** @import {PaperSizeModel} from './paper_size.ts' */

/**
 * CSS pixels per inch.
 * @const {number}
 */
const PIXELS_PER_INCH = 96;

/**
 * Space between pages on the screen, in pixels.
 * @const {number}
 */
export const PAGE_GAP_PX = 16;

/**
 * Margins of pages whose document sets none, in inches.
 * @const {!PageMarginsModel}
 */
const DEFAULT_MARGINS = {top: 1, right: 1, bottom: 1, left: 1};

/**
 * Settings of a document, with defaults for what the model leaves out:
 * pageless, Letter paper and 1 inch margins.
 */
export class DocumentSettings {
  /**
   * @param {!DocumentSettingsModel=} model Document settings model.
   */
  constructor(model) {
    /**
     * @const {!DocumentType}
     * @private
     */
    this.type_ = model?.type ?? DocumentType.PAGELESS;

    /**
     * Name of the paper size.
     * @const {string}
     * @private
     */
    this.paperSizeName_ = model?.paperSize ?? 'Letter';

    /**
     * @const {!PaperSizeModel}
     * @private
     */
    this.pageSize_ = PaperSize[this.paperSizeName_];

    /**
     * Page margins, in inches.
     * @const {!PageMarginsModel}
     * @private
     */
    this.margins_ = {...DEFAULT_MARGINS, ...model?.margins};
  }

  /**
   * @return {!DocumentType} Layout type of the document.
   */
  getDocumentType() {
    return this.type_;
  }

  /**
   * @return {number} Page width, in inches.
   */
  getPageWidthInch() {
    return this.pageSize_.width;
  }

  /**
   * @return {number} Page width, in CSS pixels.
   */
  getPageWidthPixel() {
    return this.pageSize_.width * PIXELS_PER_INCH;
  }

  /**
   * @return {number} Page width, in millimeters.
   */
  getPageWidthMm() {
    return this.pageSize_.width * 25.4;
  }

  /**
   * @return {number} Page height, in inches.
   */
  getPageHeightInch() {
    return this.pageSize_.height;
  }

  /**
   * @return {number} Page height, in CSS pixels.
   */
  getPageHeightPixel() {
    return this.pageSize_.height * PIXELS_PER_INCH;
  }

  /**
   * @return {number} Page height, in millimeters.
   */
  getPageHeightMm() {
    return this.pageSize_.height * 25.4;
  }

  /**
   * @return {string} Name of the paper size, a key of {@link PaperSize}.
   */
  getPaperSizeName() {
    return this.paperSizeName_;
  }

  /**
   * @return {{top: number, right: number, bottom: number, left: number}} Page
   *     margins, in inches.
   */
  getMargins() {
    return {...this.margins_};
  }

  /**
   * @return {{top: number, right: number, bottom: number, left: number}} Page
   *     margins, in pixels.
   */
  getMarginsPixel() {
    const margins = this.margins_;
    return {
      top: margins.top * PIXELS_PER_INCH,
      right: margins.right * PIXELS_PER_INCH,
      bottom: margins.bottom * PIXELS_PER_INCH,
      left: margins.left * PIXELS_PER_INCH,
    };
  }

  /**
   * Gets the width top-level nodes set their lines in: the page width less the
   * side margins on pages, the whole page width without them.
   * @return {number} Width in pixels.
   */
  getContentWidthPixel() {
    if (this.type_ !== DocumentType.PAGES) {
      return this.getPageWidthPixel();
    }
    const margins = this.getMarginsPixel();
    return this.getPageWidthPixel() - margins.left - margins.right;
  }

  /**
   * @return {number} Height of the text area of a page, in pixels.
   */
  getContentHeightPixel() {
    const margins = this.getMarginsPixel();
    return this.getPageHeightPixel() - margins.top - margins.bottom;
  }
}

/**
 * Settings of the document being edited. Top-level nodes take their width from
 * its page.
 * @type {?DocumentSettings}
 */
let activeDocumentSettings = null;

/**
 * @return {?DocumentSettings} Settings of the document being edited.
 */
export function getActiveDocumentSettings() {
  return activeDocumentSettings;
}

/**
 * @param {?DocumentSettings} settings Settings of the document being edited.
 */
export function setActiveDocumentSettings(settings) {
  activeDocumentSettings = settings;
}
