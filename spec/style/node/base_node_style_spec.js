// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Specs for src/style/node/base_node_style.ts.
 */
import {BaseNodeStyle} from '../../../src/style/node/base_node_style.ts';

describe('BaseNodeStyle', () => {
  describe('getModifiedNodeStyles', () => {
    /**
     * A node style with a fixed default configuration, which applies nowhere.
     */
    class FixedDefaultNodeStyle extends BaseNodeStyle {
      /**
       * @param {!Object|number|string} defaultConfiguration
       */
      constructor(defaultConfiguration) {
        super();

        /** @private @const {!Object|number|string} */
        this.defaultConfiguration_ = defaultConfiguration;
      }

      /** @override */
      applicableFor() {
        return new Set();
      }

      /** @override */
      getDefaultConfiguration() {
        return this.defaultConfiguration_;
      }
    }

    const envNodeStyles = {
      'border': new FixedDefaultNodeStyle({'width': 1, 'color': 'black'}),
      'indent': new FixedDefaultNodeStyle(0),
      'textAlign': new FixedDefaultNodeStyle('left'),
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
