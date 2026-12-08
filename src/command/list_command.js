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
/** @import {Document} from '../document/document.js' */

export class ListCommand extends SimpleCommandBase {
  constructor() {
    super();
  }

  /**
   * Wraps the selected paragraphs in lists, or takes the selected items out of their lists.
   * @param {!Document} document Editor document instance
   * @return {boolean} Whether any node changed.
   * @override
   */
  execute(document) {
    const selection = document.getSelection();
    let result = false;
    let applyList;

    // Make lists unless every selected node is a list already.
    selection.forEachNodeInSelection((node) => {
      applyList = !(node instanceof List && !applyList);
    });

    const selectedNodes = [];
    const range = selection.getSelectionRange();
    let {bottomNodeIndex, topNodeIndex, bottomOffset, topOffset} = selection.getRangeOffsetsInfo();
    let startRangeOffset, endRangeOffset;

    if (range != null) {
      for (let i = topNodeIndex, loopNode, loopStart, loopEnd; i <= bottomNodeIndex; i++) {
        loopNode = document.getNodeAt(i);
        loopStart = i === topNodeIndex ? topOffset.getNodeOffsetInfo().getRootNodeOffset() : 0;
        loopEnd = i === bottomNodeIndex ? bottomOffset.getNodeOffsetInfo().getRootNodeOffset() : loopNode.getLength();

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
          const loopNodeIndex = document.indexOfNode(loopNode);
          let nodeIndex = loopNodeIndex;
          const nodesAddBelow = loopNode.extractListItemsInRange(loopStart, loopEnd);

          if (loopNode.isInDocument()) {
            nodeIndex++;
          }

          for (let node of nodesAddBelow) {
            // Anything but a paragraph is a part of the list outside the selection.
            if (node instanceof Paragraph) {
              selectedNodes.push(node);
            }

            document.insertNodeAt(node, nodeIndex++);
          }
          // Skip the inserted nodes, and move the bottom of the range down by as many.
          i = nodeIndex - 1;
          bottomNodeIndex += nodeIndex - loopNodeIndex - 1;
        } else {
          selectedNodes.push(loopNode);
        }
      }
    }

    if (selectedNodes.length > 0) {
      const startRangeOffsetInfo = topOffset.getNodeOffsetInfo();
      const endRangeOffsetInfo = bottomOffset.getNodeOffsetInfo();

      const lastSelectedNode = selectedNodes[selectedNodes.length - 1];

      if (applyList) {
        startRangeOffset = selectedNodes[0].getRangeOffsetForOffset(startRangeOffsetInfo.getRootNodeOffset(), true);
        endRangeOffset = lastSelectedNode.getRangeOffsetForOffset(endRangeOffsetInfo.getRootNodeOffset(), true);
      } else {
        startRangeOffset = selectedNodes[0].getRangeOffsetForOffset(startRangeOffsetInfo.getNodeOffset(), true);
        endRangeOffset = lastSelectedNode.getRangeOffsetForOffset(endRangeOffsetInfo.getNodeOffset(), true);
      }

      if (startRangeOffset != null && endRangeOffset != null) {
        selection.setAndUpdateSelection(new Range(startRangeOffset, endRangeOffset));

        // Undo selects the range in the saved nodes, so it takes the offsets from before the change. Taking items
        // out of a list can leave more nodes than were selected: bottomNodeIndex counts them.
        this.undoIndex_ = topNodeIndex;
        this.undoStartNodeOffset_ = startRangeOffsetInfo.getRootNodeOffset();
        this.undoEndNodeOffset_ = endRangeOffsetInfo.getRootNodeOffset();
        this.nodesToRemove_ = bottomNodeIndex - topNodeIndex + 1;

        result = true;
      }
    }

    setFocusToEditor();
    return result;
  }
}
