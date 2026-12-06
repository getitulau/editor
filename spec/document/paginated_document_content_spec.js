// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/document/paginated_document_content.ts, on a document
 * of Letter-size pages.
 */
import '../helpers.js';
import {Content} from '../../src/content/content.js';
import {Document} from '../../src/document/document.js';
import {EditorRenderer} from '../../src/editor_renderer.js';
import {FontsManager} from '../../src/fonts/fonts_manager.js';
import {KeyHandler} from '../../src/events/key_handler.js';
import {Line} from '../../src/content/line.js';
import {PAGE_GAP_PX} from '../../src/document/document_settings.js';
import {Range} from '../../src/range/range.js';
import {ReturnCommand} from '../../src/command/return_command.js';
import {dispose} from '../../src/utils/disposable.js';

const LOREM = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Pellentesque interdum dapibus pharetra. ' +
    'Aliquam erat volutpat. Curabitur eget nunc turpis. Sed vulputate tincidunt mauris a rhoncus. Nullam at ' +
    'euismod est, vel congue neque. Vestibulum ante ipsum primis in faucibus orci luctus et ultrices posuere ' +
    'cubilia Curae; Vestibulum justo dui, posuere non tincidunt sit amet, tristique non tellus.';

/** @return {!Object} Model of text set in 12pt Liberation Sans. */
function sansText(text) {
  return {
    text,
    nodeStyles: {textAlign: 'left'},
    styles: text ? {font: [{variation: 'Liberation Sans:n4', size: 12, offsets: [{start: 0, end: text.length}]}]} : {},
    defaultStyles: {font: {variation: 'Liberation Sans:n4', size: 12}},
  };
}

/** @return {!Object} Model of a paragraph set in 12pt Liberation Sans. */
function paragraph(text = LOREM) {
  return {nodeType: 'paragraph', content: sansText(text)};
}

/** @return {!Object} Model of a bulleted list of items set in 12pt Liberation Sans. */
function list(texts) {
  return {nodeType: 'list', childNodes: texts.map((text) => ({nodeType: 'list-item', content: sansText(text)}))};
}

describe('PaginatedDocumentContent', () => {
  /** @type {!HTMLElement} */
  let container;
  /** @type {!Document} */
  let doc;

  beforeAll(async () => {
    await new Promise((resolve) => FontsManager.getInstance().preloadFonts(resolve));
  });

  afterEach(() => {
    dispose(doc);
    container.remove();
  });

  /** Renders a Letter-size document on pages. */
  function render(content) {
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
   * @return {{pages: !Array<!DOMRect>, lines: !Array<{top: number, bottom: number, page: number}>}} The page
   *     frames in the DOM, and each line in the DOM with the page whose text area holds it, or -1. Only the
   *     pages and nodes near the view are in the DOM.
   */
  function measure() {
    const settings = doc.getDocumentSettings();
    const margins = settings.getMarginsPixel();
    const height = settings.getPageHeightPixel();
    const pitch = height + PAGE_GAP_PX;
    const origin = container.querySelector('.itulau-page-layout').getBoundingClientRect().top;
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

  /** @return {number} The number of lines of the document, in or out of the DOM. */
  function countLines() {
    let count = 0;
    for (let i = 0; i < doc.getNodeCount(); i++) {
      count += doc.getNodeAt(i).getChildCount();
    }
    return count;
  }

  it('sets every line inside the text area of a page', () => {
    render(Array.from({length: 40}, () => paragraph()));
    const {pages, lines} = measure();

    expect(doc.getDocumentContent().getPageCount()).toBeGreaterThan(2);
    expect(pages.length).toBeGreaterThan(0);
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.filter((line) => line.page < 0)).toEqual([]);
  });

  it('starts every page after the first at the top of its text area', () => {
    render(Array.from({length: 40}, () => paragraph()));
    const {pages, lines} = measure();
    const marginTop = doc.getDocumentSettings().getMarginsPixel().top;

    for (let page = 1; page < pages.length; page++) {
      const first = lines.find((line) => line.page === page);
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

    expect(doc.getNodeAt(0).getWidth()).toBe(settings.getPageWidthPixel() - margins.left - margins.right);
  });

  it('places the lines again when a paragraph grows', async () => {
    render(Array.from({length: 40}, () => paragraph()));
    const lineCount = countLines();
    const pageCount = doc.getDocumentContent().getPageCount();

    doc.getNodeAt(0).appendText(Content.createFromModel(sansText(` ${LOREM} ${LOREM} ${LOREM}`)));
    // The column lays out the change once it is done.
    await Promise.resolve();
    const after = measure();

    expect(countLines()).toBeGreaterThan(lineCount);
    expect(doc.getDocumentContent().getPageCount()).toBeGreaterThanOrEqual(pageCount);
    expect(after.lines.filter((line) => line.page < 0)).toEqual([]);
  });

  it('places the lines again when a node is removed', () => {
    render(Array.from({length: 40}, () => paragraph()));
    const pageCount = doc.getDocumentContent().getPageCount();

    for (let i = 0; i < 20; i++) {
      doc.getDocumentContent().removeNodeAt(0);
    }
    const {pages, lines} = measure();

    expect(pages.length).toBeLessThan(pageCount);
    expect(lines.filter((line) => line.page < 0)).toEqual([]);
  });

  /** Presses Enter at the end of a top-level node, as many times as asked. */
  async function pressEnterAtEndOf(index, times) {
    const node = doc.getNodeAt(index);
    const offset = node.getRangeOffsetForOffset(node.getLength());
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

  /** @return {!Array<!Line>} The lines of a node and of the nodes inside it, in order. */
  function linesOf(node) {
    const lines = [];
    node.forEachChild((child) => {
      lines.push(...(child instanceof Line ? [child] : linesOf(child)));
    });
    return lines;
  }

  it('measures each line as tall as it renders', async () => {
    const nested = {nodeType: 'list', childNodes: [{nodeType: 'list-item', content: sansText(LOREM)}]};
    const items = list(['One', '', LOREM, 'Three']);
    items.childNodes.splice(2, 0, nested);
    render([paragraph(), paragraph(''), items, paragraph('')]);
    await pressEnterAtEndOf(0, 2);
    const lines = [];
    for (let i = 0; i < doc.getNodeCount(); i++) {
      lines.push(...linesOf(doc.getNodeAt(i)));
    }

    expect(lines.length).toBeGreaterThan(14);
    for (const line of lines) {
      expect(line.getElement().getBoundingClientRect().height).toBeCloseTo(line.getContent().getHeight(), 1);
    }
  });

  it('finds the closest text for a point between pages', () => {
    render(Array.from({length: 40}, () => paragraph()));
    const {pages, lines} = measure();
    const x = pages[0].left + pages[0].width / 2;
    const y = pages[0].bottom + PAGE_GAP_PX / 2;

    const node = doc.getDocumentContent().getNodeNearY(y);
    const offset = doc.getSelection().getRangeOffsetFromPoint(x, y);

    expect(node).not.toBeNull();
    expect(offset).not.toBeNull();
    // The closest line is the last one of the first page or the first one of the second.
    const bounds = offset.getViewportBounds();
    const lastOfFirst = lines.filter((line) => line.page === 0).pop();
    const firstOfSecond = lines.find((line) => line.page === 1);
    expect([Math.round(lastOfFirst.top), Math.round(firstOfSecond.top)]).toContain(Math.round(bounds.top));
  });

  it('finds where the text of each page starts, in paragraphs and in lists', () => {
    render([...Array.from({length: 8}, () => paragraph()), list(Array.from({length: 30}, () => LOREM)),
      ...Array.from({length: 10}, () => paragraph())]);
    const content = doc.getDocumentContent();
    const {pages} = measure();
    const marginTop = doc.getDocumentSettings().getMarginsPixel().top;

    expect(content.getPageCount()).toBeGreaterThan(3);
    let checked = 0;
    for (let page = 1; page < content.getPageCount(); page++) {
      const {node, offset} = content.getPageStart(page);
      const bounds = node.getRangeOffsetForOffset(offset).getViewportBounds();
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

    expect(doc.getDocumentContent().getPageCount()).toBe(1);
    expect(container.querySelectorAll('.itulau-page').length).toBe(1);
  });
});
