// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Paper choices shared by the View menu and side panel. A custom sheet is shown only while in use.
 */
import {PaperSize} from '../index.ts';
import {fitsPaper} from '../document/document_settings.ts';
import type {DocumentInfo} from './editor_session.ts';

const PAPERS = Object.keys(PaperSize);

/** Show the current size and disable sizes too small for the document's margins. */
export function paperChoices({paperName, margins}: DocumentInfo) {
  const names = Object.hasOwn(PaperSize, paperName) ? PAPERS : [paperName, ...PAPERS];
  const disabled = names.filter(name => !PaperSize[name] || !fitsPaper(PaperSize[name], margins));
  return {names, disabled};
}
