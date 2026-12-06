// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Specs for src/style/node/base_node_style.js.
 */
import {BaseNodeStyle} from '../../../src/style/node/base_node_style.js';

describe('BaseNodeStyle', () => {
  describe('getModifiedNodeStyles', () => {
    /**
     * A node style with a fixed default configuration.
     * @param {!Object|number|string} defaultConfiguration
     * @return {!BaseNodeStyle}
     */
    function createNodeStyle(defaultConfiguration) {
      const nodeStyle = new BaseNodeStyle();
      nodeStyle.getDefaultConfiguration = () => defaultConfiguration;
      return nodeStyle;
    }

    const envNodeStyles = {
      'border': createNodeStyle({'width': 1, 'color': 'black'}),
      'indent': createNodeStyle(0),
      'textAlign': createNodeStyle('left'),
    };

    it('should leave out the styles that equal their default', () => {
      const nodeStyles = {
        'border': {'width': 1, 'color': 'black'},
        'indent': 0,
        'textAlign': 'left',
      };

      expect(BaseNodeStyle.getModifiedNodeStyles(envNodeStyles, nodeStyles)).toEqual({});
    });

    it('should copy the styles that differ from their default', () => {
      const nodeStyles = {
        'border': {'width': 2, 'color': 'black'},
        'indent': {'width': 2},
        'textAlign': 'right',
      };
      const modifiedNodeStyles = BaseNodeStyle.getModifiedNodeStyles(envNodeStyles, nodeStyles);

      expect(modifiedNodeStyles).toEqual(nodeStyles);
      expect(modifiedNodeStyles['border']).not.toBe(nodeStyles['border']);
    });
  });
});
