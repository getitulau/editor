// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/react/fonts.ts: the font picker offers the weights the editor loads. A host's font
 * configuration can name a variation the editor can't read, which it loads at weight 400; the example site's
 * configuration names none, so the interface tests cannot show it.
 */
import {env} from '../../src/env.ts';
import {getFontFamilies} from '../../src/react/fonts.ts';

describe('getFontFamilies', () => {
  it('should offer weight 400 for a variation the editor can\'t read', () => {
    const fonts = env['fonts'];
    env['fonts'] = {
      'Custom': {'Lowercase': ['i7', 'o9'], 'Capitals': ['I7', 'O9']},
      'LoadOnly': {'Hidden': ['n4']},
    };
    try {
      expect(getFontFamilies()).toEqual([
        {name: 'Capitals', weights: [400]},
        {name: 'Lowercase', weights: [700, 900]},
      ]);
    } finally {
      env['fonts'] = fonts;
    }
  });

  it('offers the new families and weights when the host replaces the font list between documents', () => {
    const fonts = env.fonts;
    try {
      env.fonts = {Custom: {'Liberation Sans': ['n4']}};
      expect(getFontFamilies()).toEqual([{name: 'Liberation Sans', weights: [400]}]);

      env.fonts = {Custom: {'Liberation Serif': ['i7']}, LoadOnly: {'Adobe NotDef': ['n4']}};
      expect(getFontFamilies()).toEqual([{name: 'Liberation Serif', weights: [700]}]);
    } finally {
      env.fonts = fonts;
    }
  });

  it('combines the weights of a family in both visible font groups', () => {
    const fonts = env.fonts;
    try {
      env.fonts = {
        Custom: {Roboto: ['n7', 'n4']},
        Google: {Roboto: ['i4', 'n3']},
        LoadOnly: {Roboto: ['n9']},
      };
      expect(getFontFamilies()).toEqual([{name: 'Roboto', weights: [300, 400, 700]}]);
    } finally {
      env.fonts = fonts;
    }
  });
});
