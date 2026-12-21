// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The text and node styles at the selection, kept in step with it. Text typed or pasted
 * takes these styles, and setting a style here applies it to the selection. One shared instance serves the
 * document: the document calls initialize() as it enters the page, then read and set styles through
 * getInstance().
 */
import {BaseTextStyle} from '../style/text/base_text_style.ts';
import {Content} from '../content/content.ts';
import {FontDetails} from '../fonts/font_details.ts';
import {FontLoadError, hasFontFamily} from '../fonts/font_family.ts';
import {FontsManager} from '../fonts/fonts_manager.ts';
import {LeafNode} from '../content/leaf_node.ts';
import {RuntimeTextStylesConfigurationEventType} from './runtime_text_styles_configuration_event_type.ts';
import {SelectionEventType} from '../selection/selection_event_type.ts';
import {TextStyle} from '../style/text/text_style.ts';
import {env} from '../env.ts';
import {getCharsCount} from '../i18n/uchar.ts';
import {equals, forEach, unsafeClone} from '../utils/object.ts';
import {EventTarget} from '../events/event_target.ts';
import {listen} from '../events/events.ts';
/** @import {NodeStyle} from '../style/node/node_style.ts' */
/** @import {DocumentSettings} from '../document/document_settings.ts' */
/** @import {Document} from '../document/document.js' */
/** @import {Selection} from '../selection/selection.ts' */
/** @import {SelectionChangedEvent} from '../selection/selection_changed_event.ts' */

// Instance returned by RuntimeTextStylesConfiguration.getInstance().
let instance;

/**
 * @extends {EventTarget}
 */
export class RuntimeTextStylesConfiguration extends EventTarget {
  constructor() {
    super();

    /**
     * @type {?Selection}
     * @private
     */
    this.selection_ = null;

    /**
     * @type {?Document}
     * @private
     */
    this.doc_ = null;

    /**
     * Configuration of each text style at the selection, null for a style it doesn't have.
     * @type {!Object<!TextStyle, ?Object>}
     * @private
     */
    this.textStylesConfigurationsMap_ = {};

    /**
     * The font at the selection.
     * @type {?FontDetails}
     * @private
     */
    this.fontStylesConfigurationDetails_ = null;

    /**
     * Configuration of each node style at the selection.
     * @type {!Object<!NodeStyle, ?Object|string>}
     * @private
     */
    this.nodeStylesConfigurationsMap_ = {};
  }

  /**
   * Gets the shared instance, creating it on first use.
   * @return {!RuntimeTextStylesConfiguration}
   */
  static getInstance() {
    return instance || (instance = new RuntimeTextStylesConfiguration());
  }

  /**
   * Connects the shared configuration to a document and its selection until the document is disposed.
   * Call it before reading or changing styles.
   * @param {!Document} doc
   */
  initialize(doc) {
    this.doc_ = doc;
    this.selection_ = doc.getSelection();
    doc.addOnDisposeCallback(() => {
      if (this.doc_ === doc) {
        this.doc_ = null;
        this.selection_ = null;
      }
    });
    this.init_();
  }

  /**
   * Applies a text style to the selection, then dispatches TEXT_STYLE_CONFIGURATION_CHANGE. Font details given
   * with the font style apply as setFontStyleConfiguration() applies them, in place of the configuration, and
   * dispatch its FONT_CONFIGURATION_CHANGE first.
   * @param {!TextStyle} textStyle
   * @param {!Object} configuration The style's configuration.
   * @param {!Object=} opt_data Data for the style's preProcessStyle: font details for the font style.
   */
  setTextStyleConfiguration(textStyle, configuration, opt_data) {
    if (textStyle === TextStyle.FONT && opt_data) {
      this.setFontStyleConfiguration(/** @type {!FontDetails} */(opt_data));
    } else {
      if (textStyle === TextStyle.FONT) {
        requireFontFamily(configuration['variation'].split(':', 1)[0]);
      }
      this.setTextStyleConfigurationInternal_(textStyle, configuration, opt_data);
      this.textStylesConfigurationsMap_[textStyle] = configuration;
    }
    this.dispatchEvent(RuntimeTextStylesConfigurationEventType.TEXT_STYLE_CONFIGURATION_CHANGE);
  }

  /**
   * Removes a text style from the selection.
   * @param {!TextStyle} textStyle
   */
  clearTextStyleConfiguration(textStyle) {
    this.textStylesConfigurationsMap_[textStyle] = null;
    this.selection_.clearContentStyle(textStyle);
    this.dispatchEvent(RuntimeTextStylesConfigurationEventType.TEXT_STYLE_CONFIGURATION_CHANGE);
  }

  /**
   * Applies a node style to the nodes of the selection.
   * @param {!NodeStyle} nodeStyle
   * @param {?Object|string} configuration The style's configuration.
   */
  setNodeStyleConfiguration(nodeStyle, configuration) {
    this.nodeStylesConfigurationsMap_[nodeStyle] = configuration;
    this.selection_.updateNodeStyle(nodeStyle, configuration);
    this.dispatchEvent(RuntimeTextStylesConfigurationEventType.NODE_STYLE_CONFIGURATION_CHANGE);
  }

  /**
   * Applies font details to the selection. Details left unset keep their current values.
   * @param {!FontDetails} fontDetails Made by the FontDetails constructor, which checks its details.
   */
  setFontStyleConfiguration(fontDetails) {
    if (fontDetails.fontName) {
      requireFontFamily(fontDetails.fontName);
    }
    const fontStyle = env['textStyles'][TextStyle.FONT];
    // The font the change gives the selection: undefined before its first run, null once two runs differ.
    let selectedFont;
    let selectedFontBeforeLast;
    const preProcessStyle = (configuration, currentInlineStyle, content, data) => {
      const font = fontStyle.preProcessStyle(configuration, currentInlineStyle, content, data);
      selectedFontBeforeLast = selectedFont;
      if (selectedFont === undefined) {
        selectedFont = font;
      } else if (selectedFont !== null && !equals(selectedFont, font)) {
        selectedFont = null;
      }
      return font;
    };
    this.selection_.updateContentStyle(TextStyle.FONT, {}, preProcessStyle, fontDetails, fontStyle);
    // An empty paragraph the selection ends in isn't selected, as when the selection is read, and its default font
    // came last. A list the selection ends at the start of gives no font.
    const bottomNode = this.selection_.getRangeOffsetsInfo()?.bottomOffset.getNodeOffsetInfo().getRootNode();
    if (bottomNode instanceof LeafNode && !bottomNode.hasContent()) {
      selectedFont = selectedFontBeforeLast;
    }

    let fontStyleConfiguration = this.textStylesConfigurationsMap_[TextStyle.FONT];
    if (selectedFont !== undefined) {
      this.textStylesConfigurationsMap_[TextStyle.FONT] = selectedFont;
    } else if (fontStyleConfiguration) {
      // A caret, or a selection without text: the font of the text typed next.
      const font = FontsManager.getInstance().getFontFromVariationDescription(fontStyleConfiguration['variation']);
      fontStyleConfiguration['variation'] = font.toVariationDescription(fontDetails);
      fontStyleConfiguration['size'] = fontDetails.fontSize || fontStyleConfiguration['size'];
    }

    // Setting only the size leaves the font.
    const current = this.fontStylesConfigurationDetails_;
    this.fontStylesConfigurationDetails_ = new FontDetails(
        fontDetails.fontName ?? current?.fontName,
        fontDetails.fontSize ?? current?.fontSize,
        fontDetails.fontStyle ?? current?.fontStyle,
        fontDetails.fontWeight ?? current?.fontWeight);
    this.dispatchEvent(RuntimeTextStylesConfigurationEventType.FONT_CONFIGURATION_CHANGE);
  }

  /**
   * @return {?FontDetails} The font at the selection.
   */
  getFontStyleConfiguration() {
    return this.fontStylesConfigurationDetails_;
  }

  /**
   * @param {!TextStyle} textStyle
   * @return {?Object} The style's configuration at the selection, or null if it doesn't have the style.
   */
  getTextStyleConfiguration(textStyle) {
    return this.textStylesConfigurationsMap_[textStyle];
  }

  /**
   * @param {!NodeStyle} nodeStyle
   * @return {*} The style's configuration at the selection.
   */
  getNodeStyleConfiguration(nodeStyle) {
    return this.nodeStylesConfigurationsMap_[nodeStyle];
  }

  /**
   * @template {boolean} SkipEmpty
   * @param {SkipEmpty=} opt_skipEmptyConfiguration Leave out the styles the selection doesn't have.
   * @return {Record<string, SkipEmpty extends true ? object : object | null>} Configuration of each text style
   *     at the selection.
   */
  getTextStyleConfigurationMap(opt_skipEmptyConfiguration) {
    let textStylesConfigurationMap = this.textStylesConfigurationsMap_;

    if (opt_skipEmptyConfiguration) {
      let configurationMap = {};
      for (let key in textStylesConfigurationMap) {
        if (textStylesConfigurationMap[key] != null) {
          configurationMap[key] = textStylesConfigurationMap[key];
        }
      }

      return configurationMap;
    }

    return textStylesConfigurationMap;
  }

  /**
   * @return {!Object<string, ?Object>} The default configuration of each text style in env.
   */
  getDefaultTextStylesConfiguration() {
    /** @type {!Object<string, ?Object>} */
    let textStylesConfigurationsMap = {};
    /** @type {!Object<string, !BaseTextStyle>} */
    let textStyles = env['textStyles'];

    forEach(textStyles, (textStyle, key) => {
      textStylesConfigurationsMap[key] = textStyle.getDefaultConfiguration();
    });

    return textStylesConfigurationsMap;
  }

  /**
   * @return {?Document}
   */
  getDocument() {
    return this.doc_;
  }

  /**
   * @return {?Selection}
   */
  getSelection() {
    return this.selection_;
  }

  /**
   * @return {!DocumentSettings|undefined}
   */
  getDocumentSettings() {
    return this.doc_?.getDocumentSettings();
  }

  /**
   * @param {string} text
   * @return {!Content} The text, styled with the text styles at the selection.
   */
  getContentForText(text) {
    const textStyles = {};
    const textLength = getCharsCount(text);
    const defaultTextStyles = unsafeClone(this.getTextStyleConfigurationMap(true));

    if (text.length > 0) {
      forEach(defaultTextStyles, (config, styleName) => {
        const textStyleConfig = /** @type {!Object} */(unsafeClone(config));
        const offsetsObj = {'offsets': [{'start': 0, 'end': textLength}]};

        Object.assign(textStyleConfig, offsetsObj);

        textStyles[styleName] = [];
        textStyles[styleName].push(textStyleConfig);
      });
    }

    return new Content(text, textStyles, null, defaultTextStyles);
  }

  /**
   * Starts following the selection, from the default text styles.
   * @private
   */
  init_() {
    this.initializeListeners_();
    this.textStylesConfigurationsMap_ = this.getDefaultTextStylesConfiguration();
  }

  /**
   * @private
   */
  initializeListeners_() {
    listen(/** @type {!Selection} */ (this.selection_), SelectionEventType.SELECTION_CHANGED,
        this.selectionChangedHandler_, false, this);
  }

  /**
   * Reads the styles of the new selection.
   * @param {!SelectionChangedEvent} e
   * @private
   */
  selectionChangedHandler_(e) {
    const selection = e.getSelection();
    const selectionTextStyles = selection.getTextStyles();
    const nodeStyles = selection.getNodeStyles();

    this.textStylesConfigurationsMap_ = selectionTextStyles.styles;
    this.fontStylesConfigurationDetails_ = selectionTextStyles.fontDetails;
    this.nodeStylesConfigurationsMap_ = nodeStyles;

    this.dispatchEvent(RuntimeTextStylesConfigurationEventType.SELECTION_CHANGE);
  }

  /**
   * Applies a text style to the selection, through the style's preProcessStyle when it has its own.
   * @param {!TextStyle} textStyle
   * @param {!Object} configuration The style's configuration.
   * @param {!Object=} opt_data Data for the style's preProcessStyle.
   * @private
   */
  setTextStyleConfigurationInternal_(textStyle, configuration, opt_data) {
    const selection = this.selection_;
    const textStyleImpl = env['textStyles'][textStyle];
    const isPreProcessStyleOverridden = textStyleImpl.preProcessStyle !== BaseTextStyle.prototype.preProcessStyle;
    const preProcessStyleFn = isPreProcessStyleOverridden ? textStyleImpl.preProcessStyle : undefined;

    selection.updateContentStyle(textStyle, configuration, preProcessStyleFn, opt_data, textStyleImpl);
  }
}

/**
 * Check the family before changing a range or the styles for the next keystroke.
 * @param {string} name
 */
function requireFontFamily(name) {
  if (!hasFontFamily(name)) {
    throw new FontLoadError([name]);
  }
}
