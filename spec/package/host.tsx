// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Checks both built entry points in a strict host without the editor's ambient types.
 */
import {DocumentType, Editor, EditorEventType, listen} from '@itulau/editor';
import type {DocumentModel} from '@itulau/editor';
import {DocumentEditor, EditorSession} from '@itulau/editor/react';

const model: DocumentModel = {title: 'Notes', settings: {type: DocumentType.PAGES}, content: []};
const editor = new Editor(model);
listen(editor, EditorEventType.READY, () => editor.getDocument().getNodeCount());
new EditorSession(model).getFormat();
<DocumentEditor model={model}/>;

// @ts-expect-error A document title is text.
new Editor({...model, title: 123});
// @ts-expect-error The component needs a document.
<DocumentEditor/>;
