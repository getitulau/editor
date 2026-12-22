// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Dmytro Antonenko

/**
 * @fileoverview Unit tests for src/text/runtime_text_styles_configuration.ts.
 */
import {TextStyle} from '../../src/style/text/text_style.ts';
import {TEXT_STYLE_CONFIGURATION_TEMPLATE} from '../helpers.js';
import {createElement} from '../../src/utils/dom.ts';
import {setStyle} from '../../src/utils/style.ts';
import {Content} from '../../src/content/content.ts';
import {DocumentModel} from '../../src/typedefs.ts';
import {Document} from '../../src/document/document.ts';
import {EditorRenderer} from '../../src/editor_renderer.ts';
import {FontDetails} from '../../src/fonts/font_details.ts';
import {Paragraph} from '../../src/content/paragraph.ts';
import {Range} from '../../src/range/range.ts';
import {RuntimeTextStylesConfiguration} from '../../src/text/runtime_text_styles_configuration.ts';
import {KeyHandler} from '../../src/events/key_handler.ts';
import {dispose} from '../../src/utils/disposable.ts';
/** @import {RangeOffset} from '../../src/range/range_offset.ts' */


describe('RuntimeTextStylesConfiguration', () => {
  let defaultTextStyleConfigurationMap;
  let fakeEditorContainer;
  let runtimeTextStylesConfiguration;
  let documentDefaultStylesheets = {'width': '500px'};
  let text = '𐐀Lorem 𝌆iPsum DOLOR 𝌆sit amet.';
  let styles = {
    backgroundColor: [{
      color: '#3C3C3C',
      offsets: [{start: 10, end: 20}]
    }],
    font: [
      {
        'variation': 'liberation sans:n4',
        'size': '14',
        offsets: [{start: 0, end: 15}]
      },
      {
        'variation': 'liberation serif:i7',
        'size': '14',
        offsets: [{start: 15, end: 30}]
      }
    ]
  };
  let content = new Content(text, styles);
  let paragraph = new Paragraph(content);
  let documentModel = new DocumentModel();
  documentModel.content = [paragraph.toModel()];
  let keyHandler = new KeyHandler(document);
  let doc = new Document(keyHandler, documentModel);

  beforeAll(() => {
    fakeEditorContainer = createElement('div');
    setStyle(fakeEditorContainer, documentDefaultStylesheets);
    fakeEditorContainer.id = EditorRenderer.EDITOR_CONTENT_ID;

    document.body.appendChild(fakeEditorContainer);
    doc.render(fakeEditorContainer);

    runtimeTextStylesConfiguration =
        doc.getRuntimeTextStylesConfiguration();

    defaultTextStyleConfigurationMap =
        runtimeTextStylesConfiguration.getTextStyleConfigurationMap();
  });

  afterAll(() => {
    document.body.removeChild(fakeEditorContainer);
    dispose(doc);
  });

  it('rejects a font variation from an unloaded family at the caret', () => {
    const caret = doc.getNodeAt(0).getRangeOffsetForOffset(12);
    doc.getSelection().setAndUpdateSelection(new Range(caret, caret));
    const styles = runtimeTextStylesConfiguration;
    const before = styles.getTextStyleConfiguration(TextStyle.FONT);
    expect(() => styles.setTextStyleConfiguration(TextStyle.FONT, {variation: 'Absent:i7', size: 18}))
        .toThrow('Absent');
    expect(styles.getTextStyleConfiguration(TextStyle.FONT)).toEqual(before);
  });

  it('should initialize component', () => {
    expect(runtimeTextStylesConfiguration).toEqual(
        expect.any(RuntimeTextStylesConfiguration));
  });

  it('should return default text style configuration map', () => {
    let expectedTextStyleConfigurationMap = {
      ...TEXT_STYLE_CONFIGURATION_TEMPLATE,
      font: {
        variation: 'liberation sans:n4',
        size: '14'
      },
    };

    expect(defaultTextStyleConfigurationMap).toEqual(expectedTextStyleConfigurationMap);
  });

  it('should update text style configuration map during caret position change',
      () => {
    // Update caret position
    let selection = doc.getSelection();
    let firstNode = doc.getNodeAt(0);
    let newRangeOffset =
        /** @type {!RangeOffset} */(firstNode.getRangeOffsetForOffset(16));
    let range = new Range(newRangeOffset, newRangeOffset);
    selection.setAndUpdateSelection(range);

    // Check updated text style configuration
    let textStyleConfigurationMap =
        runtimeTextStylesConfiguration.getTextStyleConfigurationMap();
    let expectedTextStyleConfigurationMap = {
      ...TEXT_STYLE_CONFIGURATION_TEMPLATE,
      font: {
        variation: 'liberation serif:i7',
        size: '14'
      },
      backgroundColor: {
        color: '#3C3C3C'
      },
    };

    expect(textStyleConfigurationMap).toEqual(expectedTextStyleConfigurationMap);
  });

  it('should return single text configuration', () => {
    // Update caret position
    let selection = doc.getSelection();
    let firstNode = doc.getNodeAt(0);
    let newRangeOffset =
        /** @type {!RangeOffset} */(firstNode.getRangeOffsetForOffset(12));
    let range = new Range(newRangeOffset, newRangeOffset);
    selection.setAndUpdateSelection(range);

    // Check configuration
    let textStyleConfiguration =
        runtimeTextStylesConfiguration.getTextStyleConfiguration(TextStyle.FONT);
    let expectedConfiguration = {
      variation: 'liberation sans:n4',
      size: '14'
    };

    expect(textStyleConfiguration).toEqual(expectedConfiguration);
  });

  it('should update font style configuration', () => {
    // Expected results
    let expectedInitialStyleConfigurationMap = {
      ...TEXT_STYLE_CONFIGURATION_TEMPLATE,
      backgroundColor: {
        color: '#3C3C3C'
      },
      font: {
        variation: 'liberation sans:n4',
        size: '14'
      },
    };
    let expectedUpdatedStyleConfigurationMap = {
      ...TEXT_STYLE_CONFIGURATION_TEMPLATE,
      backgroundColor: {
        color: '#3C3C3C'
      },
      font: {
        variation: 'roboto:n4',
        size: 23
      },
    };
    let expectedUpdatedStyleConfigurationMapExcludeEmpty = {
      backgroundColor: {
        color: '#3C3C3C'
      },
      font: {
        variation: 'roboto:n4',
        size: 23
      }
    };
    let expectedInitialFontStyle = {
      variation: 'liberation sans:n4',
      size: '14'
    };
    let expectedUpdatedFontStyle = {
      variation: 'roboto:n4',
      size: 23
    };

    // Set caret position
    let selection = doc.getSelection();
    let firstNode = doc.getNodeAt(0);
    let newRangeOffset = /** @type {!RangeOffset} */(firstNode.getRangeOffsetForOffset(12));
    let range = new Range(newRangeOffset, newRangeOffset);
    selection.setAndUpdateSelection(range);

    // Check initial configuration
    expect(runtimeTextStylesConfiguration.getTextStyleConfiguration(TextStyle.FONT)).toEqual(expectedInitialFontStyle);
    expect(runtimeTextStylesConfiguration.getTextStyleConfigurationMap()).toEqual(expectedInitialStyleConfigurationMap);

    // Update font style configuration
    let fontDetails = new FontDetails('roboto', '23', 'normal', '400');
    runtimeTextStylesConfiguration.setFontStyleConfiguration(fontDetails);

    // Check result configuration
    expect(runtimeTextStylesConfiguration.getFontStyleConfiguration()).toEqual(fontDetails);
    expect(runtimeTextStylesConfiguration.getTextStyleConfiguration(TextStyle.FONT)).toEqual(expectedUpdatedFontStyle);
    expect(runtimeTextStylesConfiguration.getTextStyleConfigurationMap()).toEqual(expectedUpdatedStyleConfigurationMap);
    expect(runtimeTextStylesConfiguration.getTextStyleConfigurationMap(true))
        .toEqual(expectedUpdatedStyleConfigurationMapExcludeEmpty);
  });

  it('should update font style configuration partially', () => {
    // Expected results
    let expectedInitialFontStyle = {
      'variation': 'liberation sans:n4',
      'size': '14'
    };

    // Set caret position
    let selection = doc.getSelection();
    let firstNode = doc.getNodeAt(0);
    let newRangeOffset =
        /** @type {!RangeOffset} */(firstNode.getRangeOffsetForOffset(12));
    let range = new Range(newRangeOffset, newRangeOffset);
    selection.setAndUpdateSelection(range);

    // Check initial configuration
    expect(runtimeTextStylesConfiguration.getTextStyleConfiguration(TextStyle.FONT))
        .toEqual(expectedInitialFontStyle);

    // Update font name only
    runtimeTextStylesConfiguration.setFontStyleConfiguration(
        new FontDetails('roboto'));
    expect(runtimeTextStylesConfiguration.getTextStyleConfiguration(TextStyle.FONT))
        .toEqual({'variation': 'roboto:n4', 'size': '14'});

    // Update font size only
    runtimeTextStylesConfiguration.setFontStyleConfiguration(
        new FontDetails(null, '23'));
    expect(runtimeTextStylesConfiguration.getTextStyleConfiguration(TextStyle.FONT))
        .toEqual({'variation': 'roboto:n4', 'size': 23});

    // Update font style only
    runtimeTextStylesConfiguration.setFontStyleConfiguration(
        new FontDetails(null, null, 'italic'));
    expect(runtimeTextStylesConfiguration.getTextStyleConfiguration(TextStyle.FONT))
        .toEqual({'variation': 'roboto:i4', 'size': 23});

    // Update font weight only
    runtimeTextStylesConfiguration.setFontStyleConfiguration(
        new FontDetails(null, null, null, '700'));
    expect(runtimeTextStylesConfiguration.getTextStyleConfiguration(TextStyle.FONT))
        .toEqual({'variation': 'roboto:i7', 'size': 23});

    // The font details keep what the partial updates did not set
    expect(runtimeTextStylesConfiguration.getFontStyleConfiguration())
        .toEqual(new FontDetails('roboto', '23', 'italic', '700'));
  });

  it('should set text style configuration', () => {
    // Expected results
    let expectedInitialStyleConfigurationMap = {
      ...TEXT_STYLE_CONFIGURATION_TEMPLATE,
      'backgroundColor': {
        'color': '#3C3C3C'
      },
      'font': {
        'variation': 'liberation sans:n4',
        'size': '14'
      },
    };

    let expectedUpdatedStyleConfigurationMap = {
      ...TEXT_STYLE_CONFIGURATION_TEMPLATE,
      'backgroundColor': {
        'color': '#3C3C3C'
      },
      'font': {
        'variation': 'roboto:i7',
        'size': '23'
      },
    };

    // Set caret position
    let selection = doc.getSelection();
    let firstNode = doc.getNodeAt(0);
    let newRangeOffset = /** @type {!RangeOffset} */(firstNode.getRangeOffsetForOffset(12));
    let range = new Range(newRangeOffset, newRangeOffset);
    selection.setAndUpdateSelection(range);

    // Check initial configuration
    expect(runtimeTextStylesConfiguration.getTextStyleConfigurationMap()).toEqual(expectedInitialStyleConfigurationMap);

    // Set new configuration
    runtimeTextStylesConfiguration.setTextStyleConfiguration(TextStyle.FONT,
        {'variation': 'roboto:i7', 'size': '23'});

    // Check result configuration
    expect(runtimeTextStylesConfiguration.getTextStyleConfigurationMap()).toEqual(expectedUpdatedStyleConfigurationMap);
  });
});
