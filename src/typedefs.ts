// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Type definitions: the document model, which is the JSON
 * document format, and the text style data that content builds from it. The
 * classes describe the shapes; documents are plain objects.
 */
import type {DocumentType} from './document/document_type.ts';
import type {NodeType} from './content/node_type.ts';

/**
 * Document model.
 */
export class DocumentModel {
  /** Document title. */
  declare title: string;

  /** Document settings. */
  declare settings: DocumentSettingsModel;

  /** Document content: its top-level nodes, in reading order. */
  declare content: Array<ParagraphModel | BranchNodeModel>;
}

/**
 * Document settings model.
 */
export class DocumentSettingsModel {
  /** Document type. */
  declare type: DocumentType;

  /** Paper size, by name in PaperSize. Letter by default and for a name not there. */
  declare paperSize?: string;

  /** Page margins. */
  declare margins?: PageMarginsModel;
}

/**
 * Page margins model, in inches. A missing side takes the default.
 */
export class PageMarginsModel {
  /** Top margin. */
  declare top?: number;

  /** Right margin. */
  declare right?: number;

  /** Bottom margin. */
  declare bottom?: number;

  /** Left margin. */
  declare left?: number;
}

/**
 * Base node model.
 */
export class NodeModel {
  /** Node type. */
  declare nodeType: NodeType;
}

/**
 * Branch node model: a list.
 */
export class BranchNodeModel extends NodeModel {
  declare nodeType: typeof NodeType.LIST;

  /** Child nodes: list items and nested lists. */
  declare childNodes: Array<ListItemModel | BranchNodeModel>;

  /** The list's node styles, such as its indent. */
  declare nodeStyles?: Partial<NodeStylesModel> | null;
}

/**
 * Leaf node model: a paragraph or a list item.
 */
export class LeafNodeModel extends NodeModel {
  declare nodeType: typeof NodeType.PARAGRAPH | typeof NodeType.LIST_ITEM;

  /** Node content. */
  declare content: NodeContentModel;
}

/**
 * A paragraph: a leaf node at the top level of a document.
 */
export type ParagraphModel = LeafNodeModel & {nodeType: typeof NodeType.PARAGRAPH};

/**
 * A list item: a leaf node in a list.
 */
export type ListItemModel = LeafNodeModel & {nodeType: typeof NodeType.LIST_ITEM};

/** A clipboard slice can include text or lists. Only text nodes have their own content. */
export type ClipboardNode = LeafNodeModel | (BranchNodeModel & {content?: never});

/** Text styles by name, with null for a style that is absent or mixed across the selection. */
export type TextStyleConfigurations = Record<string, object | null>;

/**
 * Node content model.
 */
export class NodeContentModel {
  /** Node text content. */
  declare text: string;

  /** Node content styles. Text that isn't empty needs font ranges that cover all of it. */
  declare styles: ContentStylesModel;

  /** Node level styles. */
  declare nodeStyles?: Partial<NodeStylesModel>;

  /**
   * The text styles new text takes while the node is empty, by name. Empty text needs a font one; text that isn't
   * empty ignores them.
   */
  declare defaultStyles?: TextStyleConfigurations;
}

/**
 * Node styles model. Every style is defined, null when unset, so the styles of
 * several nodes can be merged key by key: a style they don't share becomes null.
 */
export class NodeStylesModel {
  /** Text alignment. */
  textAlign: TextAlign | null = null;

  /** Indent, in pixels. Indenting adds 50. */
  indent: number | null = null;

  /** Node width. */
  width: number | string | null = null;
}

/**
 * Content styles model: the ranges of each text style, by its TextStyle name. A style no text has is left out.
 */
export class ContentStylesModel {
  /** Background color styles. */
  declare backgroundColor?: BackgroundColorStyleModel[];

  /** Text color styles. */
  declare color?: ColorStyleModel[];

  /** Font styles. */
  declare font?: FontStyleModel[];

  /** Text strikethrough styles. */
  declare strikethrough?: StrikethroughStyleModel[];

  /** Subscript styles. */
  declare subscript?: StyleModelBase[];

  /** Superscript styles. */
  declare superscript?: StyleModelBase[];

  /** Text underline styles. */
  declare underline?: UnderlineStyleModel[];
}

/**
 * Base style model.
 */
export class StyleModelBase {
  /** Text ranges the style covers. */
  declare offsets: OffsetsModel[];
}

/**
 * Font style model.
 */
export class FontStyleModel extends StyleModelBase {
  /** Font size in points, such as 14 or '14'. */
  declare size: number | string;

  /** Font variation description. */
  declare variation: string;
}

/** A font and its size, without the ranges they apply to. */
export type FontConfiguration = Omit<FontStyleModel, 'offsets'>;

/**
 * Strikethrough style model.
 */
export class StrikethroughStyleModel extends StyleModelBase {}

/**
 * Underline style model.
 */
export class UnderlineStyleModel extends StyleModelBase {}

/**
 * Text color style model.
 */
export class ColorStyleModel extends StyleModelBase {
  /** Text color value. */
  declare color: string;
}

/**
 * Background color style model.
 */
export class BackgroundColorStyleModel extends StyleModelBase {
  /** Background color value. */
  declare color: string;
}

/**
 * Offset model.
 */
export class OffsetsModel {
  /** Start offset. */
  declare start: number;

  /** End offset. */
  declare end: number;
}

/**
 * Text style segments of a content: the offsets where segments start, in
 * order, and each segment's configuration by its start offset. The last offset
 * ends the last segment and has an empty configuration.
 */
export class ContentTextStyleConfigurations {
  declare configurations: Map<number, ContentTextStyleConfiguration>;

  declare offsets: number[];
}

/**
 * Text style configuration of one segment: the styles applied by name, their
 * CSS, the tags that wrap the text and any change of scale.
 */
export class ContentTextStyleConfiguration {
  configuration = new Map<string, object>();

  styles: Record<string, string> = {};

  wraps: Array<{openTag: string, closeTag: string}> = [];

  /** A script changes the size of a whole run without changing the stored point size. */
  declare fontScale?: number;
}

/**
 * Determines the horizontal alignment of text in a node.
 */
export const TextAlign = {
  LEFT: 'left',
  RIGHT: 'right',
  CENTER: 'center',
  JUSTIFY: 'justify',
} as const;

export type TextAlign = typeof TextAlign[keyof typeof TextAlign];
