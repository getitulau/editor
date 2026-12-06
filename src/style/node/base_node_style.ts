// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Base class of node styles, such as indent and alignment, and helpers that turn a node's styles model
 * into CSS properties. A subclass says where its style applies and turns the style's configuration into CSS; register
 * an instance in env['nodeStyles'] under its NodeStyle name.
 */
import {deepEquals, forEach, unsafeClone} from '../../utils/object.ts';
import type {NodeStylesModel} from '../../typedefs.ts';
import type {NodeType} from '../../content/node_type.ts';

/**
 * A node style's configuration, such as a number of pixels or a TextAlign value.
 */
export type NodeStyleConfiguration = object | number | string;

/**
 * Where a node style applies: to a branch node such as a list, to a leaf node such as a paragraph, or to the content
 * inside a node.
 */
export const APPLICABLE_AREA = {
  BRANCH_NODE: 0,
  LEAF_NODE: 1,
  CONTENT: 2,
} as const;

export type APPLICABLE_AREA = typeof APPLICABLE_AREA[keyof typeof APPLICABLE_AREA];

export abstract class BaseNodeStyle {
  constructor() {
  }

  /**
   * @return Where the style applies.
   */
  abstract applicableFor(): Set<APPLICABLE_AREA>;

  /**
   * @param configuration The style's configuration
   * @return CSS properties for the content inside the node, by camel-cased name.
   */
  getContentStylesMap(configuration: NodeStyleConfiguration): Record<string, string> {
    return {};
  }

  /**
   * @param configuration The style's configuration
   * @param area LEAF_NODE or BRANCH_NODE
   * @param nodeType Type of the node
   * @return CSS properties for the node element, by camel-cased name.
   */
  getNodeStylesMap(configuration: NodeStyleConfiguration, area: APPLICABLE_AREA, nodeType: NodeType):
      Record<string, string> {
    return {};
  }

  /**
   * @param area Where the style applies
   * @param nodeType Type of the node, for styles whose default depends on it
   * @return The configuration the style has when a node doesn't set it.
   */
  abstract getDefaultConfiguration(area?: APPLICABLE_AREA, nodeType?: NodeType): NodeStyleConfiguration;

  /**
   * Turns the styles in a node styles model that apply to an area into CSS properties.
   * @param envNodeStyles Node style implementations, as in env['nodeStyles']
   * @param nodeStyles Node styles model
   * @param area Where the properties go
   * @param nodeType Type of the node, required for LEAF_NODE and BRANCH_NODE
   * @return CSS properties by camel-cased name, merged across the styles.
   */
  static getStylesheetsMapFor(envNodeStyles: Record<string, BaseNodeStyle>, nodeStyles: NodeStylesModel,
      area: APPLICABLE_AREA, nodeType?: NodeType): Record<string, string> {
    let map = {};

    forEach(nodeStyles as unknown as Record<string, NodeStyleConfiguration | null>, (configuration, key) => {
      const nodeStyle = envNodeStyles[key];

      if (nodeStyle.applicableFor().has(area)) {
        let stylesMap: Record<string, string> | undefined;
        configuration = configuration != null ? configuration : nodeStyle.getDefaultConfiguration(area, nodeType);

        switch (area) {
          case APPLICABLE_AREA.BRANCH_NODE:
          case APPLICABLE_AREA.LEAF_NODE:
            if (nodeType != null) {
              stylesMap = nodeStyle.getNodeStylesMap(configuration, area, nodeType);
            } else {
              throw new Error('Node type is required if passed application area are LEAF_NODE or BRANCH_NODE');
            }
            break;

          case APPLICABLE_AREA.CONTENT:
            stylesMap = nodeStyle.getContentStylesMap(configuration);
            break;
        }

        if (stylesMap) {
          Object.assign(map, stylesMap);
        }
      }
    });

    return map;
  }

  /**
   * Moves the styles that apply to branch nodes out of a node styles model into a new one.
   * @param envNodeStyles Node style implementations, as in env['nodeStyles']
   * @param nodeStyles Node styles model, which loses the moved styles
   * @return The moved styles.
   */
  static extractBranchNodeCompatibleStyles(envNodeStyles: Record<string, BaseNodeStyle>,
      nodeStyles: NodeStylesModel | object | null | undefined): Partial<NodeStylesModel> {
    const branchNodeStyles: Record<string, unknown> = {};
    const styles = (nodeStyles || {}) as Record<string, unknown>;

    for (let nodeStyle in styles) {
      if (envNodeStyles[nodeStyle].applicableFor().has(APPLICABLE_AREA.BRANCH_NODE)) {
        branchNodeStyles[nodeStyle] = styles[nodeStyle];
        delete styles[nodeStyle];
      }
    }

    return branchNodeStyles as Partial<NodeStylesModel>;
  }

  /**
   * @param envNodeStyles Node style implementations, as in env['nodeStyles']
   * @param nodeStyles Node styles model
   * @return Copies of the styles whose configuration differs from their default.
   */
  static getModifiedNodeStyles(envNodeStyles: Record<string, BaseNodeStyle>,
      nodeStyles: NodeStylesModel | object | null | undefined): Partial<NodeStylesModel> {
    const model: Record<string, unknown> = {};
    const styles = nodeStyles as Record<string, unknown> | null | undefined;

    for (let nodeStyle in styles) {
      const definedConfig = styles[nodeStyle];
      const defaultConfig = envNodeStyles[nodeStyle].getDefaultConfiguration();
      if (!deepEquals(definedConfig, defaultConfig)) {
        model[nodeStyle] = unsafeClone(styles[nodeStyle]);
      }
    }

    return model as Partial<NodeStylesModel>;
  }
}
