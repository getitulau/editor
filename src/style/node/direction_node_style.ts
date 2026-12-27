// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The base direction for ordering the text of a paragraph or list item.
 */
import {APPLICABLE_AREA, BaseNodeStyle} from './base_node_style.ts';
import {ParagraphDirection} from '../../typedefs.ts';

export class DirectionNodeStyle extends BaseNodeStyle {
  /** Each item keeps its own direction, even in a nested list. */
  override applicableFor(): Set<APPLICABLE_AREA> {
    return new Set([APPLICABLE_AREA.LEAF_NODE]);
  }

  /** Documents without a specified direction read from left to right. */
  override getDefaultConfiguration(): ParagraphDirection {
    return ParagraphDirection.LTR;
  }
}
