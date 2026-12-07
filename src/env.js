// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The editor's configuration: the text styles, node styles,
 * custom character renderers and fonts it uses. Change env before a document
 * initializes to configure them.
 */
import {WidthNodeStyle} from './style/node/width_node_style.ts';
import {BackgroundColorTextStyle} from './style/text/background_color_text_style.ts';
import {ColorTextStyle} from './style/text/color_text_style.ts';
import {FontTextStyle} from './style/text/font_text_style.js';
import {IndentNodeStyle} from './style/node/indent_node_style.ts';
import {NodeStyle} from './style/node/node_style.ts';
import {TabRenderer} from './content/char/tab_renderer.ts';
import {TextAlignNodeStyle} from './style/node/text_align_node_style.ts';
import {ImeTextStyle} from './style/text/ime_text_style.ts';
import {StrikethroughTextStyle} from './style/text/strikethrough_text_style.ts';
import {SubscriptTextStyle} from './style/text/subscript_text_style.ts';
import {SuperscriptTextStyle} from './style/text/superscript_text_style.ts';
import {TextStyle} from './style/text/text_style.ts';
import {UnderlineTextStyle} from './style/text/underline_text_style.ts';
/** @import {BaseNodeStyle} from './style/node/base_node_style.ts' */
/** @import {BaseTextStyle} from './style/text/base_text_style.ts' */
/** @import {CustomCharRendererBase} from './content/char/custom_char_renderer_base.ts' */

/**
 * Default fonts, by source, then by family, with the variations to load
 * ('n4' is normal 400, 'i7' italic 700). LoadOnly fonts are only loaded, such
 * as the fallback font; Custom fonts are declared by @font-face rules, here the
 * bundled ones in styles/fonts.css. A host can add a 'Google' group, whose fonts
 * load from Google Fonts; the defaults load nothing from the network.
 * @type {!Object<string, !Object<string, !Array<string>>>}
 */
const defaultFontsConfiguration = {
  'LoadOnly': {
    'Adobe NotDef': ['n4']
  },
  'Custom': {
    'Atkinson Hyperlegible Next': ['n2', 'i2', 'n3', 'i3', 'n4', 'i4', 'n5', 'i5', 'n6', 'i6', 'n7', 'i7', 'n8', 'i8'],
    'DejaVu Sans': ['n4', 'i4', 'n7', 'i7'],
    'DejaVu Sans Mono': ['n4', 'i4', 'n7', 'i7'],
    'Liberation Mono': ['n4', 'i4', 'n7', 'i7'],
    'Liberation Sans': ['n4', 'i4', 'n7', 'i7'],
    'Liberation Serif': ['n4', 'i4', 'n7', 'i7'],
    'Roboto': ['n1', 'i1', 'n3', 'i3', 'n4', 'i4', 'n5', 'i5', 'n7', 'i7', 'n9', 'i9'],
  },
};

/**
 * The editor's configuration.
 * @dict
 */
export const env = {
  /**
   * Text styles by name, each an instance of its class.
   * @type {!Object<string, !BaseTextStyle>}
   */
  'textStyles': {
    [TextStyle.BACKGROUND_COLOR]: new BackgroundColorTextStyle(),
    [TextStyle.COLOR]: new ColorTextStyle(),
    [TextStyle.FONT]: new FontTextStyle(defaultFontsConfiguration),
    [TextStyle.IME]: new ImeTextStyle(),
    [TextStyle.STRIKETHROUGH]: new StrikethroughTextStyle(),
    [TextStyle.SUBSCRIPT]: new SubscriptTextStyle(),
    [TextStyle.SUPERSCRIPT]: new SuperscriptTextStyle(),
    [TextStyle.UNDERLINE]: new UnderlineTextStyle(),
  },

  /**
   * Styles applied to whole nodes, by name, each an instance of its class.
   * @type {!Object<string, !BaseNodeStyle>}
   */
  'nodeStyles': {
    [NodeStyle.TEXT_ALIGN]: new TextAlignNodeStyle(),
    [NodeStyle.INDENT]: new IndentNodeStyle(),
    [NodeStyle.WIDTH]: new WidthNodeStyle(),
  },

  /**
   * Renderers of characters the browser can't draw as text, such as the tab,
   * by code point. Each is an instance of a {@link CustomCharRendererBase}
   * subclass.
   * @type {!Object<string, !CustomCharRendererBase>}
   */
  'char-renderers': {
    '9': new TabRenderer()
  },

  /**
   * Fonts to load, in the shape of the defaults above.
   * @type {!Object<string, !Object<string, !Array<string>>>}
   */
  'fonts': defaultFontsConfiguration
};
