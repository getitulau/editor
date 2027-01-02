// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Document settings: the layout type, paper size and page
 * margins of a document, with the page and text area sizes they give. Create
 * DocumentSettings from the settings model; the settings of the document being
 * edited are available through getActiveDocumentSettings().
 */
import {DocumentType} from './document_type.ts';
import {DEFAULT_PAPER_SIZE, PaperSize} from './paper_size.ts';
import {deepEquals} from '../utils/object.ts';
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

/** The sheet and the selection have taken their new positions. */
export const PAGE_SETTINGS_CHANGED = 'pagesettingschanged';

/**
 * Margins of pages whose document sets none, in inches.
 */
const DEFAULT_MARGINS: Required<PageMarginsModel> = {top: 1, right: 1, bottom: 1, left: 1};

/** Limits in inches. The same settings must also fit when switching from flow to pages. */
export const MAX_SIDE = 22;
export const MIN_TEXT = 1;
/** Decimal margins that fit exactly can come out a hair too large in binary. */
export const ROUNDING = 1e-9;

/** A sheet must leave room for text on both axes. */
export function fitsPaper(size: PaperSizeModel, margins: Required<PageMarginsModel>): boolean {
  const {width, height} = size;
  const {top, right, bottom, left} = margins;
  return Number.isFinite(width) && Number.isFinite(height) && width <= MAX_SIDE && height <= MAX_SIDE &&
      [top, right, bottom, left].every(side => Number.isFinite(side) && side >= 0) &&
      left + right + MIN_TEXT <= width + ROUNDING && top + bottom + MIN_TEXT <= height + ROUNDING;
}

/** The layout, paper and margins of an open document. */
export class DocumentSettings {
  private readonly type: DocumentType;
  private readonly paperSize: string | PaperSizeModel;
  private readonly pageSize: PaperSizeModel;
  private readonly margins: Required<PageMarginsModel>;

  /**
   * Use defaults for an unknown paper or margins that leave no room to write. Custom paper keeps its size if the
   * default margins fit it.
   */
  constructor(model?: DocumentSettingsModel) {
    this.type = model?.type === DocumentType.PAGES ? DocumentType.PAGES : DocumentType.PAGELESS;
    const paper = model?.paperSize;
    const margins = {...DEFAULT_MARGINS, ...model?.margins};
    if (paper && typeof paper === 'object' &&
        (fitsPaper(paper, margins) || fitsPaper(paper, DEFAULT_MARGINS))) {
      this.paperSize = this.pageSize = {width: paper.width, height: paper.height};
    } else {
      this.paperSize = typeof paper === 'string' && Object.hasOwn(PaperSize, paper) ? paper : DEFAULT_PAPER_SIZE;
      this.pageSize = PaperSize[this.paperSize];
    }
    this.margins = fitsPaper(this.pageSize, margins) ? margins : DEFAULT_MARGINS;
  }

  /** Copies all settings, including effective margins and the original kind of paper size. */
  toModel(): DocumentSettingsModel {
    const paperSize = typeof this.paperSize === 'string' ? this.paperSize : {...this.paperSize};
    return {type: this.type, paperSize, margins: this.getMargins()};
  }

  /** Merge only the requested sides. A live change must fit as supplied, without any loading defaults. */
  withChanges(changes: Partial<DocumentSettingsModel>): DocumentSettings | null {
    const current = this.toModel();
    const requested = {...current, ...changes, margins: {...this.margins, ...changes.margins}};
    if (deepEquals(current, requested)) {
      return this;
    }
    const next = new DocumentSettings(requested);
    return deepEquals(requested, next.toModel()) ? next : null;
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
   * @return The matching paper name in either orientation, or Custom for other dimensions.
   */
  getPaperSizeName(): string {
    if (typeof this.paperSize === 'string') {
      return this.paperSize;
    }
    const {width, height} = this.pageSize;
    return Object.keys(PaperSize).find(name => {
      const size = PaperSize[name];
      return size.width === Math.min(width, height) && size.height === Math.max(width, height);
    }) ?? 'Custom';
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
