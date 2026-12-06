// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview A document of the example site, and how the site turns it into the editor's JSON model: repeated to
 * try long documents, on pages or in the flow layout, and on a paper size.
 */
import type {DocumentModel} from '../src/index.ts';

/** A document's title and top-level nodes, in the JSON format. */
export interface ExampleDocument {
  readonly title: string;
  readonly content: readonly object[];
}

export interface ModelOptions {
  /** How many times to repeat the document's nodes. */
  readonly copies: number;
  /** Whether to set the document on one continuous sheet instead of pages. */
  readonly pageless: boolean;
  /** The paper the pages have, by name (see PaperSize). */
  readonly paperSize: string;
}

/** @return The document as the editor's model, with its nodes repeated `copies` times. */
export function documentModel({title, content}: ExampleDocument,
    {copies, pageless, paperSize}: ModelOptions): DocumentModel {
  const nodes = Array.from({length: copies}, () => structuredClone(content)).flat();
  // The example's nodes are plain objects in the JSON format, typed only as objects.
  return {
    title,
    settings: {type: pageless ? 'pageless' : 'pages', paperSize},
    content: nodes as DocumentModel['content'],
  };
}
