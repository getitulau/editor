// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Checks both built entry points in a strict host without the editor's ambient types.
 */
import {DocumentType, Editor, EditorEventType, listen} from '@itulau/editor';
import type {DocumentModel, PaperSizeModel} from '@itulau/editor';
import {DocumentEditor, EditorSession, PageSetupDialog} from '@itulau/editor/react';

const paperSize: PaperSizeModel = {width: 11, height: 8.5};
const model: DocumentModel = {title: 'Notes', settings: {type: DocumentType.PAGES, paperSize}, content: []};
const editor = new Editor(model);
listen(editor, EditorEventType.READY, () => editor.getDocument().getNodeCount());
const session = new EditorSession(model);
session.getFormat();
session.setPageUnit('mm');
<PageSetupDialog onClose={() => session.focus()}/>;
listen(editor, EditorEventType.PAGE_SETTINGS_CHANGED, () => editor.getDocument().getDocumentSettings());
const changed: Promise<boolean> = editor.setPageSettings({margins: {left: 0.5}});
void session.setPageSettings({type: DocumentType.PAGELESS, paperSize});
// @ts-expect-error Custom paper dimensions need both sides.
void session.setPageSettings({paperSize: {width: 8}});
const saved: DocumentModel | null = editor.toModel();
if (saved) {
  new Editor(saved);
}
const copy = session.toModel();
if (copy) {
  <DocumentEditor model={copy}/>;
}

// @ts-expect-error A document title is text.
new Editor({...model, title: 123});
// @ts-expect-error The component needs a document.
<DocumentEditor/>;
