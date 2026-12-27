// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Maps logical offsets to the horizontal positions of a line's directional runs.
 * Runs share the line's grapheme boundaries and measured advances, including justified spaces.
 */
import {DIRECTIONS} from '../base.ts';
import {runStarts, visualOrder} from '../i18n/bidi/order.ts';
import {nextWord} from './word_boundaries.ts';
import type {Content} from './content.ts';

interface Interval {
  left: number;
  width: number;
}

/** Word stops use paragraph offsets. On Windows moving forward stops at the next word. */
interface WordStep {
  content: Content;
  lineStart: number;
  near: boolean;
}

interface Run extends Interval {
  start: number;
  end: number;
  rtl: boolean;
}

/** At a direction change one offset has two edges. Keep the one the pointer or keyboard chose. */
interface LinePosition {
  offset: number;
  x: number;
}

/** A double click needs the letter under the pointer even if the nearer edge belongs to another word. */
export interface LineHit extends LinePosition {
  /** First code point of the grapheme under the pointer. */
  character: number;
}

// Subtracting the line origin can put a caret a fraction of a pixel across a run boundary.
const EPSILON = 1e-6;

export class LineLayout {
  private readonly content: Content;
  private readonly runs: Run[];
  private readonly rtl: boolean;
  private readonly width: number;
  private readonly levels: Uint8Array | null;

  /** Places equal-level runs in visual order, with the origin at the left edge of the text. */
  constructor(content: Content, levels: Uint8Array | null) {
    this.content = content;
    this.rtl = content.isRightToLeft();
    this.levels = levels;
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

  /** Returns the keyboard position of an offset, including the two outside edges of the line. */
  keyboardX(offset: number): number {
    if (offset === 0) {
      return this.rtl ? this.width : 0;
    }
    if (offset === this.content.getLength()) {
      return this.rtl ? 0 : this.width;
    }
    for (let i = 0; i < this.runs.length; ++i) {
      const run = this.runs[i];
      if (offset > run.start && offset < run.end) {
        return this.edge(run, offset);
      }
      if (i > 0 && this.boundary(i) === offset) {
        return run.left;
      }
    }
    return this.xAt(offset);
  }

  /** Chooses the endpoint on the requested side, keeping a partial selection on its own run's edges. */
  collapse(start: number, end: number, right: boolean): LinePosition {
    const run = this.runs.find(run => run.start <= start && end <= run.end);
    if (run && (this.runs.length === 1 || run.start < start || end < run.end)) {
      const offset = right === run.rtl ? start : end;
      return {offset, x: this.edge(run, offset)};
    }
    const first = this.keyboardX(start);
    const last = this.keyboardX(end);
    return right === (first <= last) ? {offset: end, x: last} : {offset: start, x: first};
  }

  /**
   * Walks runs in screen order from the actual caret edge. Each step crosses a whole grapheme
   * or the visible part of a word in this run.
   */
  move(offset: number, x: number, right: boolean, word?: WordStep): LinePosition | null {
    const step = right ? 1 : -1;
    for (let i = right ? 0 : this.runs.length - 1; i >= 0 && i < this.runs.length; i += step) {
      const run = this.runs[i];
      const runRight = run.left + run.width;
      if (!run.width || (right ? runRight <= x + EPSILON : run.left >= x - EPSILON)) {
        continue;
      }
      const forward = right !== run.rtl;
      const direction = forward ? DIRECTIONS.FORWARD : DIRECTIONS.BACKWARD;
      const entry = right ? run.left : runRight;
      const inside = right ? x > entry + EPSILON : x < entry - EPSILON;
      let from = inside ? offset : forward ? run.start : run.end;
      while (forward ? from < run.end : from > run.start) {
        let target: number;
        if (word) {
          const span = nextWord(word.content, word.lineStart + from, direction);
          if (!span) {
            break;
          }
          const start = span.start - word.lineStart;
          const end = span.end - word.lineStart;
          const first = Math.max(run.start, start);
          const last = Math.min(run.end, end);
          if (first >= last) {
            break;
          }
          from = forward ? last : first;
          target = forward !== word.near ? last : first;
          if ((target === run.start || target === run.end) && this.wordContinues(i, right !== word.near, start, end)) {
            continue;
          }
        } else {
          target = this.content.getGraphemeBoundary(from + (forward ? 1 : -1), direction);
          from = target;
        }
        const next = this.edge(run, target);
        // Skip invisible marks and word edges already passed.
        if (right ? next > x + EPSILON : next < x - EPSILON) {
          if (next === run.left || next === runRight) {
            return {offset: this.boundary(next === run.left ? i : i + 1), x: next};
          }
          return {offset: forward || word ? target : this.beforeMarks(target, run), x: next};
        }
      }
    }
    return null;
  }

  /** Finds the nearer edge of the grapheme under the pointer. Beyond the text it gives the line's start or end. */
  hit(x: number, origin = 0): LineHit {
    const length = this.content.getLength();
    if (x < origin || x > origin + this.width || length === 0) {
      const right = x > origin;
      const offset = right === this.rtl ? 0 : length;
      return {offset, x: origin + (right ? this.width : 0), character: Math.max(0, offset - 1)};
    }
    const run = this.runs.find(run => x <= origin + run.left + run.width) ?? this.runs[this.runs.length - 1];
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
      if (previous && left <= previous.left + previous.width + EPSILON) {
        previous.width = right - previous.left;
      } else {
        bands.push({left, width: right - left});
      }
    }

    if (extra && this.rtl) {
      add(-extra, 0);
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
    if (extra && !this.rtl) {
      add(this.width, this.width + extra);
    }
    return bands;
  }

  /** Reaching a direction mark from either side leaves the caret after the same visible letter. */
  private beforeMarks(offset: number, run: Run): number {
    while (offset > run.start) {
      const previous = this.content.getGraphemeBoundary(offset - 1, DIRECTIONS.BACKWARD);
      if (this.content.getOffsetWidth(previous, offset) > 0) {
        break;
      }
      offset = previous;
    }
    return offset;
  }

  /** A word can contain both Hebrew letters and digits. Skip the edge between its visible parts. */
  private wordContinues(index: number, right: boolean, start: number, end: number): boolean {
    const step = right ? 1 : -1;
    for (let i = index + step; this.runs[i]; i += step) {
      const neighbor = this.runs[i];
      if (neighbor.width) {
        const first = Math.max(start, neighbor.start);
        const last = Math.min(end, neighbor.end);
        return first < last && this.content.getOffsetWidth(first, last) > 0;
      }
    }
    return right !== this.rtl ? end > this.content.getLength() : start < 0;
  }

  /** Each shared edge has one keyboard stop, independent of the direction of the step. */
  private boundary(index: number): number {
    while (index < this.runs.length && !this.runs[index].width) {
      ++index;
    }
    const before = this.runs[index - 1];
    const after = this.runs[index];
    if (!before || !after || !after.left) {
      const atLeft = !!after;
      return atLeft === this.rtl ? this.content.getLength() : 0;
    }
    // Prefer the outer run. A left-to-right run inside an embedded right-to-left phrase keeps its own edges.
    const levels = this.levels!;
    const base = this.rtl ? 1 : 0;
    if (enclosedLeftToRight(before, levels, base)) {
      return before.end;
    }
    if (enclosedLeftToRight(after, levels, base)) {
      return after.start;
    }
    if (levels[before.start] < levels[after.start]) {
      return before.rtl ? before.start : before.end;
    }
    return after.rtl ? after.end : after.start;
  }

  /** Measures a logical boundary from the left edge of its run. */
  private edge(run: Run, offset: number): number {
    const start = run.rtl ? offset : run.start;
    const end = run.rtl ? run.end : offset;
    return run.left + (start === run.start && end === run.end ? run.width : this.content.getOffsetWidth(start, end));
  }
}

/** Checks both logical neighbors so an embedded run at a line edge cannot claim the outer stop twice. */
function enclosedLeftToRight(run: Run, levels: Uint8Array, base: number): boolean {
  const outer = levels[run.start] - 1;
  return !run.rtl && outer > base && levels[run.start - 1] === outer && levels[run.end] === outer;
}
