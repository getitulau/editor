// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview DocumentModel describes the JSON document format. The style types describe the ranges stored
 * with the text and the configurations for rendering them.
 */
import type {DocumentType} from './document/document_type.ts';
import type {PaperSizeModel} from './document/paper_size.ts';
import type {NodeType} from './content/node_type.ts';

/**
 * Document model.
 */
export interface DocumentModel {
  /** Document title. */
  title: string;

  /** Document settings. */
  settings: DocumentSettingsModel;

  /** Document content: its top-level nodes, in reading order. */
  content: Array<ParagraphModel | BranchNodeModel>;
}

/**
 * Document settings model.
 */
export interface DocumentSettingsModel {
  /** Document type. */
  type: DocumentType;

  /** A name in PaperSize or the width and height in inches. Defaults to Letter. */
  paperSize?: string | PaperSizeModel;

  /** Page margins. */
  margins?: PageMarginsModel;
}

/**
 * Page margins model, in inches. A missing side takes the default.
 */
export interface PageMarginsModel {
  /** Top margin. */
  top?: number;

  /** Right margin. */
  right?: number;

  /** Bottom margin. */
  bottom?: number;

  /** Left margin. */
  left?: number;
}

/**
 * Base node model.
 */
export interface NodeModel {
  /** Node type. */
  nodeType: NodeType;
}

/**
 * Branch node model: a list.
 */
export interface BranchNodeModel extends NodeModel {
  nodeType: typeof NodeType.LIST;

  /** Child nodes: list items and nested lists. */
  childNodes: Array<ListItemModel | BranchNodeModel>;

  /** The list's node styles, such as its indent. */
  nodeStyles?: Partial<NodeStylesModel> | null;
}

/**
 * Leaf node model: a paragraph or a list item.
 */
export interface LeafNodeModel extends NodeModel {
  nodeType: typeof NodeType.PARAGRAPH | typeof NodeType.LIST_ITEM;

  /** Node content. */
  content: NodeContentModel;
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
export interface NodeContentModel {
  /** Node text content. */
  text: string;

  /** Node content styles. Text that isn't empty needs font ranges that cover all of it. */
  styles: ContentStylesModel;

  /** Node level styles. */
  nodeStyles?: Partial<NodeStylesModel>;

  /**
   * The text styles new text takes while the node is empty, by name. Empty text needs a font.
   * Text with characters ignores these defaults.
   */
  defaultStyles?: TextStyleConfigurations;
}

/**
 * Node styles model. Every style is defined, null when unset, so the styles of
 * several nodes can be merged key by key: a style they don't share becomes null.
 */
export class NodeStylesModel {
  /** Text alignment. When unset, the line starts on the paragraph's reading side. */
  textAlign: TextAlign | null = null;

  /** Base direction of a paragraph or list item. */
  direction: ParagraphDirection | null = null;

  /** Indent, in pixels. Indenting adds 50. */
  indent: number | null = null;

  /** Node width. */
  width: number | string | null = null;
}

/**
 * Content styles model: the ranges of each text style, by its TextStyle name. A style no text has is left out.
 */
export interface ContentStylesModel {
  /** Background color styles. */
  backgroundColor?: BackgroundColorStyleModel[];

  /** Text color styles. */
  color?: ColorStyleModel[];

  /** Font styles. */
  font?: FontStyleModel[];

  /** Text strikethrough styles. */
  strikethrough?: StyleModelBase[];

  /** Subscript styles. */
  subscript?: StyleModelBase[];

  /** Superscript styles. */
  superscript?: StyleModelBase[];

  /** Text underline styles. */
  underline?: StyleModelBase[];
}

/**
 * Base style model.
 */
export interface StyleModelBase {
  /** Text ranges the style covers. */
  offsets: OffsetsModel[];
}

/**
 * Font style model.
 */
export interface FontStyleModel extends StyleModelBase {
  /** Font size in points, such as 14 or '14'. */
  size: number | string;

  /** Font variation description. */
  variation: string;
}

/** A font and its size, without the ranges they apply to. */
export type FontConfiguration = Omit<FontStyleModel, 'offsets'>;

/**
 * Text color style model.
 */
export interface ColorStyleModel extends StyleModelBase {
  /** Text color value. */
  color: string;
}

/**
 * Background color style model.
 */
export interface BackgroundColorStyleModel extends StyleModelBase {
  /** Background color value. */
  color: string;
}

/**
 * Offset model.
 */
export interface OffsetsModel {
  /** Start offset. */
  start: number;

  /** End offset. */
  end: number;
}

/**
 * Text style segments of a content: the offsets where segments start, in
 * order, and each segment's configuration by its start offset. The last offset
 * ends the last segment and has an empty configuration.
 */
export interface ContentTextStyleConfigurations {
  configurations: Map<number, ContentTextStyleConfiguration>;

  offsets: number[];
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

/** The reading order of a paragraph, independent of its alignment. */
export const ParagraphDirection = {
  LTR: 'ltr',
  RTL: 'rtl',
} as const;

export type ParagraphDirection = typeof ParagraphDirection[keyof typeof ParagraphDirection];
