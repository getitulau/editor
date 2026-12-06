// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The editor's public entry point: everything a host needs to show a document, edit it and
 * follow its state. Import from the package, never from its modules, which can move. The styles are separate
 * files: styles/page.css, styles/editor.css and, for the bundled fonts, styles/fonts.css.
 *
 * Start with `new Editor(model)`, render it inside the scroll container (the element with id
 * `EditorRenderer.EDITOR_CONTENT_ID`), and wait for `EditorEventType.READY`. Then change the document with
 * commands, through `editor.getDocument().getCommandManager().executeCommand(command)`.
 */

export {Editor, EditorEventType} from './editor.js';
export {EditorRenderer} from './editor_renderer.js';
export {env} from './env.js';
export {setFocusToEditor} from './base.js';

export {DocumentType} from './document/document_type.js';
export {PaperSize} from './document/paper_size.js';
export {PaginatedDocumentContent} from './document/paginated_document_content.ts';
export {List} from './content/list.js';
export {Range} from './range/range.js';

export {FontStylesCommand} from './command/font_styles_command.js';
export {IndentCommand} from './command/indent_command.js';
export {JustifyCommand} from './command/justify_command.js';
export {ListCommand} from './command/list_command.js';
export {OutdentCommand} from './command/outdent_command.js';
export {SubscriptCommand} from './command/subscript_command.js';
export {SuperscriptCommand} from './command/superscript_command.js';
export {TextStyleCommand} from './command/text_style_command.js';

export {NodeStyle} from './style/node/node_style.js';
export {TextStyle} from './style/text/text_style.js';
export {TextAlign} from './typedefs.js';
export {FontDetails} from './fonts/font_details.js';
export {RuntimeTextStylesConfigurationEventType} from './text/runtime_text_styles_configuration_event_type.js';

export {Identifiers, getReadableShortcut} from './shortcuts.js';
export {listen, listenOnce, unlisten} from './events/events.js';

export type {Command} from './command/command.js';
export type {Node} from './content/node.js';
export type {Component} from './ui/component.js';
export type {DocumentModel} from './typedefs.js';
