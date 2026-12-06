// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Base class of node styles, such as indent and alignment, and helpers that turn a node's styles model
 * into CSS properties. A subclass says where its style applies and turns the style's configuration into CSS; register
 * an instance in env['nodeStyles'] under its NodeStyle name.
 */
import {NodeStylesModel} from '../../typedefs.js';
import {NodeType} from '../../content/node_type.js';
import {deepEquals, forEach, unsafeClone} from '../../utils/object.ts';

/**
 * Where a node style applies: to a branch node such as a list, to a leaf node such as a paragraph, or to the content
 * inside a node.
 * @enum {number}
 */
export const APPLICABLE_AREA = {
  BRANCH_NODE: 0,
  LEAF_NODE: 1,
  CONTENT: 2,
};

/**
 * @abstract
 */
export class BaseNodeStyle {
  constructor() {
  }

  /**
   * @return {!Set<!APPLICABLE_AREA>} Where the style applies.
   * @abstract
   */
  applicableFor() {}

  /**
   * @param {!Object|number|string} configuration The style's configuration
   * @return {!Object<string, string>} CSS properties for the content inside the node, by camel-cased name.
   */
  getContentStylesMap(configuration) {
    return {};
  }

  /**
   * @param {!Object|number|string} configuration The style's configuration
   * @param {!APPLICABLE_AREA} area LEAF_NODE or BRANCH_NODE
   * @param {!NodeType} nodeType Type of the node
   * @return {!Object<string, string>} CSS properties for the node element, by camel-cased name.
   */
  getNodeStylesMap(configuration, area, nodeType) {
    return {};
  }

  /**
   * @param {!APPLICABLE_AREA} area Where the style applies
   * @param {!NodeType=} opt_nodeType Type of the node, for styles whose default depends on it
   * @return {!Object|number|string} The configuration the style has when a node doesn't set it.
   * @abstract
   */
  getDefaultConfiguration(area, opt_nodeType) {};

  /**
   * Turns the styles in a node styles model that apply to an area into CSS properties.
   * @param {!Object<string, !BaseNodeStyle>} envNodeStyles Node style implementations, as in env['nodeStyles']
   * @param {!NodeStylesModel} nodeStyles Node styles model
   * @param {!APPLICABLE_AREA} area Where the properties go
   * @param {!NodeType=} opt_nodeType Type of the node, required for LEAF_NODE and BRANCH_NODE
   * @return {!Object<string, string>} CSS properties by camel-cased name, merged across the styles.
   */
  static getStylesheetsMapFor(envNodeStyles, nodeStyles, area, opt_nodeType) {
    let map = {};

    forEach(nodeStyles, (configuration, key) => {
      const nodeStyle = envNodeStyles[key];

      if (nodeStyle.applicableFor().has(area)) {
        /** @type {!Object<string, string>|undefined} */
        let stylesMap;
        configuration = configuration != null ? configuration : nodeStyle.getDefaultConfiguration(area, opt_nodeType);

        switch (area) {
          case APPLICABLE_AREA.BRANCH_NODE:
          case APPLICABLE_AREA.LEAF_NODE:
            if (opt_nodeType != null) {
              stylesMap = nodeStyle.getNodeStylesMap(configuration, area, opt_nodeType);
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
   * @param {!Object<string, !BaseNodeStyle>} envNodeStyles Node style implementations, as in env['nodeStyles']
   * @param {?NodeStylesModel|?Object|undefined} nodeStyles Node styles model, which loses the moved styles
   * @return {!NodeStylesModel} The moved styles.
   */
  static extractBranchNodeCompatibleStyles(envNodeStyles, nodeStyles) {
    const branchNodeStyles = /** @type {!NodeStylesModel|!Object} */ ({});
    nodeStyles = nodeStyles || {};

    for (let nodeStyle in nodeStyles) {
      if (envNodeStyles[nodeStyle].applicableFor().has(APPLICABLE_AREA.BRANCH_NODE)) {
        branchNodeStyles[nodeStyle] = nodeStyles[nodeStyle];
        delete nodeStyles[nodeStyle];
      }
    }

    return /** @type {!NodeStylesModel} */ (branchNodeStyles);
  }

  /**
   * @param {!Object<string, !BaseNodeStyle>} envNodeStyles Node style implementations, as in env['nodeStyles']
   * @param {?NodeStylesModel|?Object|undefined} nodeStyles Node styles model
   * @return {!NodeStylesModel} Copies of the styles whose configuration differs from their default.
   */
  static getModifiedNodeStyles(envNodeStyles, nodeStyles) {
    const model = {};

    for (let nodeStyle in nodeStyles) {
      const definedConfig = nodeStyles[nodeStyle];
      const defaultConfig = envNodeStyles[nodeStyle].getDefaultConfiguration();
      if (!deepEquals(definedConfig, defaultConfig)) {
        model[nodeStyle] = unsafeClone(nodeStyles[nodeStyle]);
      }
    }

    return /** @type {!NodeStylesModel} */ (model);
  }
}
