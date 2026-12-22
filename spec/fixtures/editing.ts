// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Fixtures for editing tests. Build a flow document with flowDocument, set its text with sansText
 * and replay sequences of edits with randomFrom.
 */
import type {DocumentModel, NodeContentModel} from '../../src/typedefs.ts';

/** A document in the flow layout with the supplied top-level nodes. */
export function flowDocument(content: DocumentModel['content']): DocumentModel {
  return {title: 'Spec', settings: {type: 'pageless'}, content};
}

/** A repeatable sequence of numbers in [0, 1) from Mulberry32. */
export function randomFrom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Text in Liberation Sans, with a default font even when the text is empty. */
export function sansText(text: string, size = 12): NodeContentModel {
  const length = [...text].length;
  return {
    text,
    nodeStyles: {textAlign: 'left'},
    styles: length ? {font: [{variation: 'Liberation Sans:n4', size, offsets: [{start: 0, end: length}]}]} : {},
    defaultStyles: {font: {variation: 'Liberation Sans:n4', size}},
  };
}
