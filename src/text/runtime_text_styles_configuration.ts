// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview The text and node styles at the selection, including the styles for typing and pasting.
 * Connect the shared instance to a document with initialize(), then read and set styles through getInstance().
 */
import {BaseTextStyle} from '../style/text/base_text_style.ts';
import {Content} from '../content/content.ts';
import {FontDetails} from '../fonts/font_details.ts';
import {FontLoadError, hasFontFamily} from '../fonts/font_family.ts';
import {FontsManager} from '../fonts/fonts_manager.ts';
import {RuntimeTextStylesConfigurationEventType} from './runtime_text_styles_configuration_event_type.ts';
import {SelectionEventType} from '../selection/selection_event_type.ts';
import {TextStyle} from '../style/text/text_style.ts';
import {env} from '../env.ts';
import {getCharsCount} from '../i18n/uchar.ts';
import {equals, forEach, unsafeClone} from '../utils/object.ts';
import {EventTarget} from '../events/event_target.ts';
import {listen} from '../events/events.ts';
import type {StylePreprocessor} from '../content/node.ts';
import type {Document} from '../document/document.ts';
import type {Selection} from '../selection/selection.ts';
import type {SelectionChangedEvent} from '../selection/selection_changed_event.ts';
import type {NodeStyle} from '../style/node/node_style.ts';
import type {FontTextStyle} from '../style/text/font_text_style.ts';
import type {FontConfiguration, NodeStylesModel, StyleModelBase, TextStyleConfigurations} from '../typedefs.ts';

export class RuntimeTextStylesConfiguration extends EventTarget {
  private static instance: RuntimeTextStylesConfiguration | undefined;

  private selection: Selection | null = null;

  private textStyles: TextStyleConfigurations = {};
  private fontDetails: FontDetails | null = null;
  private nodeStyles: Partial<NodeStylesModel> = {};

  /** Gets the shared configuration, creating it on first use. */
  static getInstance(): RuntimeTextStylesConfiguration {
    return RuntimeTextStylesConfiguration.instance ??= new RuntimeTextStylesConfiguration();
  }

  /** Follows a document's selection until the document is disposed. */
  initialize(doc: Document): void {
    const selection = doc.getSelection();
    this.selection = selection;
    doc.addOnDisposeCallback(() => {
      if (this.selection === selection) {
        this.selection = null;
      }
    });
    listen(selection, SelectionEventType.SELECTION_CHANGED, this.handleSelectionChange, false, this);
    this.textStyles = this.getDefaultTextStylesConfiguration();
  }

  /**
   * Applies a text style and dispatches TEXT_STYLE_CONFIGURATION_CHANGE. Font details supplied as data
   * take precedence over the configuration and trigger FONT_CONFIGURATION_CHANGE first.
   */
  setTextStyleConfiguration(textStyle: TextStyle, configuration: object, data?: object): void {
    if (textStyle === TextStyle.FONT && data) {
      this.setFontStyleConfiguration(data as FontDetails);
    } else {
      if (textStyle === TextStyle.FONT) {
        requireFontFamily((configuration as FontConfiguration).variation.split(':', 1)[0]);
      }
      this.applyTextStyle(textStyle, configuration, data);
      this.textStyles[textStyle] = configuration;
    }
    this.dispatchEvent(RuntimeTextStylesConfigurationEventType.TEXT_STYLE_CONFIGURATION_CHANGE);
  }

  /** Clears a style from the selection and from the text typed next. */
  clearTextStyleConfiguration(textStyle: TextStyle): void {
    this.textStyles[textStyle] = null;
    this.selection!.clearContentStyle(textStyle);
    this.dispatchEvent(RuntimeTextStylesConfigurationEventType.TEXT_STYLE_CONFIGURATION_CHANGE);
  }

  /** Applies a node style to the nodes the selection touches. */
  setNodeStyleConfiguration<K extends NodeStyle>(nodeStyle: K, configuration: NodeStylesModel[K]): void {
    this.nodeStyles[nodeStyle] = configuration;
    this.selection!.updateNodeStyle(nodeStyle, configuration);
    this.dispatchEvent(RuntimeTextStylesConfigurationEventType.NODE_STYLE_CONFIGURATION_CHANGE);
  }

  /** Applies the given font details to the selection, leaving unset details unchanged. */
  setFontStyleConfiguration(fontDetails: FontDetails): void {
    if (fontDetails.fontName) {
      requireFontFamily(fontDetails.fontName);
    }
    const selection = this.selection!;
    const fontStyle = env['textStyles'][TextStyle.FONT] as FontTextStyle;
    // The font is undefined before the first run and null once two runs differ.
    let selectedFont: FontConfiguration | null | undefined;
    let selectedFontBeforeLast: FontConfiguration | null | undefined;
    const preProcessStyle: StylePreprocessor = (configuration, current, content, data) => {
      const font = fontStyle.preProcessStyle(configuration, current as FontConfiguration, content, data as FontDetails);
      selectedFontBeforeLast = selectedFont;
      if (selectedFont === undefined) {
        selectedFont = font;
      } else if (selectedFont !== null && !equals(selectedFont, font)) {
        selectedFont = null;
      }
      return font;
    };
    selection.updateContentStyle(TextStyle.FONT, {}, preProcessStyle, fontDetails, fontStyle);
    // An empty leaf at the end takes the new font, but its defaults don't describe the selected text.
    const bottomNode = selection.getRangeOffsetsInfo()?.bottomOffset.getNode();
    if (bottomNode && !bottomNode.hasContent()) {
      selectedFont = selectedFontBeforeLast;
    }

    const currentFont = this.textStyles[TextStyle.FONT] as FontConfiguration | null;
    if (selectedFont !== undefined) {
      this.textStyles[TextStyle.FONT] = selectedFont;
    } else if (currentFont) {
      // A caret or a selection without text changes the font for the next keystroke.
      const font = FontsManager.getInstance().getFontFromVariationDescription(currentFont.variation);
      currentFont.variation = font.toVariationDescription(fontDetails);
      currentFont.size = fontDetails.fontSize || currentFont.size;
    }

    const current = this.fontDetails;
    this.fontDetails = new FontDetails(
        fontDetails.fontName ?? current?.fontName,
        fontDetails.fontSize ?? current?.fontSize,
        fontDetails.fontStyle ?? current?.fontStyle,
        fontDetails.fontWeight ?? current?.fontWeight);
    this.dispatchEvent(RuntimeTextStylesConfigurationEventType.FONT_CONFIGURATION_CHANGE);
  }

  /** Reads the font at the selection. A mixed detail is null. */
  getFontStyleConfiguration(): FontDetails | null {
    return this.fontDetails;
  }

  /** Reads one text style, or null if it is absent or mixed. */
  getTextStyleConfiguration(textStyle: TextStyle): object | null {
    return this.textStyles[textStyle];
  }

  /** Reads one node style, or undefined before the first selection. */
  getNodeStyleConfiguration<K extends NodeStyle>(nodeStyle: K): NodeStylesModel[K] | undefined {
    return this.nodeStyles[nodeStyle];
  }

  /** Reads the text styles, optionally leaving out the ones the selection does not share. */
  getTextStyleConfigurationMap(skipEmptyConfiguration: true): Record<string, object>;
  getTextStyleConfigurationMap(skipEmptyConfiguration?: boolean): TextStyleConfigurations;
  getTextStyleConfigurationMap(skipEmptyConfiguration?: boolean): TextStyleConfigurations {
    if (!skipEmptyConfiguration) {
      return this.textStyles;
    }
    const styles: Record<string, object> = {};
    for (const key in this.textStyles) {
      const configuration = this.textStyles[key];
      if (configuration != null) {
        styles[key] = configuration;
      }
    }
    return styles;
  }

  /** Returns the connected selection, or null after the document closes. */
  getSelection(): Selection | null {
    return this.selection;
  }

  /** Builds content with the supplied styles or the selection's. Empty text gets only default styles. */
  getContentForText(text: string, styles = this.textStyles): Content {
    const textStyles: Record<string, StyleModelBase[]> = {};
    const textLength = getCharsCount(text);
    const defaultStyles: TextStyleConfigurations = {};

    forEach(styles, (config, styleName) => {
      if (config == null) {
        return;
      }
      defaultStyles[styleName] = unsafeClone(config);
      if (text.length > 0) {
        textStyles[styleName] = [{...unsafeClone(config), offsets: [{start: 0, end: textLength}]}];
      }
    });

    return new Content(text, textStyles, null, defaultStyles);
  }

  /** Builds the default configuration of every registered text style. */
  private getDefaultTextStylesConfiguration(): TextStyleConfigurations {
    const defaults: TextStyleConfigurations = {};
    forEach(env['textStyles'], (textStyle, key) => {
      defaults[key] = textStyle.getDefaultConfiguration();
    });
    return defaults;
  }

  /** Updates the text and node styles before announcing the selection change. */
  private handleSelectionChange(event: SelectionChangedEvent): void {
    const selection = event.getSelection();
    const {styles, fontDetails} = selection.getTextStyles();
    const nodeStyles = selection.getNodeStyles();

    this.textStyles = styles;
    this.fontDetails = fontDetails;
    this.nodeStyles = nodeStyles!;

    this.dispatchEvent(RuntimeTextStylesConfigurationEventType.SELECTION_CHANGE);
  }

  /** Lets a style with a preprocessor adjust each run separately. */
  private applyTextStyle(textStyle: TextStyle, configuration: object, data?: object): void {
    const style = env['textStyles'][textStyle];
    const preProcess = style.preProcessStyle !== BaseTextStyle.prototype.preProcessStyle ?
        style.preProcessStyle as StylePreprocessor : undefined;
    this.selection!.updateContentStyle(textStyle, configuration as Record<string, unknown>, preProcess, data, style);
  }
}

/** Checks the family before changing a range or the styles for the next keystroke. */
function requireFontFamily(name: string): void {
  if (!hasFontFamily(name)) {
    throw new FontLoadError([name]);
  }
}
