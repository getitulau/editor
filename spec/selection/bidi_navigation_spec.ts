// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Checks the screen position and the insertion offset after each horizontal key in mixed text.
 */
import {Document} from '../../src/document/document.ts';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {KeyCodes} from '../../src/events/key_codes.ts';
import {KeyHandler} from '../../src/events/key_handler.ts';
import {Range} from '../../src/range/range.ts';
import {platform} from '../../src/utils/user_agent.ts';
import {flowDocument, sansText} from '../fixtures/editing.ts';
import {fireKeySequence} from '../test_events.ts';
import type {DocumentModel} from '../../src/typedefs.ts';

describe('Horizontal movement in mixed text', () => {
  let container: HTMLElement;
  let doc: Document;

  beforeEach(() => {
    const previous = {...platform};
    platform.isMac = false;
    platform.isWindows = false;
    container = document.createElement('div');
    container.id = EditorRenderer.EDITOR_CONTENT_ID;
    container.className = EditorRenderer.CSS_CLASS;
    container.style.cssText = 'width: 600px; height: 800px';
    document.body.appendChild(container);
    return () => {
      doc.dispose();
      container.remove();
      Object.assign(platform, previous);
    };
  });

  /** Opens text or a list with the same key listener as the editor. */
  function open(content: string | DocumentModel['content']): void {
    const model = flowDocument(typeof content === 'string' ?
        [{nodeType: 'paragraph', content: sansText(content)}] : content);
    doc = new Document(new KeyHandler(document), model);
    doc.render(container);
  }

  /** Selects a range in the first top-level node, preserving its direction. */
  function select(start: number, end = start): void {
    const at = (offset: number) => doc.getNodeAt(0)!.getRangeOffsetForOffset(offset)!;
    doc.getSelection().setAndUpdateSelection(new Range(at(start), at(end)));
  }

  /** Returns the focus after the key, in screen and document coordinates. */
  function press(key: number, modifiers?: KeyboardEventInit) {
    fireKeySequence(doc.getElementStrict(), key, modifiers);
    const focus = doc.getSelection().getSelectionRange()!.getEndRangeOffset();
    const info = focus.getNodeOffsetInfo();
    return {
      x: focus.getNodeBounds().left, offset: info.getRootNodeOffset(),
      line: info.getLineIndex(), node: doc.indexOfNode(info.getRootNode()),
    };
  }

  it.each([
    {text: 'אבג', stops: [0, 2, 1, 3]},
    {text: 'ab אבג cd', stops: [0, 1, 2, 3, 5, 4, 6, 7, 8, 9]},
    {text: 'ab אב 12 גד xy', stops: [0, 1, 2, 3, 10, 9, 6, 7, 8, 5, 4, 11, 12, 13, 14]},
    {text: '١٢ אבג cd', stops: [0, 5, 4, 3, 2, 1, 6, 7, 8, 9]},
    {text: 'ab אְבג cd', stops: [0, 1, 2, 3, 6, 5, 7, 8, 9, 10]},
    {text: '🇮🇱 אבג', stops: [0, 2, 3, 5, 4, 6]},
  ])('walks the same edges in both directions in "$text"', ({text, stops}) => {
    const content = sansText(text);
    content.nodeStyles = {textAlign: 'right'};
    open([{nodeType: 'paragraph', content}]);
    const points = stops.map((_, i) => press(i ? KeyCodes.RIGHT : KeyCodes.HOME));
    expect(points.map(point => point.offset)).toEqual(stops);
    for (let i = 1; i < points.length; ++i) {
      expect(points[i].x).toBeGreaterThan(points[i - 1].x);
    }
    expect(press(KeyCodes.RIGHT)).toEqual(points.at(-1));
    for (let i = points.length - 2; i >= 0; --i) {
      expect(press(KeyCodes.LEFT)).toEqual(points[i]);
    }
    expect(press(KeyCodes.LEFT)).toEqual(points[0]);
  });

  it.each([
    {text: 'אבג', stops: [0, 1, 2, 3]},
    {text: 'abc', stops: [0, 2, 1, 3]},
    {text: 'אב abc גד', stops: [0, 1, 2, 3, 5, 4, 6, 7, 8, 9]},
    {text: 'אְב 123!', stops: [0, 2, 3, 4, 6, 5, 7, 8]},
  ])('walks from the right edge to the left and back in an RTL paragraph "$text"', ({text, stops}) => {
    open([{nodeType: 'paragraph', content: {...sansText(text), nodeStyles: {direction: 'rtl'}}}]);
    const points = stops.map((_, i) => press(i ? KeyCodes.LEFT : KeyCodes.HOME));
    expect(points.map(point => point.offset)).toEqual(stops);
    expect(press(KeyCodes.END)).toEqual(points.at(-1));
    for (let i = points.length - 2; i >= 0; --i) {
      expect(points[i].x).toBeGreaterThan(points[i + 1].x);
      expect(press(KeyCodes.RIGHT)).toEqual(points[i]);
    }
  });

  it.each(['hello', '12'])('moves End past "%s" at the end of a wrapped right-to-left line', (word) => {
    // The no-break space makes every line end with the word.
    const text = `אב\u00a0${word} `.repeat(100);
    open([{nodeType: 'paragraph', content: {...sansText(text), nodeStyles: {direction: 'rtl'}}}]);
    press(KeyCodes.HOME);
    for (let line = 0; line < 4; ++line) {
      const end = press(KeyCodes.END);
      expect(press(KeyCodes.LEFT)).toMatchObject({line: line + 1, offset: end.offset + 1});
    }
  });

  it('keeps the anchor direction when extending across a paragraph break', () => {
    open([
      {nodeType: 'paragraph', content: {...sansText('אב'), nodeStyles: {direction: 'rtl'}}},
      {nodeType: 'paragraph', content: sansText('ab')},
    ]);
    select(1);
    const shift = {shiftKey: true};
    for (const text of ['ב', 'ב\n', 'ב\na']) {
      press(KeyCodes.LEFT, shift);
      expect(doc.getSelection().toPlainText()).toBe(text);
    }
    for (const text of ['ב\n', 'ב', '']) {
      press(KeyCodes.RIGHT, shift);
      expect(doc.getSelection().toPlainText()).toBe(text);
    }
    press(KeyCodes.END);
    expect(press(KeyCodes.LEFT)).toMatchObject({node: 1, offset: 0});
    expect(press(KeyCodes.RIGHT)).toMatchObject({node: 1, offset: 1});
  });

  it('moves to the next word and the next wrapped line with Left in a right-to-left paragraph', () => {
    open([{nodeType: 'paragraph', content: {...sansText('אבג '.repeat(50)), nodeStyles: {direction: 'rtl'}}}]);
    const start = press(KeyCodes.HOME);
    expect(press(KeyCodes.LEFT, {ctrlKey: true}).offset).toBe(3);
    expect(press(KeyCodes.RIGHT, {ctrlKey: true})).toEqual(start);
    platform.isWindows = true;
    expect(press(KeyCodes.LEFT, {ctrlKey: true}).offset).toBe(4);
    platform.isMac = true;
    const end = press(KeyCodes.LEFT, {metaKey: true});
    expect(end).toEqual(press(KeyCodes.END));
    const next = press(KeyCodes.LEFT);
    expect(next).toMatchObject({line: 1, offset: end.offset + 1, x: start.x});
    expect(press(KeyCodes.RIGHT, {metaKey: true})).toEqual(next);
    expect(press(KeyCodes.RIGHT)).toEqual(end);
  });

  it('moves by word across spaces, Hebrew and numbers in both directions', () => {
    open('ab אב 12 גד xy');
    const word = {ctrlKey: true};
    for (const offset of [2, 9, 8, 11, 14]) {
      expect(press(KeyCodes.RIGHT, word).offset).toBe(offset);
    }
    for (const offset of [12, 5, 6, 3, 0]) {
      expect(press(KeyCodes.LEFT, word).offset).toBe(offset);
    }
  });

  it.each([
    {text: 'abאב cd', right: [4, 7], left: [5, 0], windows: [5, 7]},
    {text: 'a 12שדה z', right: [1, 7, 9], left: [8, 2, 0], windows: [2, 8, 9]},
    {text: 'x אב12 y', right: [1, 6, 8], left: [7, 2, 0], windows: [2, 7, 8]},
    {text: 'x ab\u200fcd y', right: [1, 7, 9], left: [8, 2, 0], windows: [2, 8, 9]},
  ])('crosses a word split into directional runs in "$text"', ({text, right, left, windows}) => {
    open(text);
    const word = {ctrlKey: true};
    expect(right.map(() => press(KeyCodes.RIGHT, word).offset)).toEqual(right);
    expect(left.map(() => press(KeyCodes.LEFT, word).offset)).toEqual(left);
    platform.isWindows = true;
    expect(windows.map(() => press(KeyCodes.RIGHT, word).offset)).toEqual(windows);
  });

  it('stops after a number with a trailing direction mark and includes the mark with Shift', () => {
    open('x 123\u200f y');
    for (const offset of [1, 6, 8]) {
      expect(press(KeyCodes.RIGHT, {ctrlKey: true}).offset).toBe(offset);
    }
    for (const offset of [7, 2, 0]) {
      expect(press(KeyCodes.LEFT, {ctrlKey: true}).offset).toBe(offset);
    }
    select(1);
    press(KeyCodes.RIGHT, {ctrlKey: true, shiftKey: true});
    expect(doc.getSelection().toPlainText()).toBe(' 123\u200f');
  });

  it('skips a space followed by a direction mark when moving by word', () => {
    open('a \u200eb');
    for (const offset of [1, 4]) {
      expect(press(KeyCodes.RIGHT, {ctrlKey: true}).offset).toBe(offset);
    }
    for (const offset of [3, 0]) {
      expect(press(KeyCodes.LEFT, {ctrlKey: true}).offset).toBe(offset);
    }
  });

  it('uses the start of the next visual word for Windows Ctrl+Right', () => {
    platform.isWindows = true;
    open('ab אבג דהו cd');
    for (const offset of [3, 6, 11, 13]) {
      expect(press(KeyCodes.RIGHT, {ctrlKey: true}).offset).toBe(offset);
    }
  });

  it('shrinks to the left or right endpoint regardless of the selection direction', () => {
    open('ab אבג cd');
    for (const [a, b, left, right] of [
      [4, 5, 5, 4], [5, 4, 5, 4], [3, 6, 3, 6], [8, 4, 4, 8], [3, 4, 4, 3], [5, 6, 6, 5],
    ]) {
      select(a, b);
      const first = press(KeyCodes.LEFT);
      expect(first.offset).toBe(left);
      select(a, b);
      const last = press(KeyCodes.RIGHT);
      expect(last.offset).toBe(right);
      expect(last.x).toBeGreaterThan(first.x);
    }
  });

  it('returns to the same edge after extending and shrinking a selection', () => {
    open('ab אבג cd');
    select(4);
    const anchor = press(KeyCodes.RIGHT);
    expect(anchor.offset).toBe(6);
    const shift = {shiftKey: true};
    press(KeyCodes.LEFT, shift);
    expect(doc.getSelection().toPlainText()).toBe('ג');
    expect(press(KeyCodes.RIGHT, shift)).toEqual(anchor);
    const word = {shiftKey: true, ctrlKey: true};
    press(KeyCodes.LEFT, word);
    expect(doc.getSelection().toPlainText()).toBe('אבג');
    expect(press(KeyCodes.RIGHT, word)).toEqual(anchor);
  });

  it('selects the paragraph break separately and shrinks to the start of the next paragraph', () => {
    open([{nodeType: 'paragraph', content: sansText('ab')}, {nodeType: 'paragraph', content: sansText('אבג')}]);
    select(1);
    const shift = {shiftKey: true};
    press(KeyCodes.RIGHT, shift);
    press(KeyCodes.RIGHT, shift);
    expect(doc.getSelection().toPlainText()).toBe('b\n');
    const anchor = press(KeyCodes.RIGHT);
    expect(anchor).toMatchObject({node: 1, offset: 0, x: 0});
    press(KeyCodes.RIGHT, shift);
    expect(doc.getSelection().toPlainText()).toBe('א');
    expect(press(KeyCodes.LEFT, shift)).toEqual(anchor);
    expect(doc.getSelection().getSelectionRange()!.isCollapsed()).toBe(true);
  });

  it.each(['ab\u200eאב 123\u200f!', 'abc \u2067def אבג\u2069 33', 'א : \u200e ( - [ hi z'])(
      'passes invisible direction controls in "%s" but includes them in the selection', text => {
        open(text);
        const points = [press(KeyCodes.HOME)];
        for (const letter of text) {
          if (!/\p{Bidi_Control}/u.test(letter)) {
            const next = press(KeyCodes.RIGHT);
            expect(next.x).toBeGreaterThan(points.at(-1)!.x);
            points.push(next);
          }
        }
        expect(points.pop()).toEqual(press(KeyCodes.END));
        while (points.length) {
          expect(press(KeyCodes.LEFT)).toEqual(points.pop());
        }
        press(KeyCodes.END, {shiftKey: true});
        expect(doc.getSelection().toPlainText()).toBe(text);
      });

  it('stops on the outer edges of nested items, empty items and adjacent paragraphs', () => {
    open([{nodeType: 'list', childNodes: [
      {nodeType: 'list-item', content: sansText('x')},
      {nodeType: 'list', childNodes: [{nodeType: 'list-item', content: sansText('אבג')}]},
      {nodeType: 'list-item', content: sansText('')},
    ]}, {nodeType: 'paragraph', content: sansText('אבג')}]);
    const right = () => press(KeyCodes.RIGHT);
    for (const offset of [1, 2, 4, 3, 5, 6]) {
      expect(right()).toMatchObject({node: 0, offset});
    }
    expect(right()).toMatchObject({node: 1, offset: 0});
    expect(right()).toMatchObject({node: 1, offset: 2});
    expect(press(KeyCodes.LEFT)).toMatchObject({node: 1, offset: 0});
    for (const offset of [6, 5, 3, 4, 2, 1, 0]) {
      expect(press(KeyCodes.LEFT)).toMatchObject({node: 0, offset});
    }
  });

  it('crosses a wrapping space once, landing at the left edge of a Hebrew line', () => {
    open('אבג '.repeat(50));
    platform.isMac = true;
    const end = press(KeyCodes.RIGHT, {metaKey: true});
    const next = press(KeyCodes.RIGHT);
    expect(next).toMatchObject({line: 1, offset: end.offset + 1, x: 0});
    expect(press(KeyCodes.LEFT, {metaKey: true})).toEqual(next);
    expect(press(KeyCodes.LEFT)).toEqual(end);
    expect(press(KeyCodes.RIGHT, {shiftKey: true})).toMatchObject({line: 1, offset: next.offset});
    expect(doc.getSelection().toPlainText()).toBe(' ');
  });

  it('keeps both sides of a wrap inside a word and crosses the whole word with Ctrl', () => {
    const text = 'אבג'.repeat(60);
    open(text);
    const end = press(KeyCodes.END);
    expect(end.line).toBe(0);
    expect(press(KeyCodes.RIGHT).line).toBe(1);
    const home = press(KeyCodes.HOME);
    expect(home).toMatchObject({offset: end.offset, line: 1, x: 0});
    expect(press(KeyCodes.LEFT).line).toBe(0);
    expect(press(KeyCodes.RIGHT)).toEqual(home);
    expect(press(KeyCodes.RIGHT, {ctrlKey: true}).offset).toBe(text.length);
    expect(press(KeyCodes.LEFT, {ctrlKey: true}).offset).toBe(0);
  });
});
