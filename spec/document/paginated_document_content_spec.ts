// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/document/paginated_document_content.ts, on a document
 * of Letter-size pages.
 */
import {Content} from '../../src/content/content.ts';
import {Document} from '../../src/document/document.ts';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {KeyHandler} from '../../src/events/key_handler.ts';
import {Line} from '../../src/content/line.ts';
import {PAGE_GAP_PX} from '../../src/document/document_settings.ts';
import {Range} from '../../src/range/range.ts';
import {ReturnCommand} from '../../src/command/return_command.ts';
import {dispose} from '../../src/utils/disposable.ts';
import type {Component} from '../../src/ui/component.ts';
import type {Node} from '../../src/content/node.ts';
import type {BranchNodeModel, DocumentModel} from '../../src/typedefs.ts';
import type {PaginatedDocumentContent} from '../../src/document/paginated_document_content.ts';

const LOREM = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Pellentesque interdum dapibus pharetra. ' +
    'Aliquam erat volutpat. Curabitur eget nunc turpis. Sed vulputate tincidunt mauris a rhoncus. Nullam at ' +
    'euismod est, vel congue neque. Vestibulum ante ipsum primis in faucibus orci luctus et ultrices posuere ' +
    'cubilia Curae; Vestibulum justo dui, posuere non tincidunt sit amet, tristique non tellus.';

/** Model of text set in 12pt Liberation Sans. */
function sansText(text: string) {
  return {
    text,
    nodeStyles: {textAlign: 'left' as const},
    styles: text ? {font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: text.length}]}]} : {},
    defaultStyles: {font: {variation: 'Liberation Sans:n4', size: 12}},
  };
}

/** Model of a paragraph set in 12pt Liberation Sans. */
function paragraph(text = LOREM) {
  return {nodeType: 'paragraph' as const, content: sansText(text)};
}

/** Model of a bulleted list of items set in 12pt Liberation Sans. */
function list(texts: string[]): BranchNodeModel {
  return {nodeType: 'list' as const, childNodes: texts.map(
      (text) => ({nodeType: 'list-item' as const, content: sansText(text)}))};
}

describe('PaginatedDocumentContent', () => {
  let container: HTMLElement;
  let doc: Document;

  /** This fixture always renders the document on pages. */
  function layout(): PaginatedDocumentContent {
    return doc.getDocumentContent() as PaginatedDocumentContent;
  }

  afterEach(() => {
    dispose(doc);
    container.remove();
  });

  /** Renders a Letter-size document on pages. */
  function render(content: DocumentModel['content']) {
    container = document.createElement('div');
    container.id = EditorRenderer.EDITOR_CONTENT_ID;
    document.body.appendChild(container);
    doc = new Document(new KeyHandler(document), {
      title: 'Pages',
      settings: {type: 'pages', paperSize: 'Letter'},
      content,
    });
    doc.render(container);
  }

  /**
   * Measures the page frames and lines near the view. Each line gets the index of the page whose text area
   * holds it, or -1 if it falls outside every page.
   */
  function measure() {
    const settings = doc.getDocumentSettings();
    const margins = settings.getMarginsPixel();
    const height = settings.getPageHeightPixel();
    const pitch = height + PAGE_GAP_PX;
    const origin = container.querySelector('.itulau-page-layout')!.getBoundingClientRect().top;
    const pages = [...container.querySelectorAll('.itulau-page')].map((page) => page.getBoundingClientRect());
    const lines = [...container.querySelectorAll('.itulau-line')].map((line) => {
      const {top, bottom} = line.getBoundingClientRect();
      const page = Math.floor((top - origin) / pitch);
      const textTop = origin + page * pitch + margins.top;
      const textBottom = origin + page * pitch + height - margins.bottom;
      return {top, bottom, page: top >= textTop - 0.5 && bottom <= textBottom + 0.5 ? page : -1};
    });
    return {pages, lines};
  }

  /** The number of lines of the document, in or out of the DOM. */
  function countLines() {
    let count = 0;
    for (let i = 0; i < doc.getNodeCount(); i++) {
      count += doc.getNodeAt(i)!.getChildCount();
    }
    return count;
  }

  it('sets every line inside the text area of a page', () => {
    render(Array.from({length: 40}, () => paragraph()));
    const {pages, lines} = measure();

    expect(layout().getPageCount()).toBeGreaterThan(2);
    expect(pages.length).toBeGreaterThan(0);
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.filter((line) => line.page < 0)).toEqual([]);
  });

  it('starts every page after the first at the top of its text area', () => {
    render(Array.from({length: 40}, () => paragraph()));
    const {pages, lines} = measure();
    const marginTop = doc.getDocumentSettings().getMarginsPixel().top;

    for (let page = 1; page < pages.length; page++) {
      const first = lines.find((line) => line.page === page)!;
      expect(first.top).toBeCloseTo(pages[page].top + marginTop, 1);
    }
  });

  it('puts the page gap between pages', () => {
    render(Array.from({length: 40}, () => paragraph()));
    const {pages} = measure();

    for (let page = 1; page < pages.length; page++) {
      expect(pages[page].top - pages[page - 1].bottom).toBeCloseTo(PAGE_GAP_PX, 1);
    }
  });

  it('sets lines in the width between the side margins', () => {
    render([paragraph()]);
    const settings = doc.getDocumentSettings();
    const margins = settings.getMarginsPixel();

    expect(doc.getNodeAt(0)!.getWidth()).toBe(settings.getPageWidthPixel() - margins.left - margins.right);
  });

  it('limits the drawn indent without changing the saved paragraph or nested list', () => {
    const text = 'A small space for a long word';
    const content = {...sansText(text), nodeStyles: {direction: 'rtl' as const, indent: 700}};
    const nested = list([text]);
    nested.nodeStyles = {indent: 300};
    render([{nodeType: 'paragraph', content}, {nodeType: 'list', nodeStyles: {indent: 400}, childNodes: [nested]}]);

    const paragraphNode = doc.getNodeAt(0)!;
    const outer = doc.getNodeAt(1)!;
    const item = outer.getChildAt(0)!.getChildAt(0) as Node;
    for (const node of [paragraphNode, item]) {
      expect(node.getWidth()).toBe(50);
      expect(node.getElementStrict().getBoundingClientRect().width).toBe(50);
      expect(node.getChildCount()).toBe(node.getContent().fragmentText(50).length);
    }
    expect(paragraphNode.getElementStrict().getBoundingClientRect().left)
        .toBeCloseTo(container.querySelector('.itulau-column')!.getBoundingClientRect().left);
    expect(paragraphNode.toModel()).toMatchObject({content: {nodeStyles: {indent: 700}}});
    expect(outer.toModel()).toMatchObject({nodeStyles: {indent: 400}, childNodes: [{nodeStyles: {indent: 300}}]});
  });

  it('outdents a paragraph from where the limited indent draws it', () => {
    render([{nodeType: 'paragraph', content: {...sansText('A narrow column'), nodeStyles: {indent: 2000}}}]);
    const node = doc.getNodeAt(0)!;
    const drawn = () => parseFloat(getComputedStyle(node.getElementStrict()).marginInlineStart);
    const before = drawn();
    expect(node.decreaseIndent()).toBe(true);
    expect(drawn()).toBe(before - 50);
    expect(node.toModel()).toMatchObject({content: {nodeStyles: {indent: before - 50}}});
  });

  it('places the lines again when a paragraph grows', async () => {
    render(Array.from({length: 40}, () => paragraph()));
    const lineCount = countLines();
    const pageCount = layout().getPageCount();

    doc.getNodeAt(0)!.appendText(Content.createFromModel(sansText(` ${LOREM} ${LOREM} ${LOREM}`)));
    // The column lays out the change once it is done.
    await Promise.resolve();
    const after = measure();

    expect(countLines()).toBeGreaterThan(lineCount);
    expect(layout().getPageCount()).toBeGreaterThanOrEqual(pageCount);
    expect(after.lines.filter((line) => line.page < 0)).toEqual([]);
  });

  it('places the lines again when a node is removed', () => {
    render(Array.from({length: 40}, () => paragraph()));
    const pageCount = layout().getPageCount();

    for (let i = 0; i < 20; i++) {
      layout().removeNodeAt(0);
    }
    const {pages, lines} = measure();

    expect(pages.length).toBeLessThan(pageCount);
    expect(lines.filter((line) => line.page < 0)).toEqual([]);
  });

  /** Presses Enter at the end of a top-level node, as many times as asked. */
  async function pressEnterAtEndOf(index: number, times: number) {
    const node = doc.getNodeAt(index)!;
    const offset = node.getRangeOffsetForOffset(node.getLength())!;
    doc.getSelection().setAndUpdateSelection(new Range(offset, offset));
    for (let i = 0; i < times; i++) {
      doc.getCommandManager().executeCommand(new ReturnCommand());
    }
    await Promise.resolve();
  }

  it('places the lines again after Enter adds empty paragraphs', async () => {
    render(Array.from({length: 40}, () => paragraph()));

    await pressEnterAtEndOf(3, 6);

    expect(measure().lines.filter((line) => line.page < 0)).toEqual([]);
  });

  it('places the lines again after Enter adds items to a list and leaves it', async () => {
    render([...Array.from({length: 4}, () => paragraph()), list(['One', 'Two', 'Three']),
      ...Array.from({length: 40}, () => paragraph())]);

    await pressEnterAtEndOf(4, 6);

    expect(measure().lines.filter((line) => line.page < 0)).toEqual([]);
  });

  /** The lines of a node and of the nodes inside it, in order. */
  function linesOf(node: Component): Line[] {
    const lines: Line[] = [];
    node.forEachChild((child) => {
      lines.push(...(child instanceof Line ? [child] : linesOf(child)));
    });
    return lines;
  }

  it('measures each line as tall as it renders', async () => {
    const nested = {nodeType: 'list' as const, childNodes: [
        {nodeType: 'list-item' as const, content: sansText(LOREM)}]};
    const items = list(['One', '', LOREM, 'Three']);
    items.childNodes.splice(2, 0, nested);
    render([paragraph(), paragraph(''), items, paragraph('')]);
    await pressEnterAtEndOf(0, 2);
    const lines: Line[] = [];
    for (let i = 0; i < doc.getNodeCount(); i++) {
      lines.push(...linesOf(doc.getNodeAt(i)!));
    }

    expect(lines.length).toBeGreaterThan(14);
    for (const line of lines) {
      expect(line.getElementStrict().getBoundingClientRect().height).toBeCloseTo(line.getContent().getHeight(), 1);
    }
  });

  it('finds the closest text for a point between pages', () => {
    render(Array.from({length: 40}, () => paragraph()));
    const {pages, lines} = measure();
    const x = pages[0].left + pages[0].width / 2;
    const y = pages[0].bottom + PAGE_GAP_PX / 2;

    const node = layout().getNodeNearY(y);
    const offset = doc.getSelection().getRangeOffsetFromPoint(x, y)!;

    expect(node).not.toBeNull();
    expect(offset).not.toBeNull();
    // The closest line is the last one of the first page or the first one of the second.
    const bounds = offset.getViewportBounds();
    const lastOfFirst = lines.filter((line) => line.page === 0).pop()!;
    const firstOfSecond = lines.find((line) => line.page === 1)!;
    expect([Math.round(lastOfFirst.top), Math.round(firstOfSecond.top)]).toContain(Math.round(bounds.top));
  });

  it('finds where the text of each page starts, in paragraphs and in lists', () => {
    render([...Array.from({length: 8}, () => paragraph()), list(Array.from({length: 30}, () => LOREM)),
      ...Array.from({length: 10}, () => paragraph())]);
    const content = layout();
    const {pages} = measure();
    const marginTop = doc.getDocumentSettings().getMarginsPixel().top;

    expect(content.getPageCount()).toBeGreaterThan(3);
    let checked = 0;
    for (let page = 1; page < content.getPageCount(); page++) {
      const {node, offset} = content.getPageStart(page)!;
      const bounds = node.getRangeOffsetForOffset(offset)!.getViewportBounds();
      // Only the frames of the pages near the view are in the DOM.
      const frame = container.querySelector(`.itulau-page[data-page="${page}"]`);
      if (frame) {
        expect(bounds.top).toBeCloseTo(frame.getBoundingClientRect().top + marginTop, 0);
        checked++;
      }
    }
    expect(checked).toBeGreaterThanOrEqual(2);
    expect(pages.length).toBeGreaterThan(0);
    expect(content.getPageStart(content.getPageCount())).toBeNull();
  });

  it('has one page for an empty document', () => {
    render([paragraph('')]);

    expect(layout().getPageCount()).toBe(1);
    expect(container.querySelectorAll('.itulau-page').length).toBe(1);
  });
});
