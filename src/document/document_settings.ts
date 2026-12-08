// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Document settings: the layout type, paper size and page
 * margins of a document, with the page and text area sizes they give. Create
 * DocumentSettings from the settings model; the settings of the document being
 * edited are available through getActiveDocumentSettings().
 */
import {DocumentType} from './document_type.ts';
import {PaperSize, resolvePaperSizeName} from './paper_size.ts';
import type {DocumentSettingsModel, PageMarginsModel} from '../typedefs.ts';
import type {PaperSizeModel} from './paper_size.ts';

/**
 * CSS pixels per inch.
 */
const PIXELS_PER_INCH = 96;

/**
 * Space between pages on the screen, in pixels.
 */
export const PAGE_GAP_PX = 16;

/**
 * Margins of pages whose document sets none, in inches.
 */
const DEFAULT_MARGINS: Required<PageMarginsModel> = {top: 1, right: 1, bottom: 1, left: 1};

/**
 * Settings of a document, with defaults for what the model leaves out:
 * pageless, Letter paper and 1 inch margins. A paper size not in PaperSize
 * gives Letter too.
 */
export class DocumentSettings {
  private readonly type: DocumentType;

  /** Name of the paper size. */
  private readonly paperSizeName: string;

  private readonly pageSize: PaperSizeModel;

  /** Page margins, in inches. */
  private readonly margins: Required<PageMarginsModel>;

  /**
   * @param model Document settings model.
   */
  constructor(model?: DocumentSettingsModel) {
    this.type = model?.type ?? DocumentType.PAGELESS;
    this.paperSizeName = resolvePaperSizeName(model?.paperSize);
    this.pageSize = PaperSize[this.paperSizeName];
    this.margins = {...DEFAULT_MARGINS, ...model?.margins};
  }

  /**
   * @return Layout type of the document.
   */
  getDocumentType(): DocumentType {
    return this.type;
  }

  /**
   * @return Page width, in inches.
   */
  getPageWidthInch(): number {
    return this.pageSize.width;
  }

  /**
   * @return Page width, in CSS pixels.
   */
  getPageWidthPixel(): number {
    return this.pageSize.width * PIXELS_PER_INCH;
  }

  /**
   * @return Page width, in millimeters.
   */
  getPageWidthMm(): number {
    return this.pageSize.width * 25.4;
  }

  /**
   * @return Page height, in inches.
   */
  getPageHeightInch(): number {
    return this.pageSize.height;
  }

  /**
   * @return Page height, in CSS pixels.
   */
  getPageHeightPixel(): number {
    return this.pageSize.height * PIXELS_PER_INCH;
  }

  /**
   * @return Page height, in millimeters.
   */
  getPageHeightMm(): number {
    return this.pageSize.height * 25.4;
  }

  /**
   * @return Name of the paper size, a key of {@link PaperSize}.
   */
  getPaperSizeName(): string {
    return this.paperSizeName;
  }

  /**
   * @return Page margins, in inches.
   */
  getMargins(): Required<PageMarginsModel> {
    return {...this.margins};
  }

  /**
   * @return Page margins, in pixels.
   */
  getMarginsPixel(): Required<PageMarginsModel> {
    const margins = this.margins;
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
   * @return Width in pixels.
   */
  getContentWidthPixel(): number {
    if (this.type !== DocumentType.PAGES) {
      return this.getPageWidthPixel();
    }
    const margins = this.getMarginsPixel();
    return this.getPageWidthPixel() - margins.left - margins.right;
  }

  /**
   * @return Height of the text area of a page, in pixels.
   */
  getContentHeightPixel(): number {
    const margins = this.getMarginsPixel();
    return this.getPageHeightPixel() - margins.top - margins.bottom;
  }
}

/**
 * Settings of the document being edited. Top-level nodes take their width from
 * its page.
 */
let activeDocumentSettings: DocumentSettings | null = null;

/**
 * @return Settings of the document being edited.
 */
export function getActiveDocumentSettings(): DocumentSettings | null {
  return activeDocumentSettings;
}

/**
 * @param settings Settings of the document being edited.
 */
export function setActiveDocumentSettings(settings: DocumentSettings | null): void {
  activeDocumentSettings = settings;
}
