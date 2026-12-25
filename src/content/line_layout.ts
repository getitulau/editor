// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Maps logical offsets to the horizontal positions of a line's directional runs.
 * Runs share the line's grapheme boundaries and measured advances, including justified spaces.
 */
import {runStarts, visualOrder} from '../i18n/bidi/order.ts';
import type {Content} from './content.ts';

interface Interval {
  left: number;
  width: number;
}

interface Run extends Interval {
  start: number;
  end: number;
  rtl: boolean;
}

/** Where a pointer lands. At a change of direction one offset has two edges, so the hit keeps the one it chose. */
export interface LineHit {
  offset: number;

  /** The edge nearest to the pointer, where the caret goes. */
  x: number;

  /** First code point of the grapheme under the pointer. */
  character: number;
}

export class LineLayout {
  private readonly content: Content;
  private readonly runs: Run[];
  private readonly width: number;

  /** Places equal-level runs in visual order, with the origin at the left edge of the text. */
  constructor(content: Content, levels: Uint8Array | null) {
    this.content = content;
    const starts = runStarts(levels);
    const order = levels ? visualOrder(starts.map(start => levels[start])) : [0];
    let left = 0;
    this.runs = order.map(index => {
      const start = starts[index];
      const end = starts[index + 1] ?? content.getLength();
      const width = content.getOffsetWidth(start, end);
      const run = {start, end, rtl: levels !== null && levels[start] % 2 === 1, left, width};
      left += width;
      return run;
    });
    this.width = left;
  }

  /** Returns the edge after the preceding letter, or before the first one. */
  xAt(offset: number): number {
    const character = Math.max(offset - 1, 0);
    const run = this.runs.find(run => run.start <= character && character < run.end);
    return run ? this.edge(run, offset) : this.width;
  }

  /** Finds the nearer edge of the grapheme under the pointer. Beyond the text it gives the line's start or end. */
  hit(x: number, origin = 0): LineHit {
    const length = this.content.getLength();
    if (x < origin || length === 0) {
      return {offset: 0, x: origin, character: 0};
    }
    const run = this.runs.find(run => x <= origin + run.left + run.width);
    if (!run) {
      return {offset: length, x: origin + this.width, character: length - 1};
    }
    // Include the origin in the sum so an exact midpoint stays on the same side after rounding.
    let edge = origin + run.left + (run.rtl ? run.width : 0);
    for (let start = run.start; start < run.end;) {
      const end = this.content.getGraphemeBoundary(start + 1);
      const width = this.content.getOffsetWidth(start, end);
      const next = run.rtl ? edge - width : edge + width;
      if (run.rtl ? x >= next : x <= next) {
        const before = run.rtl ? x > edge - width / 2 : x < edge + width / 2;
        const offset = before ? start : end;
        return {offset, x: origin + this.edge(run, offset), character: start};
      }
      edge = next;
      start = end;
    }
    return {offset: run.end, x: origin + this.edge(run, run.end), character: run.end - 1};
  }

  /** Returns disjoint bands from left to right, including the break at the physical end of the line. */
  selection(start: number, end: number, extra: number): Interval[] {
    const bands: Interval[] = [];
    /** Touching spans share a single translucent highlight, even at fractional pixel boundaries. */
    function add(left: number, right: number): void {
      const previous = bands.at(-1);
      if (previous && left <= previous.left + previous.width + 1e-6) {
        previous.width = right - previous.left;
      } else {
        bands.push({left, width: right - left});
      }
    }

    for (const run of this.runs) {
      const from = Math.max(start, run.start);
      const to = Math.min(end, run.end);
      if (from < to) {
        const a = this.edge(run, from);
        const b = this.edge(run, to);
        add(Math.min(a, b), Math.max(a, b));
      }
    }
    if (extra) {
      add(this.width, this.width + extra);
    }
    return bands;
  }

  /** Measures a logical boundary from the left edge of its run. */
  private edge(run: Run, offset: number): number {
    const start = run.rtl ? offset : run.start;
    const end = run.rtl ? run.end : offset;
    return run.left + (start === run.start && end === run.end ? run.width : this.content.getOffsetWidth(start, end));
  }
}
