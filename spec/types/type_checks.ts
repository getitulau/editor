// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Compile-time checks of the editor's types: the public entry point as a host uses it, and the
 * contracts between the modules behind it. `npm run typecheck` compiles this file and nothing runs it. The line after
 * each `@ts-expect-error` comment must not compile: the typecheck fails if it does.
 */
import {EditorEventType, Identifiers, listen} from '../../src/index.ts';
import type {Component, DocumentModel, Editor, List, Node as ContentNode} from '../../src/index.ts';
import {isObjectEquals} from '../../src/base.ts';
import type {TabRenderer} from '../../src/content/char/tab_renderer.ts';
import type {EventHandler} from '../../src/events/event_handler.ts';
import type {EventTarget} from '../../src/events/event_target.ts';
import type {CharSizeProvider} from '../../src/fonts/char_size_provider.ts';
import type {FontWidthCalculator} from '../../src/fonts/font_width_calculator.ts';
import type {SelectionChangedEvent} from '../../src/selection/selection_changed_event.ts';
import {SelectionEventType} from '../../src/selection/selection_event_type.ts';
import type {BranchNodeModel, FontStyleModel} from '../../src/typedefs.ts';
import type {InsertTextEvent} from '../../src/typing/insert_text_event.ts';
import {TypingEventType} from '../../src/typing/typing_event_type.ts';

/**
 * A payload for dispatchEvent(), declared as an interface.
 */
interface ChangePayload {
  type: string;
  index: number;
}

declare const editor: Editor;
declare const target: EventTarget;
declare const element: HTMLElement;
declare const handler: EventHandler;
declare const payload: ChangePayload;
declare const calculator: FontWidthCalculator;
declare const tabRenderer: TabRenderer;
declare const component: Component;
declare const list: List;
declare const insertTextEvent: InsertTextEvent;
declare const fontStyle: FontStyleModel;

const shortcuts = editor.getKeyboardShortcutHandler();

/** The content of an empty node: its default font sets the empty line. */
const emptyContent = {text: '', styles: {}, defaultStyles: {font: {variation: 'Liberation Sans:n4', size: 12}}};

// The editor and its shortcut handler, as docs/INTEGRATION.md listens to them.
listen(editor, EditorEventType.READY, () => {});
listen(shortcuts, shortcuts.getEventType(Identifiers.BOLD), (e) => e.target);
// @ts-expect-error The editor dispatches editor events, which have no DOM fields.
listen(editor, EditorEventType.READY, (e) => e.clientX);

// A listener on an editor event target receives an Event, or the subclass its parameter names.
listen(target, 'change', (e) => e.preventDefault());
listen(editor.getDocument().getSelection(), SelectionEventType.SELECTION_CHANGED,
    (e: SelectionChangedEvent) => e.getSource());
// @ts-expect-error The listener has to take an event.
listen(target, 'change', (e: number) => e);

// A listener on a DOM node or a window receives a BrowserEvent.
listen(element, 'click', (e) => e.clientX);
handler.listen(window, 'resize', (e) => e.preventDefault());
// @ts-expect-error A DOM node never dispatches an editor event.
listen(document, 'click', (e: SelectionChangedEvent) => e.getSource());
// @ts-expect-error A DOM node never dispatches an editor event.
handler.listen(element, 'click', (e: SelectionChangedEvent) => e.getSource());

// dispatchEvent() takes an event type, an event, or an object with a type and other fields.
target.dispatchEvent('change');
target.dispatchEvent({type: 'change', index: 2});
target.dispatchEvent(payload);
// @ts-expect-error The object needs a type.
target.dispatchEvent({index: 2});

// The document format, as docs/DOCUMENT_FORMAT.md describes it.
assertType<DocumentModel>({
  title: 'Biology 101',
  settings: {type: 'pages', paperSize: 'Letter', margins: {top: 1}},
  content: [
    {
      nodeType: 'paragraph',
      content: {
        text: 'Labs meet every week.',
        nodeStyles: {textAlign: 'left'},
        styles: {font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: 21}]}]},
      },
    },
    {
      nodeType: 'paragraph',
      // A font size can also be a string.
      content: {
        text: 'Notes',
        styles: {font: [{variation: 'Liberation Sans:n4', size: '14', offsets: [{start: 0, end: 5}]}]},
      },
    },
    {
      nodeType: 'list',
      childNodes: [
        {nodeType: 'list-item', content: emptyContent},
        {nodeType: 'list', nodeStyles: {indent: 50}, childNodes: []},
      ],
    },
  ],
});
// @ts-expect-error A list item is only in a list.
assertType<DocumentModel['content']>([{nodeType: 'list-item', content: emptyContent}]);
// @ts-expect-error A list holds list items and lists.
assertType<BranchNodeModel['childNodes']>([{nodeType: 'paragraph', content: emptyContent}]);
// @ts-expect-error A paragraph has content.
assertType<DocumentModel['content']>([{nodeType: 'paragraph'}]);

// FontWidthCalculator measures characters for custom char renderers, at numeric or string sizes.
const provider: CharSizeProvider = calculator;
tabRenderer.getWidth('Liberation Sans:n4', 14, provider);

// A component's children are components, and a list's child is a node.
component.forEachChild((child) => child.getId());
// @ts-expect-error A child can be any component.
component.forEachChild((child: List) => child.getChildNodeAt(0));
assertType<ContentNode | null>(list.getChildNodeAt(0));
// @ts-expect-error A list's child is a node.
assertType<string>(list.getChildNodeAt(0));

// A typing event's type is a TypingEventType and stays as dispatched.
assertType<TypingEventType>(insertTextEvent.type);
// @ts-expect-error The type is read-only.
insertTextEvent.type = TypingEventType.UPDATE_IME;

// isObjectEquals() compares style models and other objects without an index signature.
isObjectEquals(fontStyle, fontStyle, ['offsets']);
isObjectEquals(payload, payload);
