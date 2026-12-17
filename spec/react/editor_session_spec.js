// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Tests opening a document with the host's fonts and changing its layout and paper size.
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
      styles: {font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: text.length}]}]},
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
  async function open(paperSize) {
    session = new EditorSession({title: 'Spec', settings: {type: 'pages', paperSize}, content: [paragraph('Hello')]});
    const element = document.createElement('div');
    container.appendChild(element);
    session.mount(element);
    await waitFor(() => session.getFormat().ready);
  }

  it('loads the fonts the host configured before opening the document', async () => {
    const fonts = env.fonts;
    env.fonts = {LoadOnly: {'Adobe NotDef': ['n4']}, Custom: {'Liberation Sans': ['n4', 'i7']}};
    const load = vi.spyOn(document.fonts, 'load');
    try {
      await open('A4');

      expect(load.mock.calls.map(([font]) => font).sort()).toEqual([
        'italic 700 300px \'Liberation Sans\'',
        'normal 400 300px \'Adobe NotDef\'',
        'normal 400 300px \'Liberation Sans\'',
      ]);
    } finally {
      env.fonts = fonts;
    }
  });

  it('loads each Google font face once across layout changes', async () => {
    const url = new URL('../../assets/fonts/liberation_sans/LiberationSans-Regular.ttf', import.meta.url);
    const css = ['U+0000-00FF', 'U+0400-045F'].map((range) =>
      `@font-face { font-family: Spec; src: url(${url}); unicode-range: ${range}; }`).join('\n');
    const request = vi.spyOn(window, 'fetch').mockImplementation(async () => new Response(css));
    const add = vi.spyOn(document.fonts, 'add');
    env.fonts.Google = {Spec: ['n4']};
    try {
      await open('A4');
      for (const flow of [true, false]) {
        session.setLayout(flow);
        await waitFor(() => session.getFormat().ready);
      }

      expect(request).toHaveBeenCalledOnce();
      expect(add.mock.calls.map(([face]) => face.status)).toEqual(['loaded', 'loaded']);
    } finally {
      delete env.fonts.Google;
      for (const [face] of add.mock.calls) {
        document.fonts.delete(face);
      }
    }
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
