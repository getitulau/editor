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
      await session.setPageSettings({type: 'pageless'});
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
    await session.setPageSettings({type: 'pageless'});
    expect(session.getFormat()).toMatchObject({direction: 'rtl', align: 'left'});
    session.setDirection(ParagraphDirection.LTR);
    await waitFor(() => session.getFormat().direction === 'ltr');
    session.setDirection(ParagraphDirection.RTL);
    await waitFor(() => session.getFormat().direction === 'rtl');
    expect(session.getFormat().align).toBe('left');
  });

  it('keeps the page unit for the session without saving it in the model or history', async () => {
    await open('A4');
    const before = session.toModel();
    expect(session.getInfo().pageUnit).toBe('in');
    session.setPageUnit('mm');
    expect(session.toModel()).toEqual(before);
    expect(session.getFormat().canUndo).toBe(false);
    await session.setPageSettings({paperSize: 'Letter'});
    expect(session.getInfo().pageUnit).toBe('mm');
    session.undo();
    await waitFor(() => session.getInfo().paperName === 'A4');
    expect(session.getInfo().pageUnit).toBe('mm');
    expect(session.toModel()).toEqual(before);
  });

  it('rejects an unknown paper without changing the current sheet', async () => {
    await open('A4');
    expect(await session.setPageSettings({paperSize: 'B5'})).toBe(false);
    expect(session.getInfo().paperName).toBe('A4');
  });

  it('saves the current layout and the paper size to use when returning to pages', async () => {
    await open('Letter', [paragraph('A  title'), list(item('one'), list(item('two')))]);
    const before = session.toModel()!;
    const paper = session.setPageSettings({paperSize: 'A4'});
    const layout = session.setPageSettings({type: 'pageless'});
    expect(session.toModel()).toBeNull();
    expect(await Promise.all([paper, layout])).toEqual([true, true]);
    expect(session.toModel()).toEqual({
      ...before, settings: {...before.settings, type: 'pageless', paperSize: 'A4'},
    });
    expect(before.settings).toMatchObject({type: 'pages', paperSize: 'Letter'});
  });

  it('keeps queued formatting when changing paper in the same task', async () => {
    await open('Letter');
    session.setDirection(ParagraphDirection.RTL);
    session.setAlignment('right');
    expect(await session.setPageSettings({paperSize: 'A4'})).toBe(true);
    expect(session.getInfo().paperName).toBe('A4');
    expect(session.getFormat()).toMatchObject({direction: 'rtl', align: 'right'});
    expect(session.toModel()!.content[0]).toMatchObject({
      content: {nodeStyles: {direction: 'rtl', textAlign: 'right'}},
    });
  });

  it('merges successive requests when they run and rejects an unusable sheet as a whole, even in flow', async () => {
    await open('Letter');
    const flow = session.setPageSettings({type: 'pageless', margins: {left: 2}});
    const changes = {paperSize: {width: 11, height: 8.5}, margins: {right: 0.5}};
    const custom = session.setPageSettings(changes);
    changes.paperSize.width = 2;
    changes.margins.right = 5;
    expect(await Promise.all([flow, custom])).toEqual([true, true]);
    const info = session.getInfo();
    expect(info).toMatchObject({
      pageless: true, paperName: 'Letter', pageWidth: 11, pageHeight: 8.5,
      margins: {top: 1, right: 0.5, bottom: 1, left: 2},
    });
    expect(await session.setPageSettings({paperSize: 'A4', margins: {left: 7}})).toBe(false);
    expect(await session.setPageSettings({type: 'pages', margins: {top: -1}})).toBe(false);
    expect(await session.setPageSettings({margins: {left: NaN}})).toBe(false);
    expect(await session.setPageSettings({paperSize: {width: 22.01, height: 10}})).toBe(false);
    expect(session.getInfo()).toBe(info);
    session.undo();
    await waitFor(() => session.getInfo().paperName === 'Letter');
    expect(session.getInfo()).toMatchObject({pageless: true, margins: {left: 2, right: 1}});
    expect(await session.setPageSettings({margins: {left: 2}})).toBe(true);
    expect(session.getFormat().canRedo).toBe(true);
    session.redo();
    await waitFor(() => session.getInfo().pageWidth === 11);
    expect(session.getInfo()).toEqual(info);
  });

  it('keeps the next letter bold and leaves the keyboard in a host field during a page change', async () => {
    await open('Letter');
    session.toggleBold();
    await waitFor(() => session.getFormat().bold === true);
    await new Promise(requestAnimationFrame);
    const field = container.appendChild(document.createElement('input'));
    field.focus();
    const input = container.querySelector('.itulau-input');
    await session.setPageSettings({paperSize: 'A5', margins: {bottom: 0.5}});
    await new Promise(requestAnimationFrame);
    expect(document.activeElement).toBe(field);
    expect(container.querySelector('.itulau-input')).toBe(input);
    expect(session.getFormat()).toMatchObject({bold: true, ready: true});
  });

  it('resolves a queued request even if the host closes the editor', async () => {
    await open('Letter');
    session.setAlignment('center');
    const paper = session.setPageSettings({paperSize: 'A4'});
    session.dispose();
    expect(await paper).toBe(false);
  });

  it('keeps the editor and its history when set on a paper size it does not know while on Letter', async () => {
    await open('Letter');
    session.goToPage(0);
    session.setAlignment('center');
    await waitFor(() => session.getFormat().align === 'center');
    const info = session.getInfo();

    expect(await session.setPageSettings({paperSize: 'B5'})).toBe(false);

    expect(session.getFormat().ready).toBe(true);
    expect(session.getInfo()).toBe(info);
    session.undo();
    await waitFor(() => session.getFormat().align === 'left');
  });
});
