// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Specs for src/style/node/base_node_style.ts.
 */
import {BaseNodeStyle} from '../../../src/style/node/base_node_style.ts';
import type {APPLICABLE_AREA, NodeStyleConfiguration} from '../../../src/style/node/base_node_style.ts';

describe('BaseNodeStyle', () => {
  describe('getModifiedNodeStyles', () => {
    /**
     * A node style with a fixed default configuration, which applies nowhere.
     */
    class FixedDefaultNodeStyle extends BaseNodeStyle {
      private readonly defaultConfiguration: NodeStyleConfiguration;

      /** Sets the value omitted from a saved node. */
      constructor(defaultConfiguration: NodeStyleConfiguration) {
        super();
        this.defaultConfiguration = defaultConfiguration;
      }

      /** This fixture applies to no area. */
      override applicableFor(): Set<APPLICABLE_AREA> {
        return new Set();
      }

      /** Returns the fixed value for every node type. */
      override getDefaultConfiguration(): NodeStyleConfiguration {
        return this.defaultConfiguration;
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
        'textAlign': 'left' as const,
      };

      expect(BaseNodeStyle.getModifiedNodeStyles(envNodeStyles, nodeStyles)).toEqual({});
    });

    it('should copy the styles that differ from their default', () => {
      const nodeStyles = {
        'border': {'width': 2, 'color': 'black'},
        'indent': {'width': 2},
        'textAlign': 'right' as const,
      };
      const modifiedNodeStyles: Record<string, unknown> =
          BaseNodeStyle.getModifiedNodeStyles(envNodeStyles, nodeStyles);

      expect(modifiedNodeStyles).toEqual(nodeStyles);
      expect(modifiedNodeStyles['border']).not.toBe(nodeStyles['border']);
    });
  });
});
