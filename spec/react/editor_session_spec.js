// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Tests the session's font list, formatting history, document counts, layout and paper size.
 * A host can replace the font list or set a paper size the paper pickers don't offer.
 */
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {EditorSession} from '../../src/react/editor_session.ts';
import {env} from '../../src/env.ts';
import {waitFor} from '../helpers.js';

/** @return {!Object} Model of a paragraph set in 12pt Liberation Sans. */
function paragraph(text) {
  return {
    nodeType: 'paragraph',
    content: {
      text,
      nodeStyles: {textAlign: 'left'},
      styles: {font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: [...text].length}]}]},
    },
  };
}

describe('EditorSession', () => {
  /** @type {!HTMLElement} */
  let container;
  /** @type {?EditorSession} */
  let session = null;

  beforeEach(() => {
    container = document.createElement('div');
    container.id = EditorRenderer.EDITOR_CONTENT_ID;
    container.style.height = '600px';
    document.body.appendChild(container);
  });

  afterEach(() => {
    session?.dispose();
    session = null;
    container.remove();
  });

  /** Opens a document on pages of the paper size, and waits until it can be edited. */
  async function open(paperSize, content = [paragraph('Hello')]) {
    session = new EditorSession({title: 'Spec', settings: {type: 'pages', paperSize}, content});
    const element = document.createElement('div');
    container.appendChild(element);
    session.mount(element);
    await waitFor(() => session.getFormat().ready);
  }

  it('loads the fonts the host configured before opening the document', async () => {
    const fonts = env.fonts;
    env.fonts = {Custom: {'Atkinson Hyperlegible Next': ['n4', 'i7']}};
    const load = vi.spyOn(window, 'fetch');
    try {
      await open('A4');

      const files = load.mock.calls.map(([url]) => url.split('?')[0].split('/').pop());
      expect(files.sort()).toEqual([
        'AtkinsonHyperlegibleNext-Italic.ttf', 'AtkinsonHyperlegibleNext.ttf',
      ]);
      session.setLayout(true);
      await waitFor(() => !session.isRelayingOut());
      expect(load).toHaveBeenCalledTimes(2);
    } finally {
      env.fonts = fonts;
    }
  });

  it('reports undo and redo after formatting without moving the caret', async () => {
    await open('Letter');
    session.goToNode(0);
    session.setAlignment('center');
    await waitFor(() => session.getFormat().align === 'center');
    expect(session.getFormat()).toMatchObject({canUndo: true, canRedo: false});

    session.undo();
    await waitFor(() => session.getFormat().align === 'left');
    expect(session.getFormat()).toMatchObject({canUndo: false, canRedo: true});

    session.setAlignment('right');
    await waitFor(() => session.getFormat().align === 'right');
    expect(session.getFormat()).toMatchObject({canUndo: true, canRedo: false});
  });

  it('counts Thai words and decimals but skips punctuation and emoji', async () => {
    await open('Letter', [paragraph('ภาษาไทย '), paragraph('— 3.14 👩‍💻 4\ufe0f\u20e3')]);
    expect(session.getOutline().words).toBe(3);
  });

  it('counts whole letters, emoji and every typed space before collapsing the outline text', async () => {
    await open('Letter', [paragraph('Киі\u0308в  🇺🇦 👩‍💻')]);
    const outline = session.getOutline();
    expect(outline.items[0].text).toBe('Киі\u0308в 🇺🇦 👩‍💻');
    expect(outline.characters).toBe(9);
  });

  it('counts nested list items without the separators in the outline', async () => {
    const item = (text) => ({nodeType: 'list-item', content: paragraph(text).content});
    const list = (...childNodes) => ({nodeType: 'list', childNodes});
    await open('Letter', [list(item('one'), list(item('two')), item('one'))]);
    const outline = session.getOutline();
    expect(outline.items[0].text).toBe('one · two · one');
    expect(outline.words).toBe(3);
    expect(outline.characters).toBe(9);
  });

  it('sets the pages on Letter when set on a paper size it does not know', async () => {
    await open('A4');

    session.setPaperSize('B5');

    expect(session.isRelayingOut()).toBe(true);
    await waitFor(() => session.getFormat().ready);
    expect(session.getInfo()).toEqual(expect.objectContaining({paperName: 'Letter', pageWidth: 8.5, pageHeight: 11}));
  });

  it('keeps the editor and its history when set on a paper size it does not know while on Letter', async () => {
    await open('Letter');
    session.goToNode(0);
    session.setAlignment('center');
    await waitFor(() => session.getFormat().align === 'center');
    const info = session.getInfo();

    session.setPaperSize('B5');

    expect(session.isRelayingOut()).toBe(false);
    expect(session.getInfo()).toBe(info);
    session.undo();
    await waitFor(() => session.getFormat().align === 'left');
  });
});
