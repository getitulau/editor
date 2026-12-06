// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Layout types of a document, set in its settings model.
 */

/**
 * Layout type: one continuous page, or separate pages.
 */
export const DocumentType = {
  PAGELESS: 'pageless',
  PAGES: 'pages',
} as const;

export type DocumentType = typeof DocumentType[keyof typeof DocumentType];
