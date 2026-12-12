// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Turns the selected paragraphs into lists. When every selected node is a list already, it turns the
 * selected items back into paragraphs instead. Run new ListCommand() through the command manager.
 */
import {BaseNodeStyle} from '../style/node/base_node_style.ts';
import {LeafNode} from '../content/leaf_node.js';
import {ListItem} from '../content/list_item.js';
import {List} from '../content/list.js';
import {Paragraph} from '../content/paragraph.js';
import {Range} from '../range/range.js';
import {SimpleCommandBase} from './simple_command_base.js';
import {env} from '../env.js';
import {setFocusToEditor} from '../base.ts';
import type {Node} from '../content/node.js';
import type {Document} from '../document/document.js';

export class ListCommand extends SimpleCommandBase {
  /**
   * Wraps the selected paragraphs in lists, or takes the selected items out of their lists.
   * @param document Editor document instance
   * @return Whether any node changed.
   */
  override execute(document: Document): boolean {
    const selection = document.getSelection();
    let result = false;
    let applyList = false;
    const selectedNodes: Node[] = [];
    const range = selection.getSelectionRange();
    let {bottomNodeIndex, topNodeIndex, bottomOffset, topOffset} = selection.getRangeOffsetsInfo()!;
    const startRangeOffsetInfo = topOffset.getNodeOffsetInfo();
    const endRangeOffsetInfo = bottomOffset.getNodeOffsetInfo();
    const startNodeOffset = startRangeOffsetInfo.getRootNodeOffset();
    const endNodeOffset = endRangeOffsetInfo.getRootNodeOffset();

    // Make lists unless every selected node is a list already.
    for (let i = topNodeIndex; i <= bottomNodeIndex; i++) {
      if (!(document.getNodeAt(i) instanceof List)) {
        applyList = true;
        break;
      }
    }

    if (range != null) {
      for (let i = topNodeIndex; i <= bottomNodeIndex; i++) {
        const loopNode = document.getNodeAt(i)!;

        // TODO: Save and restore only the nodes this changes, instead of every selected node through
        //  SimpleCommandBase's undo.
        this.modelsToUndo_.push(loopNode.toModel());

        if (loopNode instanceof LeafNode) {
          // The list keeps the paragraph's node styles that apply to a branch node.
          const content = loopNode.getContent();
          const branchNodeStyles =
              BaseNodeStyle.extractBranchNodeCompatibleStyles(env['nodeStyles'], content.getNodeStyles());
          const newList = new List([new ListItem(content)], branchNodeStyles);
          document.replaceNode(loopNode, newList);
          selectedNodes.push(newList);
        } else if (loopNode instanceof List && !applyList) {
          const loopStart = i === topNodeIndex ? startNodeOffset : 0;
          const loopEnd = i === bottomNodeIndex ? endNodeOffset : loopNode.getLength();
          let nodeIndex = i;
          const nodesAddBelow = loopNode.extractListItemsInRange(loopStart, loopEnd);

          if (loopNode.isInDocument()) {
            nodeIndex++;
          }

          for (const node of nodesAddBelow) {
            // Anything but a paragraph is a part of the list outside the selection.
            if (node instanceof Paragraph) {
              selectedNodes.push(node);
            }

            document.insertNodeAt(node, nodeIndex++);
          }
          // Skip the inserted nodes, and move the bottom of the range down by as many.
          bottomNodeIndex += nodeIndex - i - 1;
          i = nodeIndex - 1;
        } else {
          selectedNodes.push(loopNode);
        }
      }
    }

    if (selectedNodes.length > 0) {
      const lastSelectedNode = selectedNodes[selectedNodes.length - 1];
      const startRangeOffset = selectedNodes[0].getRangeOffsetForOffset(
          applyList ? startNodeOffset : startRangeOffsetInfo.getNodeOffset(), true);
      const endRangeOffset = lastSelectedNode.getRangeOffsetForOffset(
          applyList ? endNodeOffset : endRangeOffsetInfo.getNodeOffset(), true);

      if (startRangeOffset != null && endRangeOffset != null) {
        selection.setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

        // Undo selects the range in the saved nodes, so it takes the offsets from before the change. Taking items
        // out of a list can leave more nodes than were selected: bottomNodeIndex counts them.
        this.undoIndex_ = topNodeIndex;
        this.undoStartNodeOffset_ = startNodeOffset;
        this.undoEndNodeOffset_ = endNodeOffset;
        this.nodesToRemove_ = bottomNodeIndex - topNodeIndex + 1;

        result = true;
      }
    }

    setFocusToEditor();
    return result;
  }
}
