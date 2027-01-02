// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The column of a document's top-level nodes. It places their lines,
 * on pages or on one endless page, and keeps only the nodes near the view in the
 * DOM, so a long document costs the browser what a few pages do. The other nodes
 * keep their components and lines out of the document, and spacers hold their
 * place. Nodes that a screen reader passes stay in until the next edit or scroll
 * gesture. Changes are laid out in one pass once they are done, so a change to every
 * node costs one pass, not one per node. Before code reads a node's geometry, the
 * node asks to be put back, and the pass runs then if it is due. Create a column
 * with the document settings, render it, and add the nodes as
 * its children.
 */
import {BranchNode} from '../content/branch_node.ts';
import {Component} from '../ui/component.ts';
import {EditorRenderer} from '../editor_renderer.ts';
import {LeafNode} from '../content/leaf_node.ts';
import {NodeEventType} from '../content/node_event_type.ts';
import {DocumentType} from './document_type.ts';
import {PAGE_GAP_PX} from './document_settings.ts';
import {placeLine} from '../layout/pagination.ts';
import type {ContentRenderingReadyEvent} from '../content/content_rendering_ready_event.ts';
import type {DocumentSettings} from './document_settings.ts';
import type {Line} from '../content/line.ts';
import type {LinePlacement, PageFrame} from '../layout/pagination.ts';
import type {Node} from '../content/node.ts';

/** Nodes asked for out of view, such as the one with the caret, that stay in the DOM. */
const KEPT_NODES = 3;

/** Space around the view kept in the DOM, in view heights, so scrolling finds it ready. */
const OVERSCAN = 1;

/** Scroll events less than this many milliseconds apart can be part of one gesture. */
const SCROLL_INTERVAL_MS = 150;

/** How many of them in a row make a gesture. VoiceOver can scroll twice for one line. */
const GESTURE_SCROLLS = 3;

/** Where layout last put a line. */
interface PlacedLine extends LinePlacement {
  /** Top of the line in the column without the space before it. */
  readonly naturalTop: number;
  readonly height: number;
}

/** Part of the column, in its coordinates. */
interface Span {
  readonly top: number;
  readonly bottom: number;
}

/** The text at the top of the view, which layout keeps in place. */
interface Anchor {
  /** The top-level node with the first line in view, and its index, for a change that replaces it. */
  readonly node: Component;
  readonly index: number;
  /** Where that line starts in the node, counting the separators between list items. */
  readonly offset: number;
  /** How far below the top of the view the line starts; less than 0 when it starts above. */
  readonly distance: number;
}

/** Places the lines of a document's top-level nodes and keeps the nodes near the view in the DOM. */
export class DocumentColumn extends Component {
  /** The element of the nodes and the spacers that stand for nodes out of the DOM. */
  static readonly COLUMN_CSS_CLASS = 'itulau-column';
  static readonly SPACER_CSS_CLASS = 'itulau-column-spacer';
  /** The text area, which also holds the caret and input in both layouts. */
  static readonly FLOW_CSS_CLASS = 'itulau-page-content';
  /** On pages: the layer of page frames behind the column. */
  static readonly PAGES_CSS_CLASS = 'itulau-pages';
  static readonly PAGE_CSS_CLASS = 'itulau-page';

  /**
   * Where layout last placed each line. Without pages, the lines of a node that only moved keep the tops they were
   * placed at: linesInColumn() gives where they are.
   */
  private readonly placements = new WeakMap<Line, PlacedLine>();
  /** Top and bottom of each top-level node in the column, by index. */
  private readonly tops: number[] = [];
  private readonly bottoms: number[] = [];
  /** Children render here, out of the document, until they come near the view. */
  private readonly holder = document.createElement('div');
  private flowElement: HTMLElement | null = null;
  private columnElement: HTMLElement | null = null;
  private pagesElement: HTMLElement | null = null;
  private readonly frames = new Map<number, HTMLElement>();
  private pageCount = 0;
  /** Top-level nodes in the column, in order, and the spacer before each and after the last. */
  private readonly attached: Component[] = [];
  private spacers: HTMLElement[] = [];
  /** Nodes asked for out of view, most recent first. */
  private kept: Component[] = [];
  private scroller: HTMLElement | null = null;
  /** Top-level nodes whose lines changed, or whose top moved, since the last layout. */
  private readonly changed = new Set<Component>();
  private layoutPending = false;
  /** The text at the top of the view before the changes the next layout places. */
  private anchor: Anchor | null = null;
  /** The top of the view, in column coordinates, as of the last update of the nodes in the DOM. */
  private viewTop = 0;
  /** The part of the column whose nodes are in the DOM, apart from the nodes asked for. */
  private loaded: Span | null = null;
  private windowUpdatePending = false;
  private flushQueued = false;
  /** Geometry read while a flush runs must not start another. */
  private flushing = false;
  /** When the last scroll event came, and how many came close together up to it. */
  private lastScrollTime = -Infinity;
  private scrollCount = 0;
  private readonly handleScroll = (event: Event) => {
    const close = event.timeStamp - this.lastScrollTime < SCROLL_INTERVAL_MS;
    this.scrollCount = close ? this.scrollCount + 1 : 1;
    this.lastScrollTime = event.timeStamp;
    this.windowUpdatePending = true;
    this.flush(this.scrollCount < GESTURE_SCROLLS && !this.layoutPending);
  };
  private readonly handleResize = () => {
    this.windowUpdatePending = true;
    this.flush();
  };

  /** Creates the sheet for a document. */
  constructor(private settings: DocumentSettings) {
    super();
  }

  /** Whether the column has page breaks and frames. */
  private get paginated(): boolean {
    return this.settings.getDocumentType() === DocumentType.PAGES;
  }

  /** The input and caret stay in one text area in both layouts. */
  override createDom(): void {
    const element = document.createElement('div');
    const pages = document.createElement('div');
    pages.classList.add(DocumentColumn.PAGES_CSS_CLASS);
    const flow = document.createElement('div');
    flow.classList.add(DocumentColumn.FLOW_CSS_CLASS);
    const column = document.createElement('div');
    column.classList.add(DocumentColumn.COLUMN_CSS_CLASS);
    flow.append(column);
    element.append(pages, flow);
    this.pagesElement = pages;
    this.flowElement = flow;

    // The column keeps the text at the top of the view in place itself; the browser's scroll
    // anchoring would move it a second time.
    column.style.overflowAnchor = 'none';
    this.columnElement = column;
    this.spacers = [this.createSpacer()];
    column.append(this.spacers[0]);
    this.setElementInternal(element);
    this.sizeSheet();
  }

  /** Repaginates the entire sheet. Only a change of text width can change the line breaks. */
  applyPageSettings(settings: DocumentSettings): void {
    this.beginChange();
    const wrap = this.settings.getContentWidthPixel() !== settings.getContentWidthPixel();
    this.settings = settings;
    // The frames and the sheet can change height even when the page count stays the same.
    this.pagesElement!.replaceChildren();
    this.frames.clear();
    this.pageCount = 0;
    this.sizeSheet();
    this.requestLayout(this.getChildAt(0));
    this.requestLayout(this.getChildAt(this.getChildCount() - 1));
    if (wrap) {
      this.forEachChild(node => (node as Node).renderContent());
    }
    this.flush();
  }

  /** The paper width includes the margins on pages. Flow uses the whole width for text. */
  private sizeSheet(): void {
    const element = this.getElementStrict() as HTMLElement;
    element.className = this.paginated ? 'itulau-page-layout' : 'itulau-flow-layout';
    element.style.width = this.settings.getPageWidthPixel() + 'px';
    const margins = this.settings.getMarginsPixel();
    this.flowElement!.style.padding = this.paginated ? `${margins.top}px ${margins.right}px 0 ${margins.left}px` : '';
    this.setPageCount(1);
  }

  /** Children render out of the document; the column holds the ones near the view. */
  override getContentElement(): Element | null {
    return this.holder;
  }

  /** @return The element the caret and the input render into, around the column. */
  getFlowElement(): HTMLElement | null {
    return this.flowElement;
  }

  override enterDocument(): void {
    super.enterDocument();
    this.listen(NodeEventType.RENDERING_READY, this.handleRenderingReady, false, this);
    this.listen(NodeEventType.ATTACH_REQUEST, this.handleAttachRequest, false, this);
    this.listen(NodeEventType.CHILDREN_CHANGE, this.handleChildrenChange, false, this);
    this.scroller = document.getElementById(EditorRenderer.EDITOR_CONTENT_ID);
    this.scroller?.addEventListener('scroll', this.handleScroll, {passive: true});
    window.addEventListener('resize', this.handleResize);
  }

  override exitDocument(): void {
    this.unlisten(NodeEventType.RENDERING_READY, this.handleRenderingReady, false, this);
    this.unlisten(NodeEventType.ATTACH_REQUEST, this.handleAttachRequest, false, this);
    this.unlisten(NodeEventType.CHILDREN_CHANGE, this.handleChildrenChange, false, this);
    this.scroller?.removeEventListener('scroll', this.handleScroll);
    window.removeEventListener('resize', this.handleResize);
    this.scroller = null;
    super.exitDocument();
  }

  /** Inserts or moves a node and marks the affected part of the column for layout. */
  override addChildAt(child: Component | null, index: number, render?: boolean): void {
    if (!child) {
      throw new Error('Provided element must not be null.');
    }
    this.beginChange();
    const from = child.getParent() === this ? this.indexOfChild(child) : -1;
    if (from >= 0) {
      this.tops.splice(from, 1);
      this.bottoms.splice(from, 1);
      // Moving a child takes its element out of the column, into the holder.
      this.detach(child);
    }
    const at = Math.max(0, Math.min(index, this.tops.length));
    // Placed by the render that follows.
    this.tops.splice(at, 0, NaN);
    this.bottoms.splice(at, 0, NaN);

    // Render into the holder: the column takes the element once it comes near the view.
    super.addChildAt(child, index, false);
    if (render && !child.isInDocument()) {
      child.render(this.holder);
    }
    if (from >= 0) {
      // Every node between the two places moves.
      this.requestLayout(this.getChildAt(Math.min(from, at)));
      this.requestLayout(this.getChildAt(Math.min(Math.max(from, at), this.getChildCount() - 1)));
    }
  }

  /** Removes a node and updates the layout from its former position. */
  override removeChild(child: string | Component | null, unrender?: boolean): Component | null {
    const component = typeof child === 'string' ? this.getChild(child) : child;
    const index = component ? this.indexOfChild(component) : -1;
    if (component) {
      this.beginChange();
      this.detach(component);
    }
    const removed = super.removeChild(child, unrender);
    if (index >= 0) {
      this.tops.splice(index, 1);
      this.bottoms.splice(index, 1);
      this.kept = this.kept.filter((node) => node !== removed);
      // The node that takes its place moves up; after the last one, only the page count changes.
      this.requestLayout(index < this.getChildCount() ? this.getChildAt(index) : null);
    }
    return removed;
  }

  /**
   * Takes a node out of the column, with the spacer before it, so the spacers stay
   * one before each node in the column and one after the last.
   */
  private detach(node: Component): void {
    const index = this.attached.indexOf(node);
    if (index < 0) {
      return;
    }
    node.getElement()?.remove();
    this.spacers[index].remove();
    this.spacers.splice(index, 1);
    this.attached.splice(index, 1);
  }

  /** @return The number of pages, at least 1; 1 without pages. */
  getPageCount(): number {
    this.flush();
    return this.pageCount;
  }

  /** @return The page of a line, from 0, or -1 for a line not placed yet. */
  getPageOfLine(line: Line): number {
    this.flush();
    return this.placements.get(line)?.page ?? -1;
  }

  /**
   * @return The top-level node where a page's text starts, and the offset in it of the page's first line; null for
   *     a page past the last one.
   */
  getPageStart(page: number): {node: Node, offset: number} | null {
    this.flush();
    if (page < 0 || page >= this.pageCount) {
      return null;
    }
    const pageTop = page * (this.settings.getPageHeightPixel() + PAGE_GAP_PX);
    for (let i = firstIndexEndingAfter(this.bottoms, pageTop + 0.5); i < this.getChildCount(); i++) {
      const node = this.getChildAt(i) as Node;
      for (const [line, offset] of linesWithOffsets(node, 0)) {
        if ((this.placements.get(line)?.top ?? -1) >= pageTop - 0.5) {
          return {node, offset};
        }
      }
    }
    return null;
  }

  /**
   * @param y Vertical coordinate in the viewport.
   * @return The top-level node in the DOM closest to it, for a point between pages
   *     or in a margin, where no node is.
   */
  getNodeNearY(y: number): Node | null {
    this.flush();
    let closest: Node | null = null;
    let closestDistance = Infinity;
    for (const node of this.attached) {
      const bounds = node.getElement()?.getBoundingClientRect();
      if (!bounds) {
        continue;
      }
      const distance = y < bounds.top ? bounds.top - y : Math.max(0, y - bounds.bottom);
      if (distance < closestDistance) {
        closest = node as Node;
        closestDistance = distance;
      }
    }
    return closest;
  }

  /**
   * Lays out the changes since the last pass, in one pass from the first node that changed: the
   * nodes that changed get their lines placed again, and the nodes after them follow until one
   * stands where it was. Every node from there on keeps its place.
   */
  private layOut(): void {
    this.layoutPending = false;
    const count = this.getChildCount();
    const {first, last} = this.takeChanges();

    // The nodes above the first change keep their places, so the pass starts at the bottom of the
    // node just above it. If that node isn't placed yet, it has no bottom, and the pass starts at the
    // top of the column.
    let start = first;
    let top = first > 0 && first < count ? this.bottoms[first - 1] : 0;
    if (Number.isNaN(top)) {
      start = 0;
      top = 0;
    }

    const frame = this.getFrame();
    for (let i = start; i < count; i++) {
      const pastChanges = i > last;
      if (!frame && pastChanges && !Number.isNaN(this.bottoms[i])) {
        // Without pages, a node below the changes keeps its lines where they are in it, and moves
        // down or up by as much as the nodes above it grew or shrank: only its top and bottom change.
        // Once one is where it was, so is every node after it.
        if (this.tops[i] === top) {
          break;
        }
        this.bottoms[i] += top - this.tops[i];
        this.tops[i] = top;
        top = this.bottoms[i];
        continue;
      }
      const bottom = this.placeLines(i, top, frame, pastChanges);
      if (bottom === null) {
        break;
      }
      top = bottom;
    }

    if (this.paginated) {
      this.setPageCount(this.getLastPage() + 1);
    }
    // Nodes may have come near the view or left it.
    this.windowUpdatePending = true;
  }

  /**
   * Finds the nodes that changed since the last pass, and forgets them.
   * @return The index of the first and of the last of them; first is the node count and last -1
   *     when none changed.
   */
  private takeChanges(): {first: number, last: number} {
    const count = this.getChildCount();
    let first = count;
    let last = -1;
    if (this.changed.size > 0) {
      // The changes are a set of nodes, so one scan of the nodes in order finds the first and the last.
      for (let i = 0; i < count; i++) {
        if (this.changed.has(this.getChildAt(i) as Component)) {
          first = Math.min(first, i);
          last = i;
        }
      }
      this.changed.clear();
    }
    return {first, last};
  }

  /**
   * Places the lines of a node one after another from a top, each on the page it falls on.
   * @param pastChanges Whether the node comes after the last one that changed, so its lines are as
   *     they were.
   * @return The bottom of the node, where the next one starts; null when the pass ends in it.
   */
  private placeLines(index: number, top: number, frame: PageFrame | null, pastChanges: boolean): number | null {
    // The node's top follows its first line, even when the pass ends further down in it.
    this.tops[index] = top;
    for (const line of linesOf(this.getChildAt(index))) {
      const height = this.heightOf(line);
      const placed = this.placements.get(line);
      // Past the changes, a line placed from the same top with the same height lands where it did,
      // and so does every line after it: the pass ends. On pages, this happens once a page break
      // takes up the shift.
      if (frame && pastChanges && placed && placed.naturalTop === top && placed.height === height) {
        return null;
      }
      // On pages, a line that doesn't fit on the rest of its page moves to the top of the next one.
      const placement = frame ? placeLine(top, height, frame) : {page: 0, top, spaceBefore: 0};
      this.place(line, {...placement, naturalTop: top, height});
      top = placement.top + height;
    }
    this.bottoms[index] = top;
    return top;
  }

  private handleRenderingReady(e: ContentRenderingReadyEvent): void {
    const node = e.target as Node;
    this.beginChange();
    node.renderContent(e.getStartLineIndex());
    this.requestLayout(this.topLevelNodeOf(node));
  }

  private handleChildrenChange(e: {target: unknown}): void {
    const node = this.topLevelNodeOf(e.target as Component);
    if (node) {
      this.beginChange();
      this.requestLayout(node);
    }
  }

  /**
   * Gets a node that is about to be measured ready: lays out what changed, and puts the node back
   * in the DOM, where it belongs, if it is out.
   */
  private handleAttachRequest(e: {target: unknown}): void {
    const node = this.topLevelNodeOf(e.target as Component);
    if (!node) {
      return;
    }
    // Keep a node requested from outside the view even if layout brings it in. An edit above a
    // visible node can also take it out of the DOM during the flush.
    const outOfDocument = !node.getElement()?.isConnected;
    this.flush();
    if (outOfDocument || !node.getElement()?.isConnected) {
      this.kept = [node, ...this.kept.filter((kept) => kept !== node)].slice(0, KEPT_NODES);
      if (!this.attached.includes(node)) {
        this.reconcile(new Set([...this.attached, ...this.kept.filter((kept) => kept.getParent() === this)]));
      }
    }
  }

  /** @return The top-level node that is or holds a node. */
  private topLevelNodeOf(node: Component): Component | null {
    let topLevel: Component | null = node;
    while (topLevel && topLevel.getParent() !== this) {
      topLevel = topLevel.getParent();
    }
    return topLevel;
  }

  /** @return How pages hold text, or null for one endless page. */
  private getFrame(): PageFrame | null {
    if (!this.paginated) {
      return null;
    }
    return {
      contentHeight: this.settings.getContentHeightPixel(),
      pitch: this.settings.getPageHeightPixel() + PAGE_GAP_PX,
    };
  }

  private heightOf(line: Line): number {
    return line.getContent().getHeight();
  }

  private place(line: Line, placed: PlacedLine): void {
    // Only layout sets the margin, so the last placement tells what the element has.
    const before = this.placements.get(line)?.spaceBefore ?? 0;
    this.placements.set(line, placed);
    const element = line.getElement() as HTMLElement | null;
    if (element && placed.spaceBefore !== before) {
      element.style.marginTop = placed.spaceBefore > 0 ? `${placed.spaceBefore}px` : '';
    }
  }

  /** @return The page of the last line, or 0 without lines. */
  private getLastPage(): number {
    for (let i = this.getChildCount() - 1; i >= 0; i--) {
      const line = lastLineOf(this.getChildAt(i));
      if (line) {
        return this.placements.get(line)?.page ?? 0;
      }
    }
    return 0;
  }

  /** Sizes the sheet to hold all its page frames. */
  private setPageCount(count: number): void {
    const element = this.getElement() as HTMLElement | null;
    if (!element || count === this.pageCount) {
      return;
    }
    const pitch = this.settings.getPageHeightPixel() + PAGE_GAP_PX;
    element.style.minHeight = this.paginated ? `${count * pitch - PAGE_GAP_PX}px` : '';
    this.pageCount = count;
  }

  /** Asks for a layout once the current changes are done, from a node that changed or moved. */
  private requestLayout(node: Component | null): void {
    if (node) {
      this.changed.add(node);
    }
    this.layoutPending = true;
    if (!this.flushQueued) {
      this.flushQueued = true;
      queueMicrotask(() => {
        this.flushQueued = false;
        this.flush();
      });
    }
  }

  /**
   * Brings the layout and the nodes in the DOM up to date: once the current changes are done, and
   * before code reads geometry or pages.
   * @param keepText Whether the nodes in the DOM stay when the new view is next to them.
   */
  private flush(keepText = false): void {
    if (this.flushing) {
      return;
    }
    this.flushing = true;
    try {
      if (this.layoutPending) {
        this.layOut();
        if (this.anchor) {
          // The DOM takes the new layout first: until then, scrolling stops where the document ended.
          this.updateWindow();
          this.keepAnchor();
        }
      }
      if (this.windowUpdatePending) {
        this.updateWindow(keepText);
      }
    } finally {
      this.flushing = false;
    }
  }

  /**
   * Remembers where the text at the top of the view is before the first change of a layout: the
   * lines of a node that changed no longer tell where they were.
   */
  private beginChange(): void {
    if (!this.layoutPending) {
      this.anchor = this.findAnchor();
    }
  }

  /**
   * @return The first line that starts in view, where the reader is, or the line that the top of
   *     the view cuts when none starts in view; null at the top of the document, where nothing is
   *     above.
   */
  private findAnchor(): Anchor | null {
    const top = this.viewTop;
    if (!this.scroller || top <= 0) {
      return null;
    }
    let cut: Anchor | null = null;
    const first = firstIndexEndingAfter(this.bottoms, top);
    // The line after the cut one is in the same node or in the next one.
    for (let index = first; index < Math.min(first + 2, this.getChildCount()); index++) {
      const node = this.getChildAt(index) as Component;
      for (const [, lineTop, height, offset] of this.linesInColumn(index)) {
        if (lineTop + height > top) {
          const anchor = {node, index, offset, distance: lineTop - top};
          if (lineTop >= top) {
            return anchor;
          }
          cut ??= anchor;
        }
      }
    }
    return cut;
  }

  /** Scrolls by as much as layout moved the text that was at the top of the view, so it stays put. */
  private keepAnchor(): void {
    const anchor = this.anchor;
    this.anchor = null;
    if (!anchor || !this.scroller) {
      return;
    }
    // The anchor's node is usually still at its index. Nodes added or removed above it move it, and it
    // is looked up then. A change can also replace it, as undo does: the node now at its index then
    // stands for it.
    let index = Math.min(anchor.index, this.getChildCount() - 1);
    if (anchor.node.getParent() === this && this.getChildAt(index) !== anchor.node) {
      index = this.indexOfChild(anchor.node);
    }
    if (index < 0) {
      return;
    }
    // An empty item has no characters to match. If the text rewraps, the saved offset can fall inside a line.
    let top = NaN;
    for (const [, lineTop, , offset] of this.linesInColumn(index)) {
      if (offset > anchor.offset) {
        break;
      }
      top = lineTop;
    }
    if (Number.isNaN(top)) {
      return;
    }
    const moved = top - anchor.distance - this.viewTop;
    if (Math.abs(moved) >= 0.5) {
      this.scroller.scrollTop += moved;
      this.viewTop += moved;
      this.windowUpdatePending = true;
    }
  }

  /**
   * The lines of a top-level node, each with its top in the column, height and start offset in the node.
   * An unplaced line has NaN for its top and height. Without pages, lines follow one another from the top of
   * their node.
   */
  private *linesInColumn(index: number): Generator<[line: Line, top: number, height: number, offset: number]> {
    let top = this.tops[index];
    for (const [line, offset] of linesWithOffsets(this.getChildAt(index), 0)) {
      const placed = this.placements.get(line);
      // On pages, a line's top takes in the space that moves it to the next page, so it comes from its
      // placement. Without pages, the placement can be from before the node last moved, so the top
      // comes from the node's. A line not placed yet has no top, and without pages neither have the
      // lines after it.
      const lineTop = !placed ? NaN : this.paginated ? placed.top : top;
      const height = placed?.height ?? NaN;
      yield [line, lineTop, height, offset];
      top = lineTop + height;
    }
  }

  /**
   * Puts the nodes near the view in the DOM, with the nodes asked for, and takes the others out.
   * @param keepText Whether the others stay when the new view is next to them.
   */
  private updateWindow(keepText = false): void {
    this.windowUpdatePending = false;
    if (!this.isInDocument() || !this.columnElement) {
      return;
    }
    const view = this.getView();
    const wanted = new Set<Component>();
    const count = this.getChildCount();
    const first = view ? firstIndexEndingAfter(this.bottoms, view.top) : 0;
    for (let i = first; i < count && (!view || !(this.tops[i] > view.bottom)); i++) {
      wanted.add(this.getChildAt(i) as Component);
    }
    const loaded = this.loaded;
    this.loaded = view;
    if (keepText && view && loaded && view.top <= loaded.bottom && view.bottom >= loaded.top) {
      // Removing earlier text can move VoiceOver to a different line.
      for (const node of this.attached) {
        wanted.add(node);
      }
      this.loaded = {top: Math.min(view.top, loaded.top), bottom: Math.max(view.bottom, loaded.bottom)};
    }
    for (const node of this.kept) {
      if (node.getParent() === this) {
        wanted.add(node);
      }
    }
    this.reconcile(wanted);
    if (this.paginated) {
      this.updateFrames(view);
    }
  }

  /** @return The view with the space around it, in column coordinates, or null without one. */
  private getView(): Span | null {
    const column = this.columnElement;
    if (!column || !column.isConnected) {
      return null;
    }
    let top = 0;
    let bottom = window.innerHeight;
    if (this.scroller) {
      const bounds = this.scroller.getBoundingClientRect();
      top = Math.max(bounds.top, 0);
      bottom = Math.min(bounds.bottom, window.innerHeight);
    }
    const columnTop = column.getBoundingClientRect().top;
    const overscan = Math.max(bottom - top, 400) * OVERSCAN;
    this.viewTop = top - columnTop;
    return {top: top - columnTop - overscan, bottom: bottom - columnTop + overscan};
  }

  /**
   * Makes the column hold the given top-level nodes, in order, with a spacer for
   * the height of the nodes between them.
   */
  private reconcile(wanted: Set<Component>): void {
    if (!this.columnElement) {
      return;
    }
    const order = [...wanted]
        .map((node) => [this.indexOfChild(node), node] as const)
        .filter(([index]) => index >= 0 && !Number.isNaN(this.tops[index]))
        .sort((a, b) => a[0] - b[0]);
    const nodes = order.map(([, node]) => node);
    const gaps: number[] = [];
    let y = 0;
    for (const [index] of order) {
      gaps.push(Math.max(0, this.tops[index] - y));
      y = this.bottoms[index];
    }
    const total = this.bottoms.length > 0 ? this.bottoms[this.bottoms.length - 1] : 0;
    gaps.push(Math.max(0, (Number.isNaN(total) ? y : total) - y));

    // Nodes that stay keep their elements where they are: an element taken out and put back is
    // styled and laid out again, with all its lines. What's left of the wanted nodes once those in
    // the column are taken out are the ones coming in.
    const entered = new Set(nodes);
    for (const node of [...this.attached]) {
      if (!entered.delete(node)) {
        this.detach(node);
      }
    }
    // Nodes out of the DOM leave the content of their lines unbuilt: it is built before they go in.
    for (const node of entered) {
      (node as Node).showContent();
    }
    // The nodes left in the column are in document order, as the wanted ones are, so where the two
    // lists first differ the wanted node is new. It goes in with a spacer of its own, before the
    // spacer of the node after it or the last spacer.
    nodes.forEach((node, i) => {
      if (this.attached[i] !== node) {
        const spacer = this.createSpacer();
        this.spacers[i].before(spacer, node.getElement() as Element);
        this.spacers.splice(i, 0, spacer);
        this.attached.splice(i, 0, node);
      }
    });
    // Spacers take their heights before anything measures the page: a column shorter than the
    // document would cut the scroll position short.
    gaps.forEach((gap, i) => {
      const height = `${gap}px`;
      if (this.spacers[i].style.height !== height) {
        this.spacers[i].style.height = height;
      }
    });
    // Selections drawn out of the document have no line widths: draw them again.
    for (const node of entered) {
      (node as Node).refreshSelection();
    }
  }

  /**
   * Draws the frames of the pages near the view, and drops the others. A frame's `data-page` is its
   * page, from 0.
   */
  private updateFrames(view: Span | null): void {
    const pages = this.pagesElement;
    if (!pages) {
      return;
    }
    const height = this.settings.getPageHeightPixel();
    const pitch = height + PAGE_GAP_PX;
    const marginTop = this.settings.getMarginsPixel().top;
    const first = view ? Math.max(0, Math.floor((view.top + marginTop) / pitch)) : 0;
    const last = view ?
        Math.min(this.pageCount - 1, Math.floor((view.bottom + marginTop) / pitch)) : this.pageCount - 1;
    for (const [page, frame] of this.frames) {
      if (page < first || page > last) {
        frame.remove();
        this.frames.delete(page);
      }
    }
    for (let page = first; page <= last; page++) {
      if (!this.frames.has(page)) {
        const frame = document.createElement('div');
        frame.classList.add(DocumentColumn.PAGE_CSS_CLASS);
        frame.dataset.page = String(page);
        frame.style.top = `${page * pitch}px`;
        frame.style.height = `${height}px`;
        pages.append(frame);
        this.frames.set(page, frame);
      }
    }
  }

  private createSpacer(): HTMLElement {
    const spacer = document.createElement('div');
    spacer.classList.add(DocumentColumn.SPACER_CSS_CLASS);
    return spacer;
  }
}

/** @return The first index whose bottom is at or after a position, by binary search. */
function firstIndexEndingAfter(bottoms: readonly number[], position: number): number {
  let low = 0;
  let high = bottoms.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (bottoms[middle] < position) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low;
}

/** The lines of a node, in order, with those of the nodes inside it. */
function* linesOf(node: Component | null): Generator<Line> {
  if (node instanceof LeafNode) {
    for (let i = 0; i < node.getChildCount(); i++) {
      yield node.getChildAt(i) as Line;
    }
  } else if (node instanceof BranchNode) {
    for (let i = 0; i < node.getChildCount(); i++) {
      yield* linesOf(node.getChildAt(i));
    }
  }
}

/**
 * The lines of a node, in order, with the node offset where each starts. A branch node counts one offset between
 * its children.
 */
function* linesWithOffsets(node: Component | null, start: number): Generator<[Line, number]> {
  let offset = start;
  if (node instanceof LeafNode) {
    for (let i = 0; i < node.getChildCount(); i++) {
      const line = node.getChildAt(i) as Line;
      yield [line, offset];
      offset += line.getContent().getLength();
    }
  } else if (node instanceof BranchNode) {
    for (let i = 0; i < node.getChildCount(); i++) {
      const child = node.getChildAt(i) as Node;
      if (i > 0) {
        offset++;
      }
      yield* linesWithOffsets(child, offset);
      offset += child.getLength();
    }
  }
}

/** @return The last line of a node or of the nodes inside it. */
function lastLineOf(node: Component | null): Line | null {
  if (node instanceof LeafNode) {
    return node.getChildAt(node.getChildCount() - 1);
  }
  if (node instanceof BranchNode) {
    for (let i = node.getChildCount() - 1; i >= 0; i--) {
      const line = lastLineOf(node.getChildAt(i));
      if (line) {
        return line;
      }
    }
  }
  return null;
}
