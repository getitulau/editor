// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/editor.js: an editor rendered into a scroll container, that it keeps Tab in the
 * document, and that Escape leaves the next Tab to the browser. The interface tests check what Tab does there.
 */
import {Editor, EditorEventType} from '../src/editor.js';
import {EditorRenderer} from '../src/editor_renderer.ts';
import {KeyCodes} from '../src/events/key_codes.ts';
import {Range} from '../src/range/range.js';
import {dispose} from '../src/utils/disposable.ts';
import {fireKeySequence} from './test_events.js';
import {listenOnce} from '../src/events/events.ts';

/** @return {!Object} Model of a paragraph set in 12pt Liberation Sans. */
function paragraph(text) {
  return {
    nodeType: 'paragraph',
    content: {
      text,
      nodeStyles: {textAlign: 'left'},
      styles: {font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: text.length}]}]},
    },
  };
}

describe('Editor', () => {
  /** @type {!HTMLElement} */
  let container;
  /** @type {!Editor} */
  let editor;

  beforeEach(async () => {
    container = document.createElement('div');
    container.id = EditorRenderer.EDITOR_CONTENT_ID;
    container.style.height = '600px';
    document.body.appendChild(container);
    editor = new Editor({title: 'Spec', settings: {type: 'pageless'}, content: [paragraph('Hello world')]});
    const ready = new Promise((resolve) => listenOnce(editor, EditorEventType.READY, resolve));
    editor.render(container);
    await ready;
  });

  afterEach(() => {
    dispose(editor);
    container.remove();
  });

  /** @return {boolean} Whether a key press on the editor's input kept its default action. */
  function press(key, keyCode, shiftKey = false) {
    return fireKeySequence(document.querySelector('.itulau-input'), keyCode, {key, shiftKey});
  }

  /** Puts the caret at an offset of the first paragraph. */
  function caretAt(offset) {
    const rangeOffset = editor.getDocument().getNodeAt(0).getRangeOffsetForOffset(offset);
    editor.getDocument().getSelection().setAndUpdateSelection(new Range(rangeOffset, rangeOffset));
  }

  const text = () => editor.getDocument().getNodeAt(0).getContent().getText();

  it('renders the document and becomes ready', () => {
    expect(editor.isReady()).toBe(true);
    expect(container.querySelector('.itulau-line').textContent).toContain('Hello world');
  });

  it('keeps Tab in the document', () => {
    caretAt(5);

    expect(press('Tab', KeyCodes.TAB)).toBe(false);
  });

  it('leaves the next Tab and Shift+Tab to the browser after Escape', () => {
    caretAt(5);
    press('Escape', KeyCodes.ESC);
    expect(press('Tab', KeyCodes.TAB)).toBe(true);
    expect(text()).toBe('Hello world');

    press('Escape', KeyCodes.ESC);
    press('Shift', KeyCodes.SHIFT, true);
    expect(press('Tab', KeyCodes.TAB, true)).toBe(true);
  });

  it('keeps Tab in the document again after another key follows Escape', () => {
    caretAt(5);
    press('Escape', KeyCodes.ESC);
    press('ArrowLeft', KeyCodes.LEFT);

    expect(press('Tab', KeyCodes.TAB)).toBe(false);
  });
});
