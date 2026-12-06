// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Specs for src/style/node/width_node_style.js.
 */
import {APPLICABLE_AREA} from '../../../src/style/node/base_node_style.js';
import {DEFAULT_WIDTH_VALUE, WidthNodeStyle} from '../../../src/style/node/width_node_style.js';
import {NodeType} from '../../../src/content/node_type.js';

describe('WidthNodeStyle', () => {
  const widthNodeStyle = new WidthNodeStyle();

  describe('getNodeStylesMap', () => {
    it('should give a width in pixels', () => {
      expect(widthNodeStyle.getNodeStylesMap(300, APPLICABLE_AREA.LEAF_NODE, NodeType.PARAGRAPH))
          .toEqual({'width': '300px'});
    });

    it('should give the default width as it is', () => {
      expect(widthNodeStyle.getNodeStylesMap(DEFAULT_WIDTH_VALUE, APPLICABLE_AREA.BRANCH_NODE, NodeType.LIST))
          .toEqual({'width': 'auto'});
    });
  });
});
