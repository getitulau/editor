// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/document/document_column.ts. Each spec renders 200 paragraphs into a
 * scroll container 600px tall.
 */
import {Content} from '../../src/content/content.ts';
import {Document} from '../../src/document/document.ts';
import {DocumentColumn} from '../../src/document/document_column.ts';
import {PAGE_GAP_PX} from '../../src/document/document_settings.ts';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {KeyHandler} from '../../src/events/key_handler.ts';
import {Range} from '../../src/range/range.ts';
import {dispose} from '../../src/utils/disposable.ts';
import type {DocumentType} from '../../src/document/document_type.ts';
import type {Node} from '../../src/content/node.ts';
import type {Line} from '../../src/content/line.ts';
import type {List} from '../../src/content/list.ts';
import type {PaginatedDocumentContent} from '../../src/document/paginated_document_content.ts';

const LOREM = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Pellentesque interdum dapibus pharetra. ' +
    'Aliquam erat volutpat. Curabitur eget nunc turpis. Sed vulputate tincidunt mauris a rhoncus. Nullam at ' +
    'euismod est, vel congue neque. Vestibulum ante ipsum primis in faucibus orci luctus et ultrices posuere.';

/** Model of text set in 12pt Liberation Sans. */
function sansText(text: string) {
  return {
    text,
    nodeStyles: {textAlign: 'left' as const},
    styles: {font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: text.length}]}]},
    defaultStyles: {font: {variation: 'Liberation Sans:n4', size: 12}},
  };
}

describe('DocumentColumn', () => {
  let scroller: HTMLElement;
  let doc: Document;

  afterEach(() => {
    dispose(doc);
    scroller.remove();
  });

  /** Renders 200 paragraphs into a scroll container 600px tall. */
  async function render(type: DocumentType = 'pageless') {
    scroller = document.createElement('div');
    scroller.id = EditorRenderer.EDITOR_CONTENT_ID;
    scroller.style.cssText = 'height: 600px; overflow-y: auto;';
    document.body.appendChild(scroller);
    doc = new Document(new KeyHandler(document), {
      title: 'Long',
      settings: {type, paperSize: 'Letter'},
      content: Array.from({length: 200}, () => ({nodeType: 'paragraph' as const, content: sansText(LOREM)})),
    });
    doc.render(scroller);
    // The column updates which nodes are in the DOM once the current changes are done.
    await Promise.resolve();
  }

  const column = () => scroller.querySelector('.itulau-column');

  /** Height of a node from the heights of its lines. */
  function heightOf(node: Node) {
    let height = 0;
    node.forEachChild((line) => {
      height += (line as Line).getContent().getHeight();
    });
    return height;
  }

  /** Top of a node in a pageless column: the height of the nodes before it. */
  function topOf(index: number) {
    let top = 0;
    for (let i = 0; i < index; i++) {
      top += heightOf(doc.getNodeAt(i)!);
    }
    return top;
  }

  const isAttached = (index: number) => doc.getNodeAt(index)!.getElement()!.isConnected;

  it('keeps only the nodes near the view in the DOM', async () => {
    await render();
    const attached = Array.from({length: 200}, (_, i) => i).filter(isAttached);

    expect(attached.length).toBeGreaterThan(0);
    expect(attached.length).toBeLessThan(200);
    expect(isAttached(0)).toBe(true);
    expect(isAttached(199)).toBe(false);
    // Spacers keep the column as tall as all the nodes.
    expect(column()!.getBoundingClientRect().height).toBeCloseTo(topOf(200), 0);
  });

  it('puts a node asked for back in the DOM, in its place', async () => {
    await render();
    const node = doc.getNodeAt(150)!;
    expect(isAttached(150)).toBe(false);

    node.getRangeOffsetForOffset(0);

    expect(isAttached(150)).toBe(true);
    const top = node.getElement()!.getBoundingClientRect().top - column()!.getBoundingClientRect().top;
    expect(top).toBeCloseTo(topOf(150), 0);
  });

  it('follows the view as it scrolls', async () => {
    await render();
    expect(isAttached(5)).toBe(true);

    scroller.scrollTop = topOf(100);
    scroller.dispatchEvent(new Event('scroll'));

    expect(isAttached(100)).toBe(true);
    expect(isAttached(5)).toBe(false);
    // The node with the caret stays, so typing finds it in place.
    expect(isAttached(0)).toBe(true);
  });

  /** Scrolls at a given time without waiting for a browser frame. */
  function scrollAt(top: number, time: number) {
    scroller.scrollTop = top;
    const event = new Event('scroll');
    Object.defineProperty(event, 'timeStamp', {value: time});
    scroller.dispatchEvent(event);
  }

  it('keeps the same paragraphs through separate scroll steps in both directions', async () => {
    await render();
    scrollAt(600, 0);
    scrollAt(1200, 150);
    scrollAt(1800, 300);
    expect(isAttached(5)).toBe(true);

    const rows = column()!.querySelectorAll('.itulau-paragraph');
    scrollAt(1200, 450);
    scrollAt(600, 600);
    scrollAt(0, 750);
    const after = column()!.querySelectorAll('.itulau-paragraph');
    expect(after).toHaveLength(rows.length);
    rows.forEach((row, i) => expect(after[i]).toBe(row));
  });

  it('drops distant paragraphs on the third close scroll and through the rest of the gesture', async () => {
    await render();
    scrollAt(900, 0);
    scrollAt(1800, 149);
    expect(isAttached(5)).toBe(true);
    scrollAt(1850, 298);
    expect(isAttached(5)).toBe(false);
    // The first paragraph stays with the caret. The next one leaves with the window.
    const earlier = column()!.querySelectorAll('.itulau-paragraph')[1];
    scrollAt(2750, 310);
    expect(earlier.isConnected).toBe(false);
  });

  it('starts a new pair of steps after a pause', async () => {
    await render();
    scrollAt(600, 0);
    scrollAt(1200, 10);
    scrollAt(1800, 160);
    scrollAt(2400, 170);
    expect(isAttached(5)).toBe(true);
  });

  it('releases earlier paragraphs on the first edit after reading', async () => {
    await render();
    scrollAt(900, 0);
    scrollAt(1800, 200);
    expect(isAttached(5)).toBe(true);
    doc.getNodeAt(0)!.appendText(Content.createFromModel(sansText('x')));
    await Promise.resolve();
    expect(isAttached(5)).toBe(false);
  });

  it('releases earlier paragraphs on resize', async () => {
    await render();
    scrollAt(900, 0);
    scrollAt(1800, 200);
    expect(isAttached(5)).toBe(true);
    window.dispatchEvent(new Event('resize'));
    expect(isAttached(5)).toBe(false);
  });

  it('keeps earlier text through a list with the caret that is taller than the window', async () => {
    await render();
    doc.insertNodeAt(doc.nodeFromModel({
      nodeType: 'list' as const,
      childNodes: Array.from({length: 120}, () => ({nodeType: 'list-item' as const, content: sansText('item')})),
    }), 100);
    await Promise.resolve();
    // The caret goes to the list while the list is out of the DOM.
    doc.getNodeAt(100)!.getRangeOffsetForOffset(0);
    const top = topOf(100);
    scrollAt(top - 300, 0);
    expect(isAttached(99)).toBe(true);
    scrollAt(top + 300, 200);
    // The window holds only the list.
    scrollAt(top + 900, 400);
    expect(isAttached(99)).toBe(true);
  });

  it('drops the old window on a jump even when the caret already has its paragraph there', async () => {
    await render();
    scrollAt(topOf(100), 0);
    expect(isAttached(100)).toBe(true);
    expect(isAttached(0)).toBe(true);
    scrollAt(0, 300);
    expect(isAttached(100)).toBe(false);
    expect(isAttached(5)).toBe(true);
  });

  it('draws a selection made out of the DOM when its nodes come into view', async () => {
    await render();
    const last = doc.getNodeAt(199)!;
    const range = new Range(doc.getNodeAt(0)!.getRangeOffsetForOffset(0)!,
        last.getRangeOffsetForOffset(last.getLength())!);
    doc.getSelection().setAndUpdateSelection(range);

    scroller.scrollTop = topOf(100);
    scroller.dispatchEvent(new Event('scroll'));

    const overlays = [...doc.getNodeAt(100)!.getElement()!.querySelectorAll('.itulau-selection')];
    expect(overlays.length).toBeGreaterThan(0);
    expect(overlays.every((overlay) => overlay.getBoundingClientRect().width > 0)).toBe(true);
  });

  it('keeps the place of the nodes out of the DOM when a node above grows', async () => {
    await render();

    doc.getNodeAt(0)!.appendText(Content.createFromModel(sansText(` ${LOREM} ${LOREM}`)));
    await Promise.resolve();
    const node = doc.getNodeAt(150)!;
    node.getRangeOffsetForOffset(0);

    const top = node.getElement()!.getBoundingClientRect().top - column()!.getBoundingClientRect().top;
    expect(top).toBeCloseTo(topOf(150), 0);
    expect(column()!.getBoundingClientRect().height).toBeCloseTo(topOf(200), 0);
  });

  it('leaves the nodes in the DOM in place when a node comes in among them', async () => {
    await render();
    const staying = [0, 1, 2, 3, 4].map((i) => doc.getNodeAt(i)!.getElement());
    const removed: globalThis.Node[] = [];
    const observer = new MutationObserver((records) => {
      records.forEach((record) => removed.push(...record.removedNodes));
    });
    observer.observe(column()!, {childList: true});

    doc.insertNodeAt(doc.nodeFromModel({nodeType: 'paragraph' as const, content: sansText(LOREM)}), 2);
    await Promise.resolve();
    observer.takeRecords().forEach((record) => removed.push(...record.removedNodes));
    observer.disconnect();

    expect(isAttached(2)).toBe(true);
    // An element taken out and put back is styled and laid out again, with all its lines.
    expect(staying.filter((element) => removed.includes(element!)).length).toBe(0);
    const children = [...column()!.children];
    children.forEach((child, i) => {
      expect(child.classList.contains('itulau-column-spacer')).toBe(i % 2 === 0);
    });
    expect(children.indexOf(doc.getNodeAt(2)!.getElement()!)).toBe(children.indexOf(staying[1]!) + 2);
  });

  it('keeps a spacer between the nodes in the DOM when one is removed', async () => {
    await render();
    expect(isAttached(2)).toBe(true);

    doc.getDocumentContent().removeNodeAt(2);

    const children = [...column()!.children];
    children.forEach((child, i) => {
      expect(child.classList.contains('itulau-column-spacer')).toBe(i % 2 === 0);
    });
    expect(children.length % 2).toBe(1);
  });

  it('keeps the column height when a node asked for out of view is removed', async () => {
    await render();
    doc.getNodeAt(150)!.getRangeOffsetForOffset(0);
    expect(isAttached(150)).toBe(true);

    doc.getDocumentContent().removeNodeAt(150);
    await Promise.resolve();

    expect(column()!.getBoundingClientRect().height).toBeCloseTo(topOf(199), 0);
    const node = doc.getNodeAt(160)!;
    node.getRangeOffsetForOffset(0);
    const top = node.getElement()!.getBoundingClientRect().top - column()!.getBoundingClientRect().top;
    expect(top).toBeCloseTo(topOf(160), 0);
  });

  it('lays out a change to every node in one pass', async () => {
    await render();
    const place = vi.spyOn(DocumentColumn.prototype, 'place');

    for (let i = 0; i < 200; i++) {
      doc.getNodeAt(i)!.appendText(Content.createFromModel(sansText(` ${LOREM}`)));
    }
    await Promise.resolve();

    // Every node grew, so every line moved: one pass places each line once.
    let lines = 0;
    for (let i = 0; i < 200; i++) {
      lines += doc.getNodeAt(i)!.getChildCount();
    }
    expect(place.mock.calls.length).toBeLessThanOrEqual(lines);
    const node = doc.getNodeAt(150)!;
    node.getRangeOffsetForOffset(0);
    const top = node.getElement()!.getBoundingClientRect().top - column()!.getBoundingClientRect().top;
    expect(top).toBeCloseTo(topOf(150), 0);
  });

  it('moves the nodes below a change without pages, without placing their lines again', async () => {
    await render();
    const place = vi.spyOn(DocumentColumn.prototype, 'place');

    doc.getNodeAt(0)!.appendText(Content.createFromModel(sansText(` ${LOREM}`)));
    await Promise.resolve();

    expect(place.mock.calls.length).toBeLessThanOrEqual(doc.getNodeAt(0)!.getChildCount());
    const node = doc.getNodeAt(150)!;
    node.getRangeOffsetForOffset(0);
    const top = node.getElement()!.getBoundingClientRect().top - column()!.getBoundingClientRect().top;
    expect(top).toBeCloseTo(topOf(150), 0);
    expect(column()!.getBoundingClientRect().height).toBeCloseTo(topOf(200), 0);
  });

  it('lays out a change before code reads the page of a line', async () => {
    await render('pages');
    const content = doc.getDocumentContent() as PaginatedDocumentContent;
    const line = doc.getNodeAt(10)!.getChildAt(0) as Line;
    const page = content.getPageOfLine(line);

    doc.getNodeAt(0)!.appendText(Content.createFromModel(sansText(` ${LOREM}`.repeat(30))));

    expect(content.getPageOfLine(line)).toBeGreaterThan(page);
  });

  it('lays out a change before code reads the geometry of a node in the DOM', async () => {
    await render('pages');
    expect(isAttached(4)).toBe(true);

    // Enough text above to carry the lines below across the end of the first page, read at once.
    doc.getNodeAt(0)!.appendText(Content.createFromModel(sansText(` ${LOREM}`.repeat(16))));
    doc.getNodeAt(4)!.requestAttach();
    expect(isAttached(4)).toBe(true);

    const origin = scroller.querySelector('.itulau-page-layout')!.getBoundingClientRect().top;
    const height = scroller.querySelector('.itulau-page')!.getBoundingClientRect().height;
    const margin = parseFloat(getComputedStyle(scroller.querySelector('.itulau-page-content')!).paddingTop);
    const pitch = height + PAGE_GAP_PX;
    let lastPage = 0;
    // The requested node can be attached even when the paragraphs between it and the view are out.
    for (let i = 1; i <= 8; i++) {
      if (!isAttached(i)) {
        continue;
      }
      doc.getNodeAt(i)!.forEachChild((line) => {
        const box = line.getElement()!.getBoundingClientRect();
        const page = Math.floor((box.top - origin) / pitch);
        const top = box.top - origin - page * pitch;
        expect(top).toBeGreaterThanOrEqual(margin - 0.5);
        expect(top + box.height).toBeLessThanOrEqual(height - margin + 0.5);
        lastPage = Math.max(lastPage, page);
      });
    }
    // The text reached the second page, so some line had to move there.
    expect(lastPage).toBeGreaterThan(0);
  });

  it('keeps the text at the top of the view in place when the nodes above grow', async () => {
    await render();
    const node = doc.getNodeAt(100)!;
    const offset = () => node.getElement()!.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    // The top of the view is in the first line of the node.
    scroller.scrollTop = topOf(100);
    scroller.dispatchEvent(new Event('scroll'));
    scroller.scrollTop += offset() + 5;
    scroller.dispatchEvent(new Event('scroll'));
    const before = offset();
    const scrollTop = scroller.scrollTop;

    for (let i = 0; i < 100; i++) {
      doc.getNodeAt(i)!.appendText(Content.createFromModel(sansText(` ${LOREM}`)));
    }
    await Promise.resolve();

    expect(scroller.scrollTop).toBeGreaterThan(scrollTop);
    expect(offset()).toBeCloseTo(before, 0);
  });

  it('keeps the second of two empty list items in place when the paragraph above grows', async () => {
    await render();
    const list = doc.nodeFromModel({
      nodeType: 'list' as const,
      childNodes: ['one', '', '', 'two'].map(text => ({nodeType: 'list-item' as const, content: sansText(text)})),
    });
    doc.insertNodeAt(list, 1);
    await Promise.resolve();

    const item = (list as List).getChildNodeAt(2)!.getElementStrict();
    const offset = () => item.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    // Cut through the preceding line so this item is the first line that starts in view.
    scroller.scrollTop = offset() - 4;
    scroller.dispatchEvent(new Event('scroll'));
    const before = offset();

    doc.getNodeAt(0)!.appendText(Content.createFromModel(sansText(` ${LOREM}`)));
    await Promise.resolve();

    expect(offset()).toBeCloseTo(before, 0);
  });

  it('keeps the text at the top of the view in place when it changes after the nodes above it moved', async () => {
    await render();
    const node = doc.getNodeAt(100)!;
    const offset = () => node.getElement()!.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    // The top of the view is in the first line of the node.
    scroller.scrollTop = topOf(100);
    scroller.dispatchEvent(new Event('scroll'));
    scroller.scrollTop += offset() + 5;
    scroller.dispatchEvent(new Event('scroll'));
    const before = offset();

    doc.getNodeAt(0)!.appendText(Content.createFromModel(sansText(` ${LOREM}`)));
    await Promise.resolve();
    node.appendText(Content.createFromModel(sansText(` ${LOREM}`)));
    await Promise.resolve();

    expect(offset()).toBeCloseTo(before, 0);
  });

  it('builds the content of the lines of a node only once it comes into the DOM', async () => {
    await render();
    const node = doc.getNodeAt(150)!;
    expect(isAttached(150)).toBe(false);
    expect((node.getChildAt(0) as Line).getContentRootElement()).toBe(null);

    node.appendText(Content.createFromModel(sansText(' Zephyr')));
    await Promise.resolve();
    expect((node.getChildAt(node.getChildCount() - 1) as Line).getContentRootElement()).toBe(null);

    node.getRangeOffsetForOffset(0);

    expect(isAttached(150)).toBe(true);
    expect(node.getElement()!.textContent.replace(/\u200b/g, '')).toContain('Zephyr');
  });

  it('draws only the page frames near the view', async () => {
    await render('pages');
    const pageCount = (doc.getDocumentContent() as PaginatedDocumentContent).getPageCount();

    expect(pageCount).toBeGreaterThan(5);
    expect(scroller.querySelectorAll('.itulau-page').length).toBeLessThan(pageCount);
    expect(scroller.querySelectorAll('.itulau-page').length).toBeGreaterThan(0);
  });
});
