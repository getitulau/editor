// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The selection of a document: its range, how the keyboard and the mouse change it, the
 * caret, and the styles, content and markup of what is selected. Each document creates one; get it with
 * Document#getSelection and listen for SelectionEventType.SELECTION_CHANGED.
 */
import {BaseTextStyle} from '../style/text/base_text_style.ts';
import {BranchNode} from '../content/branch_node.ts';
import {Caret} from '../caret.ts';
import {EditorRenderer} from '../editor_renderer.ts';
import {FontDetails} from '../fonts/font_details.ts';
import {FontsManager} from '../fonts/fonts_manager.ts';
import {Identifiers} from '../shortcuts.ts';
import {LeafNode} from '../content/leaf_node.ts';
import {Node} from '../content/node.ts';
import {Range} from '../range/range.ts';
import {SelectionChangedEvent, SelectionSource} from './selection_changed_event.ts';
import {env} from '../env.ts';
import {setFocusToEditor, isObjectEquals, DIRECTIONS, GRANULARITY} from '../base.ts';
import {getAncestorByClass} from '../utils/dom.ts';
import {getBounds, getComputedStyle} from '../utils/style.ts';
import {unsafeClone} from '../utils/object.ts';
import {dispose} from '../utils/disposable.ts';
import {platform} from '../utils/user_agent.ts';
import {EventTarget} from '../events/event_target.ts';
import {KeyEventType} from '../events/key_handler.ts';
import {KeyCodes} from '../events/key_codes.ts';
import {listen, unlisten} from '../events/events.ts';
import {SelectionScroll} from './selection_scroll.ts';
import type {NodeStyle} from '../style/node/node_style.ts';
import type {
  FontStyleModel, NodeContentModel, NodeModel, NodeStylesModel, OffsetsModel, StyleModelBase,
} from '../typedefs.ts';
import type {TextStyle} from '../style/text/text_style.ts';
import type {BrowserEvent} from '../events/browser_event.ts';
import type {KeyEvent, KeyHandler} from '../events/key_handler.ts';
import type {ShortcutHandler} from '../events/shortcut_handler.ts';
import type {Content} from '../content/content.ts';
import type {StylePreprocessor} from '../content/node.ts';
import type {Document} from '../document/document.js';
import type {Line} from '../content/line.ts';
import type {RangeOffset} from '../range/range_offset.ts';

interface RangeOffsetsInfo {
  topOffset: RangeOffset;
  bottomOffset: RangeOffset;
  topNodeIndex: number;
  bottomNodeIndex: number;
  startNodeIndex: number;
  endNodeIndex: number;
  isReversed: boolean;
}

type TextStyleConfigurations = NonNullable<NodeContentModel['defaultStyles']>;
type FontConfiguration = Omit<FontStyleModel, 'offsets'>;

// TODO: Move and extend the selection by page with Page Up and Page Down.
// TODO: Place the caret more precisely in small, thin and italic text.

/**
 * Distance in pixels from the top or bottom of the scroll container within which the document scrolls:
 * while a mouse selection is dragged there, and to keep the caret off the edge.
 */
const DOCUMENT_CONTENT_SCROLL_DELTA = 25;

export class Selection extends EventTarget {
  private readonly document: Document;

  /** The document element, which receives the mouse presses that start a selection. */
  private readonly eventTarget: Element | null;
  private readonly keyHandler: KeyHandler;
  private readonly caret: Caret;

  /** Whether a mouse selection is being dragged. */
  private isSelectionUsingMouseInProgress: boolean;

  /** The element the document scrolls in. */
  private readonly editorContainerElement: HTMLElement | null;

  /** The last mouse move of a selection drag, which the auto-scroll loop reads on each frame. */
  private scrollDocumentContentBrowserEvent?: BrowserEvent;

  /** Whether the auto-scroll loop of a selection drag runs. */
  private scrollLoopInProgress: boolean;

  /** Null before the first selection and while the document is unselected. */
  private range: Range | null;

  /** Whether an animation frame of the selection auto-scroll loop is pending. */
  private scrollFrameRequested: boolean;

  /**
   * The column to return to after moving up or down past a short line. It is relative to the
   * document content, since the host page can scroll sideways between arrow presses.
   */
  private verticalCaretX: number | null;

  private readonly fontsManager: FontsManager;

  /**
   * @param keyHandler The editor's key handler.
   * @param doc The document whose text it selects.
   */
  constructor(keyHandler: KeyHandler, doc: Document) {
    super();

    this.document = doc;
    this.eventTarget = doc.getElement();
    this.keyHandler = keyHandler;
    this.caret = new Caret();
    this.isSelectionUsingMouseInProgress = false;
    this.editorContainerElement = document.getElementById(EditorRenderer.EDITOR_CONTENT_ID);
    this.scrollLoopInProgress = false;
    this.range = null;
    this.scrollFrameRequested = false;
    this.verticalCaretX = null;
    this.fontsManager = FontsManager.getInstance();

    this.initializeDom();
    this.initializeListeners();
  }

  protected override disposeInternal(): void {
    super.disposeInternal();

    dispose(this.keyHandler);
    dispose(this.caret);

    unlisten(this.eventTarget!, 'mousedown', this.handleMouseDown, false, this);
    unlisten(document, 'mousemove', this.handleMouseMove, true, this);
    unlisten(document, 'mouseup', this.handleMouseUp, true, this);
    unlisten(this.keyHandler, KeyEventType.KEY, this.handleKeyEvent, false, this);
  }

  getDocument(): Document {
    return this.document;
  }

  getCaret(): Caret {
    return this.caret;
  }

  /**
   * Finds where the caret goes when it moves up from an offset: to the line above, or to the start of
   * the node, by granularity. The *_EXPAND granularities extend the selection and handle selecting and
   * unselecting whole lines.
   * @param offsetNodeIndex Index of the offset's top-level node, if the caller knows it.
   * @return A collapsed range there, or null if nothing above can take the caret.
   */
  getClosestPointAboveToOffset(offset: RangeOffset, granularity: GRANULARITY, offsetNodeIndex?: number): Range | null {
    const range = this.range!;
    const doc = this.document;
    const caretX = this.getVerticalCaretX(offset);
    const offsetNode = offset.getNodeOffsetInfo().getRootNode();
    const offsetInfo = offset.getNodeOffsetInfo();
    const startRangeOffset = range.getStartRangeOffset();
    const startRangeViewportBounds = startRangeOffset.getViewportBounds();
    const startRangeLineOffset = startRangeOffset.getNodeOffsetInfo().getLineOffset();
    const nodeIndex = offsetNodeIndex || doc.indexOfNode(offsetNode);
    const neighborNodeIndex = nodeIndex - 1;
    const {isReversed, startNodeIndex} = this.getRangeOffsetsInfo()!;
    let newOffset: RangeOffset | null | undefined;

    switch (granularity) {
      // The start of the current node.
      case GRANULARITY.NODE:
      case GRANULARITY.NODE_EXPAND:
        if (offsetInfo.getBranchNode()) {
          // Inside a branch: the start of the current child, or the child above when already there.
          if (offsetInfo.getNodeOffset() > 0) {
            newOffset = offsetNode.getRangeOffsetForOffset(
                offsetInfo.getBranchNodeOffset()! - offsetInfo.getNodeOffset());
          } else {
            newOffset = (offsetNode as BranchNode).getInnerNodeAboveNodeInOffset(offset);
          }

        } else if (offsetInfo.getNodeOffset() > 0) {
          newOffset = offsetNode.getRangeOffsetForOffset(0);
        }
        break;

      // The line above, at the caret's horizontal position.
      case GRANULARITY.LINE:
        newOffset = offsetNode.getOffsetAbove(offset, caretX);
        break;

      // When the selection starts at the start of a line and the caret is there too, extending up selects
      // or unselects whole lines; otherwise the line above, as for LINE.
      case GRANULARITY.LINE_EXPAND:
        if (offsetNode instanceof LeafNode &&
            offsetInfo.getLineIndex() > 0 &&
            startRangeLineOffset === 0 &&
            caretX === startRangeViewportBounds.left) {
          if (isReversed || range.isCollapsed()) {
            const lineAbove = offsetNode.getChildAt(offsetInfo.getLineIndex() - 1);

            if (lineAbove) {
              newOffset =
                  offsetNode.getRangeOffsetForOffset(offsetInfo.getNodeOffset() - lineAbove.getContent().getLength());
            }
          } else {
            newOffset =
                offsetNode.getRangeOffsetForOffset(offsetInfo.getNodeOffset() - offsetInfo.getLineOffset(), true);
          }

        } else if (offsetNode instanceof BranchNode &&
            startRangeLineOffset === 0 &&
            caretX === startRangeViewportBounds.left &&
            (offsetNode.getChildNodeAt(0) !== offsetInfo.getNode() || offsetInfo.getLineIndex() > 0)) {
          if (isReversed || range.isCollapsed()) {
            let rangeAbove = offsetNode.getOffsetAbove(offset, caretX)!;
            const childRangeOffset = rangeAbove.getNode().getRangeOffsetForOffset(
                rangeAbove.getNodeOffsetInfo().getNodeOffset() - rangeAbove.getNodeOffsetInfo().getLineOffset())!;
            rangeAbove = offsetNode.getRangeOffsetForChildRangeOffset(childRangeOffset);
            let offsetToLookup = rangeAbove.getNodeOffsetInfo().getBranchNodeOffset()!;

            newOffset = offsetNode.getRangeOffsetForOffset(offsetToLookup, false);

          } else {
            let rangeAbove = offsetNode.getOffsetAbove(offset, caretX);
            if (rangeAbove) {
              const childRangeOffset = rangeAbove.getNode().getRangeOffsetForOffset(
                  rangeAbove.getNodeOffsetInfo().getNodeOffset() -
                  rangeAbove.getNodeOffsetInfo().getLineOffset() +
                  rangeAbove.getNodeOffsetInfo().getLine().getContent().getLength())!;
              rangeAbove = offsetNode.getRangeOffsetForChildRangeOffset(childRangeOffset);
              let offsetToLookup = rangeAbove.getNodeOffsetInfo().getBranchNodeOffset()!;
              newOffset = offsetNode.getRangeOffsetForOffset(offsetToLookup, true);
            }
          }

        } else {
          newOffset =
              offsetNode.getOffsetAbove(offset, caretX);
        }
    }

    // Nothing above in this node: look in the node above.
    if (!newOffset && neighborNodeIndex >= 0) {
      const nodeAbove = doc.getNodeAt(neighborNodeIndex)!;

      switch (granularity) {
        // The start of the node above, or of its last leaf for a branch.
        case GRANULARITY.NODE:
        case GRANULARITY.NODE_EXPAND:
          if (nodeAbove instanceof BranchNode) {
            newOffset = nodeAbove.getBottommostLeafNodeOffset();
          } else if (nodeAbove) {
            newOffset = nodeAbove.getRangeOffsetForOffset(0);
          }
          break;

        // The last line of the node above, at the caret's horizontal position.
        case GRANULARITY.LINE:
          newOffset =
              nodeAbove.getBottommostOffsetByX(caretX);
          break;

        // As LINE, or whole lines when extending from the start of a line.
        case GRANULARITY.LINE_EXPAND:
          if (!range.isCollapsed() &&
              !isReversed &&
              startRangeLineOffset === 0 &&
              caretX === startRangeViewportBounds.left) {
            if (neighborNodeIndex < startNodeIndex) {
              newOffset = startRangeOffset;
            } else {
              newOffset = nodeAbove.getRangeOffsetForOffset(nodeAbove.getLength());
            }
          } else {
            newOffset = nodeAbove.getBottommostOffsetByX(caretX);
          }
          break;
      }
    }

    // An offset at a line break can be the end of one line or the start of the next. Returning the start
    // offset itself keeps a collapsed range from having its ends on different lines.
    if (newOffset && range.getStartRangeOffset().equalTo(newOffset)) {
      return new Range(range.getStartRangeOffset(), range.getStartRangeOffset());
    }

    return newOffset != null ? new Range(newOffset, newOffset) : null;
  }

  /**
   * Finds where the caret goes when it moves down from an offset: to the line below, or to the end of
   * the node, by granularity. The *_EXPAND granularities extend the selection and handle selecting and
   * unselecting whole lines.
   * @param offsetNodeIndex Index of the offset's top-level node, if the caller knows it.
   * @return A collapsed range there, or null if nothing below can take the caret.
   */
  getClosestPointBelowToOffset(offset: RangeOffset, granularity: GRANULARITY, offsetNodeIndex?: number): Range | null {
    const caretX = this.getVerticalCaretX(offset);
    const range = this.range!;
    const doc = this.document;
    const startRangeOffset = range.getStartRangeOffset();
    const endRangeOffset = range.getEndRangeOffset();
    const startRangeOffsetInfo = startRangeOffset.getNodeOffsetInfo();
    const startRangeViewportBounds = startRangeOffset.getViewportBounds();
    const endRangeOffsetInfo = endRangeOffset.getNodeOffsetInfo();
    const endRangeNode = endRangeOffset.getNode();
    const offsetNode = offset.getNodeOffsetInfo().getRootNode();
    const offsetInfo = offset.getNodeOffsetInfo();
    const offsetNodeOffset = offsetInfo.getRootNodeOffset();
    const offsetNodeLength = offsetNode.getLength();
    const neighborNodeIndex = offsetNodeIndex ? offsetNodeIndex + 1 : doc.indexOfNode(offsetNode) + 1;
    let newOffset: RangeOffset | null | undefined;

    switch (granularity) {
      // The end of the current node.
      case GRANULARITY.NODE:
      case GRANULARITY.NODE_EXPAND:
        if (offsetInfo.getBranchNode()) {
          // Inside a branch: the end of the current child, or the child below when already there.
          if (offsetInfo.getNodeOffset() !== offsetInfo.getNode().getLength()) {
            newOffset =
                offsetNode.getRangeOffsetForOffset(
                    offsetInfo.getBranchNodeOffset()! -
                    offsetInfo.getNodeOffset() + offsetInfo.getNode().getLength());
          } else {
            newOffset = (offsetNode as BranchNode).getInnerNodeBelowNodeInOffset(offset, true);
          }

        } else if (offsetNodeOffset !== offsetNodeLength) {
          newOffset = offsetNode.getRangeOffsetForOffset(offsetNodeLength);
        }
        break;

      // The line below, at the caret's horizontal position.
      case GRANULARITY.LINE:
        newOffset = offsetNode.getOffsetBelow(offset, caretX);
        break;

      // When the selection starts at the start of a line and the caret is there too, extending down selects
      // or unselects whole lines; otherwise the line below, as for LINE.
      case GRANULARITY.LINE_EXPAND:
        const {isReversed} = this.getRangeOffsetsInfo()!;

        if (!isReversed &&
            startRangeOffsetInfo.getLineOffset() === 0 &&
            startRangeOffsetInfo.getNode().getLength() !== 0 &&
            caretX === startRangeViewportBounds.left) {
          let offsetBelow: number | undefined;

          if (range.isCollapsed()) {
            // Select the current line.
            offsetBelow = offsetNodeOffset +
                endRangeOffsetInfo.getLine().getContent().getLength();
          } else {
            // Select the line below, up to its end.
            if (offsetInfo.getBranchNode()) {
              const innerOffsetBelow = offsetNode.getOffsetBelow(offset, caretX);

              if (innerOffsetBelow) {
                const lineBelow = innerOffsetBelow.getNodeOffsetInfo().getLine();
                const branchNodeOffsetBelow = innerOffsetBelow.getNodeOffsetInfo().getBranchNodeOffset()!;
                offsetBelow =
                    branchNodeOffsetBelow -
                    innerOffsetBelow.getNodeOffsetInfo().getLineOffset() +
                    lineBelow.getContent().getLength();
              }
            } else {
              const lineIndexBelow = endRangeOffsetInfo.getLineIndex() + 1;
              const lineBelow = endRangeNode.getChildAt(lineIndexBelow) as Line | null;
              if (lineBelow) {
                offsetBelow = endRangeOffsetInfo.getNodeOffset() + lineBelow.getContent().getLength();
              }
            }
          }

          if (offsetBelow) {
            const nodeInOffset = offsetInfo.getBranchNode() ? offsetNode : endRangeNode;
            newOffset = nodeInOffset.getRangeOffsetForOffset(offsetBelow, true);
          }
        } else {
          newOffset = offsetNode.getOffsetBelow(offset, caretX);
        }
        break;
    }

    // Nothing below in this node: look in the node below.
    if (!newOffset) {
      const nodeBelow = doc.getNodeAt(neighborNodeIndex);

      switch (granularity) {
        // The end of the node below, or of its first child for a branch.
        case GRANULARITY.NODE:
        case GRANULARITY.NODE_EXPAND:
          if (nodeBelow) {
            let offset =
                nodeBelow instanceof BranchNode ? nodeBelow.getChildNodeAt(0)!.getLength() : nodeBelow.getLength();
            newOffset = nodeBelow.getRangeOffsetForOffset(offset);
          }
          break;

        // The first line of the node below, at the caret's horizontal position.
        case GRANULARITY.LINE:
          if (nodeBelow) {
            newOffset = nodeBelow.getTopmostOffsetByX(caretX);
          }
          break;

        // As LINE, or whole lines when extending forward.
        case GRANULARITY.LINE_EXPAND:
          const {isReversed} = this.getRangeOffsetsInfo()!;

          if (nodeBelow) {
            newOffset = nodeBelow.getTopmostOffsetByX(caretX);
          }

          if (!isReversed) {
            // Extend to the end of this node first; only from there into the node below.
            if (offsetNodeOffset !== offsetNodeLength || !newOffset) {
              newOffset = offsetNode.getRangeOffsetForOffset(offsetNodeLength)!;
            }

            // At the start of the node below, take its whole first line.
            if (newOffset.getNodeOffsetInfo().getNodeOffset() === 0) {
              const newOffsetNode = newOffset.getNodeOffsetInfo().getRootNode();
              let firstLine: Line;
              let firstLineLength: number;

              if (newOffsetNode instanceof BranchNode) {
                firstLine = newOffset.getNodeOffsetInfo().getLine();
              } else {
                firstLine = newOffsetNode.getChildAt(0) as Line;
              }

              firstLineLength = firstLine.getContent().getLength();
              newOffset = newOffsetNode.getRangeOffsetForOffset(firstLineLength, true);
            }
          }
          break;
      }
    }

    return newOffset != null ? new Range(newOffset, newOffset) : null;
  }

  /**
   * Finds where the caret goes when it moves left from an offset, by a character or a word.
   * @param granularity How far to move: GRANULARITY.CHAR or GRANULARITY.WORD.
   * @return A collapsed range there, or null at the start of the document.
   */
  getClosestPointLeftToOffset(offset: RangeOffset, granularity: GRANULARITY): Range | null {
    const range = this.range!;
    const doc = this.document;
    const offsetInfo = offset.getNodeOffsetInfo();
    const leftNodeOffset = offsetInfo.getRootNodeOffset();
    const leftNode = offsetInfo.getRootNode();
    let newOffset: RangeOffset | null | undefined;

    if (leftNodeOffset > 0) {
      newOffset = leftNode.getRangeOffsetAround(leftNodeOffset, DIRECTIONS.BACKWARD, granularity);
    }

    if (!newOffset || newOffset.getNodeOffsetInfo().getRootNodeOffset() === 0 &&
        !range.isCollapsed() && !this.getRangeOffsetsInfo()!.isReversed) {
      const neighborNodeIndex = doc.indexOfNode(leftNode) - 1;

      if (neighborNodeIndex >= 0) {
        let nodeAbove = doc.getNodeAt(neighborNodeIndex)!;
        newOffset = nodeAbove.getRangeOffsetForOffset(nodeAbove.getLength());
      }
    }

    return newOffset != null ? new Range(newOffset, newOffset) : null;
  }

  /**
   * Finds where the caret goes when it moves right from an offset, by a character or a word.
   * @param granularity How far to move: GRANULARITY.CHAR or GRANULARITY.WORD.
   * @return A collapsed range there, or null at the end of the document.
   */
  getClosestPointRightToOffset(offset: RangeOffset, granularity: GRANULARITY): Range | null {
    const range = this.range!;
    const doc = this.document;
    const offsetInfo = offset.getNodeOffsetInfo();
    const rightNodeOffset = offsetInfo.getRootNodeOffset();
    const rightNode = offsetInfo.getRootNode();
    let newOffset: RangeOffset | null | undefined;

    if (rightNodeOffset < rightNode.getLength()) {
      newOffset = rightNode.getRangeOffsetAround(rightNodeOffset, DIRECTIONS.FORWARD, granularity);
    } else {
      const neighborNodeIndex = doc.indexOfNode(rightNode) + 1;
      if (neighborNodeIndex !== doc.getNodeCount()) {
        let node = doc.getNodeAt(neighborNodeIndex)!;
        // For Ctrl+Shift+Right on Windows, the paragraph start is already the next stop.
        if (range.isCollapsed() || this.getRangeOffsetsInfo()!.isReversed ||
            (granularity === GRANULARITY.WORD && platform.isWindows)) {
          newOffset = node.getRangeOffsetForOffset(0);
        } else {
          newOffset = node.getRangeOffsetAround(0, DIRECTIONS.FORWARD, granularity);
        }
      }
    }

    return newOffset != null ? new Range(newOffset, newOffset) : null;
  }

  /**
   * Puts the caret in the document content.
   */
  private initializeDom(): void {
    this.caret.render(this.document.getDocumentContent().getRootElement());
  }

  /**
   * Describes a range by document order: its top and bottom offsets and their top-level node indexes,
   * whatever direction it was made in.
   * @param range The range to describe; the selection's by default.
   * @return Null when there is no range. isReversed is true when the range ends above its start.
   */
  getRangeOffsetsInfo(range?: Range): RangeOffsetsInfo | null {
    const currentRange = range || this.range;

    if (!currentRange) { return null; }

    const doc = this.document;
    const startRangeOffset = currentRange.getStartRangeOffset();
    const endRangeOffset = currentRange.getEndRangeOffset();
    const startNodeOffsetInfo = startRangeOffset.getNodeOffsetInfo();
    const endNodeOffsetInfo = endRangeOffset.getNodeOffsetInfo();
    const startNodeIndex = doc.indexOfNode(startNodeOffsetInfo.getRootNode());
    const endNodeIndex = doc.indexOfNode(endNodeOffsetInfo.getRootNode());
    const topNodeIndex = Math.min(startNodeIndex, endNodeIndex);
    const bottomNodeIndex = Math.max(startNodeIndex, endNodeIndex);
    const startRangeNodeOffset = startNodeOffsetInfo.getRootNodeOffset();
    const endRangeNodeOffset = endNodeOffsetInfo.getRootNodeOffset();

    const isReversed =
        endNodeIndex < startNodeIndex ||
        (startNodeIndex === endNodeIndex && startRangeNodeOffset > endRangeNodeOffset);

    const topOffset = topNodeIndex === startNodeIndex && !isReversed ? startRangeOffset : endRangeOffset;

    const bottomOffset = bottomNodeIndex === endNodeIndex && !isReversed ? endRangeOffset : startRangeOffset;

    return {
      bottomNodeIndex,
      bottomOffset,
      topNodeIndex,
      topOffset,
      startNodeIndex,
      endNodeIndex,
      isReversed,
    };
  }

  private initializeListeners(): void {
    listen(this.eventTarget!, 'mousedown', this.handleMouseDown, false, this);
    // Moves and the release are followed on the whole page, so a drag keeps selecting outside the document.
    listen(document, 'mousemove', this.handleMouseMove, true, this);
    listen(document, 'mouseup', this.handleMouseUp, true, this);
    listen(this.keyHandler, KeyEventType.KEY, this.handleKeyEvent, false, this);
  }

  /**
   * Listens for the selection's shortcuts, Select all.
   */
  registerKeyboardShortcuts(handler: ShortcutHandler): void {
    const selectAllEventType = handler.getEventType(Identifiers.SELECT_ALL);

    listen(handler, selectAllEventType, (e) => { this.selectAll(); });
  }

  /**
   * Moves or extends the selection for arrow, Home and End keys.
   * @param e The key event.
   * @return Whether the key event has been handled.
   */
  private handleKeyEvent(e: KeyEvent): boolean {
    return this.upKeyHandler(e) || this.downKeyHandler(e) ||
        this.leftKeyHandler(e) || this.rightKeyHandler(e) ||
        this.homeKeyHandler(e) || this.endKeyHandler(e);
  }

  /**
   * Right arrow: moves the caret right, by a word with Option (macOS) or Ctrl; Shift extends the selection.
   * @param e The key event.
   * @return Whether the key event has been handled.
   */
  private rightKeyHandler(e: KeyEvent): boolean {
    const range = this.range;

    if (range && e.keyCode === KeyCodes.RIGHT) {
      // On macOS, Cmd+Right goes to the end of the line, as End does.
      if (platform.isMac && e.metaKey) {
        e.keyCode = KeyCodes.END;
        return this.endKeyHandler(e);
      }

      const isAltCtrlKeyPressed = (platform.isMac && e.altKey) || (!platform.isMac && e.ctrlKey);
      const granularity = isAltCtrlKeyPressed ? GRANULARITY.WORD : GRANULARITY.CHAR;

      let newRange: Range | null | undefined;

      if (e.shiftKey) {
        // Shift moves only the end of the selection.
        const rangeRight = this.getClosestPointRightToOffset(range.getEndRangeOffset(), granularity);
        if (rangeRight) {
          newRange = new Range(range.getStartRangeOffset(), rangeRight.getStartRangeOffset());
        }
      } else {
        // A selection collapses to its bottom. A collapsed one moves right.
        const {bottomOffset} = this.getRangeOffsetsInfo()!;
        if (range.isCollapsed()) {
          newRange = this.getClosestPointRightToOffset(bottomOffset, granularity);
        } else {
          newRange = new Range(bottomOffset, bottomOffset);
        }
      }

      if (newRange) {
        this.setAndUpdateSelection(newRange, true);

        e.stopPropagation();
        e.preventDefault();
        return true;
      }
    }

    return false;
  }

  /**
   * Left arrow: moves the caret left, by a word with Option (macOS) or Ctrl; Shift extends the selection.
   * @param e The key event.
   * @return Whether the key event has been handled.
   */
  private leftKeyHandler(e: KeyEvent): boolean {
    const range = this.range;

    if (range && e.keyCode === KeyCodes.LEFT) {
      // On macOS, Cmd+Left goes to the start of the line, as Home does.
      if (platform.isMac && e.metaKey) {
        e.keyCode = KeyCodes.HOME;
        return this.homeKeyHandler(e);
      }

      const isAltCtrlKeyPressed = (platform.isMac && e.altKey) || (!platform.isMac && e.ctrlKey);
      const granularity = isAltCtrlKeyPressed ? GRANULARITY.WORD : GRANULARITY.CHAR;

      let newRange: Range | null | undefined;

      if (e.shiftKey) {
        // Shift moves only the end of the selection.
        const rangeLeft = this.getClosestPointLeftToOffset(range.getEndRangeOffset(), granularity);

        if (rangeLeft) {
          newRange = new Range(range.getStartRangeOffset(), rangeLeft.getStartRangeOffset());
        }
      } else {
        // A selection collapses to its top; a collapsed one moves left.
        const {topOffset} = this.getRangeOffsetsInfo()!;
        if (range.isCollapsed()) {
          newRange = this.getClosestPointLeftToOffset(topOffset, granularity);
        } else {
          newRange = new Range(topOffset, topOffset);
        }
      }

      if (newRange) {
        this.setAndUpdateSelection(newRange, true);

        e.stopPropagation();
        e.preventDefault();
        return true;
      }
    }

    return false;
  }

  /**
   * @param from Where the caret is moving from.
   * @return The target x in the viewport for a move up or down.
   */
  private getVerticalCaretX(from: RangeOffset): number {
    if (this.verticalCaretX == null) {
      return from.getViewportBounds().left;
    }
    const content = this.document.getDocumentContent().getRootElement()!;
    return content.getBoundingClientRect().left + this.verticalCaretX;
  }

  /**
   * Keeps the original column across selection updates made with the up and down arrows.
   * @param range The new selection.
   * @param from Where the caret moved from.
   */
  private setVerticalSelection(range: Range, from: RangeOffset): void {
    const content = this.document.getDocumentContent().getRootElement()!;
    const x = this.verticalCaretX ?? (from.getViewportBounds().left - content.getBoundingClientRect().left);
    this.setAndUpdateSelection(range, true);
    this.verticalCaretX = x;
  }

  /**
   * Down arrow: moves the caret a line down, or to the end of the node with Option (macOS) or Ctrl; Shift
   * extends the selection. The caret keeps its horizontal position from line to line.
   * @param e The key event.
   * @return Whether the key event has been handled.
   */
  private downKeyHandler(e: KeyEvent): boolean {
    const range = this.range;

    if (range && e.keyCode === KeyCodes.DOWN) {
      const isAltCtrlKeyPressed = (platform.isMac && e.altKey) || (!platform.isMac && e.ctrlKey);
      let granularity: GRANULARITY;

      let newRange: Range | null | undefined;
      let from = range.getEndRangeOffset();

      // Shift moves only the end of the selection.
      if (e.shiftKey) {
        granularity = isAltCtrlKeyPressed ? GRANULARITY.NODE_EXPAND : GRANULARITY.LINE_EXPAND;
        let rangeBelow = this.getClosestPointBelowToOffset(from, granularity);
        let newEndRangeOffset = rangeBelow ? rangeBelow.getStartRangeOffset() : null;

        if (newEndRangeOffset) {
          newRange = new Range(range.getStartRangeOffset(), newEndRangeOffset);
        }
      } else {
        // The caret moves down from the bottom of the selection.
        const {bottomOffset, bottomNodeIndex} = this.getRangeOffsetsInfo()!;
        from = bottomOffset;

        granularity = isAltCtrlKeyPressed ? GRANULARITY.NODE : GRANULARITY.LINE;
        newRange = this.getClosestPointBelowToOffset(from, granularity, bottomNodeIndex);
      }

      if (newRange) {
        this.setVerticalSelection(newRange, from);

        e.stopPropagation();
        e.preventDefault();
        return true;
      }
    }

    return false;
  }

  /**
   * Up arrow: moves the caret a line up, or to the start of the node with Option (macOS) or Ctrl; Shift
   * extends the selection. The caret keeps its horizontal position from line to line.
   * @param e The key event.
   * @return Whether the key event has been handled.
   */
  private upKeyHandler(e: KeyEvent): boolean {
    const range = this.range;

    if (range && e.keyCode === KeyCodes.UP) {
      const isAltCtrlKeyPressed = (platform.isMac && e.altKey) || (!platform.isMac && e.ctrlKey);
      let newRange: Range | null | undefined;
      let from = range.getEndRangeOffset();
      let granularity: GRANULARITY;

      // Shift moves only the end of the selection.
      if (e.shiftKey) {
        granularity = isAltCtrlKeyPressed ? GRANULARITY.NODE_EXPAND : GRANULARITY.LINE_EXPAND;
        const endRangeOffsetInfo = from.getNodeOffsetInfo();
        let rangeAbove = this.getClosestPointAboveToOffset(from, granularity);
        let newEndRangeOffset = rangeAbove ? rangeAbove.getStartRangeOffset() : null;

        // Nothing above the first line: extend to the start of the node.
        if (newEndRangeOffset == null &&
            endRangeOffsetInfo.getLineIndex() === 0 &&
            endRangeOffsetInfo.getLineOffset() > 0) {
          newEndRangeOffset = from.getNode().getRangeOffsetForOffset(0);
          this.verticalCaretX = null;
        }

        if (newEndRangeOffset) {
          newRange = new Range(range.getStartRangeOffset(), newEndRangeOffset);
        }
      } else {
        // The caret moves up from the top of the selection.
        granularity = isAltCtrlKeyPressed ? GRANULARITY.NODE : GRANULARITY.LINE;
        const {topOffset, topNodeIndex} = this.getRangeOffsetsInfo()!;
        from = topOffset;
        newRange = this.getClosestPointAboveToOffset(from, granularity, topNodeIndex);
      }

      if (newRange) {
        this.setVerticalSelection(newRange, from);

        e.stopPropagation();
        e.preventDefault();
        return true;
      }
    }

    return false;
  }

  /**
   * Home: moves the caret to the start of the line the selection ends on; Shift extends the selection
   * there.
   * @param e The key event.
   * @return Whether the key event has been handled.
   */
  private homeKeyHandler(e: KeyEvent): boolean {
    const range = this.range;

    if (range && e.keyCode === KeyCodes.HOME) {
      const currentOffsetInfo = range.getEndRangeOffset().getNodeOffsetInfo();
      const node = currentOffsetInfo.getRootNode();
      const nodeOffset = currentOffsetInfo.getRootNodeOffset();
      const endOffset = nodeOffset - currentOffsetInfo.getLineOffset();
      const endRangeOffset = node.getRangeOffsetForOffset(endOffset)!;
      let startRangeOffset = e.shiftKey ? range.getStartRangeOffset() : endRangeOffset;

      this.setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset), true);
      e.stopPropagation();
      e.preventDefault();
      return true;
    }

    return false;
  }

  /**
   * End: moves the caret to the end of the line the selection ends on; Shift extends the selection there.
   * @param e The key event.
   * @return Whether the key event has been handled.
   */
  private endKeyHandler(e: KeyEvent): boolean {
    const range = this.range;

    if (range && e.keyCode === KeyCodes.END) {
      const currentOffsetInfo = range.getEndRangeOffset().getNodeOffsetInfo();
      const endRangeNode = currentOffsetInfo.getNode();
      const documentNode = currentOffsetInfo.getRootNode();
      const documentNodeOffset = currentOffsetInfo.getRootNodeOffset();
      const line = currentOffsetInfo.getLine().getContent();
      let endOffset = documentNodeOffset + line.getLength() - currentOffsetInfo.getLineOffset();

      // Stop before a wrapping space. Inside a long word the break itself belongs to both lines.
      if (endRangeNode.getChildCount() - 1 !== currentOffsetInfo.getLineIndex() && /\s$/.test(line.getText())) {
        endOffset -= 1;
      }

      const endRangeOffset = documentNode.getRangeOffsetForOffset(endOffset, true)!;
      let startRangeOffset = e.shiftKey ? range.getStartRangeOffset() : endRangeOffset;

      this.setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset), true);
      e.stopPropagation();
      e.preventDefault();

      return true;
    }

    return false;
  }

  /**
   * Starts a selection: a click places the caret (Shift extends the selection), a double click selects
   * a word, a triple click the whole paragraph or list item.
   * @param e Mouse event to handle.
   */
  private handleMouseDown(e: BrowserEvent): void {
    setFocusToEditor();

    if (e.isMouseActionButton()) {
      const browserEvent = e.getBrowserEvent() as MouseEvent;
      let newRange: Range | null | undefined;

      if (browserEvent.detail === 1) {
        this.isSelectionUsingMouseInProgress = true;
        const rangeOffset = this.getRangeOffsetFromPoint(e.clientX, e.clientY);

        if (rangeOffset) {
          let startSelectionOffset: RangeOffset;

          if (e.shiftKey) {
            startSelectionOffset = this.range!.getStartRangeOffset();
          } else {
            startSelectionOffset = rangeOffset;
          }

          newRange = new Range(startSelectionOffset, rangeOffset);
        }
      }

      if (browserEvent.detail === 2) {
        newRange = this.getWordRangeOffsetFromPoint(e.clientX, e.clientY);
      }

      if (browserEvent.detail === 3) {
        const rangeInPoint = this.getRangeOffsetFromPoint(e.clientX, e.clientY)!;
        const offsetInfo = rangeInPoint.getNodeOffsetInfo();

        if (offsetInfo.getBranchNode() != null) {
          const nodeInPoint = offsetInfo.getBranchNode() as BranchNode;
          const innerNode = offsetInfo.getNode();
          const innerNodeStartOffset = innerNode.getRangeOffsetForOffset(0)!;
          const innerNodeEndOffset = innerNode.getRangeOffsetForOffset(innerNode.getLength())!;
          const startBranchNodeOffset = nodeInPoint.getRangeOffsetForChildRangeOffset(innerNodeStartOffset);
          const endBranchNodeOffset = nodeInPoint.getRangeOffsetForChildRangeOffset(innerNodeEndOffset);

          newRange = new Range(startBranchNodeOffset, endBranchNodeOffset);
        } else {
          const nodeInPoint = rangeInPoint.getNode();

          newRange = new Range(
              nodeInPoint.getRangeOffsetForOffset(0)!,
              nodeInPoint.getRangeOffsetForOffset(nodeInPoint.getLength())!);
        }
      }

      if (newRange) {
        this.setAndUpdateSelection(newRange, false);
      }
    }

    e.stopPropagation();
    e.preventDefault();
  }

  /**
   * Extends a mouse selection to the pointer, and scrolls while the pointer is near the top or bottom
   * of the scroll container.
   * @param e Mouse event to handle.
   */
  private handleMouseMove(e: BrowserEvent): void {
    this.scrollDocumentContentBrowserEvent = e;

    if (this.isSelectionUsingMouseInProgress) {
      const containerBounds = this.getViewBounds();
      const containerElement = this.editorContainerElement!;
      const containerScrollTop = containerElement.scrollTop;
      const containerScrollHeight = containerElement.scrollHeight;
      const containerClientHeight = containerElement.clientHeight;
      const isScrollBottom = containerScrollHeight - containerScrollTop === containerClientHeight;
      const delta = DOCUMENT_CONTENT_SCROLL_DELTA;
      const isScrollDocumentContent =
          e.clientY <= containerBounds.top + delta && containerScrollTop > 0 ||
          e.clientY >= containerBounds.top + containerBounds.height - delta && !isScrollBottom;

      if (isScrollDocumentContent) {
        this.scrollLoopInProgress = true;
        this.scrollDocumentByMouseMove();
      } else {
        this.scrollLoopInProgress = false;
        this.expandSelectionToPoint(e.clientX, e.clientY);
      }
    }
  }

  /**
   * The auto-scroll loop of a mouse selection: while the pointer stays near the top or bottom edge,
   * scrolls once per animation frame, faster the further out the pointer is, and extends the selection
   * to the pointer.
   */
  private scrollDocumentByMouseMove(): void {
    if (!this.scrollLoopInProgress || this.scrollFrameRequested) {
      return;
    }

    this.scrollFrameRequested = true;
    requestAnimationFrame(() => {
      this.scrollFrameRequested = false;
      if (!this.scrollLoopInProgress) {
        return;
      }

      const containerBounds = this.getViewBounds();
      const e = this.scrollDocumentContentBrowserEvent!;
      const cursorY = e.clientY;
      const delta = DOCUMENT_CONTENT_SCROLL_DELTA;
      let deltaY = 0;

      if (cursorY <= containerBounds.top + delta) {
        deltaY = -Math.abs(containerBounds.top - cursorY + delta);
      } else if (cursorY >= containerBounds.top + containerBounds.height - delta) {
        deltaY = Math.abs((cursorY - containerBounds.height - containerBounds.top + delta) * 2);
      }

      if (deltaY !== 0) {
        this.editorContainerElement!.scrollTop += deltaY;
        this.expandSelectionToPoint(e.clientX, e.clientY);
        this.scrollDocumentByMouseMove();
      }
    });
  }

  /**
   * Selects the whole document.
   */
  private selectAll(): void {
    if (this.range) {
      const doc = this.document;
      const lastNode = doc.getNodeAt(doc.getNodeCount() - 1)!;
      const startRangeOffset = doc.getNodeAt(0)!.getRangeOffsetForOffset(0)!;
      const endRangeOffset = lastNode.getRangeOffsetForOffset(lastNode.getLength())!;
      this.setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));
    }
  }

  /**
   * Moves the end of the selection to the text at a point.
   * @param x Horizontal coordinate in the viewport.
   * @param y Vertical coordinate in the viewport.
   */
  expandSelectionToPoint(x: number, y: number): void {
    let rangeOffsetToExpand = this.getRangeOffsetFromPoint(x, y);
    if (rangeOffsetToExpand) {
      this.expandSelectionToRangeOffset(rangeOffsetToExpand);
    }
  }

  /**
   * Moves the end of the selection to an offset, redrawing only the nodes whose selection changes.
   * Unlike setAndUpdateSelection, it dispatches no event; a mouse selection dispatches one when it ends.
   */
  expandSelectionToRangeOffset(rangeOffsetToExpand: RangeOffset): void {
    let range = this.range;

    if (range && !rangeOffsetToExpand.equalTo(range.getEndRangeOffset())) {
      const caret = this.caret;
      const doc = this.document;
      const startNode = range.getStartRangeOffset().getNodeOffsetInfo().getRootNode();
      const endNode = range.getEndRangeOffset().getNodeOffsetInfo().getRootNode();
      const nodeToExpand = rangeOffsetToExpand.getNodeOffsetInfo().getRootNode();
      const startNodeIndex = doc.indexOfNode(startNode);
      const endNodeIndex = doc.indexOfNode(endNode);
      const nodeInPointIndex = doc.indexOfNode(nodeToExpand);
      let startRangeNodeOffset = range.getStartRangeOffset().getNodeOffsetInfo().getRootNodeOffset();
      let inPointNodeOffset = rangeOffsetToExpand.getNodeOffsetInfo().getRootNodeOffset();
      let newEndOffset = rangeOffsetToExpand;
      let newRange = new Range(range.getStartRangeOffset(), newEndOffset);
      let loopNode: Node;

      caret.updateCaretPositionFromRangeOffset(newEndOffset);

      if (nodeInPointIndex === startNodeIndex && inPointNodeOffset === startRangeNodeOffset) {
        // Back at the start: the selection collapses to the caret.
        this.unselectDocument();
        caret.show();
      } else {
        caret.hide();
        if (nodeToExpand !== endNode) {
          // Unselect the nodes between the old end and the new one that leave the selection.
          if (endNodeIndex < nodeInPointIndex &&
              startNodeIndex >= nodeInPointIndex) {
            for (let i = endNodeIndex; i < nodeInPointIndex; i++) {
              loopNode = doc.getNodeAt(i)!;
              loopNode.unselect();
            }
          } else if (endNodeIndex > nodeInPointIndex &&
              startNodeIndex <= nodeInPointIndex) {
            for (let i = nodeInPointIndex + 1; i <= endNodeIndex; i++) {
              loopNode = doc.getNodeAt(i)!;
              loopNode.unselect();
            }
          }
        }

        // Whether the selection now ends above its start.
        let isReversed =
            nodeInPointIndex < startNodeIndex ||
            (startNodeIndex === nodeInPointIndex &&
                startRangeNodeOffset > inPointNodeOffset);

        let topNodeIndex = Math.min(startNodeIndex, nodeInPointIndex);
        let bottomNodeIndex = Math.max(startNodeIndex, nodeInPointIndex);

        for (let i = topNodeIndex; i <= bottomNodeIndex; i++) {
          let startOffset: number, endOffset: number | undefined;
          loopNode = doc.getNodeAt(i)!;

          if (isReversed) {
            startOffset = i === topNodeIndex ? inPointNodeOffset : 0;
            endOffset = i === bottomNodeIndex ? startRangeNodeOffset : undefined;
          } else {
            startOffset = i === topNodeIndex ? startRangeNodeOffset : 0;
            endOffset = i === bottomNodeIndex ? inPointNodeOffset : undefined;
          }

          loopNode.select(startOffset, endOffset, i + 1 <= bottomNodeIndex, false);
        }
      }

      this.setSelectionRange(newRange);
    }
  }

  /**
   * Sets the selection and redraws it: the nodes' highlights and the caret. Dispatches
   * SelectionEventType.SELECTION_CHANGED.
   * @param range The new range.
   * @param scrollToSelection How to scroll to it: true keeps its end in
   *    view; SelectionScroll.RESTORE keeps the view while some of it is in view. No scrolling by default.
   */
  setAndUpdateSelection(range: Range, scrollToSelection?: boolean | SelectionScroll): void {
    const caret = this.caret;
    const doc = this.document;
    const isCollapsed = range.isCollapsed();

    this.verticalCaretX = null;

    // An edit can join text on either side of the caret. Place it after the new grapheme.
    // A visible selection includes both end graphemes, even when made backwards.
    const info = this.getRangeOffsetsInfo(range)!;
    const topOffset = graphemeBoundary(info.topOffset, isCollapsed ? DIRECTIONS.FORWARD : DIRECTIONS.BACKWARD);
    const bottomOffset = info.bottomOffset === info.topOffset ?
        topOffset : graphemeBoundary(info.bottomOffset, DIRECTIONS.FORWARD);
    if (topOffset !== info.topOffset || bottomOffset !== info.bottomOffset) {
      range = info.isReversed ? new Range(bottomOffset, topOffset) : new Range(topOffset, bottomOffset);
    }

    // Only the nodes that leave the selection are unselected:
    // the others are selected again below and redraw only if their part changes.
    const {bottomNodeIndex, topNodeIndex} = info;
    this.unselectOutside(topNodeIndex, bottomNodeIndex);
    const topNodeOffset = topOffset.getNodeOffsetInfo().getRootNodeOffset();
    const bottomNodeOffset = bottomOffset.getNodeOffsetInfo().getRootNodeOffset();

    for (let i = topNodeIndex; i <= bottomNodeIndex; i++) {
      const startOffset = i === topNodeIndex ? topNodeOffset : 0;
      const endOffset = i === bottomNodeIndex ? bottomNodeOffset : undefined;
      doc.getNodeAt(i)!.select(startOffset, endOffset, i + 1 <= bottomNodeIndex, isCollapsed);
    }

    this.setSelectionRange(range, scrollToSelection);
    caret.updateCaretPositionFromRangeOffset(range.getEndRangeOffset());
    if (isCollapsed) {
      caret.show();
    } else {
      caret.hide();
    }

    this.dispatchEvent(new SelectionChangedEvent(this, range, SelectionSource.KEYBOARD));
  }

  /**
   * Removing text before an insertion can temporarily join its neighbors into one grapheme.
   * Keep the exact insertion point in that case without drawing a caret inside the grapheme.
   * @param range Where the edit goes.
   * @param scroll How to scroll to a visible selection.
   */
  setSelectionForEdit(range: Range, scroll: boolean | SelectionScroll): void {
    const info = range.getStartRangeOffset().getNodeOffsetInfo();
    const offset = info.getNodeOffset();
    if (range.isCollapsed() && info.getNode().getContent().getGraphemeBoundary(offset) !== offset) {
      this.setSelectionRange(range);
    } else {
      this.setAndUpdateSelection(range, scroll);
    }
  }

  /**
   * Handles mouseup event.
   * @param e Mouse event to handle.
   */
  private handleMouseUp(e: BrowserEvent): void {
    if (e.isMouseActionButton() && this.isSelectionUsingMouseInProgress) {
      this.isSelectionUsingMouseInProgress = false;
      this.scrollLoopInProgress = false;

      const range = this.range;
      if (range !== null) {
        this.dispatchEvent(new SelectionChangedEvent(this, range, SelectionSource.MOUSE));
      }
    }
  }

  /**
   * Unselects the nodes of the current selection outside the given ones, and
   * clears the current selection range.
   * @param topNodeIndex First node to keep.
   * @param bottomNodeIndex Last node to keep.
   */
  private unselectOutside(topNodeIndex: number, bottomNodeIndex: number): void {
    const range = this.range;

    if (range) {
      this.forEachNodeInSelection((loopNode, loopNodeIndex) => {
        if (loopNodeIndex < topNodeIndex || loopNodeIndex > bottomNodeIndex) {
          loopNode.unselect();
        }
      });

      if (range.isCollapsed()) {
        this.caret.hide();
      }
      this.range = null;
    }
  }

  /** Unselects every node and hides the caret, leaving no range. */
  unselectDocument(): void {
    const range = this.range;

    if (range) {
      this.forEachNodeInSelection((loopNode) => {
        loopNode.unselect();
      });

      if (range.isCollapsed()) {
        this.caret.hide();
      }
      this.range = null;
    }
  }

  /**
   * Applies a text style to the selected text. Does nothing for a collapsed selection.
   * @param configuration The style's configuration.
   * @param stylePreprocessor
   *    Turns the configuration into the one to apply, for each styled part of each selected node. It gets:
   *    - the given configuration;
   *    - the style's configuration on that part of the node;
   *    - the node's content;
   *    - data.
   * @param data Data for stylePreprocessor.
   * @param thisArg `this` for stylePreprocessor; the content by default.
   */
  updateContentStyle(textStyle: TextStyle, configuration: Record<string, unknown>,
      stylePreprocessor?: StylePreprocessor, data?: object, thisArg?: object): void {
    const range = this.range;

    if (range && !range.isCollapsed()) {
      this.forEachNodeInSelection((loopNode, loopNodeIndex, startOffset, endOffset) => {
        if (stylePreprocessor) {
          loopNode.modifyTextStylesAndUpdate(
              startOffset, endOffset, textStyle, configuration, stylePreprocessor, data, thisArg);
        } else {
          loopNode.applyTextStyle(textStyle, configuration, startOffset, endOffset);
        }
      });

      // The styled text is laid out again, so the range's offsets are measured again.
      this.refreshSelectionRange();
    }
  }

  /**
   * Removes a text style from the selected text. Does nothing for a collapsed selection.
   */
  clearContentStyle(textStyle: TextStyle): void {
    const range = this.range;

    if (range && !range.isCollapsed()) {
      this.forEachNodeInSelection((node, nodeIndex, startOffset, endOffset) => {
        node.clearTextStyles(textStyle, startOffset, endOffset);
      });
    }
  }

  /**
   * Applies a node style to every node the selection touches.
   * @param configuration The style's configuration.
   */
  updateNodeStyle<K extends NodeStyle>(nodeStyle: K, configuration: NodeStylesModel[K]): void {
    const range = this.range;

    if (range) {
      this.forEachNodeInSelection((loopNode) => {
        loopNode.applyNodeStyle(nodeStyle, configuration);
      });

      if (range.isCollapsed()) {
        this.refreshSelectionRange(true);
      }
    }
  }

  /**
   * Builds the range again from its node offsets, after a change laid its nodes out again, so its lines
   * and bounds are current.
   * @param refreshSelection Whether to redraw the selection too.
   */
  refreshSelectionRange(refreshSelection?: boolean): void {
    const range = this.range!;
    const startNodeRangeOffset = range.getStartRangeOffset();
    const endNodeRangeOffset = range.getEndRangeOffset();
    const startNodeOffsetInfo = startNodeRangeOffset.getNodeOffsetInfo();
    const endNodeOffsetInfo = endNodeRangeOffset.getNodeOffsetInfo();
    const startNode = startNodeOffsetInfo.getRootNode();
    const endNode = endNodeOffsetInfo.getRootNode();
    const startNodeOffset = startNodeOffsetInfo.getRootNodeOffset();
    const endNodeOffset = endNodeOffsetInfo.getRootNodeOffset();
    const startOffset = startNode.getRangeOffsetForOffset(startNodeOffset)!;
    const endOffset = endNode.getRangeOffsetForOffset(endNodeOffset)!;
    const updatedRange = new Range(startOffset, endOffset);

    if (refreshSelection) {
      this.setAndUpdateSelection(updatedRange);
    } else {
      this.setSelectionRange(updatedRange);
    }
  }

  /**
   * @param x Horizontal coordinate in the viewport.
   * @param y Vertical coordinate in the viewport.
   * @return The offset in the text closest to the point, or null if no node is there.
   */
  getRangeOffsetFromPoint(x: number, y: number): RangeOffset | null {
    const node = this.getNodeFromPoint(x, y);
    return node ? node.getRangeOffsetFromPoint(x, y) : null;
  }

  /**
   * @param x Horizontal coordinate in the viewport.
   * @param y Vertical coordinate in the viewport.
   * @return The range of the word closest to the point, null if it has no word, or undefined if
   *     the point resolves to no offset.
   */
  getWordRangeOffsetFromPoint(x: number, y: number): Range | null | undefined {
    const rangeInPoint = this.getRangeOffsetFromPoint(x, y);
    let wordRange: Range | null | undefined;

    if (rangeInPoint) {
      const nodeOffsetInfo = rangeInPoint.getNodeOffsetInfo();
      const lineOffset = nodeOffsetInfo.getLineOffset();
      const lineLength = nodeOffsetInfo.getLine().getContent().getLength();
      const nodeInPoint = nodeOffsetInfo.getRootNode();
      let offset = nodeOffsetInfo.getRootNodeOffset();

      // A point in the right half of a character resolves to the offset after it; take that character.
      if (lineOffset === lineLength ||
          rangeInPoint.getViewportBounds().left > x && lineOffset !== 0) {
        offset--;
      }

      wordRange = nodeInPoint.getWordRangeOffsetFromOffset(offset);
    }

    return wordRange;
  }

  getSelectionRange(): Range | null {
    return this.range;
  }

  /**
   * Sets the range without redrawing the selection; setAndUpdateSelection redraws it.
   * @param scrollToSelection How to scroll to it: true keeps its end in
   *    view; SelectionScroll.RESTORE keeps the view while some of it is in view, and goes to its start
   *    otherwise. No scrolling by default, or while a mouse selection is dragged.
   */
  setSelectionRange(range: Range, scrollToSelection?: boolean | SelectionScroll): void {
    this.range = range;

    if (scrollToSelection && !this.isSelectionUsingMouseInProgress) {
      const restored = scrollToSelection === SelectionScroll.RESTORE;
      if (restored && this.isInView(range)) {
        return;
      }
      this.scrollIntoView(restored ? range.getStartRangeOffset() : range.getEndRangeOffset());
    }
  }

  /**
   * Scrolls the view as little as it takes to show the caret at a range offset, a line away from the view's top and
   * bottom edges; the view stays while the caret is inside those. A scroll within a view's height is instant, so a
   * key pressed again right away sees where the view is. A longer jump goes most of the way at once and scrolls the
   * last view smoothly: smooth scrolling takes longer the farther it goes.
   */
  private scrollIntoView(rangeOffset: RangeOffset): void {
    const container = this.editorContainerElement!;
    const view = this.getViewBounds();
    const caret = rangeOffset.getViewportBounds();
    const margin = Math.min(caret.height, view.height / 4);
    let delta = 0;
    if (caret.top < view.top + margin) {
      delta = caret.top - view.top - margin;
    } else if (caret.top + caret.height > view.top + view.height - margin) {
      delta = caret.top + caret.height - (view.top + view.height - margin);
    }
    if (delta === 0) {
      return;
    }
    const top = container.scrollTop + delta;
    if (Math.abs(delta) > view.height) {
      container.scrollTop = top - Math.sign(delta) * view.height;
      container.scrollTo({top, behavior: 'smooth'});
    } else {
      container.scrollTop = top;
    }
  }

  /**
   * @return The scroll container's bounds in the viewport. They are read each time: the page around the
   *     editor can move it without resizing the window.
   */
  private getViewBounds(): DOMRect {
    return this.editorContainerElement!.getBoundingClientRect();
  }

  /**
   * @return Whether some of the range is in the view.
   */
  private isInView(range: Range): boolean {
    const view = this.getViewBounds();
    const start = range.getStartRangeOffset().getViewportBounds();
    const end = range.getEndRangeOffset().getViewportBounds();
    return start.top < view.top + view.height && end.top + end.height > view.top;
  }

  /**
   * Finds the top-level node at a point or closest to it.
   * @param x Horizontal coordinate in the viewport.
   * @param y Vertical coordinate in the viewport.
   */
  private getNodeFromPoint(x: number, y: number): Node | null {
    const getNodeElementFromPoint = (x: number, y: number): Element | null => {
      const receiver = document.elementFromPoint(x, y);
      if (receiver) {
        return receiver.classList.contains(nodeClass) ? receiver : getAncestorByClass(receiver, nodeClass);
      }
      return null;
    };
    const nodeClass = Node.CSS_CLASS;
    const doc = this.document;
    const documentContentEl = doc.getDocumentContent().getRootElement();
    let contentPaddingRight = 0;
    let contentPaddingLeft = 0;
    let contentRight = 0;
    let contentLeft = 0;
    let nodeElement = getNodeElementFromPoint(x, y);

    // Nothing at the point: bring x inside the document content's padding and try again.
    if (nodeElement == null) {
      contentPaddingRight = parseInt(getComputedStyle(documentContentEl, 'paddingRight'), 10) || 0;
      contentPaddingLeft = parseInt(getComputedStyle(documentContentEl, 'paddingLeft'), 10) || 0;
      const documentBounds = getBounds(documentContentEl!);
      contentLeft = documentBounds.left + 1;
      contentRight = contentLeft + documentBounds.width - contentPaddingRight - 1;
      x = Math.max(x, contentLeft + contentPaddingLeft);
      x = Math.min(x, contentRight);

      // A hit test after a change runs the browser's style, layout and paint updates, so test again only
      // after moving the point.
      nodeElement = getNodeElementFromPoint(x, y);
    }

    // Still nothing: bring y between the first and the last node. A long document keeps only the nodes
    // near the view in the DOM; without the first and last, the closest node is found below.
    const firstElement = doc.getNodeAt(0)?.getElement();
    const lastElement = doc.getNodeAt(doc.getDocumentContent().getNodeCount() - 1)?.getElement();
    if (nodeElement == null && firstElement?.isConnected && lastElement?.isConnected) {
      const firstNode = doc.getNodeAt(0);
      const lastNode = doc.getNodeAt(doc.getDocumentContent().getNodeCount() - 1);
      const firstNodeBounds = getBounds(firstNode!.getElement()!);
      const lastNodeBounds = getBounds(lastNode!.getElement()!);
      y = Math.max(y, firstNodeBounds.top + 1);
      y = Math.min(y, lastNodeBounds.top + lastNodeBounds.height - 1);

      nodeElement = getNodeElementFromPoint(x, y);
    }

    // A short line leaves nothing at x: step left from the right edge until a node is hit.
    if (nodeElement == null) {
      let delta = 0;
      let loopPosition: number;
      x = contentRight - contentPaddingRight;

      do {
        delta += 5;
        loopPosition = x - delta;
        nodeElement = getNodeElementFromPoint(loopPosition, y);
      } while (loopPosition > contentLeft && !nodeElement);
    }

    // Between pages no node is at any x: the document content knows the closest.
    if (nodeElement == null) {
      return doc.getDocumentContent().getNodeNearY(y);
    }

    // Inside a branch, take the topmost branch node.
    let loopNodeEl: Element | null = nodeElement;
    while (loopNodeEl) {
      loopNodeEl = getAncestorByClass(loopNodeEl.parentElement, nodeClass);
      nodeElement = loopNodeEl || nodeElement;
    }

    return nodeElement ? doc.getDocumentContent().getNode(nodeElement.id) : null;
  }

  /**
   * Reads the text styles of a range, the selection by default. A style is null when the text has it in more than
   * one configuration, and so is any detail of fontDetails that differs across the selected text.
   * A caret takes the preceding character's styles, or the first character's at the start of a node.
   * In an empty node it takes the node's default styles. A selection of just a paragraph break reads
   * the same styles as a caret at the end of the first paragraph.
   */
  getTextStyles(range = this.range): {styles: TextStyleConfigurations, fontDetails: FontDetails} {
    // TODO: Split this method: the collapsed and the range cases share little.
    let doc = this.document;
    let fontsManager = this.fontsManager;
    let defaultTextConfiguration: TextStyleConfigurations =
        doc.getRuntimeTextStylesConfiguration().getDefaultTextStylesConfiguration();
    let selectionTextConfiguration: TextStyleConfigurations = {};

    if (range !== null) {
      let fontStylesDetails: FontDetails | undefined;

      // A range needs the caret rule only if it contributes no styles of its own. Otherwise the
      // preceding character could make a selection in a single font look mixed.
      let caretOffset: RangeOffset | undefined;

      if (range.isCollapsed()) {
        caretOffset = range.getStartRangeOffset();
      } else {
        const stylesMap = new Map<string, object | null>();
        const stylesSetToNull = new Set<string>();
        const textStyles = env['textStyles'];
        const stylesCount = Object.keys(textStyles).length;
        const fontDetailsSetToNull = new Set<keyof FontDetails>();
        const fontDetailsCount = Object.keys(new FontDetails()).length;
        const {bottomOffset, bottomNodeIndex, topOffset, topNodeIndex} = this.getRangeOffsetsInfo(range)!;

        let loopNode: Node;
        let loopNodeStyles: Partial<Record<TextStyle, object | null>>;
        let loopStartOffset: number;
        let loopEndOffset: number;
        let loopNodeContent: Content;

        for (let i = topNodeIndex; i <= bottomNodeIndex; i++) {
          // Once every style and font detail differs, the rest of the nodes can't change the result.
          if (stylesSetToNull.size === stylesCount && fontDetailsSetToNull.size === fontDetailsCount) {
            break;
          }

          loopNode = doc.getNodeAt(i)!;

          loopStartOffset = i === topNodeIndex ? topOffset.getNodeOffsetInfo().getRootNodeOffset() : 0;
          loopEndOffset =
              i === bottomNodeIndex ? bottomOffset.getNodeOffsetInfo().getRootNodeOffset() : loopNode.getLength();

          // Starting at the end of a node or ending at its start selects none of its text.
          // An empty paragraph still contributes its default styles if the selection continues past it.
          if (loopStartOffset === loopEndOffset && (loopStartOffset !== 0 || i === bottomNodeIndex)) {
            continue;
          }

          loopNodeContent = loopNode.getContentAt(loopStartOffset, loopEndOffset);
          if (loopNode.hasContent()) {
            // A separator between list items takes up an offset but contributes no text.
            if (!loopNodeContent.hasContent()) {
              continue;
            }

            loopNodeStyles = loopNodeContent.getTextStyles();
          } else {
            loopNodeStyles = loopNode.getContent().getDefaultStyles();
          }

          let nodeFontStyles = (loopNodeStyles['font']!.hasOwnProperty('length') ?
              loopNodeStyles['font'] : [loopNodeStyles['font']]) as FontConfiguration[];

          nodeFontStyles.forEach((fontConfig) => {
            let font = fontsManager.getFontFromVariationDescription(fontConfig['variation']);
            let fontDetails = font.getFontDetails(fontConfig['size']);

            if (fontStylesDetails == null) {
              fontStylesDetails = fontDetails;
              return;
            }

            const common: Record<keyof FontDetails, FontDetails[keyof FontDetails]> = fontStylesDetails;
            for (let name in fontStylesDetails) {
              const prop = name as keyof FontDetails;
              if (!fontDetailsSetToNull.has(prop)) {
                if (fontDetails[prop] !== fontStylesDetails[prop]) {
                  fontDetailsSetToNull.add(prop);
                  common[prop] = null;
                } else {
                  common[prop] = fontDetails[prop];
                }
              }
            }
          });

          // Every style already differs; only the font details can still change.
          if (stylesSetToNull.size === stylesCount) { continue; }

          const contentLength = loopNodeContent.getLength();

          for (let name in defaultTextConfiguration) {
            const key = name as TextStyle;
            let hashVal = stylesMap.get(key);
            // The style's one configuration across this node's selected text, if it has one.
            let styleDef: object | null | undefined;

            // Several configurations, each over some offsets.
            if (loopNodeStyles[key] != null && loopNodeStyles[key].hasOwnProperty('length')) {
              const configurations = loopNodeStyles[key] as Array<StyleModelBase & Record<string, unknown>>;
              let length = 1;
              // Whether the configurations together cover all the selected text.
              let fullCoverage = false;
              length = configurations.length;

              const offsets: OffsetsModel[] = [];

              for (let j = 0; j < configurations.length; j++) {
                offsets.push(...configurations[j]['offsets']);
              }
              const commonInterval = this.getCommonInterval(offsets);

              if (commonInterval) {
                fullCoverage = contentLength === commonInterval['end'];
              }

              if (fullCoverage) {
                // Several configurations merge into one only where the style implements
                // getCommonStylesConfiguration.
                const hasGetCommonStylesConfiguration = textStyles[key].getCommonStylesConfiguration !==
                    BaseTextStyle.prototype.getCommonStylesConfiguration;
                if (length > 1 && hasGetCommonStylesConfiguration) {
                  styleDef = textStyles[key].getCommonStylesConfiguration(configurations);
                } else if (length === 1) {
                  styleDef = configurations[0];
                }
              }
            } else {
              styleDef = loopNodeStyles[key];
            }

            // The style is null when this node has no single configuration of it over the selected text,
            // or one that differs from the previous nodes'.
            if (!styleDef ||
                (stylesMap.has(key) && hashVal != null && !isObjectEquals(hashVal, styleDef, ['offsets']))) {
              stylesSetToNull.add(key);
              stylesMap.set(key, null);
            } else if (!stylesMap.has(key)) {
              delete (styleDef as Partial<StyleModelBase>)['offsets'];
              stylesMap.set(key, unsafeClone(styleDef));
            }
          }

          stylesMap.forEach((value, key) => {
            defaultTextConfiguration[key] = value;
          });

          selectionTextConfiguration = defaultTextConfiguration;
        }

        // Mixed styles have entries with null values. Only breaks leave the map empty.
        // Typing replaces those breaks at the top of the range, even for a backward selection.
        if (stylesMap.size === 0) {
          caretOffset = topOffset;
        }
      }

      if (caretOffset) {
        let nodeInOffset = caretOffset.getNode();
        let nodeOffset = caretOffset.getNodeOffsetInfo().getNodeOffset();

        if (nodeInOffset.hasContent()) {
          let contentInOffset = nodeInOffset.getContentAt(Math.max(nodeOffset - 1, 0), Math.max(nodeOffset, 1));
          selectionTextConfiguration = contentInOffset.getDefaultStyles();
        } else {
          // A copy: the styles at the caret change as the user picks styles for the next text, and an empty
          // node's default styles are its own.
          selectionTextConfiguration = unsafeClone(nodeInOffset.getContent().getDefaultStyles());
        }

        for (let key in defaultTextConfiguration) {
          if (!selectionTextConfiguration.hasOwnProperty(key)) {
            selectionTextConfiguration[key] = null;
          }
        }

        let fontConf = selectionTextConfiguration['font'] as FontConfiguration;
        let font = fontsManager.getFontFromVariationDescription(fontConf['variation']);
        fontStylesDetails = font.getFontDetails(fontConf['size']);
      }

      return {
        styles: selectionTextConfiguration,
        fontDetails: fontStylesDetails!
      };
    }

    return {
      styles: {},
      fontDetails: new FontDetails()
    };
  }

  /**
   * Merges intervals that together run from 0 without a gap. Sorts and changes the given intervals.
   * @return The merged interval, or null if they don't start at 0 or leave a gap.
   */
  private getCommonInterval(offsets: OffsetsModel[]): OffsetsModel | null {
    offsets.sort((a, b) => a['start'] - b['start']);
    let result = offsets[0];

    if (result.start !== 0) {
      return null;
    }

    for (let i = 1; i < offsets.length; i++) {
      let interval = offsets[i];

      if (result['end'] >= interval['start']) {
        result['end'] = Math.max(result['end'], interval['end']);
      } else {
        return null;
      }
    }

    return result;
  }

  /**
   * @return The styles of the nodes the selection touches, or undefined without a range. A style is null
   *     where those nodes differ.
   */
  getNodeStyles(): NodeStylesModel | undefined {
    let nodeStyles: NodeStylesModel | undefined;

    this.forEachNodeInSelection((node, nodeIndex, start, end) => {
      const loopStyles = node.getNodeStyles(start, end);

      if (nodeStyles === undefined) {
        nodeStyles = unsafeClone(loopStyles);
      } else {
        const common: Record<NodeStyle, NodeStylesModel[NodeStyle]> = nodeStyles;
        for (let name in nodeStyles) {
          const key = name as NodeStyle;
          if (nodeStyles[key] !== loopStyles[key]) {
            common[key] = null;
          } else {
            common[key] = unsafeClone(loopStyles[key]);
          }
        }
      }
    });

    return nodeStyles;
  }

  /**
   * @return Models of the selected nodes, cut to the selected content of the nodes
   *     selected in part. Empty for a collapsed selection.
   */
  toModelList(): NodeModel[] {
    const range = this.range!;
    const result: NodeModel[] = [];

    if (!range.isCollapsed()) {
      this.forEachNodeInSelection((node) => {
        result.push(node.toModel(!node.isSelectedEntirely()));
      });
    }

    return result;
  }

  /**
   * @return HTML of the selected content. Empty for a collapsed selection.
   */
  toHtml(): string {
    const result: string[] = [];

    if (!this.range!.isCollapsed()) {
      this.forEachNodeInSelection((node, nodeIndex, start, end) => {
        result.push(node.getOuterHtml(start, end));
      });
    }

    return result.join('');
  }

  /**
   * @return The selected text, a line per node. Empty for a collapsed selection.
   */
  toPlainText(): string {
    const result: string[] = [];

    if (!this.range!.isCollapsed()) {
      this.forEachNodeInSelection((node, nodeIndex, start, end) => {
        result.push(node.toPlainText(start, end));
      });
    }

    return result.join('\n');
  }

  /**
   * Calls a function for each top-level node the selection touches, in document order, with the node,
   * its index, the selected start and end offsets in it, and the document. The node indexes are computed
   * once, before the first call, so a callback that adds or removes nodes shifts the rest.
   */
  forEachNodeInSelection(
      callback: (node: Node, index: number, start: number, end: number, document: Document) => void): void {
    const range = this.range;
    const document = this.document;

    if (range) {
      const {bottomNodeIndex, topNodeIndex, bottomOffset, topOffset} = this.getRangeOffsetsInfo()!;
      for (let i = topNodeIndex, loopNode: Node | null, loopStart: number, loopEnd: number; i <= bottomNodeIndex; i++) {
        loopNode = document.getNodeAt(i);
        if (loopNode) {
          loopStart = i === topNodeIndex ? topOffset.getNodeOffsetInfo().getRootNodeOffset() : 0;
          loopEnd = i === bottomNodeIndex ? bottomOffset.getNodeOffsetInfo().getRootNodeOffset() : loopNode.getLength();
          callback(loopNode, i, loopStart, loopEnd, document);
        }
      }
    }
  }

  /**
   * Visits each paragraph and list item the selection touches in document order, including empty items
   * and items in nested lists. A collapsed selection visits the leaf containing the caret.
   */
  forEachLeafInSelection(callback: (node: LeafNode) => void): void {
    const visit = (node: Node, start: number, end: number): void => {
      if (node instanceof LeafNode) {
        callback(node);
      } else if (node instanceof BranchNode) {
        node.forEachChildInOffset(visit, true, start, end);
      }
    };

    this.forEachNodeInSelection((node, index, start, end) => visit(node, start, end));
  }
}

/**
 * @param offset A position in a paragraph or list item.
 * @param direction Which edge to use if the offset splits a grapheme.
 * @return The same position at a boundary, preserving its line at a wrap.
 */
function graphemeBoundary(offset: RangeOffset, direction: DIRECTIONS): RangeOffset {
  const info = offset.getNodeOffsetInfo();
  const boundary = info.getNode().getContent().getGraphemeBoundary(info.getNodeOffset(), direction);
  if (boundary === info.getNodeOffset()) {
    return offset;
  }
  return info.getRootNode().getRangeOffsetForOffset(info.getRootNodeOffset() + boundary - info.getNodeOffset())!;
}
