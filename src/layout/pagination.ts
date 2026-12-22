// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Use placeLine() to position a line on a page from its height and the page geometry.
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
