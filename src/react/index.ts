// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The React entry point: the ready-made `DocumentEditor`, its parts for a layout of your own, and
 * the session and hooks to build controls on. It needs React and React DOM 19, and the styles listed on
 * DocumentEditor.
 */

export {DocumentEditor} from './document_editor.tsx';
export type {DocumentEditorProps} from './document_editor.tsx';
export {TitleBar} from './title_bar.tsx';
export {MenuBar} from './menu_bar.tsx';
export {ThemeContext} from './theme.ts';
export type {Theme} from './theme.ts';
export {Toolbar} from './toolbar.tsx';
export {PageSetupDialog} from './page_setup_dialog.tsx';
export {SidePanel} from './side_panel.tsx';
export {PageView} from './page_view.tsx';
export {StatusBar} from './status_bar.tsx';
export {ReadDocumentButton} from './read_document_button.tsx';
export {ShortcutsDialog} from './shortcuts_dialog.tsx';
export {ColorPicker} from './color_picker.tsx';
export type {FontFamily} from './fonts.ts';
export {FontFamilyPicker, FontSizeField, FontWeightPicker} from './font_controls.tsx';

export {EditorSession, MAX_FONT_SIZE, MIN_FONT_SIZE} from './editor_session.ts';
export type {Alignment, DocumentInfo, Format, Margins, Mixed, Outline, OutlineItem, PageUnit, ReadingBlock}
  from './editor_session.ts';
export {EditorSessionContext, useDocumentInfo, useEditorSession, useFormat, useOutline} from './hooks.ts';
