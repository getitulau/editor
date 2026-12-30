// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Loads the editor styles and measurement fonts before each unit spec file.
 */
import '../src/styles/page.css';
import '../src/styles/editor.css';
import {NOT_DEF_FONT} from '../src/base.ts';
import {env} from '../src/env.ts';
import {FontsManager} from '../src/fonts/fonts_manager.ts';

env['fonts'] = {
  'LoadOnly': {
    [NOT_DEF_FONT]: ['n4']
  },
  'Custom': {
    'DejaVu Sans': ['n4', 'i4', 'n7', 'i7'],
    'DejaVu Sans Mono': ['n4', 'i4', 'n7', 'i7'],
    'Liberation Mono': ['n4', 'i4', 'n7', 'i7'],
    'Liberation Sans': ['n4', 'i4', 'n7', 'i7'],
    'Liberation Serif': ['n4', 'i4', 'n7', 'i7'],
    'Roboto': ['n1', 'i1', 'n3', 'i3', 'n4', 'i4', 'n5', 'i5', 'n7', 'i7', 'n9', 'i9'],
  }
};

// A spec can render a document directly, without opening an editor to load its fonts.
beforeAll(() => FontsManager.getInstance().preloadFonts(env.fonts));
