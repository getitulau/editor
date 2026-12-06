// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview CSS class of the editor element and the id of its scroll
 * container. The page must contain both when a document initializes.
 */

/**
 * CSS class of the editor element and the id of its scroll container.
 */
export class EditorRenderer {}

/**
 * CSS class of the editor element.
 * @const {string}
 */
EditorRenderer.CSS_CLASS = 'itulau-editor';

/**
 * Id of the element the editor scrolls in. The selection keeps the caret visible
 * inside it.
 * @const {string}
 */
EditorRenderer.EDITOR_CONTENT_ID = 'itulau-viewport';
