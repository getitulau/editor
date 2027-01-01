// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Tests the session's font list, formatting history, reading order, counts, layout and saved documents.
 * A host can replace the font list or set a paper size the paper pickers don't offer.
 */
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {ParagraphDirection} from '../../src/index.ts';
import {EditorSession} from '../../src/react/editor_session.ts';
import {env} from '../../src/env.ts';
import {waitFor} from '../helpers.ts';
import type {BranchNodeModel, DocumentModel} from '../../src/typedefs.ts';

/** Model of a paragraph set in 12pt Liberation Sans. */
function paragraph(text: string) {
  return {
    nodeType: 'paragraph' as const,
    content: {
      text,
      nodeStyles: {textAlign: 'left' as const},
      styles: {font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: [...text].length}]}]},
    },
  };
}

/** A list item with the paragraph fixture's font. */
function item(text: string) {
  return {nodeType: 'list-item' as const, content: paragraph(text).content};
}

/** A list of text items and nested lists. */
function list(...childNodes: BranchNodeModel['childNodes']): BranchNodeModel {
  return {nodeType: 'list', childNodes};
}

describe('EditorSession', () => {
  let container: HTMLElement;
  let session: EditorSession;

  beforeEach(() => {
    container = document.createElement('div');
    container.id = EditorRenderer.EDITOR_CONTENT_ID;
    container.style.height = '600px';
    document.body.appendChild(container);
  });

  afterEach(() => {
    session?.dispose();
    container.remove();
  });

  /** Opens a document on pages of the paper size, and waits until it can be edited. */
  async function open(paperSize: string, content: DocumentModel['content'] = [paragraph('Hello')]) {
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

      const files = load.mock.calls.map(([url]) => String(url).split('?')[0].split('/').pop());
      expect(files.sort()).toEqual([
        'AtkinsonHyperlegibleNext-Italic.ttf', 'AtkinsonHyperlegibleNext.ttf',
      ]);
      session.setLayout(true);
      await waitFor(() => session.getFormat().ready);
      expect(load).toHaveBeenCalledTimes(2);
    } finally {
      env.fonts = fonts;
    }
  });

  it('reports undo and redo after formatting without moving the caret', async () => {
    await open('Letter');
    session.goToPage(0);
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

  it('counts a number followed by a direction mark as a word', async () => {
    await open('Letter', [paragraph('x 123\u200f y')]);
    expect(session.getOutline().words).toBe(3);
  });

  it('counts whole letters, emoji and every typed space before collapsing the outline text', async () => {
    await open('Letter', [paragraph('Киі\u0308в  🇺🇦 👩‍💻')]);
    const outline = session.getOutline();
    expect(outline.items[0].text).toBe('Киі\u0308в 🇺🇦 👩‍💻');
    expect(outline.characters).toBe(9);
  });

  it('counts nested list items without the separators in the outline', async () => {
    await open('Letter', [list(item('one'), list(item('two')), item('one'))]);
    const outline = session.getOutline();
    expect(outline.items[0].text).toBe('one · two · one');
    expect(outline.words).toBe(3);
    expect(outline.characters).toBe(9);
  });

  it('reads the original spacing and nested items without the outline separators', async () => {
    const nested = {
      nodeType: 'list-item' as const,
      content: {...item('שתיים').content, nodeStyles: {direction: ParagraphDirection.RTL}},
    };
    await open('Letter', [paragraph('A  title'), list(item('one'), list(nested), item('three'))]);
    expect(session.readingText()).toEqual([
      {text: 'A  title', direction: 'ltr'},
      [{text: 'one', direction: 'ltr'}, [{text: 'שתיים', direction: 'rtl'}], {text: 'three', direction: 'ltr'}],
    ]);
  });

  it('follows direction until an alignment is set, including across a layout switch', async () => {
    await open('Letter', [{nodeType: 'paragraph', content: {...paragraph('אב').content, nodeStyles: {}}}]);
    session.goToPage(0);
    expect(session.getFormat()).toMatchObject({direction: 'ltr', align: 'left'});
    session.setDirection(ParagraphDirection.RTL);
    await waitFor(() => session.getFormat().direction === 'rtl');
    expect(session.getFormat().align).toBe('right');
    session.setAlignment('left');
    await waitFor(() => session.getFormat().align === 'left');
    session.undo();
    await waitFor(() => session.getFormat().align === 'right');
    session.redo();
    await waitFor(() => session.getFormat().align === 'left');
    session.setLayout(true);
    await waitFor(() => session.getFormat().ready);
    expect(session.getFormat()).toMatchObject({direction: 'rtl', align: 'left'});
    session.setDirection(ParagraphDirection.LTR);
    await waitFor(() => session.getFormat().direction === 'ltr');
    session.setDirection(ParagraphDirection.RTL);
    await waitFor(() => session.getFormat().direction === 'rtl');
    expect(session.getFormat().align).toBe('left');
  });

  it('sets the pages on Letter when set on a paper size it does not know', async () => {
    await open('A4');

    session.setPaperSize('B5');

    expect(session.getFormat().ready).toBe(false);
    await waitFor(() => session.getFormat().ready);
    expect(session.getInfo()).toEqual(expect.objectContaining({paperName: 'Letter', pageWidth: 8.5, pageHeight: 11}));
  });

  it('saves the current layout and the paper size to use when returning to pages', async () => {
    await open('Letter', [paragraph('A  title'), list(item('one'), list(item('two')))]);
    const before = session.toModel()!;
    session.setPaperSize('A4');
    expect(session.toModel()).toBeNull();
    await waitFor(() => session.getFormat().ready);
    session.setLayout(true);
    await waitFor(() => session.getFormat().ready);
    expect(session.toModel()).toEqual({
      ...before, settings: {...before.settings, type: 'pageless', paperSize: 'A4'},
    });
    expect(before.settings).toMatchObject({type: 'pages', paperSize: 'Letter'});
  });

  it('keeps queued formatting when changing paper in the same task', async () => {
    await open('Letter');
    session.setDirection(ParagraphDirection.RTL);
    session.setAlignment('right');
    session.setPaperSize('A4');
    await waitFor(() => session.getFormat().ready && session.getInfo().paperName === 'A4');
    expect(session.getFormat()).toMatchObject({direction: 'rtl', align: 'right'});
    expect(session.toModel()!.content[0]).toMatchObject({
      content: {nodeStyles: {direction: 'rtl', textAlign: 'right'}},
    });
  });

  it('keeps the editor and its history when set on a paper size it does not know while on Letter', async () => {
    await open('Letter');
    session.goToPage(0);
    session.setAlignment('center');
    await waitFor(() => session.getFormat().align === 'center');
    const info = session.getInfo();

    session.setPaperSize('B5');

    expect(session.getFormat().ready).toBe(true);
    expect(session.getInfo()).toBe(info);
    session.undo();
    await waitFor(() => session.getFormat().align === 'left');
  });
});
