// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/layout/pagination.ts.
 */
import {type LinePlacement, placeLine} from '../../src/layout/pagination.ts';

describe('pagination', () => {
  // Pages with a text area 100px tall, whose text areas start every 150px.
  const frame = {contentHeight: 100, pitch: 150};

  /** Places each line where the preceding one ends, including any gap between pages. */
  function placeLines(heights: number[]): LinePlacement[] {
    let top = 0;
    return heights.map(height => {
      const line = placeLine(top, height, frame);
      top = line.top + height;
      return line;
    });
  }

  it('keeps lines that fit on the first page', () => {
    const lines = placeLines([20, 30, 40]);

    expect(lines).toEqual([
      {page: 0, top: 0, spaceBefore: 0},
      {page: 0, top: 20, spaceBefore: 0},
      {page: 0, top: 50, spaceBefore: 0},
    ]);
  });

  it('keeps a line that ends exactly at the bottom of the text area', () => {
    expect(placeLine(60, 40, frame)).toEqual({page: 0, top: 60, spaceBefore: 0});
  });

  it('moves a line that would cross the bottom to the top of the next page', () => {
    const lines = placeLines([60, 30, 20]);

    // The third line would span 90..110 and moves to the next text area, at 150.
    expect(lines[2]).toEqual({page: 1, top: 150, spaceBefore: 60});
  });

  it('places the lines after a moved line from the top of its page', () => {
    const lines = placeLines([90, 20, 30]);

    expect(lines[1]).toEqual({page: 1, top: 150, spaceBefore: 60});
    expect(lines[2]).toEqual({page: 1, top: 170, spaceBefore: 0});
  });

  it('keeps a line taller than the text area at the top of its page', () => {
    const lines = placeLines([120, 10]);

    expect(lines[0]).toEqual({page: 0, top: 0, spaceBefore: 0});
    // The tall line runs into the bottom margin; the next line starts the next page.
    expect(lines[1]).toEqual({page: 1, top: 150, spaceBefore: 30});
  });

  it('puts lines after a line taller than a whole page on the right page', () => {
    const lines = placeLines([10, 320, 10]);

    expect(lines[1]).toEqual({page: 1, top: 150, spaceBefore: 140});
    // The tall line ends at 470, on the fourth page (450..550), which has room.
    expect(lines[2]).toEqual({page: 3, top: 470, spaceBefore: 0});
  });

  it('places a single line from any position', () => {
    expect(placeLine(140, 10, frame)).toEqual({page: 1, top: 150, spaceBefore: 10});
    expect(placeLine(150, 10, frame)).toEqual({page: 1, top: 150, spaceBefore: 0});
    expect(placeLine(235, 10, frame)).toEqual({page: 1, top: 235, spaceBefore: 0});
    // 245..255 crosses the bottom of the second text area, 150..250.
    expect(placeLine(245, 10, frame)).toEqual({page: 2, top: 300, spaceBefore: 55});
  });
});
