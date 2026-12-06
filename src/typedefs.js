// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Type definitions: the document model, which is the JSON
 * document format, and the text style data that content builds from it. The
 * classes only describe the shapes for JSDoc; documents are plain objects.
 */
import {DocumentType} from './document/document_type.js';
import {CharSizeProvider} from './fonts/char_size_provider.js';
import {NodeType} from './content/node_type.js';

/**
 * Document model.
 * @property {string} title - Document title.
 * @property {!DocumentSettingsModel} settings - Document settings.
 * @property {!Array<!NodeModel>} content - Document content.
 */
export class DocumentModel {
  constructor() {
    /** @type {string} */
    this.title;

    /** @type {!DocumentSettingsModel} */
    this.settings;

    /** @type {!Array<!NodeModel>} */
    this.content;
  }
}

/**
 * Document settings model.
 * @property {!DocumentType} type - Document type.
 * @property {string=} paperSize - Paper size.
 * @property {!PageMarginsModel=} margins - Page margins.
 */
export class DocumentSettingsModel {
  constructor() {
    /** @type {!DocumentType} */
    this.type;

    /** @type {string} */
    this.paperSize;

    /** @type {!PageMarginsModel|undefined} */
    this.margins;
  }
}

/**
 * Page margins model, in inches. A missing side takes the default.
 * @property {number=} top - Top margin.
 * @property {number=} right - Right margin.
 * @property {number=} bottom - Bottom margin.
 * @property {number=} left - Left margin.
 */
export class PageMarginsModel {
  constructor() {
    /** @type {number} */
    this.top;

    /** @type {number} */
    this.right;

    /** @type {number} */
    this.bottom;

    /** @type {number} */
    this.left;
  }
}

/**
 * Base node model.
 * @property {!NodeType} nodeType - Node type.
 */
export class NodeModel {
  constructor() {
    /** @type {!NodeType} */
    this.nodeType;
  }
}

/**
 * Branch node model.
 * @property {!Array<!NodeModel>} childNodes - Child nodes.
 * @extends {NodeModel}
 */
export class BranchNodeModel extends NodeModel {
  constructor() {
    super();
    /** @type {!Array<!NodeModel>} */
    this.childNodes;

    /** @type {?NodeStylesModel} */
    this.nodeStyles;
  }
}

/**
 * Leaf node model.
 * @property {!NodeContentModel} content - Node content.
 * @extends {NodeModel}
 */
export class LeafNodeModel extends NodeModel {
  constructor() {
    super();
    /** @type {!NodeContentModel} */
    this.content;
  }
}

/**
 * Node content model.
 * @property {string} text - Node text content.
 * @property {!ContentStylesModel} styles - Node content styles.
 * @property {!Object<string, ?Object>} [defaultStyles] - Default content styles.
 * @property {!NodeStylesModel} [nodeStyles] - Node level styles.
 */
export class NodeContentModel {
  constructor() {
    /** @type {string} */
    this.text;

    /** @type {!ContentStylesModel} */
    this.styles;

    /** @type {!NodeStylesModel} */
    this.nodeStyles;

    /** @type {!Object<string, ?Object>} */
    this.defaultStyles;
  }
}

/**
 * Node styles model. Every style is defined, null when unset, so the styles of
 * several nodes can be merged key by key: a style they don't share becomes null.
 * @property {?TextAlign} textAlign - Text alignment.
 * @property {number|null} indent - Indent, in pixels. Indenting adds 50.
 * @property {number|string|null} width - Node width.
 */
export class NodeStylesModel {
  constructor() {
    /** @type {?TextAlign} */
    this.textAlign = null;
    /** @type {number|null} */
    this.indent = null;
    /** @type {number|string|null} */
    this.width = null;
  }
}

/**
 * Content styles model.
 * @property {!Array<!BackgroundColorStyleModel>} backgroundColor - Background color styles.
 * @property {!Array<!StrikethroughStyleModel>} strikethrough - Text strikethrough styles.
 * @property {!Array<!UnderlineStyleModel>} underline - Text underline styles.
 * @property {!Array<!FontStyleModel>} font - Font styles.
 */
export class ContentStylesModel {
  constructor() {
    /** @type {!Array<!BackgroundColorStyleModel>} */
    this.backgroundColor;

    /** @type {!Array<!FontStyleModel>} */
    this.font;

    /** @type {!Array<!StrikethroughStyleModel>} */
    this.strikethrough;

    /** @type {!Array<!UnderlineStyleModel>} */
    this.underline;
  }
}

/**
 * Base style model.
 * @property {!Array<!OffsetsModel>} offsets - Text ranges the style covers.
 */
export class StyleModelBase {
  constructor() {
    /** @type {!Array<!OffsetsModel>} */
    this.offsets;
  }
}

/**
 * Font style model.
 * @property {number} size - Font size.
 * @property {string} variation - Font variation description.
 */
export class FontStyleModel extends StyleModelBase {
  constructor() {
    super();
    /** @type {number} */
    this.size;

    /** @type {string} */
    this.variation;
  }
}

/**
 * Strikethrough style model.
 */
export class StrikethroughStyleModel extends StyleModelBase {
  constructor() {
    super();
  }
}

/**
 * Underline style model.
 */
export class UnderlineStyleModel extends StyleModelBase {
  constructor() {
    super();
  }
}

/**
 * Background color style model.
 * @property {string} color - Background color value.
 * @property {!Array<!OffsetsModel>} offsets - Style offsets.
 */
export class BackgroundColorStyleModel extends StyleModelBase {
  constructor() {
    super();
    /** @type {string} */
    this.color;
  }
}

/**
 * Offset model.
 * @property {number} start - Start offset.
 * @property {number} end - End offset.
 */
export class OffsetsModel {
  constructor() {
    /** @type {number} */
    this.start;

    /** @type {number} */
    this.end;
  }
}

/**
 * Text style segments of a content: the offsets where segments start, in
 * order, and each segment's configuration by its start offset. The last offset
 * ends the last segment and has an empty configuration.
 * @property {!Map<number, !ContentTextStyleConfiguration>} configurations
 * @property {!Array<number>} offsets
 */
export class ContentTextStyleConfigurations {
  constructor() {
    /** @type {!Map<number, !ContentTextStyleConfiguration>} */
    this.configurations;

    /** @type {!Array<number>} */
    this.offsets;
  }
}

/**
 * Text style configuration of one segment: the styles applied by name, their
 * CSS, the tags that wrap the text and the callback that measures its width.
 * @property {!Map<string, !Object>} configuration
 * @property {!Object} styles
 * @property {!Array<{openTag:string, closeTag:string}>} wraps
 * @property {function(number, string, string, !CharSizeProvider):number} widthCallback
 * @property {string} widthCallbackStyle
 */
export class ContentTextStyleConfiguration {
  constructor() {
    /** @type {!Map<string, !Object>} */
    this.configuration = new Map();

    /** @type {!Object} */
    this.styles = {};

    /** @type {!Array<{openTag:string, closeTag:string}>} */
    this.wraps = [];

    /** @type {function(number, string, string, !CharSizeProvider): number} */
    this.widthCallback;

    /** @type {string} */
    this.widthCallbackStyle;
  }
}

/**
 * Determines the horizontal alignment of text in a node.
 * @enum {string}
 */
export const TextAlign = {
  LEFT: 'left',
  RIGHT: 'right',
  CENTER: 'center',
  JUSTIFY: 'justify'
};
