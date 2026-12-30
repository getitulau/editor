// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Turn a clipboard slice or plain text into nodes with clipboardNodes(). Check the whole
 * slice before editing, since a paste can remove the selection and split the paragraph at the caret.
 */
import {NodeType} from '../content/node_type.ts';
import {Paragraph} from '../content/paragraph.ts';
import {env} from '../env.ts';
import {replaceMissingFonts} from '../fonts/fonts_manager.ts';
import {clearVariationSelectors, getCharsCount} from '../i18n/uchar.ts';
import {Range} from '../range/range.ts';
import {RuntimeTextStylesConfiguration} from '../text/runtime_text_styles_configuration.ts';
import {canonicalizeNewlines} from './string.ts';
import type {Selection} from '../selection/selection.ts';
import type {ClipboardNode, LeafNodeModel, OffsetsModel, TextStyleConfigurations} from '../typedefs.ts';

/** Prefer the editor's formatted text. An empty result leaves the selection and history untouched. */
export function clipboardNodes(json: string, text: string, selection: Selection): ClipboardNode[] {
  const nodes = json && readSlice(json);
  if (nodes) {
    const runtime = RuntimeTextStylesConfiguration.getInstance();
    const family = runtime.getFontStyleConfiguration()?.fontName ?? insertionStyles(selection).fontDetails.fontName!;
    replaceMissingFonts(nodes, family);
    return nodes;
  }
  return plainTextNodes(text, selection);
}

/** Builds one paragraph per line with the given text styles, or those at the insertion point. */
export function plainTextNodes(text: string, selection: Selection, styles?: TextStyleConfigurations): LeafNodeModel[] {
  const plain = clearVariationSelectors(text);
  if (!plain) {
    return [];
  }
  const runtime = RuntimeTextStylesConfiguration.getInstance();
  if (!styles) {
    // Mixed sizes or weights can leave the selection without a complete font even within one family.
    const current = runtime.getTextStyleConfigurationMap();
    styles = current.font ? current : insertionStyles(selection).styles;
  }
  return canonicalizeNewlines(plain).split('\n').map((line) =>
    new Paragraph(runtime.getContentForText(line, styles)).toModel());
}

/** A replacement starts at the top of the selection, even when selected backwards. */
function insertionStyles(selection: Selection) {
  const {topOffset} = selection.getRangeOffsetsInfo()!;
  return selection.getTextStyles(new Range(topOffset, topOffset));
}

function readSlice(json: string): ClipboardNode[] | null {
  let nodes: unknown;
  try {
    nodes = JSON.parse(json);
  } catch {
    return null;
  }
  if (!canPaste(nodes, NodeType.PARAGRAPH)) {
    return null;
  }

  // A single empty fragment inserts nothing. Two fragments still insert a paragraph break.
  let parts = nodes;
  while (parts.length === 1) {
    const part = parts[0];
    if (part.nodeType !== NodeType.LIST) {
      return clearVariationSelectors(part.content.text) ? nodes : null;
    }
    parts = part.childNodes;
  }
  return nodes;
}

function canPaste(nodes: unknown, leafType: LeafNodeModel['nodeType']): nodes is ClipboardNode[] {
  if (!Array.isArray(nodes) || !nodes.length) {
    return false;
  }
  for (const node of nodes) {
    if (!isRecord(node)) {
      return false;
    }
    if (node.nodeType === NodeType.LIST) {
      if (node.content != null || !canPaste(node.childNodes, NodeType.LIST_ITEM)) {
        return false;
      }
      continue;
    }
    const content = node.content;
    if (node.nodeType !== leafType || 'childNodes' in node || !isRecord(content) ||
        typeof content.text !== 'string' || !isRecord(content.styles)) {
      return false;
    }
    if (!content.text) {
      // An empty paragraph in a copy can be just the break. A list item needs its own default font.
      const font = isRecord(content.defaultStyles) ? content.defaultStyles.font : null;
      if ((font != null || leafType === NodeType.LIST_ITEM) && !hasFont(font)) {
        return false;
      }
    } else if (!hasFontCoverage(content.styles, getCharsCount(content.text))) {
      return false;
    }
  }
  return true;
}

function hasFontCoverage(styles: Record<string, unknown>, length: number): boolean {
  const ranges: OffsetsModel[] = [];
  for (const [name, runs] of Object.entries(styles)) {
    if (!Object.hasOwn(env.textStyles, name) || !Array.isArray(runs)) {
      return false;
    }
    for (const run of runs) {
      if (!Array.isArray(run?.offsets) || (name === 'font' && !hasFont(run))) {
        return false;
      }
      for (const range of run.offsets) {
        if (!Number.isInteger(range?.start) || !Number.isInteger(range.end) ||
            range.start < 0 || range.end <= range.start || range.end > length) {
          return false;
        }
        if (name === 'font') {
          ranges.push(range);
        }
      }
    }
  }

  // A font can occur in several disjoint ranges. Check their coverage in text order.
  ranges.sort((a, b) => a.start - b.start);
  let end = 0;
  for (const range of ranges) {
    if (range.start !== end) {
      return false;
    }
    end = range.end;
  }
  return end === length;
}

function hasFont(value: unknown): boolean {
  return isRecord(value) && typeof value.variation === 'string' &&
      (typeof value.size === 'number' || typeof value.size === 'string') &&
      Number.isFinite(Number(value.size)) && Number(value.size) > 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === 'object' && !Array.isArray(value);
}
