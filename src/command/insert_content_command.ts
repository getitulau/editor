// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Inserts node models at the caret, as pasting does: their content goes into the node at the caret, and
 * a branch node such as a list splits the node it lands in. A selection is removed first. Run
 * new InsertContentCommand(models) through the command manager.
 */
import {BranchNode} from '../content/branch_node.ts';
import {Command} from './command.ts';
import {Content} from '../content/content.ts';
import {LeafNode} from '../content/leaf_node.ts';
import {ListItem} from '../content/list_item.ts';
import {Paragraph} from '../content/paragraph.ts';
import {Range} from '../range/range.ts';
import {RemoveCommand} from './remove_command.ts';
import type {BranchNodeModel, LeafNodeModel} from '../typedefs.ts';
import type {Document} from '../document/document.js';
import type {List} from '../content/list.ts';
import type {NodeOffsetInfo} from '../range/node_offset_info.ts';
import type {RangeOffset} from '../range/range_offset.ts';

/** A paste can mix text and lists. Only a text node has its own content. */
type PasteModel = LeafNodeModel | (BranchNodeModel & {content?: never});
type LeafPosition = {node: LeafNode, offset: number};

export class InsertContentCommand extends Command {
  private readonly content: readonly PasteModel[];

  /** Index of the node the content went into. */
  private undoIndex?: number | null;

  /** Caret offset in that node before the change. */
  private undoOffset?: number | null;

  /** How many nodes undo removes at undoIndex before it puts the saved one back. */
  private nodesToRemove = 0;

  /** Model of that node before the change. */
  private modelToUndo: BranchNodeModel | LeafNodeModel | null = null;

  /**
   * @param content Models to insert, in order.
   */
  constructor(content: readonly PasteModel[]) {
    super();
    this.content = content;
  }

  /**
   * Inserts the models at the caret. Each paragraph break starts a new node, so the last piece of text
   * shares a node with the text after the caret.
   * @param document Editor document instance
   * @return True for an insertion and false for empty content or a queued replacement.
   */
  override execute(document: Document): boolean {
    const selection = document.getSelection();
    const content = this.content;

    if (this.content.length === 0) {
      return false;
    }

    const range = selection.getSelectionRange()!;
    // Chaining the removal and the insertion makes replacement one undo step.
    if (!range.isCollapsed()) {
      const commandManager = document.getCommandManager();
      commandManager.executeCommand(RemoveCommand.forReplacement(), true);
      commandManager.executeCommand(new InsertContentCommand(content));
      return false;
    }

    const nodeOffsetInfo = range.getStartRangeOffset().getNodeOffsetInfo();
    const activeNode = nodeOffsetInfo.getRootNode();
    const undoOffset = nodeOffsetInfo.getRootNodeOffset();
    const undoStartIndex = document.indexOfNode(activeNode);
    const nodeCount = document.getNodeCount();
    const modelToUndo = activeNode.toModel();
    // A preceding piece of the paste can split the item before the list itself goes in.
    const start = nodeOffsetInfo.getNode();
    const atItemEnd = start instanceof ListItem && nodeOffsetInfo.getNodeOffset() === start.getLength();

    let newRangeOffset: RangeOffset | null | undefined;
    // Where the next model goes while leaf models go into leaf nodes, paragraphs or list items. Measuring a range
    // offset lays the page out, and a list as a whole, so the selection moves only once the insertion is done, or
    // before a model that goes in another way.
    let position = leafPosition(nodeOffsetInfo);
    const moveSelectionToPosition = () => {
      if (position) {
        newRangeOffset = rangeOffsetAt(position.node, position.offset);
        selection.setSelectionRange(new Range(newRangeOffset, newRangeOffset));
        position = null;
      }
    };

    for (let i = 0; i < content.length; i++) {
      const loopModel = content[i];
      const hasNext = i + 1 < content.length;

      if (position && loopModel.content != null) {
        const {node, offset} = position;
        const piece = Content.createFromModel(loopModel.content);
        if (hasNext) {
          // Group consecutive paragraphs. A list model needs its own insertion at the new caret.
          const pieces = [piece];
          while (i + 1 < content.length && content[i + 1].content != null) {
            i++;
            pieces.push(Content.createFromModel(content[i].content!));
          }
          const listFollows = i + 1 < content.length;
          const parts = node.insertAndSplit(pieces, offset, listFollows);
          const last = this.insertParagraphs(document, node, parts);
          position = {node: last, offset: listFollows ? 0 : pieces[pieces.length - 1].getLength()};
        } else {
          node.insertContentAt(piece, offset);
          position = {node, offset: offset + piece.getLength()};
        }
        continue;
      }
      moveSelectionToPosition();

      const info = selection.getSelectionRange()!.getStartRangeOffset().getNodeOffsetInfo();
      const branch = loopModel.content == null ? document.nodeFromModel(loopModel) as BranchNode : null;
      if (branch && !branch.isSingleChildNode()) {
        newRangeOffset = this.insertBranchNode(document, branch, info, hasNext, atItemEnd);
      } else {
        // A list with a single item inserts just the item's text.
        const piece = branch ? branch.getContent() : Content.createFromModel(loopModel.content!);
        newRangeOffset = info.getRootNode() instanceof LeafNode ?
            this.insertContent(document, piece, hasNext) :
            this.insertContentIntoBranchNode(document, piece, hasNext);
      }

      // The next model goes in where this one ended.
      if (newRangeOffset) {
        selection.setSelectionRange(new Range(newRangeOffset, newRangeOffset));
        position = leafPosition(newRangeOffset.getNodeOffsetInfo());
      }
    }
    moveSelectionToPosition();

    if (newRangeOffset) {
      // Undo replaces the original node and every node added, even those after the caret.
      this.nodesToRemove = 1 + document.getNodeCount() - nodeCount;
      selection.setAndUpdateSelection(new Range(newRangeOffset, newRangeOffset), true);
    }

    this.undoIndex = undoStartIndex;
    this.modelToUndo = modelToUndo;
    this.undoOffset = undoOffset;

    return true;
  }

  /**
   * Replaces the nodes the insertion produced with the saved node and puts the caret back.
   * @param document Editor document instance
   */
  override undo(document: Document): void {
    const undoStartIndex = this.undoIndex;
    const nodesToRemove = this.nodesToRemove;
    const modelToUndo = this.modelToUndo;
    const undoOffset = this.undoOffset;

    if (undoStartIndex != null && modelToUndo != null && undoOffset != null) {
      for (let i = nodesToRemove; i !== 0; i--) {
        document.removeNodeAt(undoStartIndex);
      }

      const node = document.nodeFromModel(modelToUndo);
      document.insertNodeAt(node, undoStartIndex);

      const newRangeOffset = node.getRangeOffsetForOffset(undoOffset)!;
      document.getSelection().setAndUpdateSelection(new Range(newRangeOffset, newRangeOffset), true);
    }
  }

  /**
   * Puts the caret back where the content went in and inserts it again.
   * @param document Editor document instance
   */
  override redo(document: Document): void {
    const undoIndex = this.undoIndex;
    const undoOffset = this.undoOffset;

    if (undoIndex != null && undoOffset != null) {
      const node = document.getNodeAt(undoIndex)!;

      const newRangeOffset = node.getRangeOffsetForOffset(undoOffset)!;
      document.getSelection().setSelectionForEdit(new Range(newRangeOffset, newRangeOffset), true);

      this.disposeUndo();
      this.execute(document);
    }
  }

  /**
   * New nodes take the kind of the destination, including inside a nested list.
   * @param parts Content of the nodes below the split.
   * @return The last inserted node.
   */
  private insertParagraphs(document: Document, node: LeafNode, parts: Content[]): LeafNode {
    const parent = node.getParent();
    const inList = parent instanceof BranchNode;
    let index = inList ? parent.indexOfChild(node) : document.indexOfNode(node);
    let last = node;
    for (const part of parts) {
      index++;
      if (inList) {
        last = new ListItem(part);
        parent.addChildAt(last, index, true);
      } else {
        last = new Paragraph(part);
        document.insertNodeAt(last, index);
      }
    }
    return last;
  }

  /**
   * Inserts content at the caret in a branch node.
   * @param document Editor document instance
   * @param content Content to insert
   * @param callNewLine Whether to start a new line in the branch node after the content
   * @return Range offset at the end of the inserted content
   */
  private insertContentIntoBranchNode(document: Document, content: Content, callNewLine: boolean): RangeOffset | null {
    const selection = document.getSelection();
    const startRangeOffsetInfo = selection.getSelectionRange()!.getStartRangeOffset().getNodeOffsetInfo();
    const activeNode = startRangeOffsetInfo.getRootNode();
    let newRangeOffset = this.insertContent(document, content, false);

    if (callNewLine && newRangeOffset) {
      newRangeOffset = (activeNode as BranchNode).newLine(newRangeOffset.getNodeOffsetInfo());
    }

    return newRangeOffset;
  }

  /**
   * Inserts content at the caret.
   * @param document Editor document instance
   * @param content Content to insert
   * @param splitCurrentNode Whether to split the node after the content
   * @return Range offset at the end of the inserted content, at the start of the new node after a split
   */
  private insertContent(document: Document, content: Content, splitCurrentNode: boolean): RangeOffset | null {
    const range = document.getSelection().getSelectionRange()!;
    const startRangeOffsetInfo = range.getStartRangeOffset().getNodeOffsetInfo();
    const startNodeOffset = startRangeOffsetInfo.getRootNodeOffset();
    const activeNode = startRangeOffsetInfo.getRootNode();
    const insertedContentLength = content.getLength();
    let newRangeOffset: RangeOffset | null;

    activeNode.insertContentAt(content, startNodeOffset);

    if (splitCurrentNode) {
      newRangeOffset = activeNode.getRangeOffsetForOffset(startNodeOffset + insertedContentLength);
      const nodeToAddBelow = activeNode.split(newRangeOffset!.getNodeOffsetInfo());

      if (nodeToAddBelow !== null) {
        document.insertNodeAt(nodeToAddBelow, document.indexOfNode(activeNode) + 1);
        newRangeOffset = nodeToAddBelow.getRangeOffsetForOffset(0);
      }
    } else {
      newRangeOffset = activeNode.getRangeOffsetForOffset(startNodeOffset + insertedContentLength);
    }

    return newRangeOffset;
  }

  /**
   * Places a branch between the parts of the destination.
   * @param document Editor document instance
   * @param node Branch node to insert
   * @param info Insertion point
   * @param hasNext Whether another piece needs a place after the branch
   * @param atItemEnd Whether the paste started at the end of a list item, including an empty one
   * @return The start of the remaining text, or the end of the branch if no text remains.
   */
  private insertBranchNode(
      document: Document, node: BranchNode, info: NodeOffsetInfo, hasNext: boolean,
      atItemEnd: boolean): RangeOffset | null {
    const target = info.getRootNode();
    const index = document.indexOfNode(target);
    const atStart = info.getRootNodeOffset() === 0;
    // At the start the whole destination follows the break. Splitting a list here would detach it.
    const below = atStart ? target : target.split(info);

    const keepBelow = hasNext || below.getLength() > 0;
    if (atStart && !keepBelow) {
      document.replaceNode(target, node);
    } else {
      document.insertNodeAt(node, atStart ? index : index + 1);
      if (!atStart && keepBelow) {
        document.insertNodeAt(below, index + 2);
      }
    }

    if (keepBelow) {
      if (hasNext || !atItemEnd) {
        return below.getRangeOffsetForOffset(0);
      }
      // The first item is the empty destination or the empty half of a split item. Keep any empty items after it.
      (below as List).shiftLine();
    }
    return node.getRangeOffsetForOffset(node.getLength());
  }

  /**
   * Clears the saved undo state.
   */
  private disposeUndo(): void {
    this.undoIndex = null;
    this.undoOffset = null;
    this.nodesToRemove = 0;
    this.modelToUndo = null;
  }
}

/**
 * @return The paragraph or list item and the offset in it, or null for a place outside a leaf node.
 */
function leafPosition(info: NodeOffsetInfo): LeafPosition | null {
  const node = info.getNode();
  return node instanceof LeafNode ? {node, offset: info.getNodeOffset()} : null;
}

/**
 * @param node A paragraph, or a list item at any depth.
 * @param offset Offset in the node.
 * @return The range offset there, in the terms of the top-level node that holds it.
 */
function rangeOffsetAt(node: LeafNode, offset: number): RangeOffset {
  const rangeOffset = node.getRangeOffsetForOffset(offset)!;
  let root: BranchNode | null = null;
  let parent = node.getParent();
  while (parent instanceof BranchNode) {
    root = parent;
    parent = parent.getParent();
  }
  return root ? root.getRangeOffsetForChildRangeOffset(rangeOffset) : rangeOffset;
}
