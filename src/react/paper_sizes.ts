// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Presets for the paper controls. A landscape sheet uses the preset with its sides exchanged.
 */
import {PaperSize} from '../index.ts';
import type {PaperSizeModel} from '../index.ts';
import {fitsPaper} from '../document/document_settings.ts';
import type {DocumentInfo} from './editor_session.ts';

export const PAPERS = Object.keys(PaperSize);

/** Keep the orientation when choosing a different preset. */
export function orientedPaper(name: string, landscape: boolean): PaperSizeModel {
  const size = PaperSize[name];
  return landscape ? {width: size.height, height: size.width} : size;
}

/** Save portrait presets by name and landscape sheets by their dimensions. */
export function paperSetting(name: string, landscape: boolean): string | PaperSizeModel {
  return landscape ? orientedPaper(name, true) : name;
}

/** Disable presets that cannot hold the current margins. Only the dialog can edit a custom size. */
export function paperChoices({paperName, margins, pageWidth, pageHeight}: DocumentInfo) {
  const landscape = pageWidth > pageHeight;
  const names = paperName === 'Custom' ? [paperName, ...PAPERS] : PAPERS;
  const disabled = names.filter(name => name === 'Custom' || !fitsPaper(orientedPaper(name, landscape), margins));
  return {names, disabled, landscape};
}
