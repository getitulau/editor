// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The editor's public entry point: everything a host needs to show a document, edit it and
 * follow its state. Import from the package, never from its modules, which can move. The styles are separate
 * files. Load styles/page.css and styles/editor.css.
 *
 * Start with `new Editor(model)`, render it inside the scroll container (the element with id
 * `EditorRenderer.EDITOR_CONTENT_ID`), and wait for `EditorEventType.READY`. Then change the document with
 * commands, through `editor.getDocument().getCommandManager().executeCommand(command)`.
 */

export {Editor, EditorEventType} from './editor.ts';
export {EditorRenderer} from './editor_renderer.ts';
export {env} from './env.ts';
export {FontLoadError, registerFontFamily} from './fonts/font_family.ts';
export type {FontSource} from './fonts/font_family.ts';
export {setFocusToEditor} from './base.ts';

export {DocumentType} from './document/document_type.ts';
export {PaperSize} from './document/paper_size.ts';
export type {DocumentContent} from './document/document_content.ts';
export {List} from './content/list.ts';
export {Range} from './range/range.ts';

export {FontStylesCommand} from './command/font_styles_command.ts';
export {IndentCommand} from './command/indent_command.ts';
export {DirectionCommand, JustifyCommand} from './command/paragraph_style_command.ts';
export {ListCommand} from './command/list_command.ts';
export {OutdentCommand} from './command/outdent_command.ts';
export {SubscriptCommand} from './command/subscript_command.ts';
export {SuperscriptCommand} from './command/superscript_command.ts';
export {TextStyleCommand} from './command/text_style_command.ts';

export {NodeStyle} from './style/node/node_style.ts';
export {TextStyle} from './style/text/text_style.ts';
export {ParagraphDirection, TextAlign} from './typedefs.ts';
export {FontDetails} from './fonts/font_details.ts';
export {RuntimeTextStylesConfigurationEventType} from './text/runtime_text_styles_configuration_event_type.ts';

export {Identifiers, getReadableShortcut} from './shortcuts.ts';
export {listen, listenOnce, unlisten} from './events/events.ts';

export type {Command} from './command/command.ts';
export type {Node} from './content/node.ts';
export type {Component} from './ui/component.ts';
export type {PaperSizeModel} from './document/paper_size.ts';
export type {DocumentModel, DocumentSettingsModel, PageMarginsModel} from './typedefs.ts';
