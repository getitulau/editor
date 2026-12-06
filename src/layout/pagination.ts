// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Pagination: places lines on pages from their heights and the page geometry alone, without the DOM.
 * placeLine() places one line from where it would start in the column. paginate() places a whole column of lines
 * from the top of the first page.
 */

/** How pages hold text, in CSS pixels. */
export interface PageFrame {
  /** Height of the text area of a page. */
  readonly contentHeight: number;
  /** Distance from the top of one page's text area to the top of the next one's. */
  readonly pitch: number;
}

/** Where a line goes. */
export interface LinePlacement {
  /** Page of the line, from 0. */
  readonly page: number;
  /** Top of the line in the column, which starts at the top of the first page's text area. */
  readonly top: number;
  /** Space above the line that moves it to the top of the next page; 0 when it stays. */
  readonly spaceBefore: number;
}

/** Placement of a column of lines. */
export interface ColumnLayout {
  /** One placement per line, in order. */
  readonly lines: readonly LinePlacement[];
  /** At least 1: an empty document still has a page. */
  readonly pageCount: number;
}

/**
 * Places a line that would start at `top` in the column. A line that does not fit
 * in the rest of its page's text area moves to the top of the next page. The first
 * line of a page always stays, even if it is taller than the text area.
 */
export function placeLine(top: number, height: number, frame: PageFrame): LinePlacement {
  const page = Math.floor(top / frame.pitch);
  const offset = top - page * frame.pitch;
  if (offset > 0 && offset + height > frame.contentHeight) {
    const nextTop = (page + 1) * frame.pitch;
    return {page: page + 1, top: nextTop, spaceBefore: nextTop - top};
  }
  return {page, top, spaceBefore: 0};
}

/** Places lines of the given heights, in order, from the top of the first page. */
export function paginate(heights: readonly number[], frame: PageFrame): ColumnLayout {
  const lines: LinePlacement[] = [];
  let top = 0;
  for (const height of heights) {
    const placement = placeLine(top, height, frame);
    lines.push(placement);
    top = placement.top + height;
  }
  return {lines, pageCount: lines.length > 0 ? lines[lines.length - 1].page + 1 : 1};
}
