// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/layout/pagination.ts.
 */
import {paginate, placeLine} from '../../src/layout/pagination.ts';

describe('pagination', () => {
  // Pages with a text area 100px tall, whose text areas start every 150px.
  const frame = {contentHeight: 100, pitch: 150};

  it('keeps lines that fit on the first page', () => {
    const layout = paginate([20, 30, 40], frame);

    expect(layout.lines).toEqual([
      {page: 0, top: 0, spaceBefore: 0},
      {page: 0, top: 20, spaceBefore: 0},
      {page: 0, top: 50, spaceBefore: 0},
    ]);
    expect(layout.pageCount).toBe(1);
  });

  it('keeps a line that ends exactly at the bottom of the text area', () => {
    expect(paginate([60, 40], frame).lines[1]).toEqual({page: 0, top: 60, spaceBefore: 0});
  });

  it('moves a line that would cross the bottom to the top of the next page', () => {
    const layout = paginate([60, 30, 20], frame);

    // The third line would span 90..110 and moves to the next text area, at 150.
    expect(layout.lines[2]).toEqual({page: 1, top: 150, spaceBefore: 60});
    expect(layout.pageCount).toBe(2);
  });

  it('places the lines after a moved line from the top of its page', () => {
    const layout = paginate([90, 20, 30], frame);

    expect(layout.lines[1]).toEqual({page: 1, top: 150, spaceBefore: 60});
    expect(layout.lines[2]).toEqual({page: 1, top: 170, spaceBefore: 0});
  });

  it('keeps a line taller than the text area at the top of its page', () => {
    const layout = paginate([120, 10], frame);

    expect(layout.lines[0]).toEqual({page: 0, top: 0, spaceBefore: 0});
    // The tall line runs into the bottom margin; the next line starts the next page.
    expect(layout.lines[1]).toEqual({page: 1, top: 150, spaceBefore: 30});
  });

  it('puts lines after a line taller than a whole page on the right page', () => {
    const layout = paginate([10, 320, 10], frame);

    expect(layout.lines[1]).toEqual({page: 1, top: 150, spaceBefore: 140});
    // The tall line ends at 470, on the fourth page (450..550), which has room.
    expect(layout.lines[2]).toEqual({page: 3, top: 470, spaceBefore: 0});
    expect(layout.pageCount).toBe(4);
  });

  it('has one page without lines', () => {
    expect(paginate([], frame)).toEqual({lines: [], pageCount: 1});
  });

  it('places a single line from any position', () => {
    expect(placeLine(140, 10, frame)).toEqual({page: 1, top: 150, spaceBefore: 10});
    expect(placeLine(150, 10, frame)).toEqual({page: 1, top: 150, spaceBefore: 0});
    expect(placeLine(235, 10, frame)).toEqual({page: 1, top: 235, spaceBefore: 0});
    // 245..255 crosses the bottom of the second text area, 150..250.
    expect(placeLine(245, 10, frame)).toEqual({page: 2, top: 300, spaceBefore: 55});
  });
});
